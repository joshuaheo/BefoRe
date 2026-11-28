import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  Download,
  FileUp,
  MessageSquare,
  ScanText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { downloadSampleExportJson } from '../data/demoDataset';

interface LandingUploadStepProps {
  isParsing: boolean;
  parseWarnings: string[];
  onFilesSelected: (files: File[]) => void;
  onLoadDemo: (mode: 'compact' | 'scale') => void;
  onOpenExportGuide: () => void;
  onOpenTransparency: () => void;
}

export function LandingUploadStep({
  isParsing,
  parseWarnings,
  onFilesSelected,
  onLoadDemo,
  onOpenExportGuide,
  onOpenTransparency,
}: LandingUploadStepProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);

  const choose = (files: File[]) => {
    if (!isParsing && files.length) {
      setPendingFiles(files);
      setPrivacyConfirmed(false);
    }
  };

  const handleCancelPending = () => {
    setPendingFiles([]);
    setPrivacyConfirmed(false);
  };

  const handleConfirmUpload = () => {
    if (!privacyConfirmed || pendingFiles.length === 0) return;
    const filesToRead = pendingFiles;
    setPendingFiles([]);
    setPrivacyConfirmed(false);
    onFilesSelected(filesToRead);
  };

  return (
    <div className="page-shell">
      <section className="landing-grid">
        <div className="hero-copy">
          <span className="eyebrow">나의 디지털 기록, 가볍게 정리하기</span>
          <h1>
            그때 남긴 댓글,
            <br />
            <em>지금의 나로</em>
            <br />
            다시 살펴보세요.
          </h1>
          <p className="hero-description">
            잊고 있던 Instagram과 YouTube 활동을 모아
            <br />
            다시 읽어볼 기록부터 차근차근 정리해요.
          </p>
          <div className="privacy-note">
            <ShieldCheck size={22} />
            <p>
              파일은 내 브라우저에서만 읽습니다.
              <br />
              계정 연결이나 로그인 없이 시작하세요.
            </p>
          </div>
          <button className="text-button" onClick={onOpenTransparency}>
            데이터 처리 기준 알아보기
          </button>
        </div>

        <div className="panel upload-panel">
          <div className="section-heading">
            <span className="eyebrow">내 활동 불러오기</span>
            <span className="badge">브라우저에서 처리</span>
          </div>
          <h2>어떤 기록을 살펴볼까요?</h2>
          <p className="muted">
            <strong>Instagram은 좋아요·댓글만</strong>, <strong>YouTube는 댓글만</strong> 추출한 활동 파일을 선택하세요.
          </p>

          <div
            className={`dropzone ${dragging ? 'is-dragging' : ''}`}
            aria-busy={isParsing}
            onDragOver={(e) => {
              e.preventDefault();
              if (!isParsing) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              choose(Array.from(e.dataTransfer.files));
            }}
          >
            <span className="upload-icon">
              <FileUp size={30} />
            </span>
            <h3>{isParsing ? '활동 파일을 읽고 있어요' : '파일을 여기에 놓아주세요'}</h3>
            <p className="muted">ZIP · JSON · CSV · HTML</p>
            <input
              ref={input}
              type="file"
              multiple
              accept=".zip,.json,.csv,.html,.htm"
              hidden
              disabled={isParsing}
              aria-label="활동 파일 선택"
              onChange={(e) => {
                choose(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
            <button
              className="button button-primary"
              disabled={isParsing}
              onClick={() => input.current?.click()}
            >
              {isParsing ? '파일 읽는 중…' : '내 활동 파일 선택'}
            </button>
          </div>

          {!!parseWarnings.length && (
            <div className="notice notice-warning" role="alert">
              {parseWarnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          )}

          <button className="text-button guide-button" onClick={onOpenExportGuide}>
            활동 파일을 내려받는 방법이 궁금한가요?
          </button>

          <div className="demo-block">
            <strong>파일 없이 먼저 둘러보기</strong>
            <p className="muted">합성 데이터로 검토와 정리 과정을 체험해요.</p>
            <button
              className="button button-secondary"
              disabled={isParsing}
              onClick={() => onLoadDemo('compact')}
            >
              샘플 26건으로 체험
            </button>
            <div className="demo-links">
              <button
                className="text-button"
                disabled={isParsing}
                onClick={() => onLoadDemo('scale')}
              >
                120건 묶음 처리 체험
              </button>
              <button className="text-button" onClick={downloadSampleExportJson}>
                <Download size={15} />
                샘플 JSON 받기
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="journey-section">
        <div className="section-heading">
          <h2>정리는 세 단계면 충분해요.</h2>
          <span className="muted">결정은 언제나 내가 직접</span>
        </div>
        <div className="journey-grid">
          {[
            {
              Icon: MessageSquare,
              title: '흩어진 활동을 한곳에',
              text: '댓글과 좋아요를 불러와 오래된 기록을 살펴봐요.',
            },
            {
              Icon: ScanText,
              title: '다시 읽어볼 기록 찾기',
              text: '개인정보 후보와 검토할 표현을 확인해요. 시연 분석은 실제 AI를 호출하지 않아요.',
            },
            {
              Icon: CheckCheck,
              title: '내가 결정하고 정리하기',
              text: '원본 플랫폼에서 직접 처리하고 완료한 기록을 체크해요.',
            },
          ].map(({ Icon, title, text }) => (
            <article className="journey-card" key={title}>
              <Icon size={24} />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="session-note">
        <ShieldCheck size={20} />
        <p>결과와 정리 상태는 현재 세션에서만 유지됩니다. 새로고침하거나 탭을 닫으면 사라집니다.</p>
      </div>

      {/* 업로드 전 개인정보 미포함 재확인 경고 모달 */}
      {pendingFiles.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-privacy-warning-title"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-amber-50/80 px-5 py-4">
              <div className="flex items-center gap-2 text-amber-900">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                <h2 id="upload-privacy-warning-title" className="text-base font-bold">
                  업로드 전 개인정보 포함 여부 확인
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCancelPending}
                className="rounded-lg p-1 text-slate-500 hover:bg-amber-100 hover:text-slate-700"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-sm text-slate-700">
              <p className="font-medium text-slate-900">
                민감한 개인정보가 포함된 파일은 절대 업로드하지 마세요. 선택한 파일이 아래 항목만 추출한 파일인지 다시 한 번 확인해 주세요.
              </p>

              <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs leading-relaxed text-amber-950">
                <div>
                  <p className="font-bold text-amber-900">• Instagram 파일인 경우</p>
                  <p className="mt-0.5">
                    내보내기 시 <strong>‘좋아요’와 ‘댓글’ 항목만 체크</strong>했는지 확인하세요.
                    <br />
                    <span className="text-amber-800">
                      (DM·메시지, 로그인·보안 기록, 연락처, 프로필·계정 정보가 포함된 전체 백업 파일은 올리지 마세요.)
                    </span>
                  </p>
                </div>
                <div className="border-t border-amber-200/70 pt-2">
                  <p className="font-bold text-amber-900">• YouTube 파일인 경우</p>
                  <p className="mt-0.5">
                    Google Takeout에서 <strong>‘댓글’ 항목만 추출</strong>했는지 확인하세요.
                    <br />
                    <span className="text-amber-800">
                      (시청 기록, 검색 기록, 계정·결제 정보 등 다른 기록이 포함된 파일은 올리지 마세요.)
                    </span>
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <p className="font-semibold text-slate-700">
                  선택한 파일 ({pendingFiles.length}개)
                </p>
                <ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-slate-600">
                  {pendingFiles.map((f, idx) => (
                    <li key={`${f.name}-${idx}`} className="truncate">
                      • {f.name}
                    </li>
                  ))}
                </ul>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={privacyConfirmed}
                  onChange={(e) => setPrivacyConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded accent-teal-600"
                />
                <span>
                  Instagram은 좋아요·댓글만, YouTube는 댓글만 추출한 파일이며 개인정보(DM·계정정보·시청기록 등)가 포함되지 않았음을 확인했습니다.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancelPending}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={!privacyConfirmed}
                  onClick={handleConfirmUpload}
                  className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  확인하고 파일 읽기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
