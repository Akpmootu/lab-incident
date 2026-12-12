import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWeeklySummary } from '../../api/weekly-summary.ts';

const row = (date: string, item: string, score: number | null, extra: Record<string, unknown> = {}) => ({ id: Math.random().toString(36), incident_date: date, risk_items: [item], other_risk_item: '', risk_score: score, resolution_status: 'Open', ...extra });

test('counts the last 7 days by degree and finds the most repeated item', () => {
  const rows = [
    row('2026-12-07', 'สิ่งส่งตรวจ Hemolysis', 4, { event_id: 'E1' }),
    row('2026-12-07', 'น้ำประปาไม่ไหล', 20, { event_id: 'E1' }),
    row('2026-12-13', 'สิ่งส่งตรวจ Hemolysis', 2, { event_id: 'E2' }),
    row('2026-11-01', 'สิ่งส่งตรวจ Hemolysis', 25),
  ];
  const summary = buildWeeklySummary(rows, '2026-12-14');
  assert.equal(summary.total, 3);
  assert.equal(summary.events, 2);
  assert.match(summary.text, /สิ่งส่งตรวจ Hemolysis.*2 ครั้ง/);
  assert.match(summary.text, /สูงมาก.*1/);
  assert.match(summary.text, /7 ธ\.ค\./);
});

test('old rows without event_id count as their own event; custom items count too', () => {
  const rows = [row('2026-12-10', '', 6, { risk_items: [], other_risk_item: 'ฉลากหลุด' }), row('2026-12-11', 'ไม่มีตัวอย่างส่งตรวจ', null)];
  const summary = buildWeeklySummary(rows, '2026-12-14');
  assert.equal(summary.events, 2);
  assert.match(summary.text, /ฉลากหลุด/);
  assert.match(summary.text, /ยังไม่ประเมิน.*1/);
});

test('empty week still builds a message', () => {
  const summary = buildWeeklySummary([], '2026-12-14');
  assert.equal(summary.total, 0);
  assert.match(summary.text, /ไม่มีรายการ/);
});
