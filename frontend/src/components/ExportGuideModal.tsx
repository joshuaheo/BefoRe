import { useState } from 'react';
import { FileArchive, Instagram, Youtube, X, CheckCircle2, Info } from 'lucide-react';

interface ExportGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExportGuideModal({ open, onClose }: ExportGuideModalProps) {
  const [tab, setTab] = useState<'YOUTUBE' | 'INSTAGRAM'>('YOUTUBE');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-guide-title"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <FileArchive className="h-4 w-4" />
            </div>
            <div>
              <h2 id="export-guide-title" className="text-base font-bold text-slate-900">
                플랫폼별 내 활동 내보내기 안내
              </h2>
              <p className="text-xs text-slate-500">
                계정 로그인 연동 없이, 플랫폼에서 직접 내려받은 파일만 브라우저에서 읽습니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {/* 플랫폼 탭 */}
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('YOUTUBE')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                tab === 'YOUTUBE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Youtube className="h-4 w-4 text-rose-600" />
              YouTube (Google Takeout)
            </button>
            <button
              type="button"
              onClick={() => setTab('INSTAGRAM')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                tab === 'INSTAGRAM'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Instagram className="h-4 w-4 text-fuchsia-600" />
              Instagram (Meta 계정 센터)
            </button>
          </div>

          {tab === 'YOUTUBE' ? (
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  1
                </span>
                <div>
                  <p className="font-semibold text-slate-900">Google Takeout 접속 및 항목 선택</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    <code className="rounded bg-white px-1.5 py-0.5 text-[11px] ring-1 ring-slate-200">
                      takeout.google.com
                    </code>
                    에서 <strong>모두 선택 해제</strong> 후 <strong>YouTube 및 YouTube Music</strong>만 선택합니다.
                  </p>
                </div>
              </li>
              <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  2
                </span>
                <div>
                  <p className="font-semibold text-slate-900">댓글·재생목록(좋아요)만 포함</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    ‘모든 YouTube 데이터 포함됨’ 버튼을 눌러 <strong>댓글(comments)</strong>과{' '}
                    <strong>재생목록(좋아요 표시한 동영상)</strong>만 체크하면 파일 크기가 매우 가벼워집니다.
                  </p>
                </div>
              </li>
              <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  3
                </span>
                <div>
                  <p className="font-semibold text-slate-900">ZIP 또는 CSV 파일 업로드</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    다운로드한 <code className="rounded bg-white px-1 py-0.5 text-[11px] ring-1 ring-slate-200">.zip</code> 전체 또는 내부의{' '}
                    <code className="rounded bg-white px-1 py-0.5 text-[11px] ring-1 ring-slate-200">comments.csv</code>·
                    <code className="rounded bg-white px-1 py-0.5 text-[11px] ring-1 ring-slate-200">좋아요 표시한 동영상.csv</code>를 바로 끌어다 놓습니다.
                  </p>
                </div>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  1
                </span>
                <div>
                  <p className="font-semibold text-slate-900">Meta 계정 센터 → 내 정보 및 권한</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    인스타그램 설정 → <strong>계정 센터</strong> → <strong>내 정보 및 권한</strong> →{' '}
                    <strong>내 정보 다운로드</strong>를 선택합니다.
                  </p>
                </div>
              </li>
              <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  2
                </span>
                <div>
                  <p className="font-semibold text-slate-900">‘일부 정보’에서 댓글과 좋아요만 선택</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    <strong>댓글(Comments)</strong>과 <strong>좋아요(Likes)</strong> 항목만 선택하고, 파일 형식은{' '}
                    <strong>JSON</strong>(권장) 또는 <strong>HTML</strong>로 설정해 요청합니다.
                  </p>
                </div>
              </li>
              <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  3
                </span>
                <div>
                  <p className="font-semibold text-slate-900">ZIP 또는 JSON/HTML 파일 업로드</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    내려받은 <code className="rounded bg-white px-1 py-0.5 text-[11px] ring-1 ring-slate-200">.zip</code> 또는{' '}
                    <code className="rounded bg-white px-1 py-0.5 text-[11px] ring-1 ring-slate-200">post_comments_1.json</code>,{' '}
                    <code className="rounded bg-white px-1 py-0.5 text-[11px] ring-1 ring-slate-200">liked_posts.json</code> 파일을 그대로 올려주세요.
                  </p>
                </div>
              </li>
            </ol>
          )}

          <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <div className="space-y-1">
                <p className="font-semibold">지원 파일 형식: ZIP · JSON · HTML · CSV</p>
                <p className="text-teal-800/90">
                  파일 압축 해제와 데이터 구조 변환은 모두 현재 브라우저 안에서 이루어집니다. 원본 파일 자체는 서버로 전송하지 않습니다.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
              아직 파일이 없다면 시연용 샘플 데이터로 바로 체험할 수 있습니다.
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
