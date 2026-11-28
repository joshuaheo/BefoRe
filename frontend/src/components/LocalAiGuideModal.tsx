import { useState } from 'react';
import { Check, Copy, Cpu, ExternalLink, Terminal, X } from 'lucide-react';

interface LocalAiGuideModalProps {
  open: boolean;
  acknowledged: boolean;
  onAcknowledge: () => void;
  onDismiss: () => void;
}

const OLLAMA_PULL_CMD = 'ollama pull qwen3.5:4b';
const OLLAMA_CORS_WIN_CMD = `[System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "*", "User")`;
const OLLAMA_CORS_MAC_CMD = `launchctl setenv OLLAMA_ORIGINS "*"`;
const JAVA_CHECK_CMD = 'java -version';
const BACKEND_RUN_CMD = `cd backend
$env:AI_PROVIDER = "ollama"
$env:OLLAMA_MODEL = "qwen3.5:4b"
$env:FRONTEND_ORIGIN = "https://joshuaheo.github.io"
.\\gradlew.bat bootRun`;

export function LocalAiGuideModal({
  open,
  acknowledged,
  onAcknowledge,
  onDismiss,
}: LocalAiGuideModalProps) {
  const [checkedRead, setCheckedRead] = useState(acknowledged);
  const [copiedKey, setCopiedKey] = useState<'ollama' | 'corsWin' | 'corsMac' | 'java' | 'backend' | null>(null);

  if (!open) return null;

  const copyText = async (
    key: 'ollama' | 'corsWin' | 'corsMac' | 'java' | 'backend',
    text: string
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // 클립보드 권한 제한 시 무시
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-ai-guide-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-teal-50/70 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 id="local-ai-guide-title" className="text-base font-bold text-slate-900">
                로컬 AI(Ollama · Java 21) 설치 및 연결 가이드
              </h2>
              <p className="text-xs text-slate-600">
                이 웹페이지에서 내 PC의 CPU/GPU(Ollama) 리소스를 직접 사용해 무료·무제한 분석하는 방법
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-100 hover:text-slate-800"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 본문 */}
        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-sm text-slate-700">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950">
            <strong>진행 전 필수 확인:</strong> 아래 1~2단계를 완료하면 Java나 별도 서버 없이도{' '}
            <strong>이 GitHub 웹페이지에서 바로 내 PC의 Ollama(CPU/GPU)를 호출</strong>해 분석합니다.
            하단 체크박스에 동의해야 로컬 모드로 진행할 수 있습니다.
          </div>

          <ol className="space-y-3 text-xs">
            {/* Step 1: Ollama */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white">
                    1
                  </span>
                  Ollama 설치 및 로컬 AI 모델 다운로드 (필수)
                </div>
                <a
                  href="https://ollama.com/download"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                >
                  ollama.com
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="mt-1.5 text-slate-600">
                Ollama를 설치한 뒤 PowerShell(또는 터미널)에서 추천 모델(16GB RAM 기준 약 2.8GB)을 다운로드합니다.
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] text-teal-200">
                <code>{OLLAMA_PULL_CMD}</code>
                <button
                  type="button"
                  onClick={() => void copyText('ollama', OLLAMA_PULL_CMD)}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedKey === 'ollama' ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'ollama' ? '복사됨' : '복사'}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                (RAM 8GB 이하라면 더 가벼운 <code className="rounded bg-slate-100 px-1">qwen2.5:3b</code> 모델을 권장합니다.)
              </p>
            </li>

            {/* Step 2: OLLAMA_ORIGINS */}
            <li className="rounded-xl border border-teal-200 bg-teal-50/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white">
                    2
                  </span>
                  웹페이지 → 내 PC Ollama 연결 허용 (필수 · 1회 설정)
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 font-semibold">
                  <Terminal className="h-3 w-3" />
                  PowerShell / 터미널
                </span>
              </div>
              <p className="mt-1.5 text-slate-700">
                GitHub 웹페이지에서 내 PC의 <code className="rounded bg-white px-1">http://localhost:11434</code>로
                직접 요청하려면 아래 명령을 1회 실행한 뒤 <strong>작업 표시줄의 Ollama를 완전히 종료했다가 다시 실행</strong>하세요.
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] text-teal-200">
                <code className="break-all">{OLLAMA_CORS_WIN_CMD}</code>
                <button
                  type="button"
                  onClick={() => void copyText('corsWin', OLLAMA_CORS_WIN_CMD)}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedKey === 'corsWin' ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'corsWin' ? '복사됨' : '복사'}
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-slate-800 px-3 py-1.5 font-mono text-[10px] text-slate-200">
                <span>macOS: <code>{OLLAMA_CORS_MAC_CMD}</code></span>
                <button
                  type="button"
                  onClick={() => void copyText('corsMac', OLLAMA_CORS_MAC_CMD)}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-700 px-2 py-0.5 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-600"
                >
                  {copiedKey === 'corsMac' ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'corsMac' ? '복사됨' : '복사'}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-600">
                이후 이 화면에서 <strong>‘연결 다시 확인’</strong>을 누르고, 브라우저에 로컬 네트워크 액세스 허용 팝업이 뜨면 <strong>허용</strong>을 눌러주세요.
              </p>
            </li>

            {/* Step 3: Java 21 (Optional for local backend) */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-500 text-[11px] text-white">
                    3
                  </span>
                  (선택) Java 21 설치 — 좋아요 링크·썸네일까지 로컬 분석할 때
                </div>
                <a
                  href="https://adoptium.net/temurin/releases/?version=21"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                >
                  Adoptium JDK 21 받기
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="mt-1.5 text-slate-600">
                캡션이 없는 좋아요 게시물의 링크·썸네일까지 내 PC에서 직접 수집하려면 Java 21(<code className="rounded bg-slate-100 px-1">.msi</code>)을 설치하고,{' '}
                <strong>PowerShell 창을 새로 열어</strong>{' '}
                <code className="rounded bg-slate-100 px-1">21.x</code> 버전이 나오는지 확인하세요.
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] text-teal-200">
                <code>{JAVA_CHECK_CMD}</code>
                <button
                  type="button"
                  onClick={() => void copyText('java', JAVA_CHECK_CMD)}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedKey === 'java' ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'java' ? '복사됨' : '복사'}
                </button>
              </div>
            </li>

            {/* Step 4: Local Backend (Optional) */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-500 text-[11px] text-white">
                    4
                  </span>
                  (선택) 로컬 백엔드를 Ollama 모드로 실행
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Terminal className="h-3 w-3" />
                  PowerShell
                </span>
              </div>
              <div className="relative mt-2 rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-teal-200">
                <pre className="m-0 whitespace-pre-wrap">{BACKEND_RUN_CMD}</pre>
                <button
                  type="button"
                  onClick={() => void copyText('backend', BACKEND_RUN_CMD)}
                  className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedKey === 'backend' ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'backend' ? '복사됨' : '복사'}
                </button>
              </div>
              <p className="mt-1.5 text-slate-600">
                실행 후 검토 준비 화면에서 <strong>‘내 PC 로컬 백엔드 연결 (localhost:8080)’</strong>을 선택하면 좋아요 링크·썸네일까지 내 PC Ollama로 분석합니다.
              </p>
            </li>
          </ol>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/50 p-3 text-xs font-semibold text-slate-800 hover:bg-teal-50">
            <input
              type="checkbox"
              checked={checkedRead}
              onChange={(e) => setCheckedRead(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-teal-600"
            />
            <span>위 Ollama 연결 방법(OLLAMA_ORIGINS 설정 포함) 및 Java 21 설치 안내를 모두 읽고 확인했습니다.</span>
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              닫기
            </button>
            <button
              type="button"
              disabled={!checkedRead}
              onClick={onAcknowledge}
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              확인 완료하고 계속하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
