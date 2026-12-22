// Looking back: each row says how many risk entries its event has; items typed as "อื่นๆ" before they were
// listed count as the listed item; the dashboard summary has no "แนวทางปฏิบัติ" column.
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const fails = [];
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };
const today = new Date().toISOString().slice(0, 10);
const base = { created_at: today + 'T03:15:00.000Z', incident_date: today, group_type: 'Near Miss', process_type: 'Pre-analytical', incident_details: 'รายละเอียด', responsible_person: 'วัลดี สังแก้ว', other_risk_item: '', guideline: 'แนวทางเดิม', initial_response: 'แก้ไขแล้ว', causing_department: 'LAB', risk_type: 'Clinic', impact_level: 'C', likelihood: 2 };
const rows = [
  { ...base, id: 'a2', event_id: 'EVT-A', entry_no: 2, risk_items: ['ไม่มีตัวอย่างส่งตรวจ'] },
  { ...base, id: 'b1', event_id: 'EVT-B', entry_no: 1, risk_items: ['สิ่งส่งตรวจ Hemolysis'] },
  { ...base, id: 'a1', event_id: 'EVT-A', entry_no: 1, risk_items: ['สิ่งส่งตรวจ Hemolysis'] },
  { ...base, id: 'a3', event_id: 'EVT-A', entry_no: 3, risk_items: [], other_risk_item: 'การส่งต่อ Out Lab ผิดพลาด' },
  { ...base, id: 'n1', event_id: 'EVT-N', entry_no: 1, risk_type: 'Non-clinic', impact_level: '1', risk_items: [], other_risk_item: 'สิ้นเปลืองอุปกรณ์/ทรัพยากรณ์/งบประมาณ และเวลาโดยไม่จำเป็น' },
  { ...base, id: 'm1', event_id: 'EVT-M', entry_no: 1, risk_items: ['เจาะเลือดผิดคน/สลับคน'] },
  { ...base, id: 'm2', event_id: 'EVT-M', entry_no: 2, risk_type: 'Non-clinic', impact_level: '2', risk_items: ['เอกสารสูญหาย'] },
];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); fails.push('pageerror'); });
  await ctx.route('**/api/data**', r => r.fulfill({ json: { data: r.request().url().includes('view=') ? [] : rows } }));
  await ctx.route('**/api/notify**', r => r.fulfill({ json: { data: [] } }));

  await p.goto(BASE + '/data'); await p.waitForTimeout(1500);
  check('counter shows entries and events', (await p.locator('[data-testid=table-count]').innerText()).replace(/\s+/g, ' ').includes('7 รายการความเสี่ยง จาก 4 เหตุการณ์'));
  const chips = await p.locator('[data-testid=event-size]').allInnerTexts();
  check('rows of multi-entry events get a chip (3 + 2)', chips.length === 5 && chips.filter(t => t.includes('/3')).length === 3 && chips.filter(t => t.includes('/2')).length === 2);
  const order = await p.locator('tbody tr').evaluateAll(trs => trs.map(tr => tr.innerText));
  const idx = (text) => order.findIndex(t => t.includes(text));
  check('rows of one event sit together in entry order', idx('รายการ 1/3') < idx('รายการ 2/3') && idx('รายการ 2/3') < idx('รายการ 3/3') && idx('รายการ 3/3') - idx('รายการ 1/3') === 2);
  const colors = await p.locator('tbody tr').evaluateAll(trs => trs.map(tr => tr.dataset.eventColor));
  const ofEvent = (text) => colors[idx(text)];
  check('one colour per event, different between events, none for one-entry events', ofEvent('รายการ 1/3') === ofEvent('รายการ 3/3') && ofEvent('รายการ 1/2') === ofEvent('รายการ 2/2') && ofEvent('รายการ 1/3') !== ofEvent('รายการ 1/2') && colors.filter(c => c === '').length === 2);
  check('legend explains the colours and numbers', (await p.locator('[data-testid=event-legend]').innerText()).includes('เหตุการณ์เดียวกัน'));
  const tip = await p.locator('[data-testid=event-size]').first().getAttribute('title');
  check('chip tooltip lists the event\'s items', tip.includes('1. สิ่งส่งตรวจ Hemolysis') && tip.includes('3. การส่งต่อ Out Lab ผิดพลาด'));
  await p.screenshot({ path: SHOTS + '/event-size.png' });

  await p.goto(BASE + '/dashboard'); await p.waitForTimeout(2000);
  const headers = (await p.locator('th').allInnerTexts()).join('|');
  check('dashboard summary keeps การแก้ไข but drops แนวทางปฏิบัติ', headers.includes('การแก้ไข') && !headers.includes('แนวทางปฏิบัติ'));
  const body = await p.locator('body').innerText();
  check('custom items now count as the new listed items', body.includes('การส่งต่อ Out Lab ผิดพลาด') && body.includes('สิ้นเปลืองอุปกรณ์/ทรัพยากร/งบประมาณ และเวลาโดยไม่จำเป็น') && !body.includes('ทรัพยากรณ์'));
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
