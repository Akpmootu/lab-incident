import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signSession, readSession, adminEmails, sessionCookie } from '../../api/auth.ts';

process.env.ADMIN_SESSION_SECRET = 'test-secret';
process.env.ADMIN_EMAILS = 'Admin@Example.com, other@example.com';
const now = 1_800_000_000_000;

test('adminEmails reads a comma list, lower-cased', () => {
  assert.deepEqual(adminEmails(), ['admin@example.com', 'other@example.com']);
});

test('a signed session reads back its email until it expires', () => {
  const token = signSession('admin@example.com', now);
  assert.equal(readSession(`a=1; lab_admin=${token}; b=2`, now + 1000), 'admin@example.com');
  assert.equal(readSession(`lab_admin=${token}`, now + 13 * 3600 * 1000), null, 'expired after 12 h');
});

test('a tampered or foreign session is refused', () => {
  const token = signSession('admin@example.com', now);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ e: 'other@example.com', x: now + 1e9 })).toString('base64url');
  assert.equal(readSession(`lab_admin=${forged}.${sig}`, now), null);
  assert.equal(readSession(`lab_admin=${body}.AAAA`, now), null);
  assert.equal(readSession('', now), null);
});

test('a session stops working once the email is removed from ADMIN_EMAILS', () => {
  const token = signSession('other@example.com', now);
  process.env.ADMIN_EMAILS = 'admin@example.com';
  assert.equal(readSession(`lab_admin=${token}`, now), null);
  process.env.ADMIN_EMAILS = 'Admin@Example.com, other@example.com';
});

test('session cookie is HttpOnly, Secure, SameSite=Lax and scoped to the site', () => {
  const cookie = sessionCookie('abc');
  for (const part of ['lab_admin=abc', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=43200']) assert.ok(cookie.includes(part), part);
  assert.ok(sessionCookie('').includes('Max-Age=0'));
});

const fakeRes = () => { const r: any = { code: 0, body: null, headers: {} as Record<string, string> }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: unknown) => { r.body = b; return r; }; r.setHeader = (k: string, v: string) => { r.headers[k] = v; }; return r; };

test('the admin session block is identical in every api file that uses it', async () => {
  const { readFileSync } = await import('node:fs');
  const block = (file: string) => { const s = readFileSync(file, 'utf8'); const a = s.indexOf('// --- admin session'); const b = s.indexOf('// --- end admin session ---'); assert.ok(a >= 0 && b > a, `${file} has the block`); return s.slice(a, b); };
  const auth = block('api/auth.ts');
  assert.equal(block('api/data.ts'), auth);
  assert.equal(block('api/notify.ts'), auth);
});

test('saving settings and the Telegram chat lookup need an admin session', async () => {
  const { default: data } = await import('../../api/data.ts');
  const { default: notify } = await import('../../api/notify.ts');
  const put = fakeRes();
  await data({ method: 'PUT', query: { view: 'settings' }, headers: {}, body: { enabled: false } }, put);
  assert.equal(put.code, 401);
  const chats = fakeRes();
  await notify({ method: 'GET', query: { view: 'chats' }, headers: {} }, chats);
  assert.equal(chats.code, 401);
});

test('config says which sign-in methods are set up', async () => {
  const { default: auth } = await import('../../api/auth.ts');
  delete process.env.GOOGLE_OAUTH_CLIENT_ID;
  process.env.ADMIN_PASSWORD = 'correct-horse-battery';
  const res = fakeRes();
  await auth({ method: 'GET', query: { view: 'config' }, headers: {} }, res);
  assert.deepEqual(res.body.data, { clientId: '', google: false, password: true, configured: true });
  delete process.env.ADMIN_PASSWORD;
  const none = fakeRes();
  await auth({ method: 'GET', query: { view: 'config' }, headers: {} }, none);
  assert.deepEqual(none.body.data, { clientId: '', google: false, password: false, configured: false });
});

test('the temporary password signs in as the first admin email', async () => {
  const { default: auth } = await import('../../api/auth.ts');
  process.env.ADMIN_PASSWORD = 'correct-horse-battery';
  const ok = fakeRes();
  await auth({ method: 'POST', query: {}, headers: {}, body: { password: 'correct-horse-battery' } }, ok);
  assert.equal(ok.code, 200);
  assert.equal(ok.body.data.email, 'admin@example.com');
  const token = ok.headers['Set-Cookie'].split(';')[0].slice('lab_admin='.length);
  assert.equal(readSession(`lab_admin=${token}`), 'admin@example.com');

  for (const password of ['wrong', '', 'correct-horse-battery ']) {
    const bad = fakeRes();
    await auth({ method: 'POST', query: {}, headers: {}, body: { password } }, bad);
    assert.equal(bad.code, 401, `refuses ${JSON.stringify(password)}`);
    assert.equal(bad.headers['Set-Cookie'], undefined);
  }
  delete process.env.ADMIN_PASSWORD;
});

test('password sign-in is refused when ADMIN_PASSWORD is not set', async () => {
  const { default: auth } = await import('../../api/auth.ts');
  delete process.env.ADMIN_PASSWORD;
  const res = fakeRes();
  await auth({ method: 'POST', query: {}, headers: {}, body: { password: '' } }, res);
  assert.equal(res.code, 503);
  assert.equal(res.headers['Set-Cookie'], undefined);
});
