import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ListChecks,
  RotateCcw,
  ThumbsUp,
} from 'lucide-react';
import type { ActionStatus, ActivityItem } from '../types/activity';
import { formatLocalDateTime } from '../utils/formatters';
import {
  INSTAGRAM_COMMENTS_ACTIVITY_URL,
  InstagramCommentGuide,
} from './InstagramCommentGuide';

interface FocusCleanupModeProps {
  queueItems: ActivityItem[];
  onUpdateActionStatus: (id: string, status: ActionStatus) => void;
  onMarkOriginalOpened: (id: string) => void;
  onRecordSourceCleanup: (id: string, action: 'DELETED' | 'PRIVATE') => void;
  onExitFocusMode: () => void;
}

/**
 * 연속 정리 체크리스트 모드 (기획서 수정본 6장)
 * - 플랫폼 페이지를 iframe에 삽입하거나 외부 사이트를 자동 조작하지 않습니다.
 * - 자체 체크리스트에서 [원본 열기 ↗ -> 수동 삭제·취소 -> 완료/상태 표시 -> 다음 항목 자동 이동]을 지원합니다.
 */
export function FocusCleanupMode({
  queueItems,
  onUpdateActionStatus,
  onMarkOriginalOpened,
  onRecordSourceCleanup,
  onExitFocusMode,
}: FocusCleanupModeProps) {
  const [activeId, setActiveId] = useState<string | null>(() => {
    const firstPending = queueItems.find((i) => i.actionStatus === 'UNREVIEWED');
    return firstPending?.id ?? queueItems[0]?.id ?? null;
  });
  const [copied, setCopied] = useState(false);

  const handleCopyContent = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 권한 제한 시 무시
    }
  };

  useEffect(() => {
    if (queueItems.length === 0) {
      setActiveId(null);
      return;
    }
    if (!activeId || !queueItems.some((i) => i.id === activeId)) {
      const next = queueItems.find((i) => i.actionStatus === 'UNREVIEWED') ?? queueItems[0];
      setActiveId(next.id);
    }
  }, [queueItems, activeId]);

  const activeIdx = queueItems.findIndex((i) => i.id === activeId);
  const currentItem = activeIdx >= 0 ? queueItems[activeIdx] : null;
  const isDeleted = currentItem?.sourceCleanupAction === 'DELETED';
  const doneCount = queueItems.filter((i) => i.actionStatus === 'USER_MARKED_DONE').length;

  const moveToNextUnreviewed = (currentId: string) => {
    const idx = queueItems.findIndex((i) => i.id === currentId);
    for (let offset = 1; offset <= queueItems.length; offset++) {
      const candidate = queueItems[(idx + offset) % queueItems.length];
      if (candidate.id !== currentId && candidate.actionStatus === 'UNREVIEWED') {
        setActiveId(candidate.id);
        return;
      }
    }
    // 모두 처리되었으면 단순히 다음 항목으로 포커스
    if (queueItems.length > 1) {
      setActiveId(queueItems[(idx + 1) % queueItems.length].id);
    }
  };

  const handleActionAndAdvance = (status: ActionStatus) => {
    if (!currentItem) return;
    onUpdateActionStatus(currentItem.id, status);
    if (status !== 'UNREVIEWED') {
      moveToNextUnreviewed(currentItem.id);
    }
  };

  if (queueItems.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <ListChecks className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 text-base font-bold text-slate-900">
          연속 정리 대상 항목이 없습니다
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          목록에서 ‘정리 대상’ 체크박스로 정리할 항목을 1개 이상 선택하면 연속 정리 모드를 사용할 수 있습니다.
        </p>
        <button
          type="button"
          onClick={onExitFocusMode}
          className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          전체 목록으로 돌아가기
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/70 px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-bold text-teal-950">연속 정리 체크리스트 모드</h2>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-teal-800 tabular-nums ring-1 ring-teal-200">
              정리 완료 표시 {doneCount} / {queueItems.length}건
            </span>
          </div>
          <p className="mt-0.5 text-xs text-teal-900/80">
            새 탭에서 원본을 직접 삭제·취소한 뒤 돌아와 상태를 선택하면 다음 미검토 항목으로 자동 이동합니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onExitFocusMode}
          className="rounded-lg border border-teal-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-50"
        >
          전체 카드 목록으로 돌아가기
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* 좌측 체크리스트 큐 */}
        <aside className="max-h-[560px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 lg:col-span-4">
          <p className="mb-2 px-2 text-xs font-bold text-slate-600">
            정리 대상 목록 ({queueItems.length}건)
          </p>
          <ul className="space-y-1.5">
            {queueItems.map((item, idx) => {
              const isSelected = item.id === currentItem?.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20'
                        : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-500 tabular-nums">
                        #{idx + 1} · {item.platform === 'YOUTUBE' ? 'YouTube' : 'Instagram'}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.actionStatus === 'USER_MARKED_DONE'
                            ? 'bg-teal-100 text-teal-800'
                            : item.actionStatus === 'NO_ACTION'
                              ? 'bg-sky-100 text-sky-800'
                              : item.actionStatus === 'LATER'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.actionStatus === 'USER_MARKED_DONE'
                          ? '완료 표시'
                          : item.actionStatus === 'NO_ACTION'
                            ? '문제없음'
                            : item.actionStatus === 'LATER'
                              ? '나중에'
                              : '미검토'}
                      </span>
                    </div>
                    <p
                      className={`mt-1 line-clamp-2 text-xs ${
                        item.actionStatus === 'USER_MARKED_DONE'
                          ? 'text-slate-400 line-through'
                          : 'font-medium text-slate-800'
                      }`}
                    >
                      {item.content}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* 우측 집중 작업 영역 */}
        {currentItem && (
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-bold text-slate-500 tabular-nums">
                  항목 {activeIdx + 1} / {queueItems.length} · {formatLocalDateTime(currentItem.createdAt)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeIdx <= 0}
                    onClick={() => activeIdx > 0 && setActiveId(queueItems[activeIdx - 1].id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    이전
                  </button>
                  <button
                    type="button"
                    disabled={activeIdx >= queueItems.length - 1}
                    onClick={() =>
                      activeIdx < queueItems.length - 1 &&
                      setActiveId(queueItems[activeIdx + 1].id)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    다음
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                <p className="mb-1.5 text-xs font-semibold text-slate-500">
                  {currentItem.platform === 'YOUTUBE' ? 'YouTube' : 'Instagram'}{' '}
                  {currentItem.type === 'COMMENT' ? '댓글' : '좋아요'}
                  {currentItem.targetAuthor ? ` · ${currentItem.targetAuthor}` : ''}
                </p>
                <p className="text-base leading-relaxed font-medium text-slate-900">
                  {currentItem.content}
                </p>
              </div>

              {currentItem.reason && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700">
                  <p>
                    <strong className="text-slate-900">표시 이유:</strong> {currentItem.reason}
                  </p>
                  <p className="mt-1 text-slate-500">
                    분석 범위: {currentItem.analysisScope} ({currentItem.policyVersion})
                  </p>
                </div>
              )}

              {/* Step 1: 원본 열기 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">
                  Step 1. 원본 댓글 열기
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  새 탭에서 원본 댓글을 확인하고 직접 처리해 주세요. 원본을 여는 것만으로 완료 처리되지는 않습니다.
                </p>
                {currentItem.platform === 'INSTAGRAM' &&
                  currentItem.type === 'COMMENT' &&
                  !currentItem.originalUrl && (
                    <InstagramCommentGuide
                      createdAt={currentItem.createdAt}
                      targetAuthor={currentItem.targetAuthor}
                    />
                  )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {currentItem.originalUrl ? (
                    <a
                      href={currentItem.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkOriginalOpened(currentItem.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      {currentItem.type === 'COMMENT'
                        ? '원본 댓글 열기'
                        : '게시물·영상 열기'}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : currentItem.platform === 'YOUTUBE' ? (
                    <a
                      href="https://www.youtube.com/feed/history/comment_history"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkOriginalOpened(currentItem.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      YouTube 댓글 기록 열기
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <>
                      <a
                        href={INSTAGRAM_COMMENTS_ACTIVITY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkOriginalOpened(currentItem.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        Instagram 내 활동(댓글) 열기
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyContent(currentItem.content)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-teal-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copied ? '댓글 복사됨' : '댓글 복사'}
                      </button>
                      {currentItem.targetAuthor && (
                        <a
                          href={`https://www.instagram.com/${currentItem.targetAuthor.replace(/^@/, '')}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onMarkOriginalOpened(currentItem.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          작성자 프로필 열기
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </>
                  )}

                </div>
              </div>

              {/* Step 2: 원본 처리 완료 */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">Step 2. 원본 처리 완료</p>
                <p className="mt-1 text-[11px] text-slate-500">원본 플랫폼에서 처리한 결과를 선택해 주세요. 원본 삭제 완료는 취소할 수 없으며, 비공개 완료는 취소할 수 있습니다.</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" disabled={isDeleted}
                    onClick={() => { onRecordSourceCleanup(currentItem.id, 'DELETED'); moveToNextUnreviewed(currentItem.id); }}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 disabled:opacity-50">
                    원본 삭제 완료
                  </button>
                  <button type="button" disabled={isDeleted || currentItem.sourceCleanupAction === 'PRIVATE'}
                    onClick={() => { onRecordSourceCleanup(currentItem.id, 'PRIVATE'); moveToNextUnreviewed(currentItem.id); }}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">
                    {currentItem.sourceCleanupAction === 'PRIVATE' ? '비공개 완료' : '비공개'}
                  </button>
                </div>
              </div>
            </div>

            {/* Step 3: 정리 상태 기록 */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2.5 text-xs font-bold text-slate-800">
                Step 3. 정리 상태 기록 (선택 시 다음 미검토 항목으로 이동)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {isDeleted ? (
                  <span className="rounded-xl bg-teal-50 px-4 py-2.5 text-sm font-bold text-teal-900">원본 삭제 완료 · 취소 불가</span>
                ) : currentItem.actionStatus === 'USER_MARKED_DONE' ? (
                  <button
                    type="button"
                    onClick={() => onUpdateActionStatus(currentItem.id, 'UNREVIEWED')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                    완료 표시 취소
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleActionAndAdvance('USER_MARKED_DONE')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    정리 완료로 표시 → 다음
                  </button>
                )}

                <button
                  type="button"
                  disabled={isDeleted}
                  onClick={() => handleActionAndAdvance('NO_ACTION')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  문제없음
                </button>

                <button
                  type="button"
                  disabled={isDeleted}
                  onClick={() => handleActionAndAdvance('LATER')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  나중에 검토
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
