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
  if (!/[\u00c0-\u00ff]{2,}/.test(input)) return input;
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
    dataOrigin: 'UPLOADED',
    localRule,
    analysisStatus: isComment ? 'PENDING' : 'NOT_REQUESTED',
    reviewPriority: null,
    categories: [],
    reason: isComment
      ? null
      : '좋아요 활동은 기본 위험도 분석 대상이 아닙니다. 필요 시 원본을 열어 직접 정리할 수 있습니다.',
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

function parseJsonContent(rawText: string, fileName: string, idPrefix: string): ActivityItem[] {
  const data = JSON.parse(rawText);
  const items: ActivityItem[] = [];
  const lowerName = fileName.toLowerCase();

  // 1) Instagram comments (comments_media_comments / array of string_map_data)
  const igCommentsArray = Array.isArray(data)
    ? data
    : Array.isArray(data?.comments_media_comments)
      ? data.comments_media_comments
      : Array.isArray(data?.comments_reels_comments)
        ? data.comments_reels_comments
        : null;

  if (
    igCommentsArray &&
    igCommentsArray.length > 0 &&
    (igCommentsArray[0]?.string_map_data || igCommentsArray[0]?.string_list_data)
  ) {
    const isLikelyLike = lowerName.includes('like');
    igCommentsArray.forEach((entry: Record<string, unknown>, idx: number) => {
      const mapData = entry.string_map_data as Record<string, { value?: string; timestamp?: number; href?: string }> | undefined;
      const listData = entry.string_list_data as Array<{ value?: string; timestamp?: number; href?: string }> | undefined;

      if (mapData) {
        const commentField = mapData['Comment'] || mapData['댓글'] || mapData['Text'];
        const ownerField = mapData['Media Owner'] || mapData['미디어 소유자'] || mapData['Author'];
        const timeField = mapData['Time'] || mapData['시간'] || commentField;
        const textVal = commentField?.value || (entry.title as string) || '';
        const href = commentField?.href || (entry.href as string) || null;
        const owner = ownerField?.value;

        items.push(
          createBaseItem({
            id: `${idPrefix}-ig-c-${idx + 1}`,
            platform: 'INSTAGRAM',
            type: isLikelyLike ? 'LIKE' : 'COMMENT',
            content: textVal,
            createdAt: normalizeTimestamp(timeField?.timestamp ?? commentField?.timestamp),
            originalUrl: href || (owner ? `https://www.instagram.com/${owner.replace(/^@/, '')}/` : null),
            linkTargetType: href ? 'POST_OR_VIDEO' : owner ? 'POST_OR_VIDEO' : 'NONE',
            targetAuthor: owner,
            sourceFileName: fileName,
          })
        );
      } else if (listData && listData.length > 0) {
        const first = listData[0];
        const title = typeof entry.title === 'string' ? entry.title : '';
        items.push(
          createBaseItem({
            id: `${idPrefix}-ig-l-${idx + 1}`,
            platform: 'INSTAGRAM',
            type: isLikelyLike ? 'LIKE' : 'COMMENT',
            content: isLikelyLike
              ? title
                ? `@${title}의 게시물에 좋아요`
                : first.value || '좋아요 표시한 게시물'
              : first.value || title,
            createdAt: normalizeTimestamp(first.timestamp),
            originalUrl: first.href || null,
            linkTargetType: first.href ? 'POST_OR_VIDEO' : 'NONE',
            targetAuthor: title || undefined,
            sourceFileName: fileName,
          })
        );
      }
    });
    return items;
  }

  // 2) Instagram liked_posts.json (likes_media_likes / likes_comment_likes)
  const igLikesArray = data?.likes_media_likes || data?.likes_comment_likes;
  if (Array.isArray(igLikesArray)) {
    igLikesArray.forEach((entry: Record<string, unknown>, idx: number) => {
      const listData = (entry.string_list_data as Array<{ value?: string; href?: string; timestamp?: number }>) || [];
      const first = listData[0];
      const title = typeof entry.title === 'string' ? decodeMetaMojibake(entry.title) : '';
      items.push(
        createBaseItem({
          id: `${idPrefix}-ig-like-${idx + 1}`,
          platform: 'INSTAGRAM',
          type: 'LIKE',
          content: title ? `@${title}의 게시물에 좋아요` : first?.value || '좋아요 표시한 게시물',
          createdAt: normalizeTimestamp(first?.timestamp),
          originalUrl: first?.href || null,
          linkTargetType: first?.href ? 'POST_OR_VIDEO' : 'NONE',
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

function parseCsvContent(rawText: string, fileName: string, idPrefix: string): ActivityItem[] {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const lowerName = fileName.toLowerCase();

  const findCol = (...candidates: string[]): number =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const commentIdCol = findCol('comment id', '댓글 id', '댓글id');
  const videoIdCol = findCol('video id', '동영상 id', '동영상id', 'video_id');
  const textCol = findCol('comment text', 'text', '댓글 내용', 'content', 'title', '제목', 'comment');
  const dateCol = findCol('timestamp', 'time', 'date', '작성', '추가된 시간', 'created');
  const urlCol = findCol('url', 'link', '링크');
  const platformCol = findCol('platform', '플랫폼');
  const typeCol = findCol('type', '유형');
  const authorCol = findCol('channel', 'author', '작성자');

  const isLikeCsv = lowerName.includes('like') || lowerName.includes('좋아요');
  const items: ActivityItem[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const commentId = commentIdCol >= 0 ? row[commentIdCol]?.trim() : '';
    const videoId = videoIdCol >= 0 ? row[videoIdCol]?.trim() : '';

    let content = textCol >= 0 ? row[textCol]?.trim() : '';
    // Google Takeout YouTube comments.csv에서는 JSON 조각 {"text":"..."} 형태로 들어오는 경우도 처리
    if (content && content.startsWith('{') && content.includes('"text"')) {
      try {
        const parsed = JSON.parse(content);
        if (typeof parsed.text === 'string') content = parsed.text;
      } catch {
        // 원문 유지
      }
    }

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

        for (let entryIdx = 0; entryIdx < entries.length; entryIdx++) {
          const entry = entries[entryIdx];
          const entryLower = entry.name.toLowerCase();
          if (entryLower.startsWith('__macosx/')) continue;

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
