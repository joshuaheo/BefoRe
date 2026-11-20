/**
 * 작성 시각 및 소요 시간 포맷 유틸리티
 * 작성 시간은 항상 사용자 브라우저 기준 시간대로 변환하여 표시합니다.
 */

export function getUserTimeZoneLabel(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || '로컬 시간대';
  } catch {
    return '로컬 시간대';
  }
}

export function formatLocalDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatLocalDateOnly(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * 사용자 로컬 시간대 기준 새벽 시간대(02:00 ~ 05:59) 여부 판별
 * 주의: 조회 편의용 필터이며, 새벽 작성이라는 이유로 검토 우선순위를 높이지 않습니다.
 */
export function isLateNightLocal(isoString: string): boolean {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return false;
  const hour = date.getHours();
  return hour >= 2 && hour < 6;
}

export function getLocalYear(isoString: string): number | null {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return date.getFullYear();
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '-';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}초`;
}
