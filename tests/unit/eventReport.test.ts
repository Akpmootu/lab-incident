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

test('eventRepresentatives: one id per event (first entry), rows without event_id stand alone, order kept', async () => {
  const { eventRepresentatives } = await import('../../src/lib/eventReport.ts');
  const ids = eventRepresentatives([
    row({ id: 'b', event_id: 'EVT-1', entry_no: 2 }),
    row({ id: 's', event_id: '' }),
    row({ id: 'a', event_id: 'EVT-1', entry_no: 1 }),
    row({ id: 'c', event_id: 'EVT-2', entry_no: 1 }),
  ]);
  assert.deepEqual(ids, ['a', 's', 'c']);
});

test('pageBreaks cuts only at block boundaries and never past a page', async () => {
  const { pageBreaks } = await import('../../src/lib/eventReport.ts');
  assert.deepEqual(pageBreaks([300, 600], 600, 1000), [], 'fits on one page');
  assert.deepEqual(pageBreaks([300, 700, 1200, 1500], 1500, 1000), [700]);
  assert.deepEqual(pageBreaks([300, 700, 1200, 1900, 2500], 2500, 1000), [700, 1200, 1900]);
  assert.deepEqual(pageBreaks([1500], 1500, 1000), [1000], 'a block taller than a page is cut at the page edge');
});

test('reportFileName uses the incident date and a safe event id', async () => {
  const { reportFileName } = await import('../../src/lib/eventReport.ts');
  assert.equal(reportFileName({ eventId: 'EVT-20261210-AB12C', header: { incident_date: '2026-12-10' } } as any), 'รายงานอุบัติการณ์_2026-12-10_EVT-20261210-AB12C.pdf');
  assert.equal(reportFileName({ eventId: 'a/b c', header: { incident_date: '' } } as any), 'รายงานอุบัติการณ์_a-b-c.pdf');
});

test('eventSizes: how many risk entries each event has, and where each row sits', async () => {
  const { eventSizes } = await import('../../src/lib/eventReport.ts');
  const rows = [
    row({ id: 'a2', event_id: 'EVT-1', entry_no: 2, risk_items: ['B'] }),
    row({ id: 'a1', event_id: 'EVT-1', entry_no: 1, risk_items: ['A'] }),
    row({ id: 'a3', event_id: 'EVT-1', entry_no: 3, risk_items: [], other_risk_item: 'C เอง' }),
    row({ id: 'b1', event_id: 'EVT-2', entry_no: 1, risk_items: ['D'] }),
    row({ id: 'old', event_id: '', risk_items: ['E'] }),
  ];
  const sizes = eventSizes(rows);
  assert.deepEqual(sizes.get('a2'), { no: 2, total: 3, items: ['A', 'B', 'C เอง'] });
  assert.deepEqual(sizes.get('a1'), { no: 1, total: 3, items: ['A', 'B', 'C เอง'] });
  assert.deepEqual(sizes.get('b1'), { no: 1, total: 1, items: ['D'] });
  assert.deepEqual(sizes.get('old'), { no: 1, total: 1, items: ['E'] });
});

test('compareEventOrder keeps the rows of one event together, in entry order', async () => {
  const { compareEventOrder } = await import('../../src/lib/eventReport.ts');
  const rows = [
    row({ id: 'x2', event_id: 'EVT-X', entry_no: 2 }),
    row({ id: 'y1', event_id: 'EVT-Y', entry_no: 1 }),
    row({ id: 'x1', event_id: 'EVT-X', entry_no: 1 }),
  ];
  assert.deepEqual([...rows].sort(compareEventOrder).map((r) => r.id), ['x1', 'x2', 'y1']);
});

test('eventColors: each multi-entry event gets its own colour; neighbouring events never share one', async () => {
  const { eventColors, eventSizes } = await import('../../src/lib/eventReport.ts');
  const rows = [
    row({ id: 'a1', event_id: 'EVT-A', entry_no: 1 }), row({ id: 'a2', event_id: 'EVT-A', entry_no: 2 }),
    row({ id: 's1', event_id: 'EVT-S', entry_no: 1 }),
    row({ id: 'b1', event_id: 'EVT-B', entry_no: 1 }), row({ id: 'b2', event_id: 'EVT-B', entry_no: 2 }),
    row({ id: 'c1', event_id: 'EVT-C', entry_no: 1 }), row({ id: 'c2', event_id: 'EVT-C', entry_no: 2 }),
  ];
  const colors = eventColors(rows, eventSizes(rows), 3);
  assert.equal(colors.get('a1'), colors.get('a2'));
  assert.equal(colors.has('s1'), false, 'a one-entry event has no colour');
  assert.deepEqual([colors.get('a1'), colors.get('b1'), colors.get('c1')], [0, 1, 2]);
  assert.equal(colors.get('b2'), 1);
  // Wraps around the palette, still differing from the event right before it.
  const more = [...rows, row({ id: 'd1', event_id: 'EVT-D', entry_no: 1 }), row({ id: 'd2', event_id: 'EVT-D', entry_no: 2 })];
  assert.equal(eventColors(more, eventSizes(more), 3).get('d1'), 0);
});
