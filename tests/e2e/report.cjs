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
  check('no event number on the form', !(await p.locator('[data-testid=report-sheet]').innerText()).includes('EVT-20261210-AB12C'));
  check('hospital logo', (await p.locator('[data-testid=report-sheet] img[alt="โรงพยาบาลกงหรา"]').evaluate(img => img.naturalWidth)) > 0);
  const qr = await p.locator('[data-testid=report-qr]').getAttribute('src');
  check('QR code image', qr && qr.startsWith('data:image/png'));
  const body = await p.locator('[data-testid=report-entries] tbody tr').allInnerTexts();
  check('both entries of the event, in order', body.length === 2 && body[0].includes('QC ไม่ผ่าน') && body[1].includes('น้ำประปา'));
  check('scores 12 and 6', body[0].includes('12') && body[1].includes('6'));
  const sheet = await p.locator('[data-testid=report-sheet]').innerText();
  check('details and correction shown', sheet.includes('QC glucose') && sheet.includes('ใช้น้ำสำรอง'));
  check('group type as text, no checkbox', (await p.locator('[data-testid=report-group]').innerText()).trim() === 'Near Miss' && !sheet.includes('☐'));
  check('no Phase, no RCA section', !sheet.includes('Phase') && !sheet.includes('Root cause'));
  const sigText = await p.locator('[data-testid=report-signatures]').innerText();
  check('two signature blocks: responsible person and head of group', await p.locator('[data-testid=report-signatures] > div').count() === 2 && sigText.includes('ผู้รับผิดชอบงาน') && sigText.includes('หัวหน้ากลุ่มงานเทคนิคการแพทย์') && !sigText.includes('ผู้บันทึกรายงาน'));
  check('recorder named once in the info table', sheet.includes('ผู้บันทึกรายงาน') && sheet.includes('วัลดี สังแก้ว'));
  check('no print time in the footer', !sheet.includes('พิมพ์เมื่อ'));
  const paper = await p.locator('[data-testid=report-sheet]').evaluate(el => { const r = el.getBoundingClientRect(); const z = Number(el.style.zoom || 1); return { w: r.width / z, h: r.height / z }; });
  if (W > 900) check('paper is A4 width 210mm (≈794px) and at least 297mm tall', Math.abs(paper.w - 793.7) < 2 && paper.h >= 1121);
  const sig = await p.locator('[data-testid=report-signatures]').boundingBox(); const corr = await p.locator('text=การแก้ไขเบื้องต้น').boundingBox();
  check('signatures follow the content (not pinned to the page bottom)', sig.y - corr.y < 500);
  check('print button present', await p.locator('[data-testid=print-now]').count() === 1);
  await p.screenshot({ path: SHOTS + `/report-${W}.png`, fullPage: true });
  if (W > 900) {
    const [download] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('[data-testid=export-pdf]')]);
    const pdfPath = SHOTS + '/export.pdf'; await download.saveAs(pdfPath);
    const head = require('fs').readFileSync(pdfPath).subarray(0, 5).toString();
    check('Export PDF downloads a PDF named after the event', head === '%PDF-' && download.suggestedFilename().endsWith('EVT-20261210-AB12C.pdf'));
    await p.emulateMedia({ media: 'print' });
    check('toolbar hidden in print', !(await p.locator('[data-testid=print-now]').isVisible()));
    await p.pdf({ path: SHOTS + '/report.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
  }
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
