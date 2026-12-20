// Data table: row print opens the report and prints; "print all" zips one PDF per filtered event.
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const { chromium } = require('playwright');
const JSZip = require(require('path').join(__dirname, '../../node_modules/jszip'));
const fails = [];
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };
const base = { created_at: '2026-12-10T03:15:00.000Z', incident_date: '2026-12-10', group_type: 'Near Miss', process_type: 'Analytical', incident_details: 'รายละเอียด', responsible_person: 'วัลดี สังแก้ว', other_risk_item: '', guideline: '', initial_response: 'แก้ไขแล้ว', causing_department: 'LAB', risk_type: 'Clinic', impact_level: 'C', likelihood: 2 };
const rows = [
  { ...base, id: 'a1', event_id: 'EVT-A', entry_no: 1, risk_items: ['สิ่งส่งตรวจ Hemolysis'] },
  { ...base, id: 'a2', event_id: 'EVT-A', entry_no: 2, risk_items: ['ไม่มีตัวอย่างส่งตรวจ'] },
  { ...base, id: 'b1', event_id: 'EVT-B', entry_no: 1, risk_items: ['เอกสารสูญหาย'], incident_date: '2026-11-02' },
  { ...base, id: 'c1', event_id: '', entry_no: '', risk_items: ['น้ำประปาไม่ไหล'], incident_date: '2026-10-05' },
];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); fails.push('pageerror'); });
  await ctx.route('**/api/data**', r => r.fulfill({ json: { data: r.request().url().includes('view=') ? [] : rows } }));
  await ctx.route('**/api/notify**', r => r.fulfill({ json: { data: [] } }));
  await ctx.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed += 1; }; });
  await p.goto(BASE + '/data'); await p.waitForTimeout(1500);
  check('print button on every row', await p.locator('[data-testid=row-print]').count() === 4);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-testid=row-print]').first().click()]);
  await tab.waitForLoadState(); await tab.waitForTimeout(2500);
  check('row print opens the report page', /\/incident\/[^/]+\/report\?print=1$/.test(tab.url()));
  check('report page prints by itself', (await tab.evaluate(() => window.__printed)) === 1);
  await tab.close();
  await p.click('[data-testid=print-all]'); await p.waitForTimeout(400);
  check('confirm dialog counts 3 events', (await p.locator('.swal2-html-container').innerText()).includes('3'));
  const [download] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click('.swal2-confirm')]);
  const zipPath = require('os').tmpdir() + '/print-all.zip'; await download.saveAs(zipPath);
  const zip = await JSZip.loadAsync(require('fs').readFileSync(zipPath));
  const names = Object.keys(zip.files).sort();
  console.log(names.join(' | '));
  check('zip has one PDF per event (3)', names.length === 3 && names.every(n => n.endsWith('.pdf')));
  const first = await zip.file(names.find(n => n.includes('EVT-A'))).async('uint8array');
  check('files are real PDFs', Buffer.from(first.subarray(0, 5)).toString() === '%PDF-');
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
