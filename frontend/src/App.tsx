import { ProviderRequestRejected } from './services/backendClient';
import { recordSourceCleanup, updateCleanupStatus } from './utils/cleanupState';
import { useCallback, useRef, useState } from 'react';
import type {
  ActionStatus,
  ActivityItem,
  AnalysisMode,
  AppStep,
  BatchProgress,
  SessionMetrics,
} from './types/activity';
import { parseExportFiles } from './utils/fileParser';
import { buildDemoDataset } from './data/demoDataset';
import {
  analyzeBatch,
  analyzeLikeBatchFast,
  analyzeOptionalLikeItem,
  mergeAnalysisResult,
} from './services/analyzerService';
import { DEFAULT_LOCAL_AI_CONFIG, type LocalAiConfig } from './services/localOllamaClient';
import { Header } from './components/Header';
import { LandingUploadStep } from './pages/LandingUploadStep';
import { ScopeConfirmStep } from './pages/ScopeConfirmStep';
import { DashboardStep } from './pages/DashboardStep';
import { ExportGuideModal } from './components/ExportGuideModal';
import { ClearSessionModal } from './components/ClearSessionModal';
import { TransparencyDrawer } from './components/TransparencyDrawer';

const INITIAL_METRICS: SessionMetrics = {
  parseDurationMs: 0,
  firstResultDurationMs: null,
  totalAnalysisDurationMs: null,
  loadedFileNames: [],
  isDemoData: false,
};

function chunkIds(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

export function App() {
  // 기획서 8-1 #5: 모든 분석 결과와 정리 상태는 브라우저 현재 세션 메모리에만 유지합니다.
  const [step, setStep] = useState<AppStep>('UPLOAD');
  const [dashboardInitialTab, setDashboardInitialTab] = useState<'COMMENTS' | 'LIKES' | undefined>(undefined);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [metrics, setMetrics] = useState<SessionMetrics>(INITIAL_METRICS);

  const [isParsing, setIsParsing] = useState(false);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);

  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('PROTOTYPE_AI');
  const [localConfig, setLocalConfig] = useState<LocalAiConfig>(DEFAULT_LOCAL_AI_CONFIG);
  const [batches, setBatches] = useState<BatchProgress[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [wasCancelled, setWasCancelled] = useState(false);
  const [totalTargetComments, setTotalTargetComments] = useState(0);
  const [completedTargetComments, setCompletedTargetComments] = useState(0);

  // 모달 & 드로어
  const [exportGuideOpen, setExportGuideOpen] = useState(false);
  const [transparencyOpen, setTransparencyOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const likeAbortControllerRef = useRef<AbortController | null>(null);
  const [likeBatchProgress, setLikeBatchProgress] = useState<{
    running: boolean;
    completed: number;
    total: number;
    mode: 'FAST_BATCH' | 'DEEP_LINK';
  }>({ running: false, completed: 0, total: 0, mode: 'FAST_BATCH' });
  const sessionVersionRef = useRef(0);
  const backendTokenRef = useRef('');
  const analysisModeRef = useRef<AnalysisMode>('PROTOTYPE_AI');
  const localConfigRef = useRef<LocalAiConfig>(DEFAULT_LOCAL_AI_CONFIG);
  const itemsRef = useRef<ActivityItem[]>(items);
  itemsRef.current = items;

  const handleFilesSelected = async (files: File[]) => {
    const sessionVersion = ++sessionVersionRef.current;
    setIsParsing(true);
    setParseWarnings([]);
    try {
      const result = await parseExportFiles(files);
      if (sessionVersion !== sessionVersionRef.current) return;
      setParseWarnings(result.warnings);
      if (result.items.length === 0) {
        if (result.warnings.length === 0) {
          setParseWarnings([
            '파일에서 댓글이나 좋아요 항목을 찾지 못했습니다. 플랫폼 내보내기 파일인지 확인하거나 시연용 샘플로 먼저 체험해 보세요.',
          ]);
        }
        return;
      }

      setItems(result.items);
      setBatches([]);
      setWasCancelled(false);
      setTotalTargetComments(0);
      setCompletedTargetComments(0);
      setMetrics({
        parseDurationMs: result.parseDurationMs,
        firstResultDurationMs: null,
        totalAnalysisDurationMs: null,
        loadedFileNames: result.fileNames,
        isDemoData: false,
      });
      setStep('SCOPE');
    } catch (error) {
      if (sessionVersion === sessionVersionRef.current) setParseWarnings([error instanceof Error ? error.message : '파일을 읽지 못했습니다. 파일 형식을 확인해 주세요.']);
    } finally {
      if (sessionVersion === sessionVersionRef.current) setIsParsing(false);
    }
  };

  const handleLoadDemo = (demoMode: 'compact' | 'scale') => {
    sessionVersionRef.current++;
    setParseWarnings([]);
    const demo = buildDemoDataset(demoMode);
    setItems(demo.items);
    setBatches([]);
    setWasCancelled(false);
    setTotalTargetComments(0);
    setCompletedTargetComments(0);
    setMetrics({
      parseDurationMs: demo.parseDurationMs,
      firstResultDurationMs: null,
      totalAnalysisDurationMs: null,
      loadedFileNames: demo.fileNames,
      isDemoData: true,
    });
    setStep('SCOPE');
  };

  /**
   * 제한된 병렬 처리(최대 동시 2개 묶음)로 댓글 분석 실행
   * 완료된 묶음부터 즉시 결과 화면에 누적 반영합니다.
   */
  const executeBatches = useCallback(
    async (
      targetBatches: BatchProgress[],
      mode: AnalysisMode,
      failBatchIndex: number | null,
      resetMetricsTiming: boolean,
      localConfigOverride?: LocalAiConfig
    ) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsAnalyzing(true);
      setWasCancelled(false);

      const analysisStart = performance.now();
      let firstResultRecorded = !resetMetricsTiming;
      const effectiveLocalConfig = localConfigOverride ?? localConfigRef.current;

      const batchQueue = [...targetBatches];
      // 로컬 PC Ollama/백엔드는 단일 GPU·CPU 경합과 대기 시간 초과를 막기 위해 순차(1개씩) 처리
      const concurrency =
        mode === 'LOCAL_ONLY' && effectiveLocalConfig.engine !== 'REGEX_ONLY' ? 1 : 2;

      const runWorker = async () => {
        while (batchQueue.length > 0) {
          if (controller.signal.aborted) break;
          const currentBatch = batchQueue.shift();
          if (!currentBatch) break;

          const idSet = new Set(currentBatch.itemIds);

          setBatches((prev) =>
            prev.map((b) =>
              b.batchIndex === currentBatch.batchIndex
                ? { ...b, status: 'RUNNING', errorMessage: undefined }
                : b
            )
          );
          setItems((prev) =>
            prev.map((item) =>
              idSet.has(item.id)
                ? { ...item, analysisStatus: 'ANALYZING', statusDetail: null }
                : item
            )
          );

          const batchStart = performance.now();
          const batchItems = itemsRef.current.filter((i) => idSet.has(i.id));

          try {
            const response = await analyzeBatch({
              items: batchItems,
              mode,
              signal: controller.signal,
              demoToken: backendTokenRef.current,
              localConfig: effectiveLocalConfig,
              simulateFailure:
                failBatchIndex !== null && currentBatch.batchIndex === failBatchIndex,
            });

            if (controller.signal.aborted) break;

            const resultMap = new Map(response.results.map((r) => [r.id, r]));
            const durationMs = performance.now() - batchStart;

            if (!firstResultRecorded) {
              firstResultRecorded = true;
              const firstDuration = performance.now() - analysisStart;
              setMetrics((prev) => ({
                ...prev,
                firstResultDurationMs: firstDuration,
              }));
            }

            setItems((prev) =>
              prev.map((item) => {
                const res = resultMap.get(item.id);
                return res ? mergeAnalysisResult(item, res) : item;
              })
            );

            setBatches((prev) =>
              prev.map((b) =>
                b.batchIndex === currentBatch.batchIndex
                  ? { ...b, status: 'COMPLETED', durationMs }
                  : b
              )
            );
            setCompletedTargetComments((prev) => prev + currentBatch.itemIds.length);
          } catch (err) {
            if (abortControllerRef.current !== controller) return;
            if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
              setBatches((prev) =>
                prev.map((b) =>
                  b.batchIndex === currentBatch.batchIndex || b.status === 'QUEUED'
                    ? { ...b, status: 'CANCELLED' }
                    : b
                )
              );
              setItems((prev) =>
                prev.map((item) =>
                  item.analysisStatus === 'ANALYZING' || item.analysisStatus === 'PENDING'
                    ? {
                        ...item,
                        analysisStatus: 'NOT_REQUESTED',
                        analysisScope: '분석 중단됨 (미분석)',
                      }
                    : item
                )
              );
              break;
            }

            if (err instanceof ProviderRequestRejected) {
              const remaining = batchQueue.splice(0);
              const skippedBatches = new Set(remaining.map(batch => batch.batchIndex));
              const skippedItems = new Set(remaining.flatMap(batch => batch.itemIds));
              setBatches(prev => prev.map(batch => skippedBatches.has(batch.batchIndex)
                ? { ...batch, status: 'CANCELLED', errorMessage: err.message } : batch));
              setItems(prev => prev.map(item => skippedItems.has(item.id)
                ? { ...item, analysisStatus: 'NOT_REQUESTED', statusDetail: err.message } : item));
            }

            const errMsg =
              err instanceof Error ? err.message : '알 수 없는 분석 오류가 발생했습니다.';
            setBatches((prev) =>
              prev.map((b) =>
                b.batchIndex === currentBatch.batchIndex
                  ? { ...b, status: 'FAILED', errorMessage: errMsg }
                  : b
              )
            );
            // 실패 항목은 절대 LOW로 대체하지 않고 FAILED 상태로 명시 (기획서 4-3, 11-3)
            setItems((prev) =>
              prev.map((item) =>
                idSet.has(item.id)
                  ? {
                      ...item,
                      analysisStatus: 'FAILED',
                      reviewPriority: null,
                      reason: null,
                      analysisScope: '분석 호출 실패 (재시도 가능)',
                      statusDetail: errMsg,
                    }
                  : item
              )
            );
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => runWorker()));
      if (abortControllerRef.current !== controller) return;

      const totalElapsed = performance.now() - analysisStart;
      setMetrics((prev) => ({
        ...prev,
        totalAnalysisDurationMs: resetMetricsTiming
          ? totalElapsed
          : (prev.totalAnalysisDurationMs ?? 0) + totalElapsed,
      }));
      setIsAnalyzing(false);
    },
    []
  );

  const handleStartAnalysis = ({
    selectedCommentIds,
    selectedLikeIds,
    mode,
    simulateOneBatchFailure,
    demoToken,
    localConfig: nextLocalConfig,
  }: {
    selectedCommentIds: string[];
    selectedLikeIds?: string[];
    mode: AnalysisMode;
    simulateOneBatchFailure: boolean;
    demoToken?: string;
    localConfig?: LocalAiConfig;
  }) => {
    const effectiveLocalConfig = nextLocalConfig ?? localConfigRef.current;
    analysisModeRef.current = mode;
    localConfigRef.current = effectiveLocalConfig;
    setAnalysisMode(mode);
    setLocalConfig(effectiveLocalConfig);
    setDashboardInitialTab('COMMENTS');
    backendTokenRef.current = mode === 'BACKEND_API' ? demoToken ?? '' : '';
    const selectedSet = new Set(selectedCommentIds);

    // 선택되지 않은 댓글은 NOT_REQUESTED로 명시하고, 선택된 댓글은 PENDING으로 준비
    setItems((prev) =>
      prev.map((item) => {
        if (item.type !== 'COMMENT') return item;
        if (selectedSet.has(item.id)) {
          return {
            ...item,
            analysisStatus: 'PENDING',
            reviewPriority: null,
            statusDetail: null,
          };
        }
        return {
          ...item,
          analysisStatus: 'NOT_REQUESTED',
          reviewPriority: null,
          analysisScope: '분석 범위에서 제외됨 (미분석)',
        };
      })
    );

    const batchSize =
      mode === 'LOCAL_ONLY' && effectiveLocalConfig.engine !== 'REGEX_ONLY'
        ? 5
        : selectedCommentIds.length <= 30
          ? 5
          : 10;
    const chunks = chunkIds(selectedCommentIds, batchSize);
    const initialBatches: BatchProgress[] = chunks.map((chunk, idx) => ({
      batchIndex: idx,
      itemIds: chunk,
      status: 'QUEUED',
    }));

    setBatches(initialBatches);
    setTotalTargetComments(selectedCommentIds.length);
    setCompletedTargetComments(0);
    setMetrics((prev) => ({
      ...prev,
      firstResultDurationMs: null,
      totalAnalysisDurationMs: null,
    }));
    setStep('DASHBOARD');

    const failIdx =
      simulateOneBatchFailure && initialBatches.length >= 2 ? 1 : simulateOneBatchFailure ? 0 : null;
    const session = sessionVersionRef.current;
    void executeBatches(initialBatches, mode, failIdx, true, effectiveLocalConfig).then(() => {
      if (
        selectedLikeIds &&
        selectedLikeIds.length > 0 &&
        session === sessionVersionRef.current &&
        !abortControllerRef.current?.signal.aborted
      ) {
        void handleBatchLikeAnalysis(selectedLikeIds, 'FAST_BATCH', mode, effectiveLocalConfig);
      }
    });
  };

  const handleCancelAnalysis = () => {
    setWasCancelled(true);
    abortControllerRef.current?.abort();
  };

  const handleRetryFailedBatches = () => {
    const failed = batches.filter((b) => b.status === 'FAILED');
    if (failed.length === 0) return;
    void executeBatches(failed, analysisMode, null, false);
  };

  const handleUpdateActionStatus = (id: string, status: ActionStatus) => {
    setCleanupNotice(null);
    setItems(prev => prev.map(item => item.id === id ? updateCleanupStatus(item, status) : item));
  };

  const handleToggleSelectedForCleanup = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && item.sourceCleanupAction !== 'DELETED' ? { ...item, selectedForCleanup: !item.selectedForCleanup } : item
      )
    );
  };

  const handleMarkOriginalOpened = (id: string) => {
    // 기획서 6장: 원본을 연 동작만으로 완료 처리하지 않습니다.
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, lastOpenedOriginalAt: new Date().toISOString() } : item
      )
    );
  };

  const handleRecordSourceCleanup = (id: string, action: 'DELETED' | 'PRIVATE') => {
    const target = itemsRef.current.find(item => item.id === id);
    if (!target || target.sourceCleanupAction === 'DELETED') return;
    setCleanupNotice(action === 'DELETED'
      ? '원본 삭제 완료로 기록했습니다. 완료 건수와 진행률에 반영되며 완료 표시를 취소할 수 없습니다.'
      : '비공개 완료로 기록했습니다. 완료 건수와 진행률에 반영되며 완료 표시를 취소할 수 있습니다.');
    setItems(prev => prev.map(item => item.id === id ? recordSourceCleanup(item, action) : item));
  };

  const handleRequestOptionalLikeAnalysis = async (id: string) => {
    const target = itemsRef.current.find((i) => i.id === id);
    if (!target) return;
    const sessionVersion = sessionVersionRef.current;
    const effectiveMode = analysisModeRef.current;
    const effectiveLocalConfig = localConfigRef.current;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, analysisStatus: 'ANALYZING', statusDetail: null } : item
      )
    );
    const useBackend =
      effectiveMode !== 'LOCAL_ONLY' &&
      (target.dataOrigin === 'UPLOADED' ||
        effectiveMode === 'BACKEND_API' ||
        !target.likeMetadataPreview);
    const updated = await analyzeOptionalLikeItem(target, {
      useBackend,
      demoToken: backendTokenRef.current,
      analysisMode: effectiveMode,
      localConfig: effectiveLocalConfig,
    });
    if (sessionVersion !== sessionVersionRef.current) return;
    const {
      analysisStatus,
      reviewPriority,
      categories,
      reason,
      evidence,
      analysisScope,
      statusDetail,
      likeAnalysisMeta,
      selectedForCleanup,
    } = updated;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              analysisStatus,
              reviewPriority,
              categories,
              reason,
              evidence,
              analysisScope,
              statusDetail,
              likeAnalysisMeta,
              selectedForCleanup,
            }
          : item
      )
    );
  };

  const handleBatchLikeAnalysis = async (
    ids: string[],
    batchMode: 'FAST_BATCH' | 'DEEP_LINK' = 'FAST_BATCH',
    modeOverride?: AnalysisMode,
    localConfigOverride?: LocalAiConfig
  ) => {
    if (ids.length === 0) return;
    likeAbortControllerRef.current?.abort();
    const controller = new AbortController();
    likeAbortControllerRef.current = controller;
    const sessionVersion = sessionVersionRef.current;
    const effectiveMode = modeOverride ?? analysisModeRef.current;
    const effectiveLocalConfig = localConfigOverride ?? localConfigRef.current;
    setLikeBatchProgress({ running: true, completed: 0, total: ids.length, mode: batchMode });

    let completed = 0;
    let providerRejected = false;
    const onProviderRejected = () => { providerRejected = true; };

    if (batchMode === 'FAST_BATCH') {
      // 5건씩 묶어 고속 텍스트 분석 (로컬 모드는 내 PC Ollama/로컬 백엔드, 실제 AI 모드는 원격 Gemini)
      const chunks = chunkIds(ids, 5);
      for (const chunk of chunks) {
        if (controller.signal.aborted || sessionVersion !== sessionVersionRef.current) break;
        const idSet = new Set(chunk);
        const batchItems = itemsRef.current.filter((i) => idSet.has(i.id));
        if (batchItems.length === 0) continue;

        setItems((prev) =>
          prev.map((item) =>
            idSet.has(item.id)
              ? { ...item, analysisStatus: 'ANALYZING', statusDetail: null }
              : item
          )
        );

        const useBackend =
          effectiveMode !== 'LOCAL_ONLY' &&
          (batchItems.some((t) => t.dataOrigin === 'UPLOADED' || !t.likeMetadataPreview) ||
            effectiveMode === 'BACKEND_API');

        try {
          const updatedList = await analyzeLikeBatchFast(batchItems, {
            useBackend,
            onProviderRejected,
            demoToken: backendTokenRef.current,
            signal: controller.signal,
            analysisMode: effectiveMode,
            localConfig: effectiveLocalConfig,
          });
          if (sessionVersion !== sessionVersionRef.current) break;
          const updatedMap = new Map(updatedList.map((u) => [u.id, u]));
          setItems((prev) =>
            prev.map((item) => {
              const u = updatedMap.get(item.id);
              if (!u) return item;
              return {
                ...item,
                analysisStatus: u.analysisStatus,
                reviewPriority: u.reviewPriority,
                categories: u.categories,
                reason: u.reason,
                evidence: u.evidence,
                analysisScope: u.analysisScope,
                statusDetail: u.statusDetail,
                likeAnalysisMeta: u.likeAnalysisMeta,
                selectedForCleanup: u.selectedForCleanup,
              };
            })
          );
        } catch (err) {
          if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
            setItems((prev) =>
              prev.map((item) =>
                idSet.has(item.id) && item.analysisStatus === 'ANALYZING'
                  ? { ...item, analysisStatus: 'NOT_REQUESTED' }
                  : item
              )
            );
            break;
          }
        }
        completed += batchItems.length;
        setLikeBatchProgress({ running: true, completed, total: ids.length, mode: batchMode });
        if (providerRejected) break;
      }
    } else {
      for (const id of ids) {
        if (controller.signal.aborted || sessionVersion !== sessionVersionRef.current) break;
        const target = itemsRef.current.find((i) => i.id === id);
        if (!target) continue;

        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, analysisStatus: 'ANALYZING', statusDetail: null } : item
          )
        );

        const useBackend =
          effectiveMode !== 'LOCAL_ONLY' &&
          (target.dataOrigin === 'UPLOADED' ||
            effectiveMode === 'BACKEND_API' ||
            !target.likeMetadataPreview);

        try {
          const updated = await analyzeOptionalLikeItem(target, {
            useBackend,
            onProviderRejected,
            demoToken: backendTokenRef.current,
            signal: controller.signal,
            analysisMode: effectiveMode,
            localConfig: effectiveLocalConfig,
          });
          if (sessionVersion !== sessionVersionRef.current) break;
          const {
            analysisStatus,
            reviewPriority,
            categories,
            reason,
            evidence,
            analysisScope,
            statusDetail,
            likeAnalysisMeta,
            selectedForCleanup,
          } = updated;
          setItems((prev) =>
            prev.map((item) =>
              item.id === id
                ? {
                    ...item,
                    analysisStatus,
                    reviewPriority,
                    categories,
                    reason,
                    evidence,
                    analysisScope,
                    statusDetail,
                    likeAnalysisMeta,
                    selectedForCleanup,
                  }
                : item
            )
          );
        } catch (err) {
          if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
            setItems((prev) =>
              prev.map((item) =>
                item.id === id && item.analysisStatus === 'ANALYZING'
                  ? { ...item, analysisStatus: 'NOT_REQUESTED' }
                  : item
              )
            );
            break;
          }
        }
        completed++;
        setLikeBatchProgress({ running: true, completed, total: ids.length, mode: batchMode });
        if (providerRejected) break;
      }
    }

    if (likeAbortControllerRef.current === controller) {
      likeAbortControllerRef.current = null;
      setLikeBatchProgress((prev) => ({ ...prev, running: false }));
    }
  };

  const handleCancelLikeBatch = () => {
    likeAbortControllerRef.current?.abort();
  };

  const handleConfirmClearSession = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    likeAbortControllerRef.current?.abort();
    likeAbortControllerRef.current = null;
    setLikeBatchProgress({ running: false, completed: 0, total: 0, mode: 'FAST_BATCH' });
    sessionVersionRef.current++;
    setItems([]);
    backendTokenRef.current = '';
    setBatches([]);
    setMetrics(INITIAL_METRICS);
    setParseWarnings([]);
    setIsAnalyzing(false);
    setWasCancelled(false);
    setTotalTargetComments(0);
    setCompletedTargetComments(0);
    setClearModalOpen(false);
    setCleanupNotice(null);
    setStep('UPLOAD');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Header
        currentStep={step}
        hasData={items.length > 0}
        isAnalyzing={isAnalyzing || likeBatchProgress.running}
        onStepNavigate={(nextStep) => setStep(nextStep)}
        onOpenExportGuide={() => setExportGuideOpen(true)}
        onOpenTransparency={() => setTransparencyOpen(true)}
        onRequestClearSession={() => setClearModalOpen(true)}
      />

      <main id="main-content" className="flex-1">
        {cleanupNotice && <div role="status" aria-live="polite" className="mx-auto mt-4 flex max-w-7xl items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"><span>{cleanupNotice}</span><button type="button" onClick={() => setCleanupNotice(null)} className="shrink-0 rounded-lg px-3 py-1 font-semibold" aria-label="완료 알림 닫기">닫기</button></div>}
        {step === 'UPLOAD' && (
          <LandingUploadStep
            isParsing={isParsing}
            parseWarnings={parseWarnings}
            onFilesSelected={handleFilesSelected}
            onLoadDemo={handleLoadDemo}
            onOpenExportGuide={() => setExportGuideOpen(true)}
            onOpenTransparency={() => setTransparencyOpen(true)}
          />
        )}

        {step === 'SCOPE' && (
          <ScopeConfirmStep
            items={items}
            parseWarnings={parseWarnings}
            metrics={metrics}
            initialLocalConfig={localConfig}
            onBackToUpload={() => setStep('UPLOAD')}
            onStartAnalysis={handleStartAnalysis}
            onStartLikeAnalysis={(likeIds, mode, demoToken, nextLocalConfig) => {
              const effectiveLocalConfig = nextLocalConfig ?? localConfigRef.current;
              analysisModeRef.current = mode;
              localConfigRef.current = effectiveLocalConfig;
              setAnalysisMode(mode);
              setLocalConfig(effectiveLocalConfig);
              backendTokenRef.current = mode === 'BACKEND_API' ? demoToken ?? '' : '';
              setDashboardInitialTab('LIKES');
              setStep('DASHBOARD');
              void handleBatchLikeAnalysis(likeIds, 'FAST_BATCH', mode, effectiveLocalConfig);
            }}
            onSkipToDashboard={() => {
              setDashboardInitialTab(undefined);
              setItems((prev) =>
                prev.map((i) =>
                  i.type === 'COMMENT' && i.analysisStatus === 'PENDING'
                    ? { ...i, analysisStatus: 'NOT_REQUESTED', analysisScope: '미분석 (목록만 조회)' }
                    : i
                )
              );
              setStep('DASHBOARD');
            }}
          />
        )}

        {step === 'DASHBOARD' && (
          <>
          <div className="dashboard-intro"><span className="eyebrow">나의 활동 보관함</span><h1>다시 읽고, 나답게 정리해요.</h1><p className="muted">{analysisMode === 'PROTOTYPE_AI' ? '시연 분석 결과입니다. 실제 AI를 호출하지 않습니다.' : analysisMode === 'BACKEND_API' ? '실제 AI 분석 모드입니다. 결과는 웹 연결 Gemini API 응답을 기반으로 표시합니다.' : localConfig.engine === 'DIRECT_OLLAMA' ? `내 PC 로컬 Ollama(${localConfig.model})로 실행한 분석 결과입니다. 외부 서버로 전송하지 않았습니다.` : localConfig.engine === 'LOCAL_BACKEND' ? `내 PC 로컬 백엔드(${localConfig.localBackendUrl})로 실행한 분석 결과입니다.` : '브라우저 정규식 로컬 규칙 검사 결과입니다.'} 원본을 확인하고 정리 여부를 직접 결정하세요.</p></div>
          <DashboardStep
            items={items}
            initialTab={dashboardInitialTab}
            analysisMode={analysisMode}
            localConfig={localConfig}
            batches={batches}
            isAnalyzing={isAnalyzing}
            wasCancelled={wasCancelled}
            totalTargetComments={totalTargetComments}
            completedTargetComments={completedTargetComments}
            metrics={metrics}
            onCancelAnalysis={handleCancelAnalysis}
            onRetryFailedBatches={handleRetryFailedBatches}
            onUpdateActionStatus={handleUpdateActionStatus}
            onToggleSelectedForCleanup={handleToggleSelectedForCleanup}
            onMarkOriginalOpened={handleMarkOriginalOpened}
            onRecordSourceCleanup={handleRecordSourceCleanup}
            onRequestOptionalLikeAnalysis={handleRequestOptionalLikeAnalysis}
            onBatchLikeAnalysis={handleBatchLikeAnalysis}
            onCancelLikeBatch={handleCancelLikeBatch}
            likeBatchProgress={likeBatchProgress}
            onGoToScope={() => { if (!isAnalyzing && !likeBatchProgress.running) setStep('SCOPE'); }}
          />
          </>
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white/70 py-5 text-center text-[11px] text-slate-500">
        <div className="mx-auto max-w-6xl px-4">
          <p>
            <strong>Re:Clean</strong> — AI는 과거 활동 검토를 보조하며, 삭제와 좋아요 취소는 사용자가 원본 플랫폼에서 직접 결정하고 실행합니다.
          </p>
          <p className="mt-1 text-slate-400">
            검토 우선순위는 피해 발생 확률이나 법적 판단·안전 보장이 아니며, 이 화면의 결과와 정리 상태는 현재 브라우저 세션 메모리에만 유지됩니다.
          </p>
        </div>
      </footer>

      <ExportGuideModal
        open={exportGuideOpen}
        onClose={() => setExportGuideOpen(false)}
      />
      <TransparencyDrawer
        open={transparencyOpen}
        onClose={() => setTransparencyOpen(false)}
      />
      <ClearSessionModal
        open={clearModalOpen}
        isAnalyzing={isAnalyzing}
        onCancel={() => setClearModalOpen(false)}
        onConfirm={handleConfirmClearSession}
      />
    </div>
  );
}

export default App;
