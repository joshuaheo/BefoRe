import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Cpu,
  Eye,
  Heart,
  Info,
  Lock,
  MessageSquareText,
  Play,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ActivityItem, AnalysisMode, Platform, SessionMetrics } from '../types/activity';
import { buildMinimalAnalyzePayload } from '../services/analyzerService';
import { formatDurationMs } from '../utils/formatters';

interface ScopeConfirmStepProps {
  items: ActivityItem[];
  metrics: SessionMetrics;
  onBackToUpload: () => void;
  onStartAnalysis: (options: {
    selectedCommentIds: string[];
    mode: AnalysisMode;
    simulateOneBatchFailure: boolean;
  }) => void;
  onSkipToDashboard: () => void;
}

export function ScopeConfirmStep({
  items,
  metrics,
  onBackToUpload,
  onStartAnalysis,
  onSkipToDashboard,
}: ScopeConfirmStepProps) {
  const [selectedPlatforms, setSelectedPlatforms] = useState<Record<Platform, boolean>>({
    YOUTUBE: true,
    INSTAGRAM: true,
  });
  const [mode, setMode] = useState<AnalysisMode>('PROTOTYPE_AI');
  const [consentChecked, setConsentChecked] = useState(false);
  const [showPayloadPreview, setShowPayloadPreview] = useState(true);
  const [simulateOneBatchFailure, setSimulateOneBatchFailure] = useState(false);

  const comments = useMemo(() => items.filter((i) => i.type === 'COMMENT'), [items]);
  const likes = useMemo(() => items.filter((i) => i.type === 'LIKE'), [items]);

  const targetComments = useMemo(
    () => comments.filter((c) => selectedPlatforms[c.platform]),
    [comments, selectedPlatforms]
  );

  const piiDetectedComments = useMemo(
    () => targetComments.filter((c) => c.localRule.piiCandidates.length > 0),
    [targetComments]
  );

  const keywordMatchedComments = useMemo(
    () => targetComments.filter((c) => c.localRule.matchedKeywords.length > 0),
    [targetComments]
  );

  const ytCommentCount = comments.filter((c) => c.platform === 'YOUTUBE').length;
  const igCommentCount = comments.filter((c) => c.platform === 'INSTAGRAM').length;

  // 마스킹 전/후 및 외부 AI 실제 전송 최소 페이로드 미리보기 (최대 3건)
  const payloadPreview = useMemo(() => {
    const sample = [
      ...piiDetectedComments.slice(0, 2),
      ...targetComments.filter((c) => c.localRule.piiCandidates.length === 0).slice(0, 1),
    ].slice(0, 3);
    return buildMinimalAnalyzePayload(sample);
  }, [piiDetectedComments, targetComments]);

  const requiresExternalConsent = mode !== 'LOCAL_ONLY';
  const canStart =
    targetComments.length > 0 && (!requiresExternalConsent || consentChecked);

  const togglePlatform = (p: Platform) => {
    setSelectedPlatforms((prev) => ({ ...prev, [p]: !prev[p] }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      {/* 상단 요약 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToUpload}
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            다른 파일 선택하기
          </button>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            분석 범위 확인 및 로컬 마스킹 점검
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            브라우저 파일 읽기 완료 ({formatDurationMs(metrics.parseDurationMs)}) ·{' '}
            {metrics.isDemoData ? (
              <span className="font-semibold text-teal-700">합성 시연 데이터 로드됨</span>
            ) : (
              <span>{metrics.loadedFileNames.join(', ')}</span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onSkipToDashboard}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          분석 없이 목록만 먼저 보기
        </button>
      </div>

      {/* 파싱 집계 카드: 댓글 분석 대상 vs 좋아요 정리 대상 엄격 구분 */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-teal-800">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareText className="h-4 w-4" />
              댓글 분석 대상
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-teal-700 ring-1 ring-teal-200">
              문맥 분석 대상
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {targetComments.length}건
            <span className="ml-1.5 text-xs font-normal text-slate-500">
              / 전체 댓글 {comments.length}건
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            키워드에 걸린 댓글만이 아니라 <strong>선택한 모든 댓글</strong>을 문맥 분석합니다.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Heart className="h-4 w-4 text-rose-500" />
              좋아요 정리 목록
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
              분석 대상 아님
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {likes.length}건
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            기본 위험도 통계에 포함하지 않고, 목록·원본 이동·수동 정리로 바로 제공합니다.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              로컬 규칙 사전 검출
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-amber-700 ring-1 ring-amber-200">
              브라우저 실행
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {piiDetectedComments.length}건
            <span className="ml-1.5 text-xs font-normal text-slate-600">
              개인정보 후보 · 키워드 {keywordMatchedComments.length}건
            </span>
          </p>
          <p className="mt-1 text-[11px] text-amber-900/80">
            식별정보 후보는 외부 AI 전송 전 가능한 범위에서 마스킹합니다.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 좌측: 분석 범위 & 로컬 마스킹 미리보기 */}
        <div className="space-y-5 lg:col-span-7">
          {/* 플랫폼 선택 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-900">1. 분석할 댓글 플랫폼 선택</h2>
            <p className="mt-1 text-xs text-slate-500">
              선택하지 않은 플랫폼의 댓글은 ‘미분석(NOT_REQUESTED)’ 상태로 목록에만 남습니다.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-center justify-between rounded-xl border p-3.5 transition ${
                  selectedPlatforms.YOUTUBE
                    ? 'border-teal-500 bg-teal-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={selectedPlatforms.YOUTUBE}
                    onChange={() => togglePlatform('YOUTUBE')}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">YouTube 댓글</p>
                    <p className="text-xs text-slate-500">{ytCommentCount}건 불러옴</p>
                  </div>
                </div>
                <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                  YouTube
                </span>
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between rounded-xl border p-3.5 transition ${
                  selectedPlatforms.INSTAGRAM
                    ? 'border-teal-500 bg-teal-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={selectedPlatforms.INSTAGRAM}
                    onChange={() => togglePlatform('INSTAGRAM')}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Instagram 댓글</p>
                    <p className="text-xs text-slate-500">{igCommentCount}건 불러옴</p>
                  </div>
                </div>
                <span className="rounded-md bg-fuchsia-50 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-700">
                  Instagram
                </span>
              </label>
            </div>
          </div>

          {/* 로컬 마스킹 전/후 비교 및 최소 페이로드 미리보기 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-teal-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  2. 로컬 개인정보 후보 가림(마스킹) 미리보기
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPayloadPreview((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
              >
                <Code2 className="h-3.5 w-3.5" />
                {showPayloadPreview ? '전송 JSON 숨기기' : '전송 JSON 보기'}
              </button>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              전화번호·이메일·학번 추정 패턴·상세 주소 힌트 등을 브라우저에서 먼저 가립니다.{' '}
              <span className="text-slate-500">
                (정규식 기반이므로 실명·학번 등을 100% 식별하거나 완전 익명화한다고 보장하지 않습니다.)
              </span>
            </p>

            {piiDetectedComments.length > 0 ? (
              <div className="mt-3 space-y-2.5">
                {piiDetectedComments.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-700">항목 {item.id}</span>
                      {item.localRule.piiCandidates.map((p, idx) => (
                        <span
                          key={idx}
                          className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800"
                        >
                          {p.label} → {p.maskedToken}
                        </span>
                      ))}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200/80">
                        <span className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                          브라우저 원본 (전송 안 됨)
                        </span>
                        <p className="text-slate-700">{item.content}</p>
                      </div>
                      <div className="rounded-lg bg-teal-50/60 p-2 ring-1 ring-teal-200">
                        <span className="mb-0.5 block text-[10px] font-semibold text-teal-700">
                          외부 AI 전송용 마스킹 텍스트
                        </span>
                        <p className="font-medium text-teal-950">{item.localRule.maskedText}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                현재 선택된 댓글에서 로컬 정규식으로 감지된 전화번호·이메일·학번 패턴은 없습니다.
              </div>
            )}

            {showPayloadPreview && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                    <Eye className="h-3.5 w-3.5 text-teal-600" />
                    실제 <code className="rounded bg-slate-100 px-1">POST /api/analyze</code> 전송 구조 예시
                  </span>
                  <span>URL · 계정명 · 작성 시각 · 로컬 원문 근거 제외됨</span>
                </div>
                <pre className="max-h-44 overflow-auto rounded-xl bg-slate-900 p-3.5 text-[11px] leading-relaxed text-teal-200">
                  {JSON.stringify(payloadPreview, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* 우측: 분석 방식 선택 & 외부 AI 안내 동의 */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">3. 분석 방식 선택</h2>
            <div className="mt-3 space-y-2.5">
              <label
                className={`block cursor-pointer rounded-xl border p-3.5 transition ${
                  mode === 'PROTOTYPE_AI'
                    ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="analysisMode"
                    checked={mode === 'PROTOTYPE_AI'}
                    onChange={() => setMode('PROTOTYPE_AI')}
                    className="mt-0.5 accent-teal-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <Cpu className="h-4 w-4 text-teal-600" />
                        로컬 규칙 + AI 문맥 분석 (프로토타입)
                      </span>
                      <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                        추천
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      키워드 없는 표적 조롱, 인용·비판 문맥 구분, 판단 보류, 묶음 스트리밍 진행률까지 전체 흐름을 체험합니다.
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={`block cursor-pointer rounded-xl border p-3.5 transition ${
                  mode === 'LOCAL_ONLY'
                    ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="analysisMode"
                    checked={mode === 'LOCAL_ONLY'}
                    onChange={() => setMode('LOCAL_ONLY')}
                    className="mt-0.5 accent-teal-600"
                  />
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <ShieldCheck className="h-4 w-4 text-slate-600" />
                      로컬 규칙 검사만 실행 (외부 전송 없음)
                    </span>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      외부 AI에 텍스트를 보내지 않고 브라우저 정규식·키워드 규칙만 적용합니다. 문맥 조롱은 탐지되지 않을 수 있습니다.
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={`block cursor-pointer rounded-xl border p-3.5 transition ${
                  mode === 'BACKEND_API'
                    ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="analysisMode"
                    checked={mode === 'BACKEND_API'}
                    onChange={() => setMode('BACKEND_API')}
                    className="mt-0.5 accent-teal-600"
                  />
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Server className="h-4 w-4 text-indigo-600" />
                      실제 백엔드 API 연동 (<code className="text-[11px]">POST /api/analyze</code>)
                    </span>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      로컬 Spring Boot 서버(<code className="text-[11px]">localhost:8080</code>)에 마스킹된 묶음 JSON을 실제로 전송합니다.
                    </p>
                  </div>
                </div>
              </label>
            </div>

            {/* 시연용 옵션: 실패 묶음 부분 재시도 테스트 */}
            {mode === 'PROTOTYPE_AI' && (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={simulateOneBatchFailure}
                  onChange={(e) => setSimulateOneBatchFailure(e.target.checked)}
                  className="mt-0.5 accent-teal-600"
                />
                <span>
                  <strong className="text-slate-800">[시연용] 1개 묶음 일시 실패 시뮬레이션:</strong> 완료된 묶음은 유지하고 실패한 묶음만 개별 재시도하는 흐름(기획서 7-3)을 확인합니다.
                </span>
              </label>
            )}

            {/* 외부 AI 처리 확인 체크박스 */}
            {requiresExternalConsent ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-2 text-xs text-slate-700">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div className="space-y-1.5 leading-relaxed">
                    <p className="font-bold text-slate-900">외부 AI 처리 및 보관 조건 안내</p>
                    <p>
                      원본 파일은 서버로 전송하지 않습니다. 선택한 <strong>{targetComments.length}건</strong>의 마스킹된 댓글 텍스트가 작은 묶음으로 나뉘어 분석 서버 및 외부 AI 제공사에 전달됩니다.
                    </p>
                    <p className="text-[11px] text-slate-500">
                      • 모델 학습 사용 여부 및 단기 로그 보관 조건은 배포 시 선택한 제공사 약관을 따릅니다.
                      <br />• 자체 서비스 DB 미저장이 외부 제공사까지 포함한 완전 무보관(Zero-Data Retention)을 뜻하지는 않습니다.
                    </p>
                  </div>
                </div>

                <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg bg-white p-2.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  위 외부 AI 전송 범위와 세션 메모리 유지 조건을 확인했습니다.
                </label>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                로컬 규칙 전용 모드는 브라우저 외부로 어떤 텍스트도 전송하지 않습니다.
              </div>
            )}

            {targetComments.length === 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                분석할 댓글이 0건입니다. 플랫폼을 선택하거나 ‘분석 없이 목록만 보기’를 이용해 주세요.
              </div>
            )}

            <button
              type="button"
              disabled={!canStart}
              onClick={() =>
                onStartAnalysis({
                  selectedCommentIds: targetComments.map((c) => c.id),
                  mode,
                  simulateOneBatchFailure,
                })
              }
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-sm transition ${
                canStart
                  ? 'bg-teal-600 text-white hover:bg-teal-700'
                  : 'cursor-not-allowed bg-slate-200 text-slate-400'
              }`}
            >
              <Play className="h-4 w-4 fill-current" />
              {mode === 'LOCAL_ONLY'
                ? `로컬 규칙 검사 시작 (${targetComments.length}건)`
                : `댓글 묶음 분석 시작 (${targetComments.length}건)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
