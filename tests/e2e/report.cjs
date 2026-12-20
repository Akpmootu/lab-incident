// Detail page → printable A4 report of the whole event, with signature boxes and no app chrome.
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const W = Number(process.env.W || 1300);
const fails = [];
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };
const base = { created_at: '2026-12-10T03:15:00.000Z', incident_date: '2026-12-10', group_type: 'Near Miss', process_type: 'Analytical', incident_details: 'QC glucose ไม่ผ่าน 2 ระดับ ต้องงดออกผลและตรวจซ้ำ', responsible_person: 'วัลดี สังแก้ว', other_risk_item: '', guideline: '', event_id: 'EVT-20261210-AB12C', target_resolution_date: '2026-12-17' };
const rows = [
  { ...base, id: 'r1', entry_no: 1, risk_type: 'Clinic', risk_items: ['QC ไม่ผ่านเกณฑ์ที่กำหนด ไม่สามารถแก้ไขได้'], initial_response: 'งดออกผล ตรวจซ้ำ', impact_level: 'E', likelihood: 3, causing_department: 'LAB' },
  { ...base, id: 'r2', entry_no: 2, risk_type: 'Non-clinic', risk_items: ['น้ำประปาไม่ไหล'], initial_response: 'ใช้น้ำสำรอง', impact_level: '2', likelihood: 2, causing_department: 'ENV' },
];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: W, height: 1000 } });
  p.on('pageerror', e => { console.log('pageerror', e.message); fails.push('pageerror'); });
  await p.route('**/api/data**', r => r.fulfill({ json: { data: r.request().url().includes('view=history') ? [] : rows } }));
  await p.route('**/api/**', r => r.request().url().includes('/api/data') ? r.fallback() : r.fulfill({ json: { data: [] } }));
  await p.goto(BASE + '/incident/r2'); await p.waitForTimeout(1000);
  await p.click('[data-testid=print-report]'); await p.waitForTimeout(1000);
  check('report route', p.url().endsWith('/incident/r2/report'));
  check('sheet shown', await p.locator('[data-testid=report-sheet]').count() === 1);
  check('no app header/menu on the report', await p.locator('header.fixed, aside').count() === 0);
  check('event id in the header box', (await p.locator('[data-testid=report-event-id]').innerText()).includes('EVT-20261210-AB12C'));
  const body = await p.locator('[data-testid=report-entries] tbody tr').allInnerTexts();
  check('both entries of the event, in order', body.length === 2 && body[0].includes('QC ไม่ผ่าน') && body[1].includes('น้ำประปา'));
  check('scores 12 and 6', body[0].includes('12') && body[1].includes('6'));
  const sheet = await p.locator('[data-testid=report-sheet]').innerText();
  check('details, correction and checkbox shown', sheet.includes('QC glucose') && sheet.includes('ใช้น้ำสำรอง') && sheet.includes('☑ Near Miss'));
  check('three signature blocks, recorder named', await p.locator('[data-testid=report-signatures] > div').count() === 3 && (await p.locator('[data-testid=report-signatures]').innerText()).includes('วัลดี สังแก้ว'));
  check('print button present', await p.locator('[data-testid=print-now]').count() === 1);
  await p.screenshot({ path: SHOTS + `/report-${W}.png`, fullPage: true });
  if (W > 900) {
    await p.emulateMedia({ media: 'print' });
    check('toolbar hidden in print', !(await p.locator('[data-testid=print-now]').isVisible()));
    await p.pdf({ path: SHOTS + '/report.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
  }
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
