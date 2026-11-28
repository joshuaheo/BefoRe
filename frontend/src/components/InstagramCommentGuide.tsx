import { Info } from 'lucide-react';
import { formatLocalDateOnly } from '../utils/formatters';

export const INSTAGRAM_COMMENTS_ACTIVITY_URL =
  'https://www.instagram.com/your_activity/interactions/comments';

interface InstagramCommentGuideProps {
  createdAt: string;
  targetAuthor?: string;
}

/**
 * Instagram 공식 데이터 내보내기(JSON)에는 댓글의 개별 게시물 URL이 포함되지 않습니다.
 * 사용자가 Instagram 내 활동(댓글) 페이지로 이동해 날짜·작성자 기준으로 찾아 삭제할 수 있도록 안내합니다.
 */
export function InstagramCommentGuide({
  createdAt,
  targetAuthor,
}: InstagramCommentGuideProps) {
  const dateLabel = formatLocalDateOnly(createdAt);
  const cleanAuthor = targetAuthor ? targetAuthor.replace(/^@/, '') : null;

  return (
    <div className="mt-3 rounded-xl border border-fuchsia-200/80 bg-fuchsia-50/50 p-3 text-xs text-slate-700">
      <div className="flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-fuchsia-700" />
        <div className="space-y-1.5">
          <p className="font-semibold text-fuchsia-950">
            Instagram 댓글은 내보내기 파일에 게시물 직접 링크가 없어{' '}
            <span className="underline decoration-fuchsia-300 underline-offset-2">
              Instagram 내 활동(댓글)
            </span>{' '}
            페이지로 이동합니다.
          </p>
          <ol className="list-decimal space-y-1 pl-4 leading-relaxed text-slate-700">
            <li>
              아래 <strong>Instagram 내 활동(댓글) 열기</strong> 버튼으로{' '}
              <code className="rounded bg-white/80 px-1 py-0.5 text-[11px] text-fuchsia-900 ring-1 ring-fuchsia-200/80">
                내 활동 → 상호작용 → 댓글
              </code>{' '}
              페이지에 접속합니다. (로그인 필요)
            </li>
            <li>
              상단 <strong>정렬 및 필터</strong>에서 작성일(
              <strong className="text-slate-900 tabular-nums">{dateLabel}</strong> 전후)로 날짜
              범위를 지정하거나 <strong>오래된 순 / 최신 순</strong>으로 정렬합니다.
            </li>
            <li>
              {cleanAuthor ? (
                <>
                  게시글 작성자(<strong className="text-slate-900">@{cleanAuthor}</strong>)와 댓글
                  내용을 대조해 해당 댓글을 찾은 뒤 삭제합니다.
                </>
              ) : (
                <>작성 시각과 댓글 내용을 대조해 해당 댓글을 찾은 뒤 삭제합니다.</>
              )}{' '}
              <span className="text-slate-500">
                (모바일 앱에서는 ‘선택’으로 여러 댓글을 한꺼번에 삭제할 수 있습니다.)
              </span>
            </li>
            <li>
              삭제를 마쳤다면 이 화면으로 돌아와 <strong>정리 완료로 표시</strong>를 눌러 주세요.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
