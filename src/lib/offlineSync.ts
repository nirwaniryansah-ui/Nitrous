import type { InspectionRecord, OperationalCondition } from '../types/qmgp';

const STORAGE_KEY = 'qmgp_ttri_offline_queue_v1';

export type OfflineQueueItem =
  | {
      localId: string;
      type: 'INSPECTION';
      payload: Omit<InspectionRecord, 'id' | 'createdAt' | 'updatedAt'>;
      queuedAt: string;
      status: 'pending' | 'conflict' | 'error';
      errorMessage?: string;
    }
  | {
      localId: string;
      type: 'OPERATIONAL';
      payload: Omit<OperationalCondition, 'id' | 'createdAt' | 'updatedAt'>;
      queuedAt: string;
      status: 'pending' | 'conflict' | 'error';
      errorMessage?: string;
    };

export function getOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueueItem[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function enqueueOfflineItem(item: OfflineQueueItem): OfflineQueueItem[] {
  const current = getOfflineQueue();
  const exists = current.some((x) => x.localId === item.localId);
  if (exists) return current;
  const updated = [item, ...current];
  saveOfflineQueue(updated);
  return updated;
}

export function removeOfflineItem(localId: string): OfflineQueueItem[] {
  const updated = getOfflineQueue().filter((x) => x.localId !== localId);
  saveOfflineQueue(updated);
  return updated;
}

export function markOfflineItemStatus(
  localId: string,
  status: 'pending' | 'conflict' | 'error',
  errorMessage?: string
): OfflineQueueItem[] {
  const updated = getOfflineQueue().map((item) =>
    item.localId === localId ? { ...item, status, errorMessage } : item
  );
  saveOfflineQueue(updated);
  return updated;
}

export function createClientLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
