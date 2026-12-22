// Nothing on the printed report may stick out of its frame: phone and desktop, on screen and in print,
// with long item names, departments and unbroken text. Every page, exported or printed, is A4 (official forms).
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const fails = [];
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };
const base = { created_at: '2026-12-22T16:35:00.000Z', incident_date: '2026-12-14', group_type: 'Miss', process_type: 'Pre-analytical', incident_details: 'รายละเอียดตัวอย่าง https://example.com/' + 'a'.repeat(160), responsible_person: 'ชื่อตัวอย่าง นามสกุลตัวอย่างที่ยาวมาก', other_risk_item: '', event_id: 'EVT-FIT', likelihood: 1, causing_department: 'LAB' };
const rows = [
  { ...base, id: 'f1', entry_no: 1, risk_type: 'Clinic', impact_level: 'C', risk_items: ['เจาะเลือดผิดคน/สลับคน'], initial_response: 'แก้ไขแล้ว' },
  { ...base, id: 'f2', entry_no: 2, risk_type: 'Non-clinic', impact_level: '1', risk_items: ['สิ้นเปลืองอุปกรณ์/ทรัพยากร/งบประมาณ และเวลาโดยไม่จำเป็น'], initial_response: 'b'.repeat(200) },
  { ...base, id: 'f3', entry_no: 3, risk_type: 'Clinic', impact_level: 'E', likelihood: 5, risk_items: [], other_risk_item: 'C'.repeat(90), causing_department: 'กลุ่มงานการพยาบาลผู้ป่วยอุบัติเหตุและฉุกเฉิน', initial_response: 'แก้ไขแล้ว' },
  { ...base, id: 'f4', entry_no: 4, risk_type: 'Clinic', impact_level: 'C', likelihood: '', risk_items: ['สิ่งส่งตรวจเก็บในภาชนะที่ไม่ถูกต้อง,ใช้สารกันเลือดแข็งไม่ถูกต้อง,สัดส่วนของปริมาณเลือดต่อสารกันเลือดแข็งไม่ถูกต้อง'], causing_department: 'Laboratory-Department', initial_response: '' },
];
/** Elements (or their text) reaching past the padding edge of the frame, or past their own table cell. */
const outside = (page) => page.evaluate(() => {
  const content = document.querySelector('.report-content'); const bad = [];
  const right = (el) => { const range = document.createRange(); range.selectNodeContents(el); return Math.max(el.getBoundingClientRect().right, range.getBoundingClientRect().right); };
  for (const el of content.querySelectorAll('*')) {
    const frame = el.closest('td, th') || el.parentElement.closest('.report-section') || content;
    if (right(el) > frame.getBoundingClientRect().right + 1) bad.push(`${el.tagName}:${(el.textContent || '').slice(0, 20)}`);
  }
  for (const table of content.querySelectorAll('table')) if (right(table) > table.parentElement.getBoundingClientRect().right + 1) bad.push('TABLE');
  return [...new Set(bad)];
});
/** Every page of the PDF is A4 portrait: 210 × 297 mm = 595.28 × 841.89 pt. */
const allA4 = (file) => {
  const boxes = [...require('fs').readFileSync(file).toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/g)].map(m => m.slice(1).map(Number));
  return boxes.length > 0 && boxes.every(([x, y, w, h]) => Math.abs(w - x - 595.28) < 1.5 && Math.abs(h - y - 841.89) < 1.5);
};
(async () => {
  const b = await chromium.launch();
  await Promise.all([390, 1300].map(async (width) => {
    const p = await b.newPage({ viewport: { width, height: 900 } });
    p.on('pageerror', e => { console.log('pageerror', e.message); fails.push('pageerror'); });
    await p.route('**/api/**', r => r.fulfill({ json: { data: r.request().url().includes('/api/data') && !r.request().url().includes('view=') ? rows : [] } }));
    await p.goto(BASE + '/incident/f1/report'); await p.waitForSelector('[data-testid=report-entries]'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
    const screen = await outside(p);
    check(`${width}px screen: everything inside the frame ${screen.slice(0, 4).join(' | ')}`, screen.length === 0);
    await p.screenshot({ path: SHOTS + `/report-fit-${width}.png`, fullPage: true });
    const [download] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('[data-testid=export-pdf]')]);
    await download.saveAs(SHOTS + `/report-fit-${width}.pdf`);
    check(`${width}px Export PDF: every page is A4`, allA4(SHOTS + `/report-fit-${width}.pdf`));
    await p.emulateMedia({ media: 'print' });
    const print = await outside(p);
    check(`${width}px print: everything inside the frame ${print.slice(0, 4).join(' | ')}`, print.length === 0);
    // No format given: the default is Letter, so A4 here comes from the page's own @page rule.
    await p.pdf({ path: SHOTS + `/report-fit-print-${width}.pdf`, preferCSSPageSize: true, printBackground: true });
    check(`${width}px browser print: every page is A4`, allA4(SHOTS + `/report-fit-print-${width}.pdf`));
  }));
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
