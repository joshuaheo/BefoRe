import {
  BookOpen,
  HelpCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppStep } from '../types/activity';

interface HeaderProps {
  currentStep: AppStep;
  hasData: boolean;
  isAnalyzing: boolean;
  onStepNavigate: (step: AppStep) => void;
  onOpenExportGuide: () => void;
  onOpenTransparency: () => void;
  onRequestClearSession: () => void;
}

const STEPS: Array<{ key: AppStep; num: number; label: string }> = [
  { key: 'UPLOAD', num: 1, label: '안내·파일 읽기' },
  { key: 'SCOPE', num: 2, label: '범위·마스킹 확인' },
  { key: 'DASHBOARD', num: 3, label: '결과 검토·정리' },
];

export function Header({
  currentStep,
  hasData,
  isAnalyzing,
  onStepNavigate,
  onOpenExportGuide,
  onOpenTransparency,
  onRequestClearSession,
}: HeaderProps) {
  const currentIdx = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* 브랜드 */}
        <button
          type="button"
          onClick={() => onStepNavigate('UPLOAD')}
          className="flex items-center gap-2.5 text-left group"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm shadow-teal-600/20 transition group-hover:bg-teal-700">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900">
                Re:Clean
              </span>
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
                MVP 프로토타입
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              과거 SNS 활동 검토·정리 도우미
            </p>
          </div>
        </button>

        {/* 단계 스테퍼 */}
        <nav
          aria-label="진행 단계"
          className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50/80 p-1 lg:flex"
        >
          {STEPS.map((step, idx) => {
            const isActive = step.key === currentStep;
            const isClickable =
              step.key === 'UPLOAD' ||
              (step.key === 'SCOPE' && hasData) ||
              (step.key === 'DASHBOARD' && hasData);
            const isCompleted = idx < currentIdx && hasData;

            return (
              <button
                key={step.key}
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepNavigate(step.key)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                  isActive
                    ? 'bg-white text-teal-800 shadow-xs ring-1 ring-slate-200'
                    : isCompleted
                      ? 'text-slate-700 hover:bg-white/70'
                      : isClickable
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'cursor-not-allowed text-slate-400'
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                    isActive
                      ? 'bg-teal-600 text-white'
                      : isCompleted
                        ? 'bg-teal-100 text-teal-700'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {step.num}
                </span>
                {step.label}
              </button>
            );
          })}
        </nav>

        {/* 우측 유틸리티 액션 */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenExportGuide}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <BookOpen className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">내보내기 안내</span>
          </button>

          <button
            type="button"
            onClick={onOpenTransparency}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">기준·개인정보</span>
          </button>

          {hasData && (
            <button
              type="button"
              onClick={onRequestClearSession}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>현재 세션 데이터 지우기</span>
            </button>
          )}
        </div>
      </div>

      {/* 세션 메모리 고지 슬림 바 */}
      <div className="border-t border-slate-100 bg-slate-50/90 px-4 py-1.5 text-[11px] text-slate-600 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-600" />
            <span>
              원본 파일은 브라우저에서만 읽으며 DB에 저장하지 않습니다. 결과와 정리 상태는{' '}
              <strong className="font-semibold text-slate-800">현재 브라우저 세션 메모리</strong>
              에만 유지되어 새로고침·탭 종료 시 사라집니다.
            </span>
          </div>
          {isAnalyzing && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-600" />
              묶음 분석 진행 중
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
