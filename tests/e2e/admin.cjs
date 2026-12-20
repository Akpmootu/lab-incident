// Governance pages live under /admin behind Google sign-in (GIS script and /api/auth are mocked).
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR || require('os').tmpdir();
const { chromium } = require('playwright');
const fails = [];
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };
const FAKE_GIS = `window.google = { accounts: { id: {
  initialize(o) { window.__gis = o; },
  renderButton(el) { const b = document.createElement('button'); b.textContent = 'Sign in with Google'; b.dataset.testid = 'fake-google'; b.onclick = () => window.__gis.callback({ credential: 'fake-id-token' }); el.appendChild(b); },
} } };`;
(async () => {
  const b = await chromium.launch();
  // The app's service worker would fetch the Google script itself, past page.route: block it here.
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, serviceWorkers: 'block' })).newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); fails.push('pageerror'); });
  let signedIn = false, configured = false, posted = null;
  await p.route(/accounts\.google\.com\/gsi\/client/, r => r.fulfill({ contentType: 'text/javascript', body: FAKE_GIS }));
  await p.route('**/api/auth**', r => {
    const req = r.request(); const url = req.url();
    if (url.includes('view=config')) return r.fulfill({ json: { data: { clientId: configured ? 'client.apps.googleusercontent.com' : '', configured } } });
    if (req.method() === 'POST') { posted = req.postDataJSON(); signedIn = true; return r.fulfill({ json: { data: { email: 'admin@example.com' } } }); }
    if (req.method() === 'DELETE') { signedIn = false; return r.fulfill({ json: { success: true } }); }
    return signedIn ? r.fulfill({ json: { data: { email: 'admin@example.com' } } }) : r.fulfill({ status: 401, json: { error: 'no' } });
  });
  await p.route('**/api/data**', r => r.fulfill({ json: { data: [] } }));
  await p.route('**/api/notify**', r => r.fulfill({ json: { success: true } }));

  await p.goto(BASE + '/'); await p.waitForTimeout(800);
  const nav = await p.locator('aside nav').innerText();
  check('sidebar has Admin, not the governance items', nav.includes('Admin') && !nav.includes('Audit Log') && !nav.includes('Notification Settings') && !nav.includes('การกำกับดูแล'));

  await p.goto(BASE + '/admin'); await p.waitForTimeout(800);
  check('not configured: login card explains the missing settings', await p.locator('[data-testid=admin-not-configured]').count() === 1);

  configured = true;
  await p.goto(BASE + '/audit'); await p.waitForTimeout(1000);
  check('old /audit redirects to /admin/audit', p.url().endsWith('/admin/audit'));
  check('signed out: admin page shows the login card, not the tool', await p.locator('[data-testid=admin-login]').count() === 1 && await p.locator('[data-testid=admin-bar]').count() === 0);
  await p.screenshot({ path: SHOTS + '/admin-login.png' });
  await p.click('[data-testid=fake-google]'); await p.waitForTimeout(800);
  check('Google credential is sent to /api/auth', posted && posted.credential === 'fake-id-token');
  check('signed in: admin bar with email and the tool', (await p.locator('[data-testid=admin-email]').innerText()).includes('admin@example.com'));

  await p.goto(BASE + '/admin'); await p.waitForTimeout(800);
  check('admin home lists the three tools', await p.locator('[data-testid=admin-tool]').count() === 3);
  await p.screenshot({ path: SHOTS + '/admin-home.png' });
  await p.goto(BASE + '/system-status'); await p.waitForTimeout(800);
  check('old /system-status redirects and opens for the admin', p.url().endsWith('/admin/system-status') && await p.locator('[data-testid=admin-bar]').count() === 1);
  await p.click('[data-testid=admin-logout]'); await p.waitForTimeout(800);
  check('logout returns to the login card', await p.locator('[data-testid=admin-login]').count() === 1);
  await b.close();
  console.log('RESULT ' + (fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'));
  process.exit(fails.length ? 1 : 0);
})();
