import { Shield, Scale, Lock, Eye, X } from 'lucide-react';
import { CURRENT_POLICY_VERSION } from '../utils/fileParser';

interface TransparencyDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function TransparencyDrawer({ open, onClose }: TransparencyDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transparency-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="transparency-title" className="text-base font-bold text-slate-900">
              분석 기준 · 개인정보 처리 안내
            </h2>
            <p className="text-xs text-slate-500">적용 기준 버전: {CURRENT_POLICY_VERSION}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5 text-sm text-slate-700">
          <p className="notice notice-success">시연 분석과 로컬 규칙 검사는 브라우저에서만 실행합니다. 실제 AI 분석을 선택하고 전송에 동의한 경우에만 마스킹된 댓글을 백엔드와 Gemini로 보냅니다. Gemini API 키는 서버에서만 관리합니다.</p>
          {/* 검토 우선순위 정의 */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Scale className="h-4 w-4 text-teal-600" />
              <h3>검토 우선순위의 의미</h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              이 등급은 사용자가 무엇부터 다시 읽어볼지 돕기 위한 팀의 검토 기준입니다.{' '}
              <strong>피해 발생 확률, 법적 판단, 인격 평가가 아니며</strong>,{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5">낮은 우선순위(LOW)</code> 역시 안전 보장을 뜻하지 않습니다.
            </p>
            <div className="overflow-hidden rounded-xl border border-slate-200 text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">표시</th>
                    <th className="px-3 py-2 font-semibold">의미</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3 py-2 font-semibold text-rose-700">우선 검토 (HIGH)</td>
                    <td className="px-3 py-2">정의된 기준에 해당하는 강한 표현 또는 개인정보 노출 후보가 있음</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold text-amber-700">검토 권장 (MEDIUM)</td>
                    <td className="px-3 py-2">문제가 될 수 있는 표현이 있으나 대화 문맥의 직접 확인이 필요함</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold text-slate-700">낮은 우선순위 (LOW)</td>
                    <td className="px-3 py-2">현재 기준에서 강한 검토 신호가 적음 (안전 보장 아님)</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold text-violet-700">판단 보류 / 실패 / 미분석</td>
                    <td className="px-3 py-2">단일 텍스트로 판단 불가, 호출 실패, 또는 미요청 상태 (낮은 우선순위로 대체하지 않음)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 검토 영역 분리 */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Eye className="h-4 w-4 text-teal-600" />
              <h3>검토 기준 분리 원칙</h3>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-600">
              <li className="rounded-lg bg-slate-50 p-3">
                <strong className="text-slate-900">유해 표현 검토:</strong> 직접적인 위협, 표적 괴롭힘·조롱, 혐오·비하를 문맥(인용·비판·농담 여부)과 함께 살핍니다. 정치적 주제나 일반 의견을 언급했다는 이유만으로 유해 표현으로 분류하지 않습니다.
              </li>
              <li className="rounded-lg bg-slate-50 p-3">
                <strong className="text-slate-900">개인정보 노출 후보:</strong> 전화번호·이메일·학번 추정 패턴 등을 브라우저 로컬 규칙으로 먼저 찾습니다. 정규식만으로 실명·학번을 100% 식별한다고 보장하지 않으며 최종 확인은 사용자가 수행합니다.
              </li>
              <li className="rounded-lg bg-slate-50 p-3">
                <strong className="text-slate-900">개인 취향 필터 & 시간 탐색:</strong> 감성글·주접·오래된 표현은 사용자가 직접 켤 때만 표시하고 유해 표현 통계에 합산하지 않습니다. 새벽 시간대(02~05시) 역시 조회 편의용이며 위험도를 높이지 않습니다.
              </li>
              <li className="rounded-lg bg-slate-50 p-3">
                <strong className="text-slate-900">좋아요 목록:</strong> 기본 상태에서는 위험도 통계에 포함하지 않고 ‘분석 대상 아님’으로 구분합니다. 좋아요 사실만으로 성향이나 의도를 판단하지 않습니다.
              </li>
            </ul>
          </section>

          {/* 개인정보 및 외부 AI 처리 */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Lock className="h-4 w-4 text-teal-600" />
              <h3>개인정보 처리 및 외부 AI 전송 안내</h3>
            </div>
            <blockquote className="rounded-xl border-l-4 border-teal-500 bg-teal-50/70 p-3.5 text-xs leading-relaxed text-teal-950">
              “원본 파일은 서버로 전송하지 않습니다. AI 분석을 선택하면 필요한 댓글 텍스트가 분석 서버와 외부 AI 제공사에 전달됩니다. 개인정보 후보를 가능한 범위에서 가리며, 외부 제공사의 보관 조건은 분석 전 안내합니다.”
            </blockquote>
            <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
              <li>원본 파일, 원본 URL, 계정명, 작성 시각, 로컬 개인정보 원문 근거는 외부 AI 요청 페이로드에서 제외합니다.</li>
              <li>자체 서비스가 DB에 저장하지 않는다는 사실만으로 외부 AI 제공사까지 포함한 완전 무보관(Zero-Data Retention)을 주장하지 않습니다.</li>
              <li>외부 AI 전송을 원하지 않으면 ‘로컬 규칙 검사만 실행’ 모드를 선택해 브라우저 내부에서만 검토할 수 있습니다.</li>
              <li>분석 결과와 정리 체크 상태는 현재 브라우저 세션 메모리에만 유지되며, 새로고침이나 탭 종료 시 초기화됩니다.</li>
            </ul>
          </section>

          {/* 수동 정리 안내 */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Shield className="h-4 w-4 text-teal-600" />
              <h3>원본 이동 및 수동 정리의 의미</h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Re:Clean은 외부 사이트를 자동 조작하거나 댓글을 대신 삭제하지 않습니다. ‘정리 완료’는 사용자가 원본 플랫폼에서 직접 처리했다고 표시한 상태이며, 실제 삭제 여부를 서비스가 검증했다는 뜻은 아닙니다. 비공개 및 일반 완료 표시는 취소할 수 있지만, 원본 삭제로 기록한 완료 표시는 취소할 수 없습니다.
            </p>
          </section>
        </div>

        <div className="border-t border-slate-200 px-6 py-3.5 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
