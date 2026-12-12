const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 1000 } });
  p.on('pageerror', e => console.log('pageerror', e.message));
  const rows = [{ id: 'r1', event_id: 'EVT-1', entry_no: '1', incident_date: '2026-12-10', risk_items: ['สิ่งส่งตรวจ Hemolysis'], risk_score: '12', risk_level: 'High', impact_level: 'E', group_type: 'Miss', created_at: '2026-12-10T01:00:00Z' },
    { id: 'r2', event_id: 'EVT-1', entry_no: '2', incident_date: '2026-12-10', risk_items: [], other_risk_item: 'ฉลากหลุด', risk_score: '6', risk_level: 'Medium', impact_level: '2', group_type: 'Miss', created_at: '2026-12-10T01:00:00Z' },
    { id: 'r3', incident_date: '2026-12-01', risk_items: ['x'], created_at: '2026-12-01T01:00:00Z' }];
  await p.route('**/api/data**', r => r.fulfill({ json: { data: r.request().url().includes('history') ? [] : rows } }));
  await p.goto(BASE + '/incident/r1'); await p.waitForTimeout(1200);
  const n = await p.locator('[data-testid=sibling-entry]').count();
  const text = n ? await p.locator('[data-testid=sibling-entry]').first().innerText() : '';
  await p.goto(BASE + '/incident/r3'); await p.waitForTimeout(800);
  const legacy = await p.locator('[data-testid=sibling-entry]').count();
  await p.goto(BASE + '/incident/r1'); await p.waitForTimeout(800); await p.screenshot({ path: SHOTS + '/detail.png', fullPage: true });
  const ok = n === 1 && text.includes('ฉลากหลุด') && legacy === 0;
  console.log('siblings', n, JSON.stringify(text.slice(0, 60)), 'legacy', legacy, ok ? 'RESULT PASS' : 'RESULT FAIL'); await b.close(); process.exit(ok ? 0 : 1); })();
