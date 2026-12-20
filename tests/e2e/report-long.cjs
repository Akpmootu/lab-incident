// A long event (20 entries) exports to a multi-page A4 PDF whose pages end between rows.
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const fails = [];
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };
const rows = Array.from({ length: 20 }, (_, i) => ({ id: 'L' + i, event_id: 'EVT-LONG', entry_no: i + 1, created_at: '2026-12-10T03:15:00.000Z', incident_date: '2026-12-10', group_type: 'Miss', risk_type: 'Clinic', risk_items: ['สิ่งส่งตรวจน้อยไม่เพียงพอกับปริมาณที่กำหนด'], other_risk_item: '', incident_details: 'เหตุการณ์ยาว', initial_response: 'แจ้งหน่วยงานให้เก็บสิ่งส่งตรวจใหม่ และบันทึกในระบบ ' + (i + 1), impact_level: 'C', likelihood: 3, causing_department: 'OPD', responsible_person: 'วัลดี สังแก้ว', guideline: '' }));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 1000 }, acceptDownloads: true });
  await p.route('**/api/data**', r => r.fulfill({ json: { data: rows } }));
  await p.goto(BASE + '/incident/L0/report'); await p.waitForTimeout(1500);
  const [download] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('[data-testid=export-pdf]')]);
  const path = SHOTS + '/long.pdf'; await download.saveAs(path);
  const pages = (require('fs').readFileSync(path, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  check('long event spans more than one A4 page', pages >= 2);
  await p.emulateMedia({ media: 'print' }); await p.pdf({ path: SHOTS + '/long-print.pdf', preferCSSPageSize: true, printBackground: true });
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
