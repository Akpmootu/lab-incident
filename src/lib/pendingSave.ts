import { buildRows, type EventHeader, type RiskEntry } from './riskEntries';

/** A save queued in localStorage while offline or after a failed request. */
export interface PendingSave {
  data: any;
  queuedAt?: string;
  status?: 'pending' | 'error';
  /** Telegram alert to send once the queued save reaches the sheet. */
  notify?: { group_type: string; message: string };
}

export interface NotifySettings { enabled?: boolean; notifyNearMiss?: boolean; notifyMiss?: boolean }

/** Same rule as a normal save: Miss and Near Miss alert when their toggle is on. */
export function shouldNotify(settings: NotifySettings, groupType: string): boolean {
  if (!settings.enabled) return false;
  return (groupType === 'Near Miss' && !!settings.notifyNearMiss) || (groupType === 'Miss' && !!settings.notifyMiss);
}

/** Rows the API created for a POST: an array for `{ entries }`, an object for an old single-incident body. */
export function createdCount(data: unknown): number {
  if (Array.isArray(data)) return data.length;
  return data ? 1 : 0;
}

export const eventIdOf = (payload: any): string | null => payload?.entries?.[0]?.event_id ?? null;

/**
 * What to do with the local draft after its queued save was sent.
 * The draft is cleared only when it is the record that was sent, unchanged;
 * a newer event, or edits made after the save was queued, stay in the draft.
 */
export function draftAfterFlush(draft: any, sent: any): 'none' | 'clear' | 'keep' {
  if (!draft) return 'none';
  if (typeof draft.eventId !== 'string' || !draft.eventId) return 'clear'; // draft from before event ids
  const sentEventId = eventIdOf(sent);
  if (!sentEventId || draft.eventId !== sentEventId) return 'keep';
  if (!draft.header || !Array.isArray(draft.entries)) return 'clear';
  const draftRows = buildRows(draft.header as EventHeader, draft.entries as RiskEntry[], draft.eventId);
  return JSON.stringify(draftRows) === JSON.stringify(sent.entries) ? 'clear' : 'keep';
}

export interface FlushDeps {
  save: (data: any) => Promise<unknown>;
  settings: () => Promise<NotifySettings>;
  notify: (message: string) => Promise<boolean>;
}

/**
 * Sends a queued save, then its Telegram alert when the API created rows for it.
 * A save that was already in the sheet (created 0) sends no second alert.
 * Throws when the save fails, so the caller keeps the queue.
 */
export async function flushPendingSave(pending: PendingSave, deps: FlushDeps): Promise<{ created: number; notification: 'sent' | 'skipped' | 'error' }> {
  const created = createdCount(await deps.save(pending.data));
  if (!created || !pending.notify) return { created, notification: 'skipped' };
  try {
    const settings = await deps.settings().catch(() => ({ enabled: true, notifyNearMiss: true, notifyMiss: true }));
    if (!shouldNotify(settings, pending.notify.group_type)) return { created, notification: 'skipped' };
    return { created, notification: (await deps.notify(pending.notify.message)) ? 'sent' : 'error' };
  } catch {
    return { created, notification: 'error' };
  }
}

/** POSTs a Telegram message through /api/notify; true when it was accepted. */
export async function postTelegram(message: string): Promise<boolean> {
  const response = await fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });
  return response.ok;
}
