import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import type { ActivityItem, AnalysisMode, SessionMetrics } from '../types/activity';
import { buildMinimalAnalyzePayload } from '../services/analyzerService';
import {
  DEFAULT_LOCAL_AI_CONFIG,
  probeLocalOllama,
  type LocalAiConfig,
  type LocalAiEngine,
  type LocalOllamaProbeResult,
} from '../services/localOllamaClient';
import { LocalAiGuideModal } from '../components/LocalAiGuideModal';

interface ScopeConfirmStepProps {
  items: ActivityItem[];
  metrics: SessionMetrics;
  parseWarnings: string[];
  initialLocalConfig?: LocalAiConfig;
  onBackToUpload: () => void;
  onStartAnalysis: (options: {
    selectedCommentIds: string[];
    selectedLikeIds?: string[];
    mode: AnalysisMode;
    simulateOneBatchFailure: boolean;
    demoToken?: string;
    localConfig?: LocalAiConfig;
  }) => void;
  onStartLikeAnalysis?: (
    likeIds: string[],
    mode: AnalysisMode,
    demoToken?: string,
    localConfig?: LocalAiConfig
  ) => void;
  onSkipToDashboard: () => void;
}

const OLLAMA_CORS_WIN_CMD = `[System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "*", "User")`;

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  if (uaMobile) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches;
  }
  return false;
}

export function ScopeConfirmStep({
  items,
  metrics,
  parseWarnings,
  initialLocalConfig,
  onBackToUpload,
  onStartAnalysis,
  onStartLikeAnalysis,
  onSkipToDashboard,
}: ScopeConfirmStepProps) {
  const isMobileDevice = useMemo(() => detectMobileDevice(), []);
  const [selectedScopes, setSelectedScopes] = useState({
    instagramComments: true,
    youtubeComments: true,
    instagramLikes: true,
    youtubeLikes: true,
  });
  const [mode, setMode] = useState<AnalysisMode>(
    metrics.isDemoData ? 'PROTOTYPE_AI' : isMobileDevice ? 'BACKEND_API' : 'LOCAL_ONLY'
  );
  const [localConfig, setLocalConfig] = useState<LocalAiConfig>(
    initialLocalConfig ?? DEFAULT_LOCAL_AI_CONFIG
  );
  const [ollamaProbe, setOllamaProbe] = useState<LocalOllamaProbeResult | null>(null);
  const [isProbingOllama, setIsProbingOllama] = useState(false);
  const [copiedCorsCmd, setCopiedCorsCmd] = useState(false);

  const [simulateFailure, setSimulateFailure] = useState(false);
  const [consent, setConsent] = useState(false);
  const [demoToken, setDemoToken] = useState('');
  const [localAiGuideOpen, setLocalAiGuideOpen] = useState(false);
  const [localGuideAcknowledged, setLocalGuideAcknowledged] = useState(false);

  const runOllamaProbe = useCallback(async (urlToCheck: string) => {
    setIsProbingOllama(true);
    try {
      const result = await probeLocalOllama(urlToCheck);
      setOllamaProbe(result);
      if (result.ok && result.recommendedModel) {
        setLocalConfig((prev) => {
          if (result.models.includes(prev.model)) return prev;
          return { ...prev, model: result.recommendedModel ?? prev.model };
        });
      }
    } finally {
      setIsProbingOllama(false);
    }
  }, []);

  useEffect(() => {
    if (!isMobileDevice && mode === 'LOCAL_ONLY' && localConfig.engine === 'DIRECT_OLLAMA') {
      void runOllamaProbe(localConfig.ollamaBaseUrl);
    }
  }, [isMobileDevice, mode, localConfig.engine, runOllamaProbe]);

  const comments = useMemo(() => items.filter((i) => i.type === 'COMMENT'), [items]);
  const allLikes = useMemo(() => items.filter((i) => i.type === 'LIKE'), [items]);

  const igCommentCount = useMemo(
    () => comments.filter((i) => i.platform === 'INSTAGRAM').length,
    [comments]
  );
  const ytCommentCount = useMemo(
    () => comments.filter((i) => i.platform === 'YOUTUBE').length,
    [comments]
  );
  const igLikeCount = useMemo(
    () => allLikes.filter((i) => i.platform === 'INSTAGRAM').length,
    [allLikes]
  );
  const ytLikeCount = useMemo(
    () => allLikes.filter((i) => i.platform === 'YOUTUBE').length,
    [allLikes]
  );

  const targets = useMemo(
    () =>
      comments.filter((i) =>
        i.platform === 'INSTAGRAM'
          ? selectedScopes.instagramComments
          : selectedScopes.youtubeComments
      ),
    [comments, selectedScopes]
  );

  const selectedLikes = useMemo(
    () =>
      allLikes.filter((i) =>
        i.platform === 'INSTAGRAM' ? selectedScopes.instagramLikes : selectedScopes.youtubeLikes
      ),
    [allLikes, selectedScopes]
  );

  const pii = useMemo(() => targets.filter((i) => i.localRule.piiCandidates.length > 0), [targets]);

  const toggleScope = (key: keyof typeof selectedScopes) => {
    setSelectedScopes((prev) => ({ ...prev, [key]: !prev[key] }));
    setConsent(false);
  };

  const setLocalEngine = (engine: LocalAiEngine) => {
    setLocalConfig((prev) => ({ ...prev, engine }));
  };

  const copyCorsCmd = async () => {
    try {
      await navigator.clipboard.writeText(OLLAMA_CORS_WIN_CMD);
      setCopiedCorsCmd(true);
      setTimeout(() => setCopiedCorsCmd(false), 1600);
    } catch {
      // 클립보드 권한 제한 시 무시
    }
  };

  const modeLabel =
    mode === 'LOCAL_ONLY'
      ? localConfig.engine === 'DIRECT_OLLAMA'
        ? '로컬 Ollama 분석'
        : localConfig.engine === 'LOCAL_BACKEND'
          ? '로컬 백엔드 분석'
          : '브라우저 규칙 검사'
      : mode === 'BACKEND_API'
        ? '실제 AI 분석'
        : '시연 분석';
  const totalSelectedCount = targets.length + selectedLikes.length;
  const requiresConsent = mode === 'BACKEND_API' && !consent;
  const requiresLocalGuide = mode === 'LOCAL_ONLY' && !localGuideAcknowledged;
  const requiresOllamaConnection =
    mode === 'LOCAL_ONLY' &&
    localConfig.engine === 'DIRECT_OLLAMA' &&
    !ollamaProbe?.ok;
  const startBlocked =
    totalSelectedCount === 0 ||
    requiresConsent ||
    requiresLocalGuide ||
    requiresOllamaConnection;

  const primaryButtonLabel =
    targets.length > 0 && selectedLikes.length > 0
      ? `${modeLabel} 시작 · 댓글 ${targets.length} + 좋아요 ${selectedLikes.length}건`
      : selectedLikes.length > 0
        ? `좋아요 ${modeLabel} 시작 · ${selectedLikes.length}건`
        : `${modeLabel} 시작 · ${targets.length}건`;

  const handlePrimaryStart = () => {
    const token = mode === 'BACKEND_API' ? demoToken : undefined;
    const activeLocalConfig = mode === 'LOCAL_ONLY' ? localConfig : undefined;
    if (targets.length === 0 && selectedLikes.length > 0 && onStartLikeAnalysis) {
      onStartLikeAnalysis(
        selectedLikes.map((i) => i.id),
        mode,
        token,
        activeLocalConfig
      );
      return;
    }
    onStartAnalysis({
      selectedCommentIds: targets.map((i) => i.id),
      selectedLikeIds: selectedLikes.map((i) => i.id),
      mode,
      demoToken: token,
      localConfig: activeLocalConfig,
      simulateOneBatchFailure: mode === 'PROTOTYPE_AI' && simulateFailure,
    });
  };

  return (
    <div className="page-shell scope-page">
      <button className="text-button" onClick={onBackToUpload}>
        파일 선택으로 돌아가기
      </button>
      <div className="page-heading">
        <span className="eyebrow">검토 준비</span>
        <h1>살펴볼 기록을 골라주세요.</h1>
        <p className="muted">분석 범위와 개인정보 가림 결과를 확인한 후 시작할 수 있어요.</p>
      </div>

      {!!parseWarnings.length && (
        <div className="notice notice-warning" role="alert">
          {parseWarnings.map((warning, index) => (
            <p key={index}>{warning}</p>
          ))}
        </div>
      )}

      <div className="summary-grid">
        <div className="summary-card">
          <span>불러온 댓글</span>
          <strong>
            {comments.length}
            <small>건</small>
          </strong>
        </div>
        <div className="summary-card">
          <span>좋아요 목록</span>
          <strong>
            {allLikes.length}
            <small>건</small>
          </strong>
        </div>
        <div className="summary-card">
          <span>선택 범위의 개인정보 후보</span>
          <strong>
            {pii.length}
            <small>건</small>
          </strong>
        </div>
      </div>

      <div className="scope-grid">
        <div className="stack">
          <section className="panel">
            <h2>어느 플랫폼을 확인할까요?</h2>
            <p className="muted">
              댓글과 좋아요를 플랫폼별로 선택할 수 있습니다. 선택하지 않은 항목도 목록에서 볼 수 있습니다.
            </p>
            <div className="platform-grid">
              <label className={`choice-card ${selectedScopes.instagramComments ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selectedScopes.instagramComments}
                  onChange={() => toggleScope('instagramComments')}
                />
                <span>
                  <strong>Instagram 댓글</strong>
                  <small>{igCommentCount}건의 댓글</small>
                </span>
              </label>

              <label className={`choice-card ${selectedScopes.youtubeComments ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selectedScopes.youtubeComments}
                  onChange={() => toggleScope('youtubeComments')}
                />
                <span>
                  <strong>YouTube 댓글</strong>
                  <small>{ytCommentCount}건의 댓글</small>
                </span>
              </label>

              <label className={`choice-card ${selectedScopes.instagramLikes ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selectedScopes.instagramLikes}
                  onChange={() => toggleScope('instagramLikes')}
                />
                <span>
                  <strong>Instagram 좋아요</strong>
                  <small>{igLikeCount}건의 좋아요</small>
                </span>
              </label>

              {ytLikeCount > 0 && (
                <label className={`choice-card ${selectedScopes.youtubeLikes ? 'is-selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={selectedScopes.youtubeLikes}
                    onChange={() => toggleScope('youtubeLikes')}
                  />
                  <span>
                    <strong>YouTube 좋아요</strong>
                    <small>{ytLikeCount}건의 좋아요</small>
                  </span>
                </label>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="section-heading">
              <h2>개인정보 가림 미리보기</h2>
              <LockKeyhole size={20} />
            </div>
            <p className="muted">
              전화번호·이메일 등은 브라우저에서 먼저 가립니다. 모든 개인정보를 찾아내는 것은 아니므로 직접 확인해 주세요.
            </p>
            {pii.length ? (
              pii.slice(0, 3).map((item) => (
                <article className="mask-preview" key={item.id}>
                  <div>
                    <span className="field-label">원문 · 브라우저 내부</span>
                    <p>{item.content}</p>
                  </div>
                  <div className="masked-text">
                    <span className="field-label">가림 처리한 텍스트</span>
                    <p>{item.localRule.maskedText}</p>
                  </div>
                </article>
              ))
            ) : (
              <p className="notice">
                선택된 댓글에서 개인정보 패턴이 감지되지 않았습니다. 개인정보가 없음을 보장하지는 않습니다.
              </p>
            )}
            {pii.length > 3 && (
              <p className="muted">개인정보 후보가 있는 {pii.length}건 중 3건을 표시합니다.</p>
            )}
            <details className="technical-details">
              <summary>API 요청 JSON 예시 보기</summary>
              <p className="muted">
                AI 분석 시 ID와 가림 처리한 텍스트만 전달합니다. URL·계정명·작성 시각은 제외합니다. 최대 3건을 표시합니다.
              </p>
              <pre>{JSON.stringify(buildMinimalAnalyzePayload(targets.slice(0, 3)), null, 2)}</pre>
            </details>
          </section>
        </div>

        <aside className="stack">
          <section className="panel">
            <h2>어떤 방식으로 살펴볼까요?</h2>
            <p className="muted">선택한 댓글과 좋아요 항목에 아래 방식을 적용합니다.</p>
            <div className="stack choice-list">
              <label className={`choice-card ${mode === 'PROTOTYPE_AI' ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'PROTOTYPE_AI'}
                  onChange={() => setMode('PROTOTYPE_AI')}
                />
                <span>
                  <strong>시연 분석</strong>
                  <small>
                    샘플은 미리 작성한 JSON 결과를, 업로드한 댓글·좋아요는 시연용 규칙을 사용합니다. 실제 AI 호출은 없습니다.
                  </small>
                </span>
              </label>

              <label
                className={`choice-card ${
                  isMobileDevice ? 'is-disabled' : mode === 'LOCAL_ONLY' ? 'is-selected' : ''
                }`}
                onClick={() => {
                  if (isMobileDevice) return;
                  setMode('LOCAL_ONLY');
                  if (!localGuideAcknowledged) setLocalAiGuideOpen(true);
                }}
              >
                <input
                  type="radio"
                  name="mode"
                  disabled={isMobileDevice}
                  checked={!isMobileDevice && mode === 'LOCAL_ONLY'}
                  onChange={() => {
                    if (isMobileDevice) return;
                    setMode('LOCAL_ONLY');
                    if (!localGuideAcknowledged) setLocalAiGuideOpen(true);
                  }}
                />
                <span>
                  <strong>
                    로컬 AI 분석 <span className="badge">{isMobileDevice ? 'PC 전용' : '내 PC Ollama'}</span>
                  </strong>
                  <small>
                    {isMobileDevice
                      ? '모바일에서는 Ollama 설치 및 로컬 실행이 지원되지 않습니다. PC 환경에서 이용하거나 ‘실제 AI 분석 (Gemini)’을 선택해 주세요.'
                      : '외부 서버로 전송하지 않고 내 PC의 Ollama(CPU/GPU) 또는 로컬 백엔드로 댓글·좋아요를 직접 분석합니다.'}
                  </small>
                </span>
              </label>

              <label className={`choice-card ${mode === 'BACKEND_API' ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'BACKEND_API'}
                  onChange={() => {
                    setMode('BACKEND_API');
                    setConsent(false);
                  }}
                />
                <span>
                  <strong>
                    실제 AI 분석 <span className="badge">Gemini</span>
                  </strong>
                  <small>
                    웹에 연결된 Gemini API로 선택한 댓글과 좋아요(캡션·해시태그·공개 게시물)를 분석합니다.
                  </small>
                </span>
              </label>
            </div>

            {mode === 'BACKEND_API' ? (
              <div className="notice notice-warning">
                <strong>외부 AI 전송 안내</strong>
                <p>
                  선택한 댓글 {targets.length}건
                  {selectedLikes.length > 0 ? `과 좋아요 ${selectedLikes.length}건` : ''}의 분석 대상
                  텍스트가 백엔드와 Gemini API로 전송됩니다. 원본 파일은 전송하지 않습니다. 마스킹은
                  완전한 익명화를 보장하지 않으며, 외부 제공사의 처리·보관 정책을 확인한 후 이용해
                  주세요.
                </p>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  전송 범위와 세션 유지 조건을 확인했으며 실제 AI 분석에 동의합니다.
                </label>
                <details className="technical-details">
                  <summary>팀용 서버 접근 코드 입력 (선택)</summary>
                  <label className="field-label" htmlFor="demo-token">
                    Gemini API 키가 아닌 팀 공유 접근 코드
                  </label>
                  <input
                    id="demo-token"
                    className="text-input"
                    type="password"
                    autoComplete="off"
                    value={demoToken}
                    onChange={(e) => setDemoToken(e.target.value)}
                  />
                  <p>접근 코드가 설정된 서버에서만 필요합니다. 현재 세션 메모리에서만 사용하며 세션 초기화 시 지웁니다.</p>
                </details>
              </div>
            ) : mode === 'LOCAL_ONLY' ? (
              <div className="mt-4 space-y-3">
                {/* 1) 필수 가이드 확인 배너 */}
                <div
                  className={`notice ${localGuideAcknowledged ? 'notice-success' : 'notice-warning'}`}
                  style={{ marginTop: 0, display: 'flex', gap: 10, alignItems: 'flex-start' }}
                >
                  <ShieldCheck size={20} style={{ flexShrink: 0, marginTop: 3 }} />
                  <div>
                    <p>
                      {localGuideAcknowledged
                        ? '로컬 AI(Ollama·Java 21) 설치·연결 가이드를 확인했습니다.'
                        : '로컬 모드로 진행하려면 먼저 로컬 AI(Ollama·Java 21) 설치 및 연결 방법을 읽고 확인해야 합니다.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setLocalAiGuideOpen(true)}
                      className="text-button"
                      style={{ marginTop: 6, fontSize: 13, fontWeight: 700 }}
                    >
                      <Cpu size={14} />
                      {localGuideAcknowledged
                        ? '로컬 AI(Ollama·Java 21) 가이드 다시 보기'
                        : '로컬 AI(Ollama·Java 21) 설치·연결 가이드 열기 (필수)'}
                    </button>
                  </div>
                </div>

                {/* 2) 내 PC 로컬 실행 방식 & 실시간 Ollama 연결 확인 */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700 space-y-3">
                  <div>
                    <span className="block font-bold text-slate-900 mb-2">내 PC 실행 엔진</span>
                    <div className="space-y-1.5">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="localEngine"
                          checked={localConfig.engine === 'DIRECT_OLLAMA'}
                          onChange={() => setLocalEngine('DIRECT_OLLAMA')}
                          className="mt-0.5 accent-teal-600"
                        />
                        <span>
                          <strong className="text-slate-900">내 PC Ollama 직접 연결 (권장 · Java 불필요)</strong>
                          <span className="block text-[11px] text-slate-500">
                            웹페이지에서 내 PC의 <code>localhost:11434</code> Ollama를 바로 호출해 CPU/GPU로 분석합니다.
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="localEngine"
                          checked={localConfig.engine === 'LOCAL_BACKEND'}
                          onChange={() => setLocalEngine('LOCAL_BACKEND')}
                          className="mt-0.5 accent-teal-600"
                        />
                        <span>
                          <strong className="text-slate-900">내 PC 로컬 백엔드 연결 (Java 21 + Ollama)</strong>
                          <span className="block text-[11px] text-slate-500">
                            로컬 <code>localhost:8080</code> 백엔드를 통해 좋아요 공개 링크·썸네일까지 내 PC Ollama로 분석합니다.
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="localEngine"
                          checked={localConfig.engine === 'REGEX_ONLY'}
                          onChange={() => setLocalEngine('REGEX_ONLY')}
                          className="mt-0.5 accent-teal-600"
                        />
                        <span>
                          <strong className="text-slate-900">브라우저 규칙만 간단 검사 (AI 미사용)</strong>
                          <span className="block text-[11px] text-slate-500">
                            Ollama 없이 브라우저 정규식·키워드만 빠르게 검사합니다(문맥 분석 불가).
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>

                  {localConfig.engine === 'DIRECT_OLLAMA' && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold">
                          {isProbingOllama ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-600" />
                          ) : ollamaProbe?.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          )}
                          <span className={ollamaProbe?.ok ? 'text-teal-800' : 'text-amber-900'}>
                            {isProbingOllama
                              ? '내 PC Ollama 연결 확인 중…'
                              : ollamaProbe?.ok
                                ? '내 PC Ollama 연결됨 (로컬 리소스 사용)'
                                : '내 PC Ollama 연결 필요'}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isProbingOllama}
                          onClick={() => void runOllamaProbe(localConfig.ollamaBaseUrl)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3 w-3 ${isProbingOllama ? 'animate-spin' : ''}`} />
                          연결 다시 확인
                        </button>
                      </div>

                      {ollamaProbe && (
                        <p className={`text-[11px] leading-relaxed ${ollamaProbe.ok ? 'text-teal-700' : 'text-amber-900'}`}>
                          {ollamaProbe.message}
                        </p>
                      )}

                      {ollamaProbe?.ok && ollamaProbe.models.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1" htmlFor="local-ollama-model">
                            사용할 내 PC 모델
                          </label>
                          <select
                            id="local-ollama-model"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                            value={localConfig.model}
                            onChange={(e) =>
                              setLocalConfig((prev) => ({ ...prev, model: e.target.value }))
                            }
                          >
                            {ollamaProbe.models.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {ollamaProbe && !ollamaProbe.ok && ollamaProbe.errorKind === 'UNREACHABLE_OR_CORS' && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-1.5">
                          <p className="text-[11px] font-semibold text-amber-950">
                            GitHub 웹페이지에서 내 PC Ollama에 연결하려면 PowerShell에서 아래 1줄 실행 후 Ollama를 재시작하세요:
                          </p>
                          <div className="flex items-center justify-between gap-2 rounded bg-slate-900 px-2.5 py-1.5 font-mono text-[10px] text-teal-200">
                            <code className="break-all">{OLLAMA_CORS_WIN_CMD}</code>
                            <button
                              type="button"
                              onClick={() => void copyCorsCmd()}
                              className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-700"
                            >
                              {copiedCorsCmd ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                              {copiedCorsCmd ? '복사됨' : '복사'}
                            </button>
                          </div>
                        </div>
                      )}

                      <details className="text-[11px] text-slate-500">
                        <summary className="cursor-pointer font-semibold text-slate-600">
                          로컬 Ollama 주소 설정 (기본값: http://localhost:11434)
                        </summary>
                        <div className="mt-2 flex gap-1.5">
                          <input
                            type="text"
                            className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                            value={localConfig.ollamaBaseUrl}
                            onChange={(e) =>
                              setLocalConfig((prev) => ({ ...prev, ollamaBaseUrl: e.target.value }))
                            }
                            placeholder="http://localhost:11434"
                          />
                          <button
                            type="button"
                            onClick={() => void runOllamaProbe(localConfig.ollamaBaseUrl)}
                            className="rounded-md bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                          >
                            적용
                          </button>
                        </div>
                      </details>
                    </div>
                  )}

                  {localConfig.engine === 'LOCAL_BACKEND' && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                      <label className="block text-[11px] font-bold text-slate-700" htmlFor="local-backend-url">
                        내 PC 로컬 백엔드 주소 (AI_PROVIDER=ollama 실행 필수)
                      </label>
                      <input
                        id="local-backend-url"
                        type="text"
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        value={localConfig.localBackendUrl}
                        onChange={(e) =>
                          setLocalConfig((prev) => ({ ...prev, localBackendUrl: e.target.value }))
                        }
                        placeholder="http://localhost:8080"
                      />
                      <p className="text-[11px] text-slate-500">
                        원격 서버가 아닌 위 localhost 주소로만 요청합니다. GitHub 웹페이지에서 연결 시{' '}
                        <code>FRONTEND_ORIGIN=https://joshuaheo.github.io</code> 설정이 필요합니다.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="notice notice-success">
                <ShieldCheck size={20} />
                <p>시연 분석은 브라우저에서 처리하며, 외부로 댓글이나 좋아요를 전송하지 않습니다.</p>
              </div>
            )}

            {mode === 'PROTOTYPE_AI' && (
              <details className="technical-details">
                <summary>시연 옵션</summary>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                  />
                  묶음 1개 실패 후 재시도 체험
                </label>
              </details>
            )}

            {totalSelectedCount === 0 && (
              <p className="notice notice-warning" role="status">
                선택된 댓글이나 좋아요가 없습니다. 플랫폼 항목을 선택하거나 목록만 확인하세요.
              </p>
            )}

            {requiresOllamaConnection && localGuideAcknowledged && (
              <p className="notice notice-warning" role="status">
                내 PC Ollama 연결이 확인되지 않아 시작할 수 없습니다. Ollama를 실행하고 ‘연결 다시 확인’을 누르거나, 위에서 다른 로컬 엔진을 선택해 주세요.
              </p>
            )}

            <button
              type="button"
              className="button button-primary button-full"
              disabled={startBlocked}
              onClick={handlePrimaryStart}
            >
              {primaryButtonLabel}
            </button>

            {targets.length > 0 && selectedLikes.length > 0 && onStartLikeAnalysis && (
              <button
                type="button"
                className="button button-secondary button-full"
                disabled={requiresConsent || requiresLocalGuide || requiresOllamaConnection}
                onClick={() =>
                  onStartLikeAnalysis(
                    selectedLikes.map((i) => i.id),
                    mode,
                    mode === 'BACKEND_API' ? demoToken : undefined,
                    mode === 'LOCAL_ONLY' ? localConfig : undefined
                  )
                }
              >
                좋아요만 {modeLabel} 시작 · {selectedLikes.length}건
              </button>
            )}

            <button
              type="button"
              className="button button-quiet button-full"
              onClick={onSkipToDashboard}
            >
              분석 없이 목록만 보기
            </button>
          </section>

          <p className="muted file-caption">
            {metrics.isDemoData ? '합성 샘플 데이터를 사용하고 있어요.' : metrics.loadedFileNames.join(', ')}
            <br />
            좋아요는 댓글 검토 통계에 포함하지 않습니다.
          </p>
        </aside>
      </div>

      <LocalAiGuideModal
        open={localAiGuideOpen}
        acknowledged={localGuideAcknowledged}
        onAcknowledge={() => {
          setLocalGuideAcknowledged(true);
          setLocalAiGuideOpen(false);
          if (localConfig.engine === 'DIRECT_OLLAMA') {
            void runOllamaProbe(localConfig.ollamaBaseUrl);
          }
        }}
        onDismiss={() => setLocalAiGuideOpen(false)}
      />
    </div>
  );
}
