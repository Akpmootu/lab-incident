const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const fails = []; const check = (n, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) fails.push(n); };
async function fill(p) {
  await p.click('[data-testid=group-Miss]'); await p.click('[data-testid=process-Analytical]');
  const c = p.locator('[data-testid=entry-card]').first();
  await c.locator('[role=radio]').first().click(); await c.locator('[name=incident_details]').fill('x'); await c.locator('[name=initial_response]').fill('y');
  await c.locator('[data-testid=impact-C]').click(); await c.locator('[data-testid=likelihood-2]').click(); await c.locator('[data-testid=dept-LAB]').click();
  await p.click('[data-testid="person-นลิน ฤทธิ์โต"]');
}
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const posts = [];
  await ctx.route('**/api/data**', async r => { if (r.request().method() === 'POST') { posts.push(r.request().postDataJSON().entries.map(e => e.event_id)[0]); await new Promise(res => setTimeout(res, 800)); return r.fulfill({ status: 201, json: { data: [] } }); } return r.fulfill({ json: { data: [] } }); });
  await ctx.route('**/api/notify**', r => r.fulfill({ json: {} }));
  const p1 = await ctx.newPage(); await p1.goto(BASE + '/report'); await p1.evaluate(() => localStorage.clear()); await p1.reload(); await p1.waitForTimeout(600);
  await fill(p1); await p1.waitForTimeout(300);
  // same-moment double click
  await p1.click('[data-testid=review-button]'); await p1.waitForTimeout(300);
  await p1.evaluate(() => { const btn = document.querySelector('[data-testid=confirm-save]'); btn.click(); btn.click(); }); await p1.waitForTimeout(1500);
  check('double click sends one POST', posts.length === 1);
  // two tabs holding the same draft submit the same event id
  posts.length = 0;
  await p1.click('text=บันทึกเหตุการณ์ใหม่'); await p1.waitForTimeout(300); await fill(p1); await p1.waitForTimeout(300);
  const p2 = await ctx.newPage(); await p2.goto(BASE + '/report'); await p2.waitForTimeout(800);
  await p1.click('[data-testid=review-button]'); await p2.click('[data-testid=review-button]'); await p1.waitForTimeout(300);
  await Promise.all([p1.click('[data-testid=confirm-save]'), p2.click('[data-testid=confirm-save]')]); await p1.waitForTimeout(1500);
  check('two tabs use one event id', posts.length === 2 && posts[0] === posts[1]);
  console.log(JSON.stringify(posts), fails.length ? 'RESULT FAIL' : 'RESULT PASS'); await b.close(); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('RESULT ERROR', e.message.split('\n')[0]); process.exit(1); });
