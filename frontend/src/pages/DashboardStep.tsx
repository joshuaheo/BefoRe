import { isEmbarrassingCandidate } from '../utils/activityFilters';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Filter,
  Heart,
  Info,
  ListChecks,
  MessageSquareText,
  Moon,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  ActionStatus,
  ActivityItem,
  AnalysisMode,
  AnalysisStatus,
  BatchProgress,
  PersonalTasteTag,
  Platform,
  ReviewPriority,
  SessionMetrics,
} from '../types/activity';
import { getLocalYear, getUserTimeZoneLabel, isLateNightLocal } from '../utils/formatters';
import { AnalysisProgressBanner } from '../components/AnalysisProgressBanner';
import { ActivityCard } from '../components/ActivityCard';
import { FocusCleanupMode } from '../components/FocusCleanupMode';
import type { LocalAiConfig } from '../services/localOllamaClient';

interface DashboardStepProps {
  items: ActivityItem[];
  initialTab?: 'COMMENTS' | 'LIKES';
  analysisMode: AnalysisMode;
  localConfig?: LocalAiConfig;
  batches: BatchProgress[];
  isAnalyzing: boolean;
  wasCancelled: boolean;
  totalTargetComments: number;
  completedTargetComments: number;
  metrics: SessionMetrics;
  onCancelAnalysis: () => void;
  onRetryFailedBatches: () => void;
  onUpdateActionStatus: (id: string, status: ActionStatus) => void;
  onToggleSelectedForCleanup: (id: string) => void;
  onMarkOriginalOpened: (id: string) => void;
  onRecordSourceCleanup: (id: string, action: 'DELETED' | 'PRIVATE') => void;
  onRequestOptionalLikeAnalysis: (id: string) => Promise<void>;
  onBatchLikeAnalysis?: (ids: string[], mode?: 'FAST_BATCH' | 'DEEP_LINK') => Promise<void>;
  onCancelLikeBatch?: () => void;
  likeBatchProgress?: {
    running: boolean;
    completed: number;
    total: number;
    mode: 'FAST_BATCH' | 'DEEP_LINK';
  };
  onGoToScope: () => void;
}

type MainTab = 'COMMENTS' | 'EMBARRASSING' | 'LIKES' | 'DONE';
type PriorityFilter = 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NULL_STATUS';

export function DashboardStep({
  items,
  initialTab,
  analysisMode,
  localConfig,
  batches,
  isAnalyzing,
  wasCancelled,
  totalTargetComments,
  completedTargetComments,
  metrics,
  onCancelAnalysis,
  onRetryFailedBatches,
  onUpdateActionStatus,
  onToggleSelectedForCleanup,
  onMarkOriginalOpened,
  onRecordSourceCleanup,
  onRequestOptionalLikeAnalysis,
  onBatchLikeAnalysis,
  onCancelLikeBatch,
  likeBatchProgress,
  onGoToScope,
}: DashboardStepProps) {
  const [mainTab, setMainTab] = useState<MainTab>(() => {
    if (initialTab) return initialTab;
    const hasComments = items.some((i) => i.type === 'COMMENT');
    const hasLikes = items.some((i) => i.type === 'LIKE');
    return !hasComments && hasLikes ? 'LIKES' : 'COMMENTS';
  });
  const [focusMode, setFocusMode] = useState(false);

  // 검색 & 필터 상태 (댓글·좋아요 우선순위 필터를 완전히 분리해 동시 업로드 시 간섭 방지)
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [platformFilter, setPlatformFilter] = useState<'ALL' | Platform>('ALL');
  const [commentPriorityFilter, setCommentPriorityFilter] = useState<PriorityFilter>('ALL');
  const [likePriorityFilter, setLikePriorityFilter] = useState<PriorityFilter>('ALL');
  const [analysisStatusFilter, setAnalysisStatusFilter] = useState<'ALL' | AnalysisStatus>('ALL');
  const [actionStatusFilter, setActionStatusFilter] = useState<'ALL' | ActionStatus>('ALL');

  // 시간·시기 탐색 필터 (조회 편의 전용 — 위험도 상승 없음)
  const [beforeYear, setBeforeYear] = useState<number | 'ALL'>('ALL');
  const [lateNightOnly, setLateNightOnly] = useState(false);

  // 개인 취향 필터 (기본 OFF! 유해 표현 통계와 완전 분리)
  const [tasteFilterEnabled, setTasteFilterEnabled] = useState(false);
  const [selectedTasteTag, setSelectedTasteTag] = useState<'ALL_TASTE' | PersonalTasteTag>('ALL_TASTE');

  const userTimeZone = useMemo(() => getUserTimeZoneLabel(), []);
  useEffect(() => { setPage(1); }, [searchQuery, mainTab, platformFilter, commentPriorityFilter, likePriorityFilter, analysisStatusFilter, actionStatusFilter, beforeYear, lateNightOnly, tasteFilterEnabled, selectedTasteTag]);

  // === 엄격히 분리된 통계 집계 (기획서 4-3, 4-4, 7-3, 11-3) ===
  const stats = useMemo(() => {
    const comments = items.filter((i) => i.type === 'COMMENT');
    const likes = items.filter((i) => i.type === 'LIKE');

    // 댓글 분석 상태별 분리 집계 (실패·보류·미분석을 절대 LOW나 성공에 합산하지 않음)
    const succeeded = comments.filter((c) => c.analysisStatus === 'SUCCEEDED');
    const undetermined = comments.filter((c) => c.analysisStatus === 'UNDETERMINED');
    const failed = comments.filter((c) => c.analysisStatus === 'FAILED');
    const notAnalyzed = comments.filter(
      (c) =>
        c.analysisStatus === 'PENDING' ||
        c.analysisStatus === 'ANALYZING' ||
        c.analysisStatus === 'NOT_REQUESTED'
    );

    const high = succeeded.filter((c) => c.reviewPriority === 'HIGH');
    const medium = succeeded.filter((c) => c.reviewPriority === 'MEDIUM');
    const low = succeeded.filter((c) => c.reviewPriority === 'LOW');

    // 좋아요 선택 분석 집계 (댓글 유해 통계와 완전히 분리)
    const likeSucceeded = likes.filter((l) => l.analysisStatus === 'SUCCEEDED');
    const likeUndetermined = likes.filter((l) => l.analysisStatus === 'UNDETERMINED');
    const likeUnavailable = likes.filter((l) => l.analysisStatus === 'UNAVAILABLE');
    const likeFailed = likes.filter((l) => l.analysisStatus === 'FAILED');
    const likeNotAnalyzed = likes.filter(
      (l) =>
        l.analysisStatus === 'PENDING' ||
        l.analysisStatus === 'ANALYZING' ||
        l.analysisStatus === 'NOT_REQUESTED'
    );
    const likeHigh = likeSucceeded.filter((l) => l.reviewPriority === 'HIGH');
    const likeMedium = likeSucceeded.filter((l) => l.reviewPriority === 'MEDIUM');
    const likeLow = likeSucceeded.filter((l) => l.reviewPriority === 'LOW');

    // 개인 취향 후보 (유해 통계 미포함, 별도 참조용)
    const tasteTagged = comments.filter((c) => c.tasteTags.length > 0);

    // 정리 진행률: 정리 완료로 표시한 수 / 정리 대상으로 선택한 수 (분모 명시)
    const cleanupTargets = items.filter((i) => i.selectedForCleanup);
    const cleanupDoneInTargets = cleanupTargets.filter(
      (i) => i.actionStatus === 'USER_MARKED_DONE'
    );
    const allMarkedDone = items.filter((i) => i.actionStatus === 'USER_MARKED_DONE');

    return {
      totalComments: comments.length,
      embarrassingCount: comments.filter(isEmbarrassingCandidate).length,
      totalLikes: likes.length,
      succeededCount: succeeded.length,
      undeterminedCount: undetermined.length,
      failedCount: failed.length,
      notAnalyzedCount: notAnalyzed.length,
      highCount: high.length,
      mediumCount: medium.length,
      lowCount: low.length,
      likeSucceededCount: likeSucceeded.length,
      likeUndeterminedCount: likeUndetermined.length,
      likeUnavailableCount: likeUnavailable.length,
      likeFailedCount: likeFailed.length,
      likeNotAnalyzedCount: likeNotAnalyzed.length,
      likeHighCount: likeHigh.length,
      likeMediumCount: likeMedium.length,
      likeLowCount: likeLow.length,
      tasteTaggedCount: tasteTagged.length,
      cleanupTargetCount: cleanupTargets.length,
      cleanupDoneInTargetsCount: cleanupDoneInTargets.length,
      allMarkedDoneCount: allMarkedDone.length,
    };
  }, [items]);

  const cleanupProgressPercent =
    stats.cleanupTargetCount > 0
      ? Math.round((stats.cleanupDoneInTargetsCount / stats.cleanupTargetCount) * 100)
      : 0;

  // 필터링 + 우선순위 정렬
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const base = items.filter((item) => {
      if (mainTab === 'COMMENTS' && item.type !== 'COMMENT') return false;
      if (mainTab === 'EMBARRASSING' && !isEmbarrassingCandidate(item)) return false;
      if (mainTab === 'LIKES' && item.type !== 'LIKE') return false;
      if (mainTab === 'DONE' && item.actionStatus !== 'USER_MARKED_DONE') return false;

      if (platformFilter !== 'ALL' && item.platform !== platformFilter) return false;

      if (mainTab === 'COMMENTS' || mainTab === 'LIKES') {
        const activePriority = mainTab === 'COMMENTS' ? commentPriorityFilter : likePriorityFilter;
        if (activePriority === 'HIGH' && !(item.analysisStatus === 'SUCCEEDED' && item.reviewPriority === 'HIGH')) {
          return false;
        }
        if (activePriority === 'MEDIUM' && !(item.analysisStatus === 'SUCCEEDED' && item.reviewPriority === 'MEDIUM')) {
          return false;
        }
        if (activePriority === 'LOW' && !(item.analysisStatus === 'SUCCEEDED' && item.reviewPriority === 'LOW')) {
          return false;
        }
        if (activePriority === 'NULL_STATUS' && item.analysisStatus === 'SUCCEEDED') {
          return false;
        }
      }

      if (analysisStatusFilter !== 'ALL' && item.analysisStatus !== analysisStatusFilter) {
        return false;
      }

      if (mainTab !== 'DONE' && actionStatusFilter !== 'ALL' && item.actionStatus !== actionStatusFilter) {
        return false;
      }

      // 시간·시기 탐색 필터 (조회 조건 전용)
      if (beforeYear !== 'ALL') {
        const y = getLocalYear(item.createdAt);
        if (y === null || y >= beforeYear) return false;
      }
      if (lateNightOnly && !isLateNightLocal(item.createdAt)) return false;

      // 개인 취향 필터 (사용자가 명시적으로 켰을 때만 적용)
      if (mainTab === 'COMMENTS' && tasteFilterEnabled) {
        if (item.tasteTags.length === 0) return false;
        if (selectedTasteTag !== 'ALL_TASTE' && !item.tasteTags.includes(selectedTasteTag)) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          item.content,
          item.reason || '',
          item.targetAuthor || '',
          ...item.categories,
          ...item.evidence,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const priorityRank = (item: ActivityItem): number => {
      if (item.actionStatus === 'USER_MARKED_DONE') return 10;
      if (item.analysisStatus === 'SUCCEEDED') {
        const map: Record<Exclude<ReviewPriority, null>, number> = {
          HIGH: 1,
          MEDIUM: 2,
          LOW: 6,
        };
        return item.reviewPriority ? map[item.reviewPriority] : 5;
      }
      if (item.analysisStatus === 'FAILED') return 3;
      if (item.analysisStatus === 'UNDETERMINED') return 4;
      return 7;
    };

    return [...base].sort((a, b) => {
      const diff = priorityRank(a) - priorityRank(b);
      if (diff !== 0) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    items,
    mainTab,
    platformFilter,
    commentPriorityFilter,
    likePriorityFilter,
    analysisStatusFilter,
    actionStatusFilter,
    beforeYear,
    lateNightOnly,
    tasteFilterEnabled,
    selectedTasteTag,
    searchQuery,
  ]);

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / 20));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = filteredItems.slice((currentPage - 1) * 20, currentPage * 20);

  const cleanupQueueItems = useMemo(
    () => items.filter((i) => i.selectedForCleanup),
    [items]
  );

  const resetFilters = () => {
    setSearchQuery('');
    setPlatformFilter('ALL');
    setCommentPriorityFilter('ALL');
    setLikePriorityFilter('ALL');
    setAnalysisStatusFilter('ALL');
    setActionStatusFilter('ALL');
    setBeforeYear('ALL');
    setLateNightOnly(false);
    setTasteFilterEnabled(false);
    setSelectedTasteTag('ALL_TASTE');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* 4단계: 실시간 묶음 분석 진행률 배너 */}
      <AnalysisProgressBanner
        mode={analysisMode}
        localConfig={localConfig}
        batches={batches}
        isAnalyzing={isAnalyzing}
        wasCancelled={wasCancelled}
        totalTargetComments={totalTargetComments}
        completedTargetComments={completedTargetComments}
        metrics={metrics}
        onCancelAnalysis={onCancelAnalysis}
        onRetryFailedBatches={onRetryFailedBatches}
      />

      {/* 상단 통계 & 정리 진행률 요약 (댓글 분석 통계 / 좋아요 분석 현황 / 진행률 명확 분리) */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {/* 댓글 검토 우선순위 & 분석 상태 통계 (항상 표시하여 기존 틀 유지) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  댓글 검토 요약 (총 {stats.totalComments}건)
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  분석 성공 {stats.succeededCount} · 판단 보류 {stats.undeterminedCount} · 분석 실패{' '}
                  {stats.failedCount} · 미분석 {stats.notAnalyzedCount} —{' '}
                  <strong className="font-semibold text-slate-700">
                    좋아요({stats.totalLikes}건) 및 취향 필터는 이 통계에 합산하지 않습니다.
                  </strong>
                </p>
              </div>

              <button
                type="button"
                disabled={isAnalyzing || Boolean(likeBatchProgress?.running)}
                onClick={onGoToScope}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
              >
                분석 범위 다시 설정
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  setMainTab('COMMENTS');
                  setFocusMode(false);
                  setCommentPriorityFilter((p) => (mainTab === 'COMMENTS' && p === 'HIGH' ? 'ALL' : 'HIGH'));
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  commentPriorityFilter === 'HIGH' && mainTab === 'COMMENTS'
                    ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-200'
                    : 'border-rose-200/80 bg-rose-50/40 hover:bg-rose-50'
                }`}
              >
                <div className="flex items-center gap-1 text-sm font-bold text-rose-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  우선 검토
                </div>
                <p className="mt-1 text-2xl font-extrabold text-rose-900 tabular-nums">
                  {stats.highCount}
                </p>
                <p className="text-xs text-rose-700/80">강한 표현·개인정보 후보</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMainTab('COMMENTS');
                  setFocusMode(false);
                  setCommentPriorityFilter((p) => (mainTab === 'COMMENTS' && p === 'MEDIUM' ? 'ALL' : 'MEDIUM'));
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  commentPriorityFilter === 'MEDIUM' && mainTab === 'COMMENTS'
                    ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200'
                    : 'border-amber-200/80 bg-amber-50/40 hover:bg-amber-50'
                }`}
              >
                <div className="flex items-center gap-1 text-sm font-bold text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  검토 권장
                </div>
                <p className="mt-1 text-2xl font-extrabold text-amber-950 tabular-nums">
                  {stats.mediumCount}
                </p>
                <p className="text-xs text-amber-800/80">문맥 직접 확인 필요</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMainTab('COMMENTS');
                  setFocusMode(false);
                  setCommentPriorityFilter((p) => (mainTab === 'COMMENTS' && p === 'LOW' ? 'ALL' : 'LOW'));
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  commentPriorityFilter === 'LOW' && mainTab === 'COMMENTS'
                    ? 'border-slate-400 bg-slate-100 ring-2 ring-slate-200'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                }`}
              >
                <div className="text-sm font-bold text-slate-700">낮은 우선순위</div>
                <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {stats.lowCount}
                </p>
                <p className="text-xs text-slate-500">신호 적음 (안전 보장 아님)</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMainTab('COMMENTS');
                  setFocusMode(false);
                  setCommentPriorityFilter((p) =>
                    mainTab === 'COMMENTS' && p === 'NULL_STATUS' ? 'ALL' : 'NULL_STATUS'
                  );
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  commentPriorityFilter === 'NULL_STATUS' && mainTab === 'COMMENTS'
                    ? 'border-violet-400 bg-violet-50 ring-2 ring-violet-200'
                    : 'border-violet-200/70 bg-violet-50/35 hover:bg-violet-50'
                }`}
              >
                <div className="flex items-center gap-1 text-sm font-bold text-violet-800">
                  <AlertCircle className="h-3.5 w-3.5" />
                  보류·실패·미분석
                </div>
                <p className="mt-1 text-2xl font-extrabold text-violet-950 tabular-nums">
                  {stats.undeterminedCount + stats.failedCount + stats.notAnalyzedCount}
                </p>
                <p className="text-xs text-violet-800/80">
                  보류 {stats.undeterminedCount} · 실패 {stats.failedCount} · 미분석 {stats.notAnalyzedCount}
                </p>
              </button>
            </div>
          </div>

          {/* 좋아요 검토 요약 (댓글 통계와 완전히 분리된 별도 상단 현황 패널) */}
          {stats.totalLikes > 0 && (() => {
            const allUnanalyzedLikeIds = items
              .filter(
                (i) =>
                  i.type === 'LIKE' &&
                  (i.analysisStatus === 'NOT_REQUESTED' || i.analysisStatus === 'FAILED')
              )
              .map((i) => i.id);
            const likeProgressPct =
              likeBatchProgress && likeBatchProgress.total > 0
                ? Math.min(100, Math.round((likeBatchProgress.completed / likeBatchProgress.total) * 100))
                : 0;

            return (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                      <Heart className="h-4 w-4 text-rose-500" />
                      좋아요 검토 요약 (총 {stats.totalLikes}건)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      분석 성공 {stats.likeSucceededCount} · 판단 보류 {stats.likeUndeterminedCount} · 분석 불가{' '}
                      {stats.likeUnavailableCount} · 분석 실패 {stats.likeFailedCount} · 미분석{' '}
                      {stats.likeNotAnalyzedCount} —{' '}
                      <strong className="font-semibold text-slate-700">
                        댓글 유해 통계와 별도 집계
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onBatchLikeAnalysis &&
                      (likeBatchProgress?.running ? (
                        <button
                          type="button"
                          onClick={onCancelLikeBatch}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          좋아요 분석 중단 ({likeBatchProgress.completed}/{likeBatchProgress.total})
                        </button>
                      ) : (
                        allUnanalyzedLikeIds.length > 0 && (
                          <button
                            type="button"
                            disabled={isAnalyzing}
                            title={isAnalyzing ? '댓글 분석이 끝난 뒤 실행할 수 있습니다.' : undefined}
                            onClick={() => {
                              setMainTab('LIKES');
                              setFocusMode(false);
                              void onBatchLikeAnalysis(allUnanalyzedLikeIds, 'FAST_BATCH');
                            }}
                            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-45"
                          >
                            {isAnalyzing
                              ? '댓글 분석 완료 후 실행 가능'
                              : `미분석 전체 고속 AI 분석 (${allUnanalyzedLikeIds.length}건)`}
                          </button>
                        )
                      ))}
                  </div>
                </div>

                {likeBatchProgress?.running && (
                  <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-teal-900 tabular-nums">
                      <span>
                        {likeBatchProgress.mode === 'FAST_BATCH'
                          ? '좋아요 캡션·해시태그 고속 묶음 AI 분석 진행 중 (5건 단위)'
                          : '좋아요 공개 링크·썸네일 정밀 AI 분석 진행 중'}
                      </span>
                      <span>
                        {likeBatchProgress.completed} / {likeBatchProgress.total}건 ({likeProgressPct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-teal-100">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all duration-300"
                        style={{ width: `${likeProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMainTab('LIKES');
                      setFocusMode(false);
                      setLikePriorityFilter((p) => (mainTab === 'LIKES' && p === 'HIGH' ? 'ALL' : 'HIGH'));
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      likePriorityFilter === 'HIGH' && mainTab === 'LIKES'
                        ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-200'
                        : 'border-rose-200/80 bg-rose-50/40 hover:bg-rose-50'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-sm font-bold text-rose-700">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      우선 검토
                    </div>
                    <p className="mt-1 text-2xl font-extrabold text-rose-900 tabular-nums">
                      {stats.likeHighCount}
                    </p>
                    <p className="text-xs text-rose-700/80">논란·강한 뉘앙스 후보</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMainTab('LIKES');
                      setFocusMode(false);
                      setLikePriorityFilter((p) => (mainTab === 'LIKES' && p === 'MEDIUM' ? 'ALL' : 'MEDIUM'));
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      likePriorityFilter === 'MEDIUM' && mainTab === 'LIKES'
                        ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200'
                        : 'border-amber-200/80 bg-amber-50/40 hover:bg-amber-50'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-sm font-bold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      검토 권장
                    </div>
                    <p className="mt-1 text-2xl font-extrabold text-amber-950 tabular-nums">
                      {stats.likeMediumCount}
                    </p>
                    <p className="text-xs text-amber-800/80">직접 확인 권장</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMainTab('LIKES');
                      setFocusMode(false);
                      setLikePriorityFilter((p) => (mainTab === 'LIKES' && p === 'LOW' ? 'ALL' : 'LOW'));
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      likePriorityFilter === 'LOW' && mainTab === 'LIKES'
                        ? 'border-slate-400 bg-slate-100 ring-2 ring-slate-200'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-700">낮은 우선순위</div>
                    <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                      {stats.likeLowCount}
                    </p>
                    <p className="text-xs text-slate-500">신호 적음 (영상 전체 미포함)</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMainTab('LIKES');
                      setFocusMode(false);
                      setLikePriorityFilter((p) =>
                        mainTab === 'LIKES' && p === 'NULL_STATUS' ? 'ALL' : 'NULL_STATUS'
                      );
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      likePriorityFilter === 'NULL_STATUS' && mainTab === 'LIKES'
                        ? 'border-violet-400 bg-violet-50 ring-2 ring-violet-200'
                        : 'border-violet-200/70 bg-violet-50/35 hover:bg-violet-50'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-sm font-bold text-violet-800">
                      <AlertCircle className="h-3.5 w-3.5" />
                      보류·불가·미분석
                    </div>
                    <p className="mt-1 text-2xl font-extrabold text-violet-950 tabular-nums">
                      {stats.likeUndeterminedCount +
                        stats.likeUnavailableCount +
                        stats.likeFailedCount +
                        stats.likeNotAnalyzedCount}
                    </p>
                    <p className="text-xs text-violet-800/80">
                      보류 {stats.likeUndeterminedCount} · 불가 {stats.likeUnavailableCount} · 실패{' '}
                      {stats.likeFailedCount} · 미분석 {stats.likeNotAnalyzedCount}
                    </p>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>

        {/* 수동 정리 진행률 트래커 (기획서 6장: 분모 명시, 0건 별도 안내) */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">내 정리 진행률</h2>
              <span className="text-sm font-bold text-teal-700 tabular-nums">
                {stats.cleanupTargetCount > 0 ? `${cleanupProgressPercent}%` : '대상 없음'}
              </span>
            </div>

            {stats.cleanupTargetCount > 0 ? (
              <>
                <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {stats.cleanupDoneInTargetsCount}
                  <span className="ml-1 text-sm font-semibold text-slate-500">
                    / {stats.cleanupTargetCount}건
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  정리 완료로 표시한 수 / 정리 대상으로 선택한 수
                </p>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all duration-300"
                    style={{ width: `${cleanupProgressPercent}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="mt-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                현재 정리 대상으로 선택된 항목이 0건입니다. 각 카드의 <strong>‘정리 대상’</strong> 체크박스로 대상을 선택할 수 있습니다.
              </div>
            )}
          </div>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                focusMode
                  ? 'border border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100'
                  : 'bg-teal-600 text-white shadow-xs hover:bg-teal-700'
              }`}
            >
              <ListChecks className="h-4 w-4" />
              {focusMode
                ? '전체 카드 목록으로 보기'
                : `연속 정리 체크리스트 모드 (${stats.cleanupTargetCount}건)`}
            </button>
            <p className="text-center text-xs text-slate-400">
              ‘정리 완료’는 사용자가 직접 처리했다고 기록한 상태입니다.
            </p>
          </div>
        </div>
      </section>

      {/* 연속 정리 모드 vs 일반 대시보드 */}
      {focusMode ? (
        <FocusCleanupMode
          queueItems={cleanupQueueItems}
          onUpdateActionStatus={onUpdateActionStatus}
          onMarkOriginalOpened={onMarkOriginalOpened}
          onRecordSourceCleanup={onRecordSourceCleanup}
          onExitFocusMode={() => setFocusMode(false)}
        />
      ) : (
        <>
          {/* 메인 탭: 댓글 검토 / 흑역사 후보 / 좋아요 정리 / 완료 항목 모아보기 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMainTab('COMMENTS')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  mainTab === 'COMMENTS'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MessageSquareText className="h-4 w-4" />
                댓글 검토
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-xs tabular-nums">
                  {stats.totalComments}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={mainTab === 'EMBARRASSING'}
                onClick={() => {
                  setMainTab('EMBARRASSING');
                  setCommentPriorityFilter('ALL');
                  setAnalysisStatusFilter('ALL');
                  setTasteFilterEnabled(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  mainTab === 'EMBARRASSING'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'border border-purple-200 bg-white text-purple-800 hover:bg-purple-50'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                흑역사 후보
                <span className="rounded-full bg-purple-100 px-1.5 py-0.5 text-xs text-purple-900 tabular-nums">
                  {stats.embarrassingCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMainTab('LIKES')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  mainTab === 'LIKES'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Heart className="h-4 w-4 text-rose-500" />
                좋아요 정리
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                    mainTab === 'LIKES' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {stats.totalLikes}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMainTab('DONE')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  mainTab === 'DONE'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                정리 완료 표시 목록
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                    mainTab === 'DONE' ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-800'
                  }`}
                >
                  {stats.allMarkedDoneCount}
                </span>
              </button>
            </div>

            <span className="text-sm text-slate-500 tabular-nums">
              현재 표시 중: <strong className="text-slate-900">{filteredItems.length}건</strong> · 시간대:{' '}
              {userTimeZone}
            </span>
          </div>

          {mainTab === 'EMBARRASSING' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-950">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <div><p className="font-bold">흑역사 후보 목록 · {stats.embarrassingCount}건</p>
                <p className="mt-1">분석 결과에서 ‘흑역사 후보’로 분류된 댓글만 모았습니다. 개인 취향 필터와는 별개이며, 유해성이나 삭제 필요성을 확정하는 표시는 아닙니다.</p>
              </div>
            </div>
          )}

          {/* 좋아요 탭 안내 배너 및 선택적 로컬/백엔드 AI 분석 컨트롤 (기획서 5장) */}
          {mainTab === 'LIKES' && (() => {
            const allUnanalyzedLikeIds = items
              .filter(
                (i) =>
                  i.type === 'LIKE' &&
                  (i.analysisStatus === 'NOT_REQUESTED' || i.analysisStatus === 'FAILED')
              )
              .map((i) => i.id);
            const pageUnanalyzedLikeIds = visibleItems
              .filter(
                (i) =>
                  i.type === 'LIKE' &&
                  (i.analysisStatus === 'NOT_REQUESTED' || i.analysisStatus === 'FAILED')
              )
              .map((i) => i.id);
            const deepLinkCandidateIds = visibleItems
              .filter(
                (i) =>
                  i.type === 'LIKE' &&
                  Boolean(i.originalUrl) &&
                  !i.likeAnalysisMeta?.thumbnailAnalyzed
              )
              .slice(0, 5)
              .map((i) => i.id);

            return (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div>
                    <p className="font-bold text-slate-900">
                      좋아요 2단계 AI 필터링 안내 (댓글 통계와 별도)
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      <strong>1) 고속 묶음 AI 분석</strong>: 파일에 포함된 캡션·해시태그를 5건씩 묶어 빠르게 전체 1차 분류합니다. (캡션이 없는 항목은 공개 링크·썸네일을 자동 조회) ·{' '}
                      <strong>2) 링크·썸네일 정밀 분석</strong>: 공개 링크의 OpenGraph 캡션과 대표 썸네일 이미지까지 로컬 멀티모달 AI로 정밀 검토합니다. (로그인 우회·영상 전체 재생은 수행하지 않으며 접근 제한 항목은 ‘분석 불가’로 표시)
                    </p>
                  </div>
                </div>

                {onBatchLikeAnalysis && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
                    {likeBatchProgress?.running ? (
                      <div className="flex w-full flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-teal-800 tabular-nums">
                          {likeBatchProgress.mode === 'FAST_BATCH' ? '고속 묶음' : '링크·썸네일 정밀'} AI 분석 중 (
                          {likeBatchProgress.completed} / {likeBatchProgress.total}건)…
                        </span>
                        <button
                          type="button"
                          onClick={onCancelLikeBatch}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          분석 중단
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isAnalyzing || allUnanalyzedLikeIds.length === 0}
                          title={isAnalyzing ? '댓글 분석이 끝난 뒤 실행할 수 있습니다.' : undefined}
                          onClick={() => void onBatchLikeAnalysis(allUnanalyzedLikeIds, 'FAST_BATCH')}
                          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-45"
                        >
                          미분석 전체 고속 AI 분석 ({allUnanalyzedLikeIds.length}건)
                        </button>
                        <button
                          type="button"
                          disabled={isAnalyzing || pageUnanalyzedLikeIds.length === 0}
                          title={isAnalyzing ? '댓글 분석이 끝난 뒤 실행할 수 있습니다.' : undefined}
                          onClick={() => void onBatchLikeAnalysis(pageUnanalyzedLikeIds, 'FAST_BATCH')}
                          className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-45"
                        >
                          현재 페이지 고속 AI 분석 ({pageUnanalyzedLikeIds.length}건)
                        </button>
                        <button
                          type="button"
                          disabled={isAnalyzing || deepLinkCandidateIds.length === 0}
                          title={isAnalyzing ? '댓글 분석이 끝난 뒤 실행할 수 있습니다.' : undefined}
                          onClick={() => void onBatchLikeAnalysis(deepLinkCandidateIds, 'DEEP_LINK')}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
                        >
                          현재 페이지 링크·썸네일 정밀 분석 (최대 {deepLinkCandidateIds.length}건)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 필터 & 탐색 패널 */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="grid gap-3 md:grid-cols-12">
              {/* 검색어 */}
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="댓글 내용, 이유, 계정명, 분류 검색…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none"
                />
              </div>

              {/* 플랫폼 */}
              <div className="md:col-span-2">
                <select
                  aria-label="플랫폼 필터"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value as 'ALL' | Platform)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">모든 플랫폼</option>
                  <option value="YOUTUBE">YouTube</option>
                  <option value="INSTAGRAM">Instagram</option>
                </select>
              </div>

              {/* 분석 상태 */}
              <div className="md:col-span-3">
                <select
                  aria-label="분석 상태 필터"
                  value={analysisStatusFilter}
                  onChange={(e) =>
                    setAnalysisStatusFilter(e.target.value as 'ALL' | AnalysisStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">모든 분석 상태</option>
                  <option value="SUCCEEDED">분석 성공</option>
                  <option value="UNDETERMINED">판단 보류</option>
                  <option value="FAILED">분석 실패</option>
                  <option value="NOT_REQUESTED">미분석 / 대상 아님</option>
                  <option value="UNAVAILABLE">분석 불가</option>
                </select>
              </div>

              {/* 정리 상태 */}
              <div className="md:col-span-3">
                <select
                  aria-label="정리 상태 필터"
                  value={actionStatusFilter}
                  disabled={mainTab === 'DONE'}
                  onChange={(e) =>
                    setActionStatusFilter(e.target.value as 'ALL' | ActionStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none disabled:bg-slate-100"
                >
                  <option value="ALL">모든 정리 상태</option>
                  <option value="UNREVIEWED">미검토</option>
                  <option value="LATER">나중에 검토</option>
                  <option value="NO_ACTION">문제없음</option>
                  <option value="USER_MARKED_DONE">정리 완료 표시</option>
                </select>
              </div>
            </div>

            {/* 2행: 시간·시기 탐색(조회 전용) & 개인 취향 필터(선택 토글) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              {/* 시간·시기 탐색 */}
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  시기·시간 탐색 (조회용):
                </span>
                <select
                  aria-label="작성 연도 이전 필터"
                  value={beforeYear}
                  onChange={(e) =>
                    setBeforeYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-medium text-slate-700"
                >
                  <option value="ALL">전체 기간</option>
                  <option value={2025}>2025년 이전</option>
                  <option value={2024}>2024년 이전</option>
                  <option value={2023}>2023년 이전</option>
                  <option value={2022}>2022년 이전</option>
                </select>

                <button
                  type="button"
                  onClick={() => setLateNightOnly((v) => !v)}
                  title="조회 편의용 시간대 필터입니다. 새벽 작성이라는 이유로 위험도를 높이지 않습니다."
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-sm font-semibold transition ${
                    lateNightOnly
                      ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  새벽 02~05시 작성만
                </button>
              </div>

              {/* 개인 취향 필터 (유해 표현과 별도 영역, 기본 OFF) */}
              <div className="flex flex-wrap items-center gap-2">
                {mainTab === 'COMMENTS' && (
                  <button
                    type="button"
                    onClick={() => setTasteFilterEnabled((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm font-semibold transition ${
                      tasteFilterEnabled
                        ? 'border-purple-400 bg-purple-50 text-purple-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                    개인 취향 필터 {tasteFilterEnabled ? 'ON' : 'OFF'} ({stats.tasteTaggedCount})
                  </button>
                )}

                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  필터 초기화
                </button>
              </div>
            </div>

            {/* 개인 취향 필터 세부 바 (사용자가 직접 켰을 때만 노출) */}
            {mainTab === 'COMMENTS' && tasteFilterEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-200 bg-purple-50/60 px-3.5 py-2.5 text-sm text-purple-950">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-purple-800">개인 취향 필터 (유해 통계 분리):</span>
                  {(
                    [
                      ['ALL_TASTE', '취향 항목 전체'],
                      ['EMOTIONAL', '감성글'],
                      ['FANGIRLING', '주접 표현'],
                      ['DATED_SLANG', '오래된 유행어'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSelectedTasteTag(val)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        selectedTasteTag === val
                          ? 'bg-purple-700 text-white'
                          : 'bg-white text-purple-800 ring-1 ring-purple-200 hover:bg-purple-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-purple-800/80">
                  취향 필터는 유해 표현 검토 기준이 아니며 통계에 합산되지 않습니다.
                </span>
              </div>
            )}
          </section>

          {/* 결과 카드 리스트 */}
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
              <Filter className="mx-auto h-9 w-9 text-slate-300" />
              <h3 className="mt-3 text-sm font-bold text-slate-900">
                {mainTab === 'EMBARRASSING' ? (stats.embarrassingCount === 0 ? '흑역사 후보로 분류된 댓글이 없습니다' : '조건에 맞는 흑역사 후보가 없습니다') : '조건에 맞는 활동 항목이 없습니다'}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {mainTab === 'DONE'
                  ? '아직 ‘정리 완료로 표시’한 항목이 없습니다. 원본에서 정리한 뒤 완료를 체크해 보세요.'
                  : mainTab === 'EMBARRASSING' && stats.embarrassingCount === 0
                    ? '분석 결과에 ‘흑역사 후보’ 분류가 있는 댓글이 이곳에 표시됩니다.'
                    : '검색어나 필터 조건을 변경하거나 초기화해 보세요.'}
              </p>
              {mainTab !== 'DONE' && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  모든 필터 초기화
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {visibleItems.map((item) => (
                <ActivityCard
                  key={item.id}
                  item={item}
                  showTasteInfo={tasteFilterEnabled}
                  onUpdateActionStatus={onUpdateActionStatus}
                  onToggleSelectedForCleanup={onToggleSelectedForCleanup}
                  onMarkOriginalOpened={onMarkOriginalOpened}
                  onRecordSourceCleanup={onRecordSourceCleanup}
                  onRequestOptionalLikeAnalysis={onRequestOptionalLikeAnalysis}
                />
              ))}
              {filteredItems.length > 20 && <nav className="pagination" aria-label="활동 목록 페이지">
                <button className="button button-secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>이전</button>
                <span aria-live="polite">{currentPage} / {pageCount} 페이지 · 총 {filteredItems.length}건</span>
                <button className="button button-secondary" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>다음</button>
              </nav>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
