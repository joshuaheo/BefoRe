import { useState } from 'react';
import { Check, Copy, Cpu, ExternalLink, Terminal, X } from 'lucide-react';

interface LocalAiGuideModalProps {
  open: boolean;
  acknowledged: boolean;
  onAcknowledge: () => void;
  onDismiss: () => void;
}

const JAVA_CHECK_CMD = 'java -version';
const OLLAMA_PULL_CMD = 'ollama pull qwen3.5:4b';
const BACKEND_RUN_CMD = `cd backend
$env:AI_PROVIDER = "ollama"
$env:OLLAMA_MODEL = "qwen3.5:4b"
.\\gradlew.bat bootRun`;
const FRONTEND_RUN_CMD = `cd frontend
npm.cmd run dev`;

export function LocalAiGuideModal({
  open,
  acknowledged,
  onAcknowledge,
  onDismiss,
}: LocalAiGuideModalProps) {
  const [checkedRead, setCheckedRead] = useState(acknowledged);
  const [copiedKey, setCopiedKey] = useState<'java' | 'ollama' | 'backend' | 'frontend' | null>(null);

  if (!open) return null;

  const copyText = async (key: 'java' | 'ollama' | 'backend' | 'frontend', text: string) => {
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
                로컬 AI(Ollama · Java 21) 설치 및 사용 가이드
              </h2>
              <p className="text-xs text-slate-600">
                외부 서버 전송·API 한도 없이 내 PC에서 직접 로컬 AI 분석을 실행하는 방법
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
            <strong>진행 전 필수 확인:</strong> 아래 설치 및 실행 안내를 확인하고 하단 체크박스에 동의해야 로컬 모드로 다음 단계에 진행할 수 있습니다.
            <br />
            <span className="text-amber-800">
              (브라우저의 ‘로컬 규칙 검사’는 정규식·키워드만 검사하며, 내 PC에서 로컬 AI 문맥 분석까지 쓰려면 아래 4단계를 따라 설정하세요.)
            </span>
          </div>

          <ol className="space-y-3 text-xs">
            {/* Step 1: Java 21 */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white">
                    1
                  </span>
                  Java 21 (JDK 21) 설치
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
                Windows x64 <code className="rounded bg-slate-100 px-1">.msi</code> 설치 파일을 받아 설치한 뒤,{' '}
                <strong>PowerShell 창을 새로 열어</strong>{' '}
                <code className="rounded bg-slate-100 px-1">21.x</code> 버전이 출력되는지 확인합니다.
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

            {/* Step 2: Ollama */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white">
                    2
                  </span>
                  Ollama 설치 및 로컬 AI 모델 다운로드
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
                Ollama를 설치한 뒤 PowerShell에서 16GB RAM 기준 추천 모델(약 2.8GB, 텍스트+썸네일 지원)을 받습니다.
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

            {/* Step 3: Backend */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white">
                    3
                  </span>
                  로컬 백엔드를 Ollama 모드로 실행
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Terminal className="h-3 w-3" />
                  PowerShell 창 1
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
            </li>

            {/* Step 4: Frontend */}
            <li className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[11px] text-white">
                    4
                  </span>
                  로컬 프론트엔드 실행 후 사용
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Terminal className="h-3 w-3" />
                  PowerShell 창 2
                </span>
              </div>
              <div className="relative mt-2 rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-teal-200">
                <pre className="m-0 whitespace-pre-wrap">{FRONTEND_RUN_CMD}</pre>
                <button
                  type="button"
                  onClick={() => void copyText('frontend', FRONTEND_RUN_CMD)}
                  className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] font-sans font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedKey === 'frontend' ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'frontend' ? '복사됨' : '복사'}
                </button>
              </div>
              <p className="mt-1.5 text-slate-600">
                브라우저에서 <code className="rounded bg-slate-100 px-1">http://localhost:5173</code>에 접속하면 로컬 백엔드와 Ollama로 무제한 분석을 사용할 수 있습니다.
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
            <span>위 Java 21 및 Ollama 로컬 AI 설치·사용 방법을 모두 읽고 확인했습니다.</span>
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
