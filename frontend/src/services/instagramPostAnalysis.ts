import type { ActivityItem } from '../types/activity';

export interface LikeConnection {
  apiBase: string;
  signal: AbortSignal;
}

export async function likeProvider({ apiBase, signal }: LikeConnection) {
  const response = await fetch(apiBase + '/api/analyze/like/provider', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]), cache: 'no-store',
  });
  if (!response.ok) throw new Error('서버의 좋아요 분석 모드를 확인하지 못했습니다.');
  const { provider } = await response.json();
  if (provider !== 'gemini' && provider !== 'ollama') throw new Error('지원하지 않는 서버 분석 모드입니다.');
  return provider as 'gemini' | 'ollama';
}

function postUrl(item: ActivityItem) {
  const raw = item.originalUrl?.trim();
  if (!raw || !/^https:\/\/(?:www\.)?instagram\.com(?::443)?\/(?:p|reel)\/[A-Za-z0-9_-]{1,64}\/?(?:[?#].*)?$/i.test(raw)) return null;
  const url = new URL(raw);
  return /^\/(p|reel)\//.test(url.pathname) ? url.origin + url.pathname : null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function applyResult(item: ActivityItem, row: unknown): ActivityItem {
  if (!record(row) || row.id !== item.id || !record(row.sourceStatus) ||
      !['SUCCEEDED', 'FAILED', 'UNAVAILABLE', 'UNDETERMINED'].includes(String(row.analysisStatus)) ||
      !Array.isArray(row.categories) || !row.categories.every(c => ['정치', '선정성', '폭력'].includes(c)) ||
      !['captionEvidence', 'visibleThumbnailDetails', 'inferredContext', 'reason', 'statusDetail']
        .every(key => row[key] == null || typeof row[key] === 'string')) {
    throw new Error('게시물 분석 결과 형식을 확인할 수 없습니다.');
  }
  const sources = row.sourceStatus;
  const scope = [['caption', '캡션'], ['hashtags', '해시태그'], ['thumbnail', '썸네일']]
    .filter(([key]) => sources[key] === 'AVAILABLE').map(([, label]) => label);
  return {
    ...item, reviewPriority: null, categories: row.categories, analysisStatus: row.analysisStatus as ActivityItem['analysisStatus'],
    reason: row.reason as string | null, evidence: row.captionEvidence ? [String(row.captionEvidence)] : [],
    statusDetail: row.statusDetail as string | null, analysisScope: '게시물 콘텐츠 분류 · ' + (scope.join('·') || '자료 미확보'),
    likeAnalysisMeta: {
      thumbnailAnalyzed: sources.thumbnail === 'AVAILABLE' && row.analysisStatus === 'SUCCEEDED',
      linkAccessible: scope.length > 0, visibleThumbnailDetails: row.visibleThumbnailDetails as string | null,
      inferredContext: row.inferredContext as string | null,
    },
  };
}

export function failedLike(item: ActivityItem, error: unknown): ActivityItem {
  return { ...item, analysisStatus: 'FAILED', reviewPriority: null, categories: [], evidence: [],
    likeAnalysisMeta: undefined, reason: null, analysisScope: '게시물 분석 실패',
    statusDetail: error instanceof Error ? error.message : '게시물 분석에 실패했습니다.' };
}

export async function analyzeInstagramPosts(items: ActivityItem[], connection: LikeConnection): Promise<ActivityItem[]> {
  const results = new Map<string, ActivityItem>();
  const targets = items.flatMap(item => {
    const url = postUrl(item);
    if (url) return [{ id: item.id, source: item.likeSource, url }];
    results.set(item.id, { ...failedLike(item, new Error('게시물 또는 릴스 링크를 찾을 수 없습니다.')), analysisStatus: 'UNAVAILABLE' });
    return [];
  });
  if (targets.length) {
    const endpoint = connection.apiBase + '/api/instagram/posts/analyze';
    const signal = AbortSignal.any([connection.signal, AbortSignal.timeout(15 * 60_000)]);
    async function read(response: Response) {
      if (!response.ok) throw new Error('게시물 분석 서버 오류 (HTTP ' + response.status + ')');
      return response.json();
    }
    try {
      const job = await read(await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: targets }), signal }));
      if (typeof job.jobId !== 'string' || !/^[a-f\d-]{36}$/i.test(job.jobId)) throw new Error('게시물 작업 ID가 올바르지 않습니다.');
      const expected = new Map(items.map(item => [item.id, item]));
      for (;;) {
        const snapshot = await read(await fetch(endpoint + '/' + job.jobId, { signal, cache: 'no-store' }));
        if (snapshot.jobId !== job.jobId || !Array.isArray(snapshot.results) ||
            !['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED'].includes(snapshot.status)) throw new Error('게시물 작업 응답이 올바르지 않습니다.');
        for (const row of snapshot.results) {
          const item = expected.get(row?.id);
          if (item && !results.has(item.id)) results.set(item.id, applyResult(item, row));
        }
        if (snapshot.status === 'COMPLETED' || snapshot.status === 'FAILED') break;
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    } catch (error) {
      connection.signal.throwIfAborted();
      for (const item of items) if (!results.has(item.id)) results.set(item.id, failedLike(item, error));
    }
  }
  return items.map(item => results.get(item.id) ?? failedLike(item, new Error('게시물 분석 결과가 누락되었습니다.')));
}
