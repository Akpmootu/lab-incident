// Governance pages live under /admin behind Google sign-in or the temporary password (GIS script and /api/auth are mocked).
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
  let signedIn = false, configured = false, passwordOn = false, posted = null;
  await p.route(/accounts\.google\.com\/gsi\/client/, r => r.fulfill({ contentType: 'text/javascript', body: FAKE_GIS }));
  await p.route('**/api/auth**', r => {
    const req = r.request(); const url = req.url();
    if (url.includes('view=config')) return r.fulfill({ json: { data: { clientId: configured ? 'client.apps.googleusercontent.com' : '', google: configured, password: passwordOn, configured: configured || passwordOn } } });
    if (req.method() === 'POST') {
      posted = req.postDataJSON();
      if ('password' in posted && posted.password !== 'right-pass') return r.fulfill({ status: 401, json: { error: 'รหัสผ่านไม่ถูกต้อง' } });
      signedIn = true; return r.fulfill({ json: { data: { email: 'admin@example.com' } } });
    }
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

  // Temporary password only (no Google client yet).
  passwordOn = true;
  await p.goto(BASE + '/admin'); await p.waitForTimeout(800);
  check('password only: form shown, no Google button, no warning', await p.locator('[data-testid=password-form]').count() === 1 && await p.locator('[data-testid=google-button]').count() === 0 && await p.locator('[data-testid=admin-not-configured]').count() === 0);
  check('password only: submit is disabled until something is typed', await p.locator('[data-testid=password-submit]').isDisabled());
  await p.fill('[data-testid=admin-password]', 'wrong'); await p.click('[data-testid=password-submit]'); await p.waitForTimeout(600);
  check('wrong password shows the error and stays signed out', (await p.locator('[role=alert]').innerText()).includes('รหัสผ่านไม่ถูกต้อง') && await p.locator('[data-testid=admin-bar]').count() === 0);
  await p.fill('[data-testid=admin-password]', 'right-pass'); await p.screenshot({ path: SHOTS + '/admin-password.png' });
  await p.press('[data-testid=admin-password]', 'Enter'); await p.waitForTimeout(800);
  check('right password signs in (Enter submits)', posted && posted.password === 'right-pass' && await p.locator('[data-testid=admin-bar]').count() === 1);
  await p.click('[data-testid=admin-logout]'); await p.waitForTimeout(800);

  configured = true;
  await p.goto(BASE + '/admin'); await p.waitForTimeout(800);
  check('both set up: Google button and password form', await p.locator('[data-testid=fake-google]').count() === 1 && await p.locator('[data-testid=password-form]').count() === 1);
  passwordOn = false;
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
