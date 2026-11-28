import JSZip from 'jszip';
import type { ActivityItem, ActivityType, Platform } from '../types/activity';
import { runLocalRuleCheck } from './masking';

export const CURRENT_POLICY_VERSION = 'v0.9-mvp';

/**
 * Meta(Instagram) JSON export는 UTF-8 바이트를 Latin-1 문자로 이스케이프하는 경우가 흔합니다.
 * 이를 브라우저에서 안전하게 한글 UTF-8로 복원합니다.
 */
function decodeMetaMojibake(input: string): string {
  if (!input) return input;
  // 이미 한글이 정상 포함돼 있다면 변환하지 않음
  if (/[가-힣]/.test(input)) return input;
  // Latin-1 상위 바이트(\u00c0-\u00ff) 패턴이 있을 때만 디코딩 시도
  if (!/[\u00c0-\u00ff][\u0080-\u00bf]/.test(input)) return input;
  try {
    const bytes = new Uint8Array(input.length);
    for (let i = 0; i < input.length; i++) {
      bytes[i] = input.charCodeAt(i) & 0xff;
    }
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return decoded;
  } catch {
    return input;
  }
}

function normalizeTimestamp(raw: unknown): string {
  if (typeof raw === 'number') {
    // Unix seconds vs milliseconds
    const ms = raw < 1e12 ? raw * 1000 : raw;
    return new Date(ms).toISOString();
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{10}$/.test(trimmed)) {
      return new Date(Number(trimmed) * 1000).toISOString();
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

function createBaseItem(params: {
  id: string;
  platform: Platform;
  type: ActivityType;
  content: string;
  createdAt: string;
  originalUrl: string | null;
  linkTargetType: 'COMMENT' | 'POST_OR_VIDEO' | 'NONE';
  targetAuthor?: string;
  sourceFileName: string;
  likeCaption?: string;
  likeSource?: ActivityItem['likeSource'];
  likeTitle?: string;
  likeHashtags?: string[];
}): ActivityItem {
  const cleanContent = decodeMetaMojibake(params.content).trim();
  const localRule = runLocalRuleCheck(cleanContent);
  const isComment = params.type === 'COMMENT';

  return {
    id: params.id,
    platform: params.platform,
    type: params.type,
    content: cleanContent || '(내용 없음)',
    createdAt: params.createdAt,
    originalUrl: params.originalUrl,
    linkTargetType: params.linkTargetType,
    targetAuthor: params.targetAuthor ? decodeMetaMojibake(params.targetAuthor) : undefined,
    sourceFileName: params.sourceFileName,
    likeSource: params.likeSource,
    dataOrigin: 'UPLOADED',
    localRule,
    analysisStatus: isComment ? 'PENDING' : 'NOT_REQUESTED',
    reviewPriority: null,
    categories: [],
    reason: isComment
      ? null
      : '좋아요 활동은 기본 위험도 분석 대상이 아닙니다. 필요 시 원본을 열거나 AI 선택 분석으로 캡션·썸네일 뉘앙스를 확인할 수 있습니다.',
    evidence: [],
    analysisScope: isComment ? '분석 대기 중' : '분석 대상 아님 (좋아요 기본 목록)',
    policyVersion: CURRENT_POLICY_VERSION,
    ruleAiDiscrepancy: null,
    statusDetail: null,
    tasteTags: [],
    tasteReason: null,
    actionStatus: 'UNREVIEWED',
    sourceUnavailableNote: false,
    lastOpenedOriginalAt: null,
    selectedForCleanup: false,
    likeCaption: params.likeCaption ? decodeMetaMojibake(params.likeCaption).trim() : undefined,
    likeTitle: params.likeTitle ? decodeMetaMojibake(params.likeTitle).trim() : undefined,
    likeHashtags: params.likeHashtags?.map((t) => decodeMetaMojibake(t).trim()).filter(Boolean),
  };
}

/** RFC 4180 준수 경량 CSV 파서 (따옴표 내부 쉼표·줄바꿈 처리) */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }
  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

/** Meta 내보내기는 댓글 한 건이 객체 또는 배열/감싼 배열로 저장될 수 있음. */
function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function instagramCommentEntries(data: unknown, fileName: string): unknown[] | null {
  if (isJsonObject(data)) {
    // 두 종류의 댓글이 함께 있더라도 하나만 고르지 않고 모두 모은다.
    const wrapped: unknown[] = [];
    let hasWrapper = false;
    for (const key of ['comments_media_comments', 'comments_reels_comments']) {
      if (Array.isArray(data[key])) {
        hasWrapper = true;
        wrapped.push(...data[key]);
      }
    }
    if (hasWrapper) return wrapped;
  }

  // 공개된 post_comments_1.json 등은 최상위가 객체 배열인 사례가 있다.
  const baseName = fileName.split(/[\/>]/).pop()?.trim().toLowerCase() || '';
  const namedCommentFile = /^(post_comments(?:_\d+)?|reels_comments)(?:\(\d+\))*\.json$/.test(baseName);
  const hasCommentField = (entry: unknown): boolean => {
    if (!isJsonObject(entry) || !isJsonObject(entry.string_map_data)) return false;
    return ['Comment', '댓글', 'Text'].some((key) =>
      isJsonObject((entry.string_map_data as Record<string, unknown>)[key])
    );
  };

  if (Array.isArray(data) && (namedCommentFile || data.some(hasCommentField))) return data;
  if (isJsonObject(data) && (
    hasCommentField(data) ||
    (namedCommentFile && (isJsonObject(data.string_map_data) || Array.isArray(data.string_list_data)))
  )) return [data];
  return null; // 좋아요나 시연용 공통 JSON 배열은 기존 파서로 넘김
}

/** 작성자 프로필 URL을 원본 게시물 링크인 것처럼 보여주지 않는다. */
function instagramMediaUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!['instagram.com', 'www.instagram.com'].includes(url.hostname.toLowerCase())) return null;
    if (!/^\/(?:p|reel|tv)\//.test(url.pathname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function parseJsonContent(rawText: string, fileName: string, idPrefix: string): ActivityItem[] {
  const data = JSON.parse(rawText);
  const items: ActivityItem[] = [];
  const lowerName = fileName.toLowerCase();
  const baseName = lowerName.split(/[\\/>]/).pop()?.trim() || '';
  const postFile = /^(?:liked_posts|likes_media_likes)(?:_\d+)?(?:\s*\(\d+\))*\.json$/.test(baseName);

  // 1) Instagram 댓글: 단일 객체, 객체 배열, 게시물/릴스 키로 감싼 배열
  const igCommentsArray = instagramCommentEntries(data, fileName);
  if (igCommentsArray !== null) {
    igCommentsArray.forEach((rawEntry, idx) => {
      if (!isJsonObject(rawEntry)) return;
      const map = isJsonObject(rawEntry.string_map_data) ? rawEntry.string_map_data : {};
      const getField = (...keys: string[]): Record<string, unknown> | null => {
        for (const key of keys) if (isJsonObject(map[key])) return map[key] as Record<string, unknown>;
        return null;
      };
      const comment = getField('Comment', '댓글', 'Text');
      const ownerField = getField('Media Owner', '미디어 소유자', 'Author');
      const time = getField('Time', '시간');
      const listData = Array.isArray(rawEntry.string_list_data)
        ? rawEntry.string_list_data.filter(isJsonObject)
        : [];
      const firstListText = listData.find((field) => typeof field.value === 'string' && field.value.trim());
      const content = typeof comment?.value === 'string' ? comment.value
        : typeof firstListText?.value === 'string' ? firstListText.value : '';
      if (!content.trim()) return; // 댓글 원문이 없는 기록을 댓글로 꾸미지 않음

      const owner = typeof ownerField?.value === 'string' ? ownerField.value : undefined;
      const href = instagramMediaUrl(comment?.href) || instagramMediaUrl(rawEntry.href)
        || instagramMediaUrl(firstListText?.href);
      const timestamp = time?.timestamp ?? comment?.timestamp ?? firstListText?.timestamp;

      items.push(createBaseItem({
        id: `${idPrefix}-ig-c-${idx + 1}`,
        platform: 'INSTAGRAM',
        type: 'COMMENT',
        content,
        createdAt: normalizeTimestamp(timestamp),
        originalUrl: href, // 없으면 null로 유지: 화면에서 프로필/활동 페이지 안내
        linkTargetType: href
          ? /[?&]comment_id=/.test(href) ? 'COMMENT' : 'POST_OR_VIDEO'
          : 'NONE',
        targetAuthor: owner,
        sourceFileName: fileName,
      }));
    });
    return items;
  }

  // 2) Instagram 좋아요 (신형 Meta label_values 배열 포맷: liked_posts.json)
  if (
    Array.isArray(data) &&
    data.some((entry) => isJsonObject(entry) && Array.isArray(entry.label_values))
  ) {
    data.forEach((entry, idx) => {
      if (!isJsonObject(entry) || !Array.isArray(entry.label_values)) return;
      let href: string | null = null;
      let caption = '';
      let title = '';
      let ownerUsername = '';
      let ownerDisplayName = '';
      const hashtags = new Set<string>();

      for (const rawLv of entry.label_values) {
        if (!isJsonObject(rawLv)) continue;
        const label = typeof rawLv.label === 'string' ? decodeMetaMojibake(rawLv.label).trim().toLowerCase() : '';
        const lvTitle = typeof rawLv.title === 'string' ? decodeMetaMojibake(rawLv.title).trim().toLowerCase() : '';
        const val = typeof rawLv.value === 'string' ? decodeMetaMojibake(rawLv.value).trim() : '';

        if (label === 'url' && !href) {
          const candidateHref = typeof rawLv.href === 'string' ? rawLv.href.trim() : val;
          href = instagramMediaUrl(candidateHref) || (candidateHref.startsWith('http') ? candidateHref : null);
        } else if ((label === '캡션' || label === 'caption') && val && !caption) {
          caption = val;
        } else if ((label === '제목' || label === 'title') && val && !title) {
          title = val;
        } else if (Array.isArray(rawLv.dict)) {
          if (lvTitle === '해시태그' || lvTitle === 'hashtags' || lvTitle === 'hashtag') {
            for (const sub of rawLv.dict) {
              if (!isJsonObject(sub) || !Array.isArray(sub.dict)) continue;
              for (const leaf of sub.dict) {
                if (!isJsonObject(leaf)) continue;
                const leafVal = typeof leaf.value === 'string' ? decodeMetaMojibake(leaf.value).trim() : '';
                if (leafVal) hashtags.add(leafVal.replace(/^#/, ''));
              }
            }
          } else if (lvTitle === '소유자' || lvTitle === 'owner' || lvTitle === 'author') {
            for (const sub of rawLv.dict) {
              if (!isJsonObject(sub) || !Array.isArray(sub.dict)) continue;
              for (const leaf of sub.dict) {
                if (!isJsonObject(leaf)) continue;
                const leafLabel = typeof leaf.label === 'string' ? decodeMetaMojibake(leaf.label).trim().toLowerCase() : '';
                const leafVal = typeof leaf.value === 'string' ? decodeMetaMojibake(leaf.value).trim() : '';
                if (!leafVal) continue;
                if ((leafLabel === '사용자 이름' || leafLabel === 'username') && !ownerUsername) {
                  ownerUsername = leafVal;
                } else if ((leafLabel === '이름' || leafLabel === 'name') && !ownerDisplayName) {
                  ownerDisplayName = leafVal;
                }
              }
            }
          }
        }
      }

      const targetAuthor = ownerUsername
        ? `@${ownerUsername.replace(/^@/, '')}`
        : ownerDisplayName || undefined;
      const hashtagList = Array.from(hashtags);
      const displayContent = caption
        || title
        || (targetAuthor ? `${targetAuthor}의 게시물에 좋아요` : '좋아요 표시한 게시물');

      items.push(
        createBaseItem({
          id: `${idPrefix}-ig-lv-like-${idx + 1}`,
          platform: 'INSTAGRAM',
          type: 'LIKE',
          content: displayContent,
          likeSource: postFile ? 'INSTAGRAM_LIKED_POSTS' : undefined,
          createdAt: normalizeTimestamp(entry.timestamp),
          originalUrl: href,
          linkTargetType: href ? 'POST_OR_VIDEO' : 'NONE',
          targetAuthor,
          sourceFileName: fileName,
          likeCaption: caption || undefined,
          likeTitle: title || undefined,
          likeHashtags: hashtagList.length > 0 ? hashtagList : undefined,
        })
      );
    });
    return items;
  }

  // 3) Instagram 좋아요: 키로 감싼 배열 + 최상위 liked_posts.json 배열 지원.
  // 댓글 배열은 위에서 먼저 처리되므로 좋아요로 잘못 분류하지 않는다.
  const namedLikesFile = /^(?:liked_posts|liked_comments|likes_media_likes|likes_comment_likes)(?:_\d+)?(?:\(\d+\))*\.json$/.test(baseName);
  const igLikesArray: unknown[] | null = Array.isArray(data)
    ? (namedLikesFile || data.some((entry) =>
        isJsonObject(entry) &&
        Array.isArray(entry.string_list_data) &&
        typeof entry.title === 'string'
      )) ? data : null
    : isJsonObject(data)
      ? Array.isArray(data.likes_media_likes)
        ? data.likes_media_likes
        : Array.isArray(data.likes_comment_likes)
          ? data.likes_comment_likes
          : null
      : null;

  if (igLikesArray !== null) {
    igLikesArray.forEach((entry, idx) => {
      if (!isJsonObject(entry)) return;
      const listData = Array.isArray(entry.string_list_data)
        ? entry.string_list_data.filter(isJsonObject)
        : [];
      const first = listData[0];
      const title = typeof entry.title === 'string' ? decodeMetaMojibake(entry.title) : '';
      const value = typeof first?.value === 'string' ? first.value : '';
      const href = typeof first?.href === 'string' ? first.href : null;
      items.push(
        createBaseItem({
          id: `${idPrefix}-ig-like-${idx + 1}`,
          platform: 'INSTAGRAM',
          type: 'LIKE',
          content: title ? `@${title}의 게시물에 좋아요` : value || '좋아요 표시한 게시물',
          likeSource: (Array.isArray(data) ? postFile : isJsonObject(data) && igLikesArray === data.likes_media_likes)
            ? 'INSTAGRAM_LIKED_POSTS' : undefined,
          createdAt: normalizeTimestamp(first?.timestamp),
          originalUrl: href,
          linkTargetType: href ? 'POST_OR_VIDEO' : 'NONE',
          targetAuthor: title || undefined,
          sourceFileName: fileName,
        })
      );
    });
    return items;
  }

  // 3) Re:Clean 공통 JSON 배열 또는 일반 활동 배열
  const genericArray = Array.isArray(data)
    ? data
    : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.activities)
        ? data.activities
        : null;

  if (genericArray) {
    genericArray.forEach((row: Record<string, unknown>, idx: number) => {
      const rawPlatform = String(row.platform || '').toUpperCase();
      const platform: Platform =
        rawPlatform === 'INSTAGRAM' || lowerName.includes('insta') ? 'INSTAGRAM' : 'YOUTUBE';
      const rawType = String(row.type || '').toUpperCase();
      const type: ActivityType =
        rawType === 'LIKE' || lowerName.includes('like') ? 'LIKE' : 'COMMENT';
      const content = String(row.content ?? row.text ?? row.comment ?? row.title ?? '');
      const url = typeof row.originalUrl === 'string'
        ? row.originalUrl
        : typeof row.url === 'string'
          ? row.url
          : null;

      items.push(
        createBaseItem({
          id: String(row.id || `${idPrefix}-json-${idx + 1}`),
          platform,
          type,
          content,
          createdAt: normalizeTimestamp(row.createdAt ?? row.timestamp ?? row.date),
          originalUrl: url,
          linkTargetType: !url
            ? 'NONE'
            : type === 'COMMENT' && url.includes('lc=')
              ? 'COMMENT'
              : 'POST_OR_VIDEO',
          targetAuthor: typeof row.targetAuthor === 'string' ? row.targetAuthor : undefined,
          sourceFileName: fileName,
        })
      );
    });
  }

  return items;
}

/**
 * YouTube Takeout 댓글 텍스트는 단일 객체 또는 쉼표로 연결된 JSON 조각일 수 있다.
 * 예: {"text":"첫 부분"},{"text":"두 번째 부분","mention":{...}}
 * text 필드만 원래 순서대로 이어서 한 댓글로 복구한다.
 */
function extractYouTubeCommentText(raw: string): string {
  const content = raw.trim();
  if (!content.startsWith('{') && !content.startsWith('[')) return content;

  try {
    const parsed: unknown = JSON.parse(
      content.startsWith('[') ? content : `[${content}]`
    );
    if (!Array.isArray(parsed) || parsed.length === 0) return content;
    if (!parsed.every((part) =>
      typeof part === 'object' && part !== null &&
      typeof (part as { text?: unknown }).text === 'string'
    )) return content;

    return parsed.map((part) => (part as { text: string }).text).join('');
  } catch {
    // 일반 텍스트나 모르는 JSON 형식은 원본 그대로 유지
    return content;
  }
}

function parseCsvContent(rawText: string, fileName: string, idPrefix: string): ActivityItem[] {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const lowerName = fileName.toLowerCase();

  // 먼저 정확한 열 이름을 우선 탐색해 Comment ID를 Comment Text로 오인하지 않게 한다.
  const normalizeHeader = (value: string): string => value.replace(/[\s_-]/g, '').toLowerCase();
  const findCol = (...candidates: string[]): number => {
    for (const candidate of candidates) {
      const index = headers.findIndex((header) => normalizeHeader(header) === normalizeHeader(candidate));
      if (index >= 0) return index;
    }
    return -1;
  };

  const commentIdCol = findCol('댓글 ID', 'Comment ID', 'comment_id');
  const videoIdCol = findCol('동영상 ID', 'Video ID', 'video_id');
  const postIdCol = findCol('게시물 ID', 'Post ID', 'post_id');
  const textCol = findCol('댓글 텍스트', '댓글 내용', 'Comment Text', 'comment_text', 'content', 'text', 'body', 'comment', 'title', '제목');
  const dateCol = findCol('댓글 생성 타임스탬프', '생성 타임스탬프', 'Timestamp', 'Created At', 'Date', 'Time', 'created', '추가된 시간', '작성', '작성일');
  const urlCol = findCol('url', 'link', '링크', 'Comment URL', 'Video URL');
  const platformCol = findCol('platform', '플랫폼');
  const typeCol = findCol('type', '유형');
  const authorCol = findCol('channel', 'author', '작성자');

  const isLikeCsv = lowerName.includes('like') || lowerName.includes('좋아요');
  const items: ActivityItem[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const commentId = commentIdCol >= 0 ? row[commentIdCol]?.trim() : '';
    const videoId = videoIdCol >= 0 ? row[videoIdCol]?.trim() : '';
    const postId = postIdCol >= 0 ? row[postIdCol]?.trim() : '';

    let content = textCol >= 0 ? extractYouTubeCommentText(row[textCol] ?? '') : '';

    let originalUrl: string | null = urlCol >= 0 && row[urlCol]?.trim() ? row[urlCol].trim() : null;
    let linkTargetType: 'COMMENT' | 'POST_OR_VIDEO' | 'NONE' = originalUrl ? 'POST_OR_VIDEO' : 'NONE';

    if (!originalUrl && videoId) {
      if (commentId && !isLikeCsv) {
        originalUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&lc=${encodeURIComponent(commentId)}`;
        linkTargetType = 'COMMENT';
      } else {
        originalUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        linkTargetType = 'POST_OR_VIDEO';
      }
    } else if (!originalUrl && postId) {
      // 커뮤니티 게시물: 게시물 위치까지만 이동. 댓글 직접 이동을 보장하지 않음.
      originalUrl = `https://www.youtube.com/post/${encodeURIComponent(postId)}`;
      linkTargetType = 'POST_OR_VIDEO';
    } else if (originalUrl && originalUrl.includes('lc=')) {
      linkTargetType = 'COMMENT';
    }

    const platformRaw = platformCol >= 0 ? row[platformCol]?.trim().toUpperCase() : '';
    const platform: Platform =
      platformRaw === 'INSTAGRAM' || lowerName.includes('insta') ? 'INSTAGRAM' : 'YOUTUBE';

    const typeRaw = typeCol >= 0 ? row[typeCol]?.trim().toUpperCase() : '';
    const type: ActivityType =
      typeRaw === 'LIKE' || (typeRaw !== 'COMMENT' && isLikeCsv) ? 'LIKE' : 'COMMENT';

    if (!content && videoId) {
      content = type === 'LIKE' ? `좋아요 표시한 YouTube 동영상 (${videoId})` : '(텍스트 없음)';
    }
    if (!content) continue;

    items.push(
      createBaseItem({
        id: commentId || `${idPrefix}-csv-${i}`,
        platform,
        type,
        content,
        createdAt: normalizeTimestamp(dateCol >= 0 ? row[dateCol] : undefined),
        originalUrl,
        linkTargetType,
        targetAuthor: authorCol >= 0 ? row[authorCol]?.trim() : undefined,
        sourceFileName: fileName,
      })
    );
  }

  return items;
}

function parseHtmlContent(rawText: string, fileName: string, idPrefix: string): ActivityItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'text/html');
  const lowerName = fileName.toLowerCase();
  const platform: Platform = lowerName.includes('insta') || rawText.includes('instagram.com') ? 'INSTAGRAM' : 'YOUTUBE';
  const defaultType: ActivityType = lowerName.includes('like') || lowerName.includes('좋아요') ? 'LIKE' : 'COMMENT';

  const items: ActivityItem[] = [];
  // Google Takeout '내 활동' 카드 또는 Instagram HTML 블록 탐색
  const blocks = Array.from(
    doc.querySelectorAll('.content-cell, ._a6-p, article, li, tr')
  ).filter((el) => (el.textContent || '').trim().length > 4);

  const targets = blocks.length > 0 ? blocks : Array.from(doc.querySelectorAll('a'));

  targets.slice(0, 1000).forEach((el, idx) => {
    const rawContent = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!rawContent || rawContent.length < 2) return;
    const anchor = el.tagName === 'A' ? (el as HTMLAnchorElement) : el.querySelector('a');
    const href = anchor?.getAttribute('href') || null;
    const isLikeText = rawContent.includes('좋아요') || rawContent.toLowerCase().includes('liked');
    const type: ActivityType = isLikeText ? 'LIKE' : defaultType;

    // 날짜 텍스트 추출 시도 (YYYY. M. D. 또는 ISO 형식)
    const dateMatch = rawContent.match(/20\d{2}[.-]\s?\d{1,2}[.-]\s?\d{1,2}/);
    const createdAt = dateMatch
      ? normalizeTimestamp(dateMatch[0].replace(/\.\s*/g, '-').replace(/-$/, ''))
      : new Date().toISOString();

    items.push(
      createBaseItem({
        id: `${idPrefix}-html-${idx + 1}`,
        platform,
        type,
        content: rawContent.slice(0, 500),
        createdAt,
        originalUrl: href && href.startsWith('http') ? href : null,
        linkTargetType: href && href.includes('lc=') ? 'COMMENT' : href ? 'POST_OR_VIDEO' : 'NONE',
        sourceFileName: fileName,
      })
    );
  });

  return items;
}

export interface ParseResult {
  items: ActivityItem[];
  fileNames: string[];
  parseDurationMs: number;
  warnings: string[];
}

export async function parseExportFiles(files: File[]): Promise<ParseResult> {
  const start = performance.now();
  const allItems: ActivityItem[] = [];
  const fileNames: string[] = [];
  const warnings: string[] = [];

  for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
    const file = files[fileIdx];
    const name = file.name;
    const lower = name.toLowerCase();
    fileNames.push(name);

    try {
      if (lower.endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files).filter((entry) => !entry.dir);
        let parsedAnyFromZip = false;
        let skippedSensitiveCount = 0;

        for (let entryIdx = 0; entryIdx < entries.length; entryIdx++) {
          const entry = entries[entryIdx];
          const entryLower = entry.name.toLowerCase();
          if (entryLower.startsWith('__macosx/')) continue;

          // 댓글·좋아요 외의 민감 개인정보 경로(DM, 계정정보, 로그인 기록, 시청·검색 기록 등)는 읽지 않고 차단
          if (
            /(^|\/)(messages|inbox|personal_information|login_and_profile_information|security_and_login_information|contacts|autofill|logged_information|ads_information|device_information)(\/|$)/.test(
              entryLower
            ) ||
            /(watch[-_ ]history|search[-_ ]history|시청\s*기록|검색\s*기록)/.test(entryLower)
          ) {
            skippedSensitiveCount++;
            continue;
          }

          if (entryLower.endsWith('.json')) {
            const text = await entry.async('string');
            const parsed = parseJsonContent(text, `${name} > ${entry.name}`, `f${fileIdx}-z${entryIdx}`);
            if (parsed.length > 0) parsedAnyFromZip = true;
            allItems.push(...parsed);
          } else if (entryLower.endsWith('.csv')) {
            const text = await entry.async('string');
            const parsed = parseCsvContent(text, `${name} > ${entry.name}`, `f${fileIdx}-z${entryIdx}`);
            if (parsed.length > 0) parsedAnyFromZip = true;
            allItems.push(...parsed);
          } else if (entryLower.endsWith('.html') || entryLower.endsWith('.htm')) {
            const text = await entry.async('string');
            const parsed = parseHtmlContent(text, `${name} > ${entry.name}`, `f${fileIdx}-z${entryIdx}`);
            if (parsed.length > 0) parsedAnyFromZip = true;
            allItems.push(...parsed);
          }
        }

        if (skippedSensitiveCount > 0) {
          warnings.push(
            `${name}: 댓글·좋아요 외에 개인정보가 포함될 수 있는 항목(${skippedSensitiveCount}개 파일, 예: DM·계정정보·시청기록 등)이 감지되어 읽지 않고 제외했습니다. Instagram은 좋아요·댓글만, YouTube는 댓글만 추출한 파일을 사용해 주세요.`
          );
        }

        if (!parsedAnyFromZip) {
          warnings.push(`${name}: 압축 파일 안에서 읽을 수 있는 댓글·좋아요 항목을 찾지 못했습니다.`);
        }
      } else if (lower.endsWith('.json')) {
        const text = await file.text();
        allItems.push(...parseJsonContent(text, name, `f${fileIdx}`));
      } else if (lower.endsWith('.csv')) {
        const text = await file.text();
        allItems.push(...parseCsvContent(text, name, `f${fileIdx}`));
      } else if (lower.endsWith('.html') || lower.endsWith('.htm')) {
        const text = await file.text();
        allItems.push(...parseHtmlContent(text, name, `f${fileIdx}`));
      } else {
        warnings.push(`${name}: 지원하지 않는 확장자입니다. (ZIP, JSON, HTML, CSV만 지원)`);
      }
    } catch (err) {
      warnings.push(
        `${name} 읽기 중 오류: ${err instanceof Error ? err.message : '파일 형식을 확인해 주세요.'}`
      );
    }
  }

  // ID 중복 방지
  const seen = new Set<string>();
  const deduped = allItems.map((item, idx) => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      return item;
    }
    const uniqueId = `${item.id}-${idx}`;
    seen.add(uniqueId);
    return { ...item, id: uniqueId };
  });

  return {
    items: deduped,
    fileNames,
    parseDurationMs: performance.now() - start,
    warnings,
  };
}
