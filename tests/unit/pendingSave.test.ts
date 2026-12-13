import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createdCount, draftAfterFlush, flushPendingSave, shouldNotify } from '../../src/lib/pendingSave.ts';
import { buildRows } from '../../src/lib/riskEntries.ts';

const header = { incident_date: '2026-12-12', group_type: 'Miss', process_type: 'Analytical', incident_details: 'd', responsible_person: 'p' };
const entry = { key: 'k1', item: 'สิ่งส่งตรวจ Hemolysis', custom: false, risk_type: 'Clinic' as const, initial_response: 'r', impact_level: 'C', likelihood: '2', causing_department: 'LAB' };
const sent = { entries: buildRows(header, [entry], 'EVT-1') };
const on = { enabled: true, notifyNearMiss: true, notifyMiss: true };

test('shouldNotify follows the Miss / Near Miss toggles', () => {
  assert.equal(shouldNotify(on, 'Miss'), true);
  assert.equal(shouldNotify({ ...on, notifyMiss: false }, 'Miss'), false);
  assert.equal(shouldNotify({ ...on, enabled: false }, 'Near Miss'), false);
  assert.equal(shouldNotify(on, 'No Harm'), false);
});

test('createdCount reads array and single-object responses', () => {
  assert.equal(createdCount([{}, {}]), 2);
  assert.equal(createdCount([]), 0);
  assert.equal(createdCount({ id: 'x' }), 1);
});

test('flush sends the queued Telegram alert once the rows are created', async () => {
  const messages: string[] = [];
  const result = await flushPendingSave({ data: sent, notify: { group_type: 'Miss', message: 'hello' } }, { save: async () => [{}], settings: async () => on, notify: async (m) => { messages.push(m); return true; } });
  assert.deepEqual(result, { created: 1, notification: 'sent' });
  assert.deepEqual(messages, ['hello']);
});

test('flush sends no alert when the rows were already in the sheet, or the toggle is off', async () => {
  let calls = 0;
  const notify = async () => { calls += 1; return true; };
  assert.equal((await flushPendingSave({ data: sent, notify: { group_type: 'Miss', message: 'm' } }, { save: async () => [], settings: async () => on, notify })).notification, 'skipped');
  assert.equal((await flushPendingSave({ data: sent, notify: { group_type: 'Miss', message: 'm' } }, { save: async () => [{}], settings: async () => ({ ...on, notifyMiss: false }), notify })).notification, 'skipped');
  assert.equal((await flushPendingSave({ data: sent }, { save: async () => [{}], settings: async () => on, notify })).notification, 'skipped'); // queued before alerts were stored
  assert.equal(calls, 0);
});

test('flush rethrows a failed save so the queue is kept', async () => {
  await assert.rejects(flushPendingSave({ data: sent }, { save: async () => { throw new Error('offline'); }, settings: async () => on, notify: async () => true }));
});

test('draftAfterFlush clears only the unchanged draft of the event that was sent', () => {
  const draft = { version: 2, eventId: 'EVT-1', header, entries: [entry] };
  assert.equal(draftAfterFlush(null, sent), 'none');
  assert.equal(draftAfterFlush(draft, sent), 'clear');
  assert.equal(draftAfterFlush({ ...draft, entries: [{ ...entry, initial_response: 'edited later' }] }, sent), 'keep');
  assert.equal(draftAfterFlush({ ...draft, eventId: 'EVT-2' }, sent), 'keep');
  assert.equal(draftAfterFlush({ version: 2, header, entries: [entry] }, sent), 'clear'); // draft from before event ids
});
