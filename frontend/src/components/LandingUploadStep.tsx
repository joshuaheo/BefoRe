import { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileArchive,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  AlertCircle,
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onFilesSelected(files);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onFilesSelected(files);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero Section */}
      <section className="grid items-center gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/90 px-3 py-1 text-xs font-semibold text-teal-800">
            <Lock className="h-3.5 w-3.5" />
            SNS 계정 로그인·권한 연결 없이 내보낸 파일로 바로 시작
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:leading-[1.2]">
            과거에 남긴 댓글,
            <br />
            <span className="text-teal-700">지금의 내가 다시 확인하고 정리</span>할 수 있다면?
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Instagram과 YouTube에서 직접 내보낸 활동 파일의 댓글·좋아요를 브라우저에서 읽고,
            다시 읽어볼 항목의 <strong className="font-semibold text-slate-800">검토 우선순위와 이유</strong>를 정리해 드립니다.
            AI는 검토를 보조하며, 삭제와 좋아요 취소는 사용자가 원본에서 직접 결정하고 실행합니다.
          </p>

          {/* 3대 제공 가치 */}
          <div className="grid gap-3 pt-1 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-teal-700">
                <Search className="h-4 w-4" />
                1. 찾기
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                유해 표현·개인정보 노출 후보와 직접 고른 정리 대상을 한곳에 모읍니다.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-teal-700">
                <Layers className="h-4 w-4" />
                2. 이해하기
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                표시한 이유, 해당 표현, 분석에 사용한 정보 범위를 숨기지 않고 보여줍니다.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-teal-700">
                <CheckCircle2 className="h-4 w-4" />
                3. 정리하기
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                원본으로 이동해 직접 삭제·취소하고, 완료와 보류 상태를 차분히 기록합니다.
              </p>
            </div>
          </div>
        </div>

        {/* 우측: 파일 드래그 앤 드롭 영역 */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">활동 파일 선택 (브라우저 내 읽기)</h2>
              <button
                type="button"
                onClick={onOpenExportGuide}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
              >
                <BookOpen className="h-3.5 w-3.5" />
                내보내기 방법
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-9 text-center transition ${
                isDragging
                  ? 'border-teal-500 bg-teal-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-teal-400 hover:bg-teal-50/30'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".zip,.json,.csv,.html,.htm"
                onChange={handleChange}
                className="hidden"
              />
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-teal-600 shadow-xs ring-1 ring-slate-200 transition group-hover:scale-105">
                <UploadCloud className="h-6 w-6" />
              </div>
              {isParsing ? (
                <p className="text-sm font-semibold text-teal-700">
                  브라우저에서 파일을 읽고 구조를 변환하는 중…
                </p>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-800">
                    ZIP · JSON · HTML · CSV 파일을 끌어다 놓으세요
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    또는 클릭하여 내 기기의 내보내기 파일을 선택 (다중 선택 가능)
                  </p>
                </>
              )}

              <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200">
                  <FileArchive className="h-3 w-3 text-slate-400" />
                  Instagram ZIP/JSON/HTML
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200">
                  <FileSpreadsheet className="h-3 w-3 text-slate-400" />
                  YouTube Takeout ZIP/CSV
                </span>
              </div>
            </div>

            {parseWarnings.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <ul className="space-y-1">
                    {parseWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* 시연용 샘플 체험 박스 */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <FlaskConical className="h-3.5 w-3.5 text-teal-600" />
                  파일 없이 프로토타입 바로 체험하기
                </span>
                <button
                  type="button"
                  onClick={downloadSampleExportJson}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-teal-700"
                >
                  <Download className="h-3 w-3" />
                  샘플 JSON 받기
                </button>
              </div>
              <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
                기획서 시연 시나리오에 맞춘 <strong>합성 시연 데이터</strong>(키워드 없는 조롱, 인용 욕설, 개인정보 후보, 판단 보류, 취향 필터, 좋아요 등)와 실제 이동 테스트 항목을 불러옵니다.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onLoadDemo('compact')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  핵심 시연 데이터 (26건)
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onLoadDemo('scale')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  묶음 처리 시연 (120건)
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 분석 전 데이터 처리 및 개인정보 안내 카드 (기획서 3-1, 8-2) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                분석 전 확인하는 데이터 처리 안내
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                “원본 파일은 서버로 전송하지 않습니다. AI 분석을 선택하면 필요한 댓글 텍스트가 분석 서버와 외부 AI 제공사에 전달됩니다.
                개인정보 후보를 가능한 범위에서 가리며, 외부 제공사의 보관 조건은 분석 전 안내합니다.”
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenTransparency}
            className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            상세 기준·정책 보기
          </button>
        </div>

        <div className="mt-4 grid gap-4 text-xs text-slate-600 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <p className="font-bold text-slate-800">1. 원본 파일 처리 위치</p>
            <p className="mt-1 leading-relaxed">
              ZIP 압축 해제와 JSON·HTML·CSV 파싱은 모두 현재 브라우저에서 실행됩니다. 원본 파일과 URL·계정명·작성 시각은 서버로 보내지 않습니다.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <p className="font-bold text-slate-800">2. 외부 AI 전송 최소화</p>
            <p className="mt-1 leading-relaxed">
              AI 문맥 분석을 선택할 때만 마스킹된 댓글 텍스트와 항목 ID를 전송합니다. 원치 않으면 외부 전송 없는 ‘로컬 규칙 검사’만 사용할 수 있습니다.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <p className="font-bold text-slate-800">3. 세션 종료 및 초기화</p>
            <p className="mt-1 leading-relaxed">
              분석 결과와 정리 상태는 현재 탭의 세션 메모리에만 유지됩니다. 새로고침·탭 종료 또는 상단의 ‘현재 세션 데이터 지우기’로 초기화됩니다.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
