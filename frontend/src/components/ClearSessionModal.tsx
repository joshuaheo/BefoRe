import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ClearSessionModalProps {
  open: boolean;
  isAnalyzing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ClearSessionModal({
  open,
  isAnalyzing,
  onCancel,
  onConfirm,
}: ClearSessionModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-session-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertTriangle className="h-5 w-5" />
            <h2 id="clear-session-title" className="text-base font-bold text-slate-900">
              현재 세션 데이터 지우기
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm text-slate-700">
          <p>
            현재 브라우저 세션에서 관리 중인 <strong>파일 참조, 파싱된 활동 목록, 분석 결과, 정리 체크 상태</strong>를 모두 초기화합니다.
            {isAnalyzing && (
              <span className="mt-1 block font-medium text-rose-700">
                진행 중인 분석의 새 묶음 요청도 즉시 중단됩니다.
              </span>
            )}
          </p>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">초기화 범위에 대한 안내</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>사용자 기기에 저장된 원본 내보내기 파일은 삭제되지 않습니다.</li>
              <li>이미 외부 AI 제공사로 전송된 요청의 즉시 삭제나 물리적 메모리의 즉시 소거를 보장하는 기능은 아닙니다.</li>
              <li>지운 뒤에는 이전 정리 상태를 복원할 수 없습니다.</li>
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              세션 데이터 지우기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
