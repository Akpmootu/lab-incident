const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 1000 } });
  p.on('pageerror', e => console.log('pageerror', e.message));
  const d = new Date(); const iso = d.toISOString().slice(0, 10);
  const rows = [
    { id: 'a', incident_date: iso, risk_type: 'Clinic', risk_items: ['สิ่งส่งตรวจ Hemolysis'], impact_level: 'E', likelihood: '3' },
    { id: 'b', incident_date: iso, risk_type: 'Clinic', risk_items: ['สิ่งส่งตรวจ Hemolysis'], impact_level: 'E', likelihood: '3' },
    { id: 'c', incident_date: iso, risk_type: 'Non-clinic', risk_items: ['น้ำประปาไม่ไหล'], impact_level: '0', likelihood: '1' },
    { id: 'e', incident_date: iso, risk_type: 'Clinic', risk_items: [], other_risk_item: 'ฉลากหลุด', impact_level: 'I', likelihood: '5' },
  ];
  await p.route('**/api/data**', r => r.fulfill({ json: { data: rows } }));
  await p.goto(BASE + '/risk-matrix'); await p.waitForTimeout(1200);
  const cell = (l, c) => p.locator(`button[aria-label^="Likelihood ${l} × Consequence ${c} ="]`).first().getAttribute('aria-label');
  const before = [await cell(3, 4), await cell(1, 1), await cell(5, 5)];
  const sel = p.locator('[data-testid=item-filter]');
  const options = await sel.locator('option').allInnerTexts();
  await sel.selectOption('สิ่งส่งตรวจ Hemolysis'); await p.waitForTimeout(300);
  const after = [await cell(3, 4), await cell(1, 1), await cell(5, 5)];
  await sel.selectOption('ฉลากหลุด'); await p.waitForTimeout(300);
  const custom = await cell(5, 5);
  await p.screenshot({ path: SHOTS + '/matrix-item.png', fullPage: false });
  await p.click('[data-testid=item-filter-clear]'); await p.waitForTimeout(300);
  const cleared = await cell(1, 1);
  const ok = before[0].includes('2 เหตุการณ์') && after[0].includes('2 เหตุการณ์') && after[1].includes('0 เหตุการณ์') && after[2].includes('0 เหตุการณ์') && custom.includes('1 เหตุการณ์') && cleared.includes('1 เหตุการณ์') && options.some(o => o.includes('สิ่งส่งตรวจ Hemolysis') && o.includes('2'));
  console.log(JSON.stringify({ before, after, custom, cleared, opts: options.length }), ok ? 'RESULT PASS' : 'RESULT FAIL'); await b.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('RESULT ERROR', e.message.split('\n')[0]); process.exit(1); });
