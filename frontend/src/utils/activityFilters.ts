import type { ActivityItem } from '../types/activity';

/** Only successful comment classifications count; taste tags and priority alone do not. */
export function isEmbarrassingCandidate(item: ActivityItem): boolean {
  return item.type === 'COMMENT' && item.analysisStatus === 'SUCCEEDED' &&
    item.categories.some(category => category.trim() === '흑역사 후보');
}
