import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyEntry, impactColor, likelihoodColor, formProgress, normalizeDraft, setEntryItem, entryErrors, headerErrors, entryScore, buildRows, riskTypeOfItem, eventMessage, type EventHeader } from '../../src/lib/riskEntries.ts';

const header: EventHeader = { incident_date: '2026-12-10', group_type: 'Near Miss', process_type: 'Analytical', incident_details: 'รายละเอียดเหตุการณ์', responsible_person: 'วัลดี สังแก้ว' };
const filled = (item: string, custom = false, customType?: 'Clinic' | 'Non-clinic') => ({
  ...setEntryItem(emptyEntry(), item, custom, customType),
  initial_response: 'แก้ไขแล้ว', impact_level: riskTypeOfItem(item) === 'Non-clinic' && !custom ? '2' : 'E', likelihood: '3', causing_department: 'LAB',
});

test('riskTypeOfItem: Non-clinic list item is Non-clinic, clinic item is Clinic', () => {
  assert.equal(riskTypeOfItem('น้ำประปาไม่ไหล'), 'Non-clinic');
  assert.equal(riskTypeOfItem('สิ่งส่งตรวจ Hemolysis'), 'Clinic');
});

test('setEntryItem clears impact when the scale changes', () => {
  const clinic = { ...setEntryItem(emptyEntry(), 'สิ่งส่งตรวจ Hemolysis', false), impact_level: 'E' };
  assert.equal(setEntryItem(clinic, 'น้ำประปาไม่ไหล', false).impact_level, '');
  assert.equal(setEntryItem(clinic, 'ไม่มีตัวอย่างส่งตรวจ', false).impact_level, 'E');
});

test('setEntryItem custom item takes the chosen type', () => {
  const e = setEntryItem(emptyEntry(), 'ฉลากหลุด', true, 'Non-clinic');
  assert.equal(e.risk_type, 'Non-clinic');
  assert.equal(e.custom, true);
});

test('entryErrors lists every missing field of an empty entry', () => {
  assert.deepEqual(entryErrors(emptyEntry()).sort(), ['causing_department', 'impact_level', 'initial_response', 'item', 'likelihood', 'risk_type'].sort());
  assert.deepEqual(entryErrors(filled('สิ่งส่งตรวจ Hemolysis')), []);
});

test('custom entry without a type is an error', () => {
  const e = { ...filled('x', true, 'Clinic'), risk_type: '' as const };
  assert.ok(entryErrors(e).includes('risk_type'));
});

test('headerErrors lists missing header fields', () => {
  assert.deepEqual(headerErrors({ incident_date: '', group_type: '', process_type: '', incident_details: ' ', responsible_person: '' }).sort(), ['group_type', 'incident_date', 'incident_details', 'process_type', 'responsible_person']);
  assert.deepEqual(headerErrors(header), []);
});

test('entryScore L3 x impact E = 12 High', () => {
  assert.deepEqual(entryScore(filled('สิ่งส่งตรวจ Hemolysis')), { likelihood: 3, consequence: 4, score: 12, degree: 'High' });
  assert.equal(entryScore(emptyEntry()), null);
});

test('buildRows makes one row per entry sharing the event header', () => {
  const rows = buildRows(header, [filled('สิ่งส่งตรวจ Hemolysis'), filled('ฉลากหลุด', true, 'Non-clinic')], 'EVT-1');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.entry_no), [1, 2]);
  assert.ok(rows.every((r) => r.event_id === 'EVT-1' && r.incident_date === header.incident_date && r.group_type === 'Near Miss' && r.process_type === 'Analytical' && r.responsible_person === header.responsible_person));
  assert.deepEqual(rows[0].risk_items, ['สิ่งส่งตรวจ Hemolysis']);
  assert.equal(rows[0].other_risk_item, '');
  assert.deepEqual(rows[1].risk_items, []);
  assert.equal(rows[1].other_risk_item, 'ฉลากหลุด');
  assert.equal(rows[1].risk_type, 'Non-clinic');
  assert.equal(rows[0].likelihood, 3);
  assert.equal(rows[0].resolution_status, 'Open');
  assert.equal('guideline' in rows[0], false);
  assert.ok(rows.every((r) => r.incident_details === 'รายละเอียดเหตุการณ์'), 'details come from the event, once for all entries');
});

test('eventMessage lists each entry with its score', () => {
  const msg = eventMessage(header, [filled('สิ่งส่งตรวจ Hemolysis'), filled('น้ำประปาไม่ไหล')]);
  assert.match(msg, /2 รายการ/);
  assert.match(msg, /สิ่งส่งตรวจ Hemolysis/);
  assert.match(msg, /12/);
  assert.match(msg, /Near Miss/);
});

test('impactColor grades the scale from green (mild) to red (severe), like the old form', () => {
  const hue = (c: string) => Number(/hsl\((\d+(?:\.\d+)?)/.exec(c)![1]);
  assert.equal(hue(impactColor('A', 'Clinic').bg), 120);
  assert.equal(hue(impactColor('I', 'Clinic').bg), 0);
  assert.equal(hue(impactColor('E', 'Clinic').bg), 60);
  assert.equal(hue(impactColor('0', 'Non-clinic').bg), 120);
  assert.equal(hue(impactColor('4', 'Non-clinic').bg), 0);
  assert.ok(impactColor('A', 'Clinic').active.includes('35%'));
});

test('eventMessage shows the event details once, escaped and shortened', () => {
  const h = { ...header, incident_details: 'พบ <b>hemolysis</b> ' + 'ก'.repeat(300) };
  const msg = eventMessage(h, [filled('สิ่งส่งตรวจ Hemolysis'), filled('น้ำประปาไม่ไหล')]);
  assert.match(msg, /พบ &lt;b&gt;hemolysis&lt;\/b&gt;/);
  assert.equal(msg.split('hemolysis&lt;').length - 1, 1);
  assert.ok(msg.includes('…'));
  assert.ok(!msg.includes('ก'.repeat(250)));
});

test('likelihoodColor grades 1 (rare) green to 5 (frequent) red', () => {
  const hue = (c: string) => Number(/hsl\((\d+(?:\.\d+)?)/.exec(c)![1]);
  assert.equal(hue(likelihoodColor(1).bg), 120);
  assert.equal(hue(likelihoodColor(3).bg), 60);
  assert.equal(hue(likelihoodColor(5).bg), 0);
});

test('formProgress counts filled required fields of the event and every entry', () => {
  const blank = { incident_date: '2026-12-10', group_type: '', process_type: '', incident_details: '', responsible_person: '' };
  assert.deepEqual(formProgress(blank, [emptyEntry()]), { filled: 1, total: 10, percent: 10 });
  assert.deepEqual(formProgress(header, [filled('สิ่งส่งตรวจ Hemolysis'), filled('น้ำประปาไม่ไหล')]), { filled: 15, total: 15, percent: 100 });
  assert.equal(formProgress(header, [filled('สิ่งส่งตรวจ Hemolysis'), emptyEntry()]).percent, 67);
});

test('normalizeDraft moves details from an older draft entry up to the event', () => {
  const old = { incident_date: '2026-12-10', group_type: 'Miss', process_type: 'Analytical', responsible_person: '' } as any;
  const entries = [{ ...emptyEntry(), incident_details: 'จาก draft เก่า' } as any, emptyEntry()];
  const result = normalizeDraft(old, entries);
  assert.equal(result.header.incident_details, 'จาก draft เก่า');
  assert.ok(result.entries.every((e: any) => !('incident_details' in e)));
  assert.equal(normalizeDraft({ ...header }, [emptyEntry()]).header.incident_details, 'รายละเอียดเหตุการณ์');
});

test('RISK_ITEMS follows the risk profile of fiscal year 2570 (Word file)', async () => {
  const { RISK_ITEMS } = await import('../../src/lib/riskEntries.ts');
  assert.equal(RISK_ITEMS['Pre-analytical'].length, 14);
  assert.equal(RISK_ITEMS.Analytical.length, 7);
  assert.equal(RISK_ITEMS['Post-analytical'].length, 8);
  assert.equal(RISK_ITEMS['Non-clinic'].length, 13);
  assert.deepEqual(RISK_ITEMS['Pre-analytical'].slice(-4), ['เจาะเลือดผิดคน/สลับคน', 'ติดบาร์โค้ดสลับTube', 'ผู้ป่วยโดนเจาะเลือดเกิน 3 ครั้ง', 'การส่งต่อ Out Lab ผิดพลาด']);
  assert.equal(RISK_ITEMS.Analytical[6], 'เกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/เกิดอาการข้างเคียง');
  assert.equal(RISK_ITEMS['Post-analytical'][7], 'ไม่ได้รายงานค่าวิกฤตในระบบ/ไม่ได้โทรแจ้งค่าวิกฤต');
  assert.deepEqual(RISK_ITEMS['Non-clinic'].slice(-3), ['ไม่เบิกหรือจ่ายของตามระยะเวลาที่กำหนด', 'จ่ายของไม่ครบตามรายการเบิก', 'สิ้นเปลืองอุปกรณ์/ทรัพยากร/งบประมาณ และเวลาโดยไม่จำเป็น']);
});

test('recordItems: a custom item that is now on the list counts as that item', async () => {
  const { recordItems } = await import('../../src/lib/riskEntries.ts');
  // Typed as "อื่นๆ" before the item was listed (also with the misspelling staff used).
  assert.deepEqual(recordItems({ risk_items: [], other_risk_item: ' การส่งต่อ Out Lab ผิดพลาด ' }), { risk_items: ['การส่งต่อ Out Lab ผิดพลาด'], other_risk_item: null });
  assert.deepEqual(recordItems({ risk_items: [], other_risk_item: 'สิ้นเปลืองอุปกรณ์/ทรัพยากรณ์/งบประมาณ และเวลาโดยไม่จำเป็น' }), { risk_items: ['สิ้นเปลืองอุปกรณ์/ทรัพยากร/งบประมาณ และเวลาโดยไม่จำเป็น'], other_risk_item: null });
  // Listed items are renamed; a free-text item that is not on the list stays custom.
  assert.deepEqual(recordItems({ risk_items: ['การเกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/มีอาการข้างเคียงหลังการให้เลือด'], other_risk_item: '' }), { risk_items: ['เกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/เกิดอาการข้างเคียง'], other_risk_item: '' });
  assert.deepEqual(recordItems({ risk_items: [], other_risk_item: 'Scan ผลคนไข้ผิดคน' }), { risk_items: [], other_risk_item: 'Scan ผลคนไข้ผิดคน' });
});

test('currentItemName maps a renamed item to its 2570 name and leaves others alone', async () => {
  const { currentItemName } = await import('../../src/lib/riskEntries.ts');
  assert.equal(currentItemName('การเกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/มีอาการข้างเคียงหลังการให้เลือด'), 'เกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/เกิดอาการข้างเคียง');
  assert.equal(currentItemName('สิ่งส่งตรวจ Hemolysis'), 'สิ่งส่งตรวจ Hemolysis');
});

test('impactGuide explains every impact level as in the severity table', async () => {
  const { IMPACT_LEVELS, impactGuide } = await import('../../src/lib/riskEntries.ts');
  for (const type of ['Clinic', 'Non-clinic'] as const) for (const level of IMPACT_LEVELS[type]) {
    const g = impactGuide(level, type);
    assert.ok(g && g.meaning && g.group.name && g.group.report.length > 0, `${type} ${level}`);
  }
  assert.equal(impactGuide('B', 'Clinic')!.group.name, 'Near miss');
  assert.equal(impactGuide('D', 'Clinic')!.group.name, 'Low Risk');
  assert.equal(impactGuide('F', 'Clinic')!.group.name, 'Moderate Risk');
  assert.equal(impactGuide('I', 'Clinic')!.group.name, 'High Risk');
  assert.equal(impactGuide('0', 'Non-clinic')!.group.name, 'Near miss');
  assert.equal(impactGuide('3', 'Non-clinic')!.group.name, 'Moderate Risk');
  assert.equal(impactGuide('4', 'Non-clinic')!.group.name, 'High Risk');
  assert.ok(impactGuide('E', 'Clinic')!.group.report.some((line) => line.includes('ภายใน 3 วัน')));
  assert.ok(impactGuide('G', 'Clinic')!.group.report.some((line) => line.includes('ภายใน 24 ชั่วโมง')));
  assert.ok(impactGuide('2', 'Non-clinic')!.meaning.includes('5,000'));
  assert.equal(impactGuide('Z', 'Clinic'), null);
});

test('matrixPlacements puts each scored entry number on its L × C cell', async () => {
  const { matrixPlacements, emptyEntry } = await import('../../src/lib/riskEntries.ts');
  const e = (impact_level: string, likelihood: string) => ({ ...emptyEntry(), impact_level, likelihood });
  const cells = matrixPlacements([e('E', '3'), e('2', '2'), e('F', '3'), e('', '')]);
  assert.deepEqual(cells.get('3-4'), [1, 3]);
  assert.deepEqual(cells.get('2-3'), [2]);
  assert.equal(cells.size, 2);
});
