const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const fails = []; const check = (n, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) fails.push(n); };
async function fill(p) {
  await p.click('[data-testid=group-Miss]'); await p.click('[data-testid=process-Analytical]');
  const c = p.locator('[data-testid=entry-card]').first();
  await c.locator('[role=radio]').first().click(); await p.locator('[name=incident_details]').fill('x'); await c.locator('[name=initial_response]').fill('y');
  await c.locator('[data-testid=impact-C]').click(); await c.locator('[data-testid=likelihood-2]').click(); await c.locator('[data-testid=dept-LAB]').click();
  await p.click('[data-testid="person-นลิน ฤทธิ์โต"]'); await p.click('[data-testid=review-button]'); await p.waitForTimeout(300);
}
(async () => { const b = await chromium.launch();
  // 1. retry after a failed save: no pending copy left, same event id both attempts
  { const p = await b.newPage({ viewport: { width: 1300, height: 1000 } }); const posts = []; let fail = true;
    await p.route('**/api/data**', r => { if (r.request().method() === 'POST') { posts.push(r.request().postDataJSON()); if (fail) { fail = false; return r.fulfill({ status: 500, json: { error: 'boom' } }); } return r.fulfill({ status: 201, json: { data: [] } }); } return r.fulfill({ json: { data: [] } }); });
    await p.route('**/api/notify**', r => r.fulfill({ json: {} }));
    await p.goto(BASE + '/report'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
    check('3. no draft saved for an untouched form', await p.evaluate(() => localStorage.getItem('lab-incident-form-draft')) === null);
    await fill(p); await p.click('[data-testid=confirm-save]'); await p.waitForTimeout(800);
    await p.click('[data-testid=confirm-save]'); await p.waitForTimeout(1000);
    check('1a. pending cleared after successful retry', await p.evaluate(() => localStorage.getItem('lab-incident-pending-submit')) === null);
    check('1b. same event_id on retry', posts.length === 2 && posts[0].entries[0].event_id === posts[1].entries[0].event_id);
    await p.close(); }
  // 1c. auto-flush of pending clears the draft and the form
  { const p = await b.newPage({ viewport: { width: 1300, height: 1000 } }); let posted = 0;
    await p.route('**/api/data**', r => { if (r.request().method() === 'POST') { posted++; return r.fulfill({ status: 201, json: { data: [] } }); } return r.fulfill({ json: { data: [] } }); });
    await p.goto(BASE + '/data'); await p.evaluate(() => { localStorage.clear();
      localStorage.setItem('lab-incident-form-draft', JSON.stringify({ version: 2, header: { incident_date: '2026-12-01', group_type: 'Miss', process_type: 'Analytical', responsible_person: 'x' }, entries: [{ key: 'k1', item: 'สิ่งส่งตรวจ Hemolysis', custom: false, risk_type: 'Clinic', incident_details: 'd', initial_response: 'r', impact_level: 'C', likelihood: '2', causing_department: 'LAB' }] }));
      localStorage.setItem('lab-incident-pending-submit', JSON.stringify({ data: { entries: [{ event_id: 'EVT-X', entry_no: 1 }] } })); });
    await p.goto(BASE + '/report'); await p.waitForTimeout(1200);
    check('1c. flush posts once', posted === 1);
    check('1c. draft cleared after flush', await p.evaluate(() => localStorage.getItem('lab-incident-form-draft')) === null);
    check('1c. user told it was sent', await p.locator('[data-testid=flushed-notice]').count() === 1);
    await p.close(); }
  // 1d. flushed queue sends its Telegram alert; a draft for a newer event is kept
  { const p = await b.newPage({ viewport: { width: 1300, height: 1000 } }); const alerts = [];
    await p.route('**/api/data**', r => { if (r.request().method() === 'POST') return r.fulfill({ status: 201, json: { data: [{ id: 'r1' }] } }); if (r.request().url().includes('view=settings')) return r.fulfill({ json: { data: { enabled: true, notifyMiss: true, notifyNearMiss: true } } }); return r.fulfill({ json: { data: [] } }); });
    await p.route('**/api/notify**', r => { alerts.push(r.request().postDataJSON().message); return r.fulfill({ json: {} }); });
    await p.goto(BASE + '/data'); await p.evaluate(() => { localStorage.clear();
      localStorage.setItem('lab-incident-form-draft', JSON.stringify({ version: 2, eventId: 'EVT-NEW', header: { incident_date: '2026-12-02', group_type: 'Near Miss', process_type: 'Analytical', incident_details: 'newer event', responsible_person: 'x' }, entries: [{ key: 'k1', item: 'สิ่งส่งตรวจ Hemolysis', custom: false, risk_type: 'Clinic', initial_response: 'r', impact_level: 'C', likelihood: '2', causing_department: 'LAB' }] }));
      localStorage.setItem('lab-incident-pending-submit', JSON.stringify({ data: { entries: [{ event_id: 'EVT-OLD', entry_no: 1 }] }, notify: { group_type: 'Miss', message: 'queued alert' } })); });
    await p.goto(BASE + '/report'); await p.waitForTimeout(1200);
    check('1d. queued Telegram alert sent after flush', alerts.length === 1 && alerts[0] === 'queued alert');
    check('1d. draft of a newer event kept', (await p.evaluate(() => JSON.parse(localStorage.getItem('lab-incident-form-draft') || 'null')?.eventId)) === 'EVT-NEW');
    check('1d. form still shows the newer event', (await p.locator('[name=incident_details]').inputValue()) === 'newer event');
    await p.close(); }
  // 1e. retry that hits rows already saved with other values warns the user
  { const p = await b.newPage({ viewport: { width: 1300, height: 1000 } });
    await p.route('**/api/data**', r => { if (r.request().method() === 'POST') return r.fulfill({ status: 200, json: { data: [], duplicate: true, changed: [1] } }); return r.fulfill({ json: { data: [] } }); });
    await p.route('**/api/notify**', r => r.fulfill({ json: {} }));
    await p.goto(BASE + '/report'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
    await fill(p); await p.click('[data-testid=confirm-save]'); await p.waitForTimeout(1000);
    check('1e. changed entries are named on the saved panel', (await p.locator('[data-testid=changed-warning]').innerText().catch(() => '')).includes('รายการที่ 1'));
    await p.close(); }
  // 2. Offline Drafts shows new-shape draft and pending entries
  { const p = await b.newPage({ viewport: { width: 1300, height: 1000 } });
    await p.route('**/api/data**', r => r.fulfill({ json: { data: [] } }));
    await p.goto(BASE + '/offline-drafts'); await p.evaluate(() => { localStorage.clear();
      localStorage.setItem('lab-incident-form-draft', JSON.stringify({ version: 2, header: { incident_date: '2026-12-01', group_type: 'Miss', process_type: 'Analytical', responsible_person: 'x' }, entries: [{ key: 'k1', item: 'สิ่งส่งตรวจ Hemolysis', risk_type: 'Clinic', impact_level: 'C', likelihood: '2' }] }));
      localStorage.setItem('lab-incident-pending-submit', JSON.stringify({ data: { entries: [{ event_id: 'E', entry_no: 1, incident_date: '2026-12-02', risk_items: ['น้ำประปาไม่ไหล'], other_risk_item: '', impact_level: '2', likelihood: 3 }] }, queuedAt: '2026-12-02T01:00:00Z' })); });
    await p.reload(); await p.waitForTimeout(800);
    const body = await p.locator('main').innerText();
    check('2. draft date shown', !body.includes('ยังไม่ระบุวันที่'));
    const previews = p.locator('button:has-text("ดูตัวอย่าง"), button:has-text("Preview"), button:has-text("ดูข้อมูล")');
    const n = await previews.count(); let txt = '';
    for (let i = 0; i < n; i++) { await previews.nth(i).click(); await p.waitForTimeout(200); txt += await p.locator('body').innerText(); await p.keyboard.press('Escape'); const close = p.locator("[aria-label=ปิดตัวอย่าง]"); if (await close.count()) await close.first().click(); await p.waitForTimeout(150); }
    check('2. previews list entry items (no [object Object])', n === 2 && txt.includes('สิ่งส่งตรวจ Hemolysis') && txt.includes('น้ำประปาไม่ไหล') && !txt.includes('[object Object]'));
    await p.close(); }
  // 4. scroll-top button hidden on /report (phone)
  { const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.route('**/api/data**', r => r.fulfill({ json: { data: [] } }));
    await p.goto(BASE + '/report'); await p.waitForTimeout(800); await p.mouse.wheel(0, 2500); await p.waitForTimeout(600);
    check('4. no scroll-top button on /report', await p.locator('button[aria-label="กลับขึ้นด้านบน"]').count() === 0);
    await p.close(); }
  console.log(fails.length ? 'RESULT FAIL ' + fails.length : 'RESULT PASS'); await b.close(); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('RESULT ERROR', e.message.split('\n')[0]); process.exit(1); });
