import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareNewIncidents, dropExistingEntries, laterDuplicateRows, INCIDENT_HEADERS , parseSettings } from '../../api/data.ts';

const now = '2026-12-12T03:00:00.000Z';

test('headers end with event_id and entry_no', () => {
  assert.deepEqual(INCIDENT_HEADERS.slice(-2), ['event_id', 'entry_no']);
});

test('batch body makes one scored row per entry with distinct ids', () => {
  const rows = prepareNewIncidents({ entries: [
    { event_id: 'EVT', entry_no: 1, impact_level: 'E', likelihood: 3, responsible_person: 'A' },
    { event_id: 'EVT', entry_no: 2, impact_level: '2', likelihood: 5, responsible_person: 'A' },
  ] }, now);
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].id, rows[1].id);
  assert.equal(rows[0].risk_score, 12);
  assert.equal(rows[1].risk_score, 15);
  assert.ok(rows.every((r) => r.event_id === 'EVT' && r.created_at === now && r.resolution_status === 'Open' && r.target_resolution_date === '2026-12-19'));
});

test('single-object body (old offline queue) still makes one row', () => {
  const rows = prepareNewIncidents({ impact_level: 'C', likelihood: 1, risk_items: ['x'] }, now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].risk_score, 2);
});

test('dropExistingEntries skips rows whose event_id + entry_no are already in the sheet', () => {
  const existing = [['id', ...Array(28).fill(''), 'event_id', 'entry_no'], ['x1', ...Array(28).fill(''), 'EVT-1', '1']];
  const rows = [{ event_id: 'EVT-1', entry_no: 1 }, { event_id: 'EVT-1', entry_no: 2 }, { incident_date: 'old single' }];
  assert.deepEqual(dropExistingEntries(rows, existing).map((r) => r.entry_no ?? 'single'), [2, 'single']);
});

test('laterDuplicateRows finds rows written by this request whose event_id + entry_no already appear earlier', () => {
  const pad = (id: string, ev: string, no: string) => [id, ...Array(28).fill(''), ev, no];
  const values = [['id'], pad('a1', 'EVT-1', '1'), pad('b1', 'EVT-1', '1'), pad('b2', 'EVT-1', '2'), pad('a2', 'EVT-1', '2'), pad('c1', 'EVT-2', '1')];
  assert.deepEqual(laterDuplicateRows(values, ['b1', 'b2']), [3]); // b1 (sheet row 3) duplicates a1; b2 is first for entry 2
  assert.deepEqual(laterDuplicateRows(values, ['a1', 'a2']), [5]); // a2 (sheet row 5) duplicates b2
  assert.deepEqual(laterDuplicateRows(values, ['c1']), []);
});

test('parseSettings reads TRUE/FALSE as Google Sheets returns them', () => {
  const s = parseSettings([['key', 'value'], ['enabled', 'TRUE'], ['notifyMiss', 'FALSE'], ['notifyNearMiss', 'true'], ['weeklySummary', true], ['reminderTime', '09:00'], ['unknown', 'x']]);
  assert.equal(s.enabled, true);
  assert.equal(s.notifyMiss, false);
  assert.equal(s.notifyNearMiss, true);
  assert.equal(s.weeklySummary, true);
  assert.equal(s.reminderTime, '09:00');
  assert.equal(s.dailyReminder, true, 'missing keys keep their defaults');
  assert.equal('unknown' in s, false);
});
