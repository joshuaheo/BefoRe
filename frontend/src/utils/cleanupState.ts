import type { ActivityItem, ActionStatus } from '../types/activity';

export function recordSourceCleanup(item: ActivityItem, action: 'DELETED' | 'PRIVATE'): ActivityItem {
  if (item.sourceCleanupAction === 'DELETED') return item;
  return { ...item, sourceCleanupAction: action, sourceUnavailableNote: true,
    actionStatus: 'USER_MARKED_DONE', selectedForCleanup: true };
}

export function updateCleanupStatus(item: ActivityItem, status: ActionStatus): ActivityItem {
  if (item.sourceCleanupAction === 'DELETED') return item;
  const cancelPrivate = item.sourceCleanupAction === 'PRIVATE' && status !== 'USER_MARKED_DONE';
  return { ...item, actionStatus: status,
    selectedForCleanup: status === 'USER_MARKED_DONE' || item.selectedForCleanup,
    sourceCleanupAction: cancelPrivate ? undefined : item.sourceCleanupAction,
    sourceUnavailableNote: cancelPrivate ? false : item.sourceUnavailableNote };
}
