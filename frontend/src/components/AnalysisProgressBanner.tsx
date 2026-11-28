import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  Square,
} from 'lucide-react';
import type { AnalysisMode, BatchProgress, SessionMetrics } from '../types/activity';
import type { LocalAiConfig } from '../services/localOllamaClient';
import { formatDurationMs } from '../utils/formatters';

interface AnalysisProgressBannerProps {
  mode: AnalysisMode;
  localConfig?: LocalAiConfig;
  batches: BatchProgress[];
  isAnalyzing: boolean;
  wasCancelled: boolean;
  totalTargetComments: number;
  completedTargetComments: number;
  metrics: SessionMetrics;
  onCancelAnalysis: () => void;
  onRetryFailedBatches: () => void;
}

export function AnalysisProgressBanner({
  mode,
  localConfig,
  batches,
  isAnalyzing,
  wasCancelled,
  totalTargetComments,
  completedTargetComments,
  metrics,
  onCancelAnalysis,
  onRetryFailedBatches,
}: AnalysisProgressBannerProps) {
  if (batches.length === 0) return null;

  const failedBatches = batches.filter((b) => b.status === 'FAILED');
  const completedBatches = batches.filter((b) => b.status === 'COMPLETED').length;
  const percent =
    totalTargetComments > 0
      ? Math.min(100, Math.round((completedTargetComments / totalTargetComments) * 100))
      : 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {isAnalyzing ? (
            <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          ) : failedBatches.length > 0 ? (
            <AlertTriangle className="h-5 w-5 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-teal-600" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {isAnalyzing
                  ? `댓글 묶음 분석 중 (${completedTargetComments} / ${totalTargetComments}건)`
                  : wasCancelled
                    ? `분석 중단됨 (${completedTargetComments} / ${totalTargetComments}건 완료 유지)`
                    : failedBatches.length > 0
                      ? `분석 부분 완료 — 실패한 묶음 ${failedBatches.length}개를 재시도할 수 있습니다`
                      : `댓글 분석 완료 (${completedTargetComments} / ${totalTargetComments}건)`}
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {mode === 'LOCAL_ONLY'
                  ? localConfig?.engine === 'DIRECT_OLLAMA'
                    ? `내 PC 로컬 Ollama · ${localConfig.model}`
                    : localConfig?.engine === 'LOCAL_BACKEND'
                      ? `내 PC 로컬 백엔드 · ${localConfig.localBackendUrl}`
                      : '브라우저 정규식 규칙 전용'
                  : mode === 'BACKEND_API'
                    ? 'POST /api/analyze 연동 (Gemini)'
                    : '시연 분석 · 실제 AI 호출 없음'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isAnalyzing
                ? '완료된 묶음부터 아래 결과 목록에 실시간으로 표시됩니다.'
                : wasCancelled
                  ? '새 묶음 요청을 중단했습니다. 이미 외부 제공사에 전달된 요청의 즉시 취소·삭제까지는 보장하지 않습니다.'
                  : '파싱·첫 결과 표시·전체 완료 시간을 구분해 기록합니다.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAnalyzing && (
            <button
              type="button"
              onClick={onCancelAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Square className="h-3 w-3 fill-current" />
              새 요청 중단
            </button>
          )}
          {!isAnalyzing && failedBatches.length > 0 && (
            <button
              type="button"
              onClick={onRetryFailedBatches}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              실패한 묶음만 재시도 ({failedBatches.length}개)
            </button>
          )}
        </div>
      </div>

      {/* 진행률 바 */}
      <div className="mt-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              failedBatches.length > 0 && !isAnalyzing ? 'bg-amber-500' : 'bg-teal-600'
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* 묶음 칩 & 구간별 시간 측정 표시 (기획서 11-2) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-slate-600">
            묶음 {completedBatches}/{batches.length}:
          </span>
          {batches.map((b) => (
            <span
              key={b.batchIndex}
              title={
                b.errorMessage ||
                `묶음 #${b.batchIndex + 1} (${b.itemIds.length}건) — ${b.status}`
              }
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium tabular-nums ${
                b.status === 'COMPLETED'
                  ? 'bg-teal-50 text-teal-700 ring-1 ring-teal-200'
                  : b.status === 'RUNNING'
                    ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                    : b.status === 'FAILED'
                      ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                      : b.status === 'CANCELLED'
                        ? 'bg-slate-100 text-slate-500 line-through'
                        : 'bg-slate-100 text-slate-500'
              }`}
            >
              #{b.batchIndex + 1}
              {b.status === 'FAILED' && ' 실패'}
              {b.status === 'RUNNING' && ' …'}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-slate-400" />
            파일 파싱: <strong className="text-slate-700">{formatDurationMs(metrics.parseDurationMs)}</strong>
          </span>
          <span>
            첫 결과 표시:{' '}
            <strong className="text-slate-700">{formatDurationMs(metrics.firstResultDurationMs)}</strong>
          </span>
          <span>
            전체 분석:{' '}
            <strong className="text-slate-700">
              {isAnalyzing ? '측정 중…' : formatDurationMs(metrics.totalAnalysisDurationMs)}
            </strong>
          </span>
        </div>
      </div>

      {failedBatches.length > 0 && failedBatches[0].errorMessage && (
        <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-800">
          <strong>실패 사유:</strong> {failedBatches[0].errorMessage} (실패 항목은 낮은 우선순위로 바꾸지 않고 ‘분석 실패’ 상태로 별도 표시됩니다.)
        </div>
      )}
    </div>
  );
}
