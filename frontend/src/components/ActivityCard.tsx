import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FlaskConical,
  Heart,
  Info,
  Instagram,
  Loader2,
  MessageSquareText,
  Moon,
  RotateCcw,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Youtube,
} from 'lucide-react';
import type { ActionStatus, ActivityItem, PersonalTasteTag } from '../types/activity';
import { formatLocalDateTime, isLateNightLocal } from '../utils/formatters';
import {
  INSTAGRAM_COMMENTS_ACTIVITY_URL,
  InstagramCommentGuide,
} from './InstagramCommentGuide';

interface ActivityCardProps {
  item: ActivityItem;
  showTasteInfo: boolean;
  onUpdateActionStatus: (id: string, status: ActionStatus) => void;
  onToggleSelectedForCleanup: (id: string) => void;
  onMarkOriginalOpened: (id: string) => void;
  onRecordSourceCleanup: (id: string, action: 'DELETED' | 'PRIVATE') => void;
  onRequestOptionalLikeAnalysis?: (id: string) => Promise<void>;
}

const TASTE_LABEL: Record<PersonalTasteTag, string> = {
  EMOTIONAL: '감성글 표현',
  FANGIRLING: '주접·강한 애정 표현',
  DATED_SLANG: '오래된 유행어',
};

function renderHighlightedContent(content: string, evidence: string[]) {
  const validTerms = evidence.filter((term) => term && term.length >= 2 && content.includes(term));
  if (validTerms.length === 0) return content;

  const escaped = validTerms
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = content.split(regex);

  return parts.map((part, idx) =>
    validTerms.includes(part) ? (
      <mark
        key={idx}
        className="rounded bg-rose-100/90 px-1 py-0.5 font-semibold text-rose-900"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function PriorityAndAnalysisBadge({ item }: { item: ActivityItem }) {
  if (item.type === 'LIKE' && item.analysisStatus === 'NOT_REQUESTED') {
    const canAnalyze = Boolean(item.likeCaption || item.likeTitle || (item.likeHashtags && item.likeHashtags.length > 0) || item.originalUrl);
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
        {canAnalyze ? '미분석 (선택 분석 가능)' : '분석 대상 아님'}
      </span>
    );
  }

  if (item.analysisStatus === 'ANALYZING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-sm font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
        <Loader2 className="h-3 w-3 animate-spin" />
        분석 중
      </span>
    );
  }

  if (item.analysisStatus === 'PENDING' || item.analysisStatus === 'NOT_REQUESTED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
        미분석
      </span>
    );
  }

  if (item.analysisStatus === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-sm font-bold text-orange-800 ring-1 ring-inset ring-orange-200">
        <AlertCircle className="h-3.5 w-3.5" />
        분석 실패
      </span>
    );
  }

  if (item.analysisStatus === 'UNDETERMINED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-sm font-bold text-violet-800 ring-1 ring-inset ring-violet-200">
        <AlertTriangle className="h-3.5 w-3.5" />
        판단 보류
      </span>
    );
  }

  if (item.analysisStatus === 'UNAVAILABLE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-bold text-slate-700 ring-1 ring-inset ring-slate-300">
        <Ban className="h-3.5 w-3.5" />
        분석 불가 (콘텐츠 접근 제한)
      </span>
    );
  }

  if (item.type === 'LIKE' && item.reviewPriority === null) {
    return <span className="badge">{item.categories.join(' · ') || '해당 콘텐츠 유형 없음'}</span>;
  }

  // SUCCEEDED
  if (item.reviewPriority === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-sm font-bold text-rose-700 ring-1 ring-inset ring-rose-200">
        <ShieldAlert className="h-3.5 w-3.5" />
        우선 검토 (HIGH)
      </span>
    );
  }
  if (item.reviewPriority === 'MEDIUM') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
        <AlertTriangle className="h-3.5 w-3.5" />
        검토 권장 (MEDIUM)
      </span>
    );
  }
  return (
    <span
      title="현재 기준에서 강한 검토 신호가 적다는 뜻이며 안전 보장이 아닙니다."
      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
    >
      낮은 우선순위 (LOW)
    </span>
  );
}

function ActionStatusBadge({ status }: { status: ActionStatus }) {
  if (status === 'USER_MARKED_DONE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-sm font-bold text-teal-800 ring-1 ring-inset ring-teal-300">
        <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
        사용자 정리 완료 표시
      </span>
    );
  }
  if (status === 'NO_ACTION') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-sm font-semibold text-sky-800 ring-1 ring-inset ring-sky-200">
        <ThumbsUp className="h-3 w-3" />
        사용자 판단: 문제없음
      </span>
    );
  }
  if (status === 'LATER') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-sm font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-200">
        <Bookmark className="h-3 w-3" />
        나중에 검토
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-xs font-medium text-slate-500">
      미검토
    </span>
  );
}

export function ActivityCard({
  item,
  showTasteInfo,
  onUpdateActionStatus,
  onToggleSelectedForCleanup,
  onMarkOriginalOpened,
  onRecordSourceCleanup,
  onRequestOptionalLikeAnalysis,
}: ActivityCardProps) {
  const isDeleted = item.sourceCleanupAction === 'DELETED';
  const [copied, setCopied] = useState(false);
  const [analyzingLike, setAnalyzingLike] = useState(false);
  const isLateNight = isLateNightLocal(item.createdAt);

  const handleCopyContent = async () => {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 권한 제한 시 무시
    }
  };

  const handleOptionalLike = async () => {
    if (!onRequestOptionalLikeAnalysis) return;
    setAnalyzingLike(true);
    try {
      await onRequestOptionalLikeAnalysis(item.id);
    } finally {
      setAnalyzingLike(false);
    }
  };

  const openButtonLabel =
    item.linkTargetType === 'COMMENT' ? '원본 댓글 열기' : '게시물·영상 열기';

  const isDone = item.actionStatus === 'USER_MARKED_DONE';
  const isInstagramCommentWithoutUrl =
    item.platform === 'INSTAGRAM' && item.type === 'COMMENT' && !item.originalUrl;

  return (
    <article
      className={`rounded-2xl border bg-white p-5 transition ${
        isDone
          ? 'border-teal-200/90 bg-teal-50/15'
          : item.reviewPriority === 'HIGH' && item.analysisStatus === 'SUCCEEDED'
            ? 'border-rose-200/80 shadow-xs'
            : 'border-slate-200 shadow-2xs hover:border-slate-300'
      }`}
    >
      {/* 상단 메타 행: 플랫폼·유형·시연 구분 | 분석 상태 vs 정리 상태 분리 표시 */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* 정리 대상 체크박스 */}
          <label
            title="정리 대상 목록에 포함 (진행률 분모에 반영)"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <input
              type="checkbox"
              checked={item.selectedForCleanup}
              disabled={isDeleted}
              onChange={() => onToggleSelectedForCleanup(item.id)}
              className="h-3.5 w-3.5 rounded accent-teal-600"
            />
            정리 대상
          </label>

          {/* 플랫폼 */}
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
              item.platform === 'YOUTUBE'
                ? 'bg-rose-50 text-rose-700'
                : 'bg-fuchsia-50 text-fuchsia-700'
            }`}
          >
            {item.platform === 'YOUTUBE' ? (
              <Youtube className="h-3.5 w-3.5" />
            ) : (
              <Instagram className="h-3.5 w-3.5" />
            )}
            {item.platform === 'YOUTUBE' ? 'YouTube' : 'Instagram'}
          </span>

          {/* 유형 */}
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {item.type === 'COMMENT' ? (
              <MessageSquareText className="h-3 w-3 text-slate-500" />
            ) : (
              <Heart className="h-3 w-3 text-rose-500" />
            )}
            {item.type === 'COMMENT' ? '댓글' : '좋아요'}
          </span>

          {/* 작성 시각 (사용자 로컬 시간대) */}
          <span className="inline-flex items-center gap-1 text-sm text-slate-500 tabular-nums">
            <Clock className="h-3 w-3 text-slate-400" />
            {formatLocalDateTime(item.createdAt)}
          </span>

          {isLateNight && (
            <span
              title="조회 편의용 시간대 표시이며 위험도를 높이지 않습니다."
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600"
            >
              <Moon className="h-3 w-3 text-indigo-500" />
              새벽 작성
            </span>
          )}

          {/* 시연 데이터 vs 실제 테스트 항목 명확 구분 (기획서 12장) */}
          {item.dataOrigin === 'DEMO_SYNTHETIC' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">
              <FlaskConical className="h-3 w-3" />
              합성 시연 항목
            </span>
          )}
          {item.dataOrigin === 'DEMO_LIVE_TEST' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
              실제 원본 이동 테스트 항목
            </span>
          )}
        </div>

        {/* 분석 상태(최초 AI/규칙 결과 유지)와 사용자 정리 상태를 나란히 분리 표시 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityAndAnalysisBadge item={item} />
          <ActionStatusBadge status={item.actionStatus} />
        </div>
      </div>

      {/* 본문 내용 */}
      <div className="mt-3.5 rounded-xl border border-slate-100 bg-slate-50/75 p-3.5">
        {item.targetAuthor && (
          <p className="mb-1 text-xs font-medium text-slate-500">
            대상 채널·계정: <span className="text-slate-700">{item.targetAuthor}</span>
          </p>
        )}
        <p
          className={`text-sm leading-relaxed text-slate-900 whitespace-pre-wrap break-words ${
            isDone ? 'text-slate-500 line-through decoration-slate-300' : ''
          }`}
        >
          {renderHighlightedContent(item.content, item.evidence)}
        </p>

        {/* 좋아요 내보내기 파일에 포함된 해시태그 표시 */}
        {item.type === 'LIKE' && item.likeHashtags && item.likeHashtags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-slate-500">
            {item.likeHashtags.slice(0, 12).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-white px-2 py-0.5 font-medium text-slate-600 ring-1 ring-slate-200/80"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* 로컬 개인정보 노출 후보 표시 (외부 전송 시 가려진 내역) */}
        {item.localRule.piiCandidates.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2 text-xs">
            <span className="font-semibold text-amber-800">로컬 개인정보 후보:</span>
            {item.localRule.piiCandidates.map((p, idx) => (
              <span
                key={idx}
                className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900"
              >
                {p.label} ({p.rawMatch} → AI 전송 시 {p.maskedToken})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 분석 근거 · 분류 · 분석 범위 (기획서 3-5, 4-2, 4-4: 사용자 상태 변경 시에도 최초 AI 결과 유지) */}
      <details className="mt-3 space-y-2 text-sm"><summary className="cursor-pointer font-semibold text-teal-800">검토 이유와 자세한 근거 보기</summary>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.categories.map((cat) => (
            <span
              key={cat}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
            >
              #{cat}
            </span>
          ))}
          <span className="text-xs text-slate-500">
            · 분석 범위: <strong className="font-medium text-slate-700">{item.analysisScope}</strong>
          </span>
          <span className="text-xs text-slate-400">({item.policyVersion})</span>
        </div>

        {item.type === 'LIKE' && item.likeAnalysisMeta && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
              <span>
                원본 링크 공개 메타데이터:{' '}
                {item.likeAnalysisMeta.linkAccessible ? '확보됨' : '접근 제한·미확보'}
              </span>
              {item.likeAnalysisMeta.thumbnailAnalyzed && (
                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[11px] font-bold text-teal-800">
                  공개 썸네일 이미지 분석 포함
                </span>
              )}
            </div>
            {item.likeAnalysisMeta.visibleThumbnailDetails && <p><strong>썸네일 관찰</strong> {item.likeAnalysisMeta.visibleThumbnailDetails}</p>}
            {item.likeAnalysisMeta.inferredContext && <p><strong>추정 맥락</strong> {item.likeAnalysisMeta.inferredContext}</p>}
            {item.likeAnalysisMeta.fetchedTitle && (
              <p className="text-slate-600">
                <strong>확보된 제목:</strong> {item.likeAnalysisMeta.fetchedTitle}
              </p>
            )}
            {item.likeAnalysisMeta.fetchedDescription && (
              <p className="text-slate-600">
                <strong>확보된 설명:</strong> {item.likeAnalysisMeta.fetchedDescription}
              </p>
            )}
          </div>
        )}

        {item.reason && (
          <p className="leading-relaxed text-slate-700">
            <span className="font-semibold text-slate-900">표시 이유: </span>
            {item.reason}
          </p>
        )}

        {item.statusDetail && (
          <p className="rounded-lg bg-violet-50/70 px-3 py-2 text-violet-900">
            <strong className="font-semibold">상태 참고:</strong> {item.statusDetail}
          </p>
        )}

        {/* 로컬 규칙 vs AI 결과 불일치 투명 공개 (기획서 4-2 #5) */}
        {item.ruleAiDiscrepancy && (
          <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 text-sky-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div>
              <span className="font-bold">로컬 규칙과 분석 결과 비교: </span>
              {item.ruleAiDiscrepancy}
            </div>
          </div>
        )}

        {/* 개인 취향 필터 정보 (사용자가 켰을 때만 별도 표시, 유해 표현 통계와 완전 분리) */}
        {showTasteInfo && item.tasteTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-purple-200 bg-purple-50/60 px-3 py-2 text-purple-950">
            <span className="inline-flex items-center gap-1 font-bold text-purple-800">
              <Sparkles className="h-3.5 w-3.5" />
              개인 취향 필터 (유해 통계 미포함):
            </span>
            {item.tasteTags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-purple-800 ring-1 ring-purple-200"
              >
                {TASTE_LABEL[tag]}
              </span>
            ))}
            {item.tasteReason && <span className="text-purple-900/80">{item.tasteReason}</span>}
          </div>
        )}
      </details>

      {/* Instagram 댓글 직접 링크 미제공 안내 및 삭제 가이드라인 */}
      {isInstagramCommentWithoutUrl && (
        <InstagramCommentGuide createdAt={item.createdAt} targetAuthor={item.targetAuthor} />
      )}

      {/* 원본 확인 / 접근 불가 안내 */}
      {(item.lastOpenedOriginalAt || item.sourceUnavailableNote) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {item.lastOpenedOriginalAt && !isDone && (
            <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-1 font-medium text-teal-800">
              <ExternalLink className="h-3 w-3" />
              {isInstagramCommentWithoutUrl
                ? 'Instagram 내 활동(댓글) 페이지를 열었습니다. 직접 삭제했다면 아래 ‘정리 완료로 표시’를 눌러주세요.'
                : '원본 페이지를 열었습니다. 플랫폼에서 직접 삭제·취소했다면 아래 ‘정리 완료로 표시’를 눌러주세요.'}
            </span>
          )}
          {item.sourceUnavailableNote && (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 font-semibold text-slate-700">
              <Ban className="h-3 w-3 text-slate-500" />
              {isDeleted ? '원본 삭제 완료 · 취소 불가' : item.sourceCleanupAction === 'PRIVATE' ? '비공개 완료' : '원본 삭제·비공개·접근 제한으로 기록됨'}
            </span>
          )}
        </div>
      )}

      {/* 하단 액션 바: 원본 이동 & 수동 정리 상태 제어 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3.5">
        {/* 좌측: 원본 이동 (새 탭) 또는 대체 이동 안내 */}
        <div className="flex flex-wrap items-center gap-2">
          {item.originalUrl ? (
            <a
              href={item.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onMarkOriginalOpened(item.id)}
              title={
                item.linkTargetType === 'COMMENT'
                  ? '새 탭에서 원본 댓글 링크를 엽니다. 플랫폼 상태에 따라 정확한 표시 위치가 보장되지 않을 수 있습니다.'
                  : '새 탭에서 원본 게시물·영상을 엽니다.'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <span>{openButtonLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : isInstagramCommentWithoutUrl ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={INSTAGRAM_COMMENTS_ACTIVITY_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onMarkOriginalOpened(item.id)}
                title="Instagram 내 활동 → 상호작용 → 댓글 페이지를 새 탭에서 엽니다."
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                <span>Instagram 내 활동(댓글) 열기</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={handleCopyContent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '댓글 복사됨' : '댓글 복사'}
              </button>
              {item.targetAuthor && (
                <a
                  href={`https://www.instagram.com/${item.targetAuthor.replace(/^@/, '')}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onMarkOriginalOpened(item.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  작성자 프로필 열기
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyContent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '댓글 복사됨' : '댓글 복사 (앱 내 활동 검색용)'}
              </button>
              <a
                href={
                  item.platform === 'YOUTUBE'
                    ? 'https://www.youtube.com/feed/history/comment_history'
                    : item.targetAuthor
                      ? `https://www.instagram.com/${item.targetAuthor.replace(/^@/, '')}/`
                      : INSTAGRAM_COMMENTS_ACTIVITY_URL
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onMarkOriginalOpened(item.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.platform === 'YOUTUBE' ? 'YouTube 댓글 기록 열기' : item.targetAuthor ? '작성자 프로필 열기' : 'Instagram 내 활동 열기'}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {/* 좋아요 선택적 콘텐츠 분석 버튼 (기획서 5-2) */}
          {item.type === 'LIKE' &&
            onRequestOptionalLikeAnalysis &&
            (item.analysisStatus === 'NOT_REQUESTED' ||
              item.analysisStatus === 'FAILED' ||
              ((item.analysisStatus === 'SUCCEEDED' || item.analysisStatus === 'UNDETERMINED') &&
                !item.likeAnalysisMeta?.thumbnailAnalyzed &&
                Boolean(item.originalUrl))) && (
              <button
                type="button"
                disabled={analyzingLike}
                onClick={handleOptionalLike}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60"
              >
                {analyzingLike ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <SearchCheck className="h-3.5 w-3.5" />
                )}
                {item.analysisStatus === 'FAILED'
                  ? 'AI 분석 다시 시도'
                  : item.analysisStatus === 'NOT_REQUESTED'
                    ? '링크·썸네일 AI 분석'
                    : '링크·썸네일 정밀 분석'}
              </button>
            )}

          <button type="button" disabled={isDeleted}
            onClick={() => onRecordSourceCleanup(item.id, 'DELETED')}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-50">
            {isDeleted ? '원본 삭제 완료' : '원본 삭제'}
          </button>
          <button type="button" disabled={isDeleted || item.sourceCleanupAction === 'PRIVATE'}
            onClick={() => onRecordSourceCleanup(item.id, 'PRIVATE')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">
            {item.sourceCleanupAction === 'PRIVATE' ? '비공개 완료' : '비공개'}
          </button>
        </div>

        {/* 우측: 수동 정리 상태 버튼 (정리 완료/취소, 문제없음, 나중에 검토) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isDeleted}
            onClick={() =>
              onUpdateActionStatus(
                item.id,
                item.actionStatus === 'NO_ACTION' ? 'UNREVIEWED' : 'NO_ACTION'
              )
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition ${
              item.actionStatus === 'NO_ACTION'
                ? 'border-sky-300 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            문제없음
          </button>

          <button
            type="button"
            disabled={isDeleted}
            onClick={() =>
              onUpdateActionStatus(
                item.id,
                item.actionStatus === 'LATER' ? 'UNREVIEWED' : 'LATER'
              )
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition ${
              item.actionStatus === 'LATER'
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            나중에 검토
          </button>

          {isDeleted ? (
            <span className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900">원본 삭제 완료 · 취소 불가</span>
          ) : isDone ? (
            <button
              type="button"
              onClick={() => onUpdateActionStatus(item.id, 'UNREVIEWED')}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              완료 취소
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onUpdateActionStatus(item.id, 'USER_MARKED_DONE')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-teal-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              정리 완료로 표시
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
