import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventReport } from '../../src/lib/eventReport.ts';

const row = (over: Record<string, unknown>) => ({ id: 'x', created_at: '2026-12-10T03:00:00.000Z', incident_date: '2026-12-10', risk_type: 'Clinic', process_type: 'Analytical', risk_items: [], other_risk_item: '', incident_details: 'QC ไม่ผ่าน', initial_response: '', impact_level: 'E', group_type: 'Near Miss', guideline: '', responsible_person: 'วัลดี สังแก้ว', causing_department: 'LAB', likelihood: 3, ...over }) as any;

test('eventReport gathers every row of the event in entry order and scores each', () => {
  const rows = [
    row({ id: 'b', event_id: 'EVT-1', entry_no: 2, risk_items: ['น้ำประปาไม่ไหล'], risk_type: 'Non-clinic', impact_level: '2', likelihood: 2 }),
    row({ id: 'a', event_id: 'EVT-1', entry_no: 1, risk_items: ['QC ไม่ผ่านเกณฑ์ที่กำหนด ไม่สามารถแก้ไขได้'] }),
    row({ id: 'z', event_id: 'EVT-2', entry_no: 1 }),
  ];
  const report = eventReport(rows, 'b')!;
  assert.equal(report.eventId, 'EVT-1');
  assert.deepEqual(report.entries.map((e) => e.incident.id), ['a', 'b']);
  assert.equal(report.entries[0].score, 12);
  assert.equal(report.entries[0].degree, 'High');
  assert.equal(report.entries[1].score, 6);
  assert.equal(report.highest?.score, 12);
  assert.equal(report.header.incident_details, 'QC ไม่ผ่าน');
});

test('eventReport: a row without event_id is its own event; unknown id is null', () => {
  const report = eventReport([row({ id: 'solo', event_id: '' })], 'solo')!;
  assert.equal(report.entries.length, 1);
  assert.equal(report.eventId, 'solo');
  assert.equal(eventReport([], 'nope'), null);
});
