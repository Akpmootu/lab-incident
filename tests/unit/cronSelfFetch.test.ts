import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selfFetchTarget as weeklyTarget, readAppJson as weeklyRead } from '../../api/weekly-summary.ts';
import { selfFetchTarget as dailyTarget, readAppJson as dailyRead } from '../../api/daily-reminder.ts';

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const htmlResponse = (status = 401) => new Response('<!DOCTYPE html><html>Authentication Required</html>', { status, headers: { 'content-type': 'text/html' } });

for (const [name, selfFetchTarget, readAppJson] of [['weekly', weeklyTarget, weeklyRead], ['daily', dailyTarget, dailyRead]] as const) {
  test(`${name}: reads /api/data from the production domain, not the protected deployment host`, () => {
    const target = selfFetchTarget({ VERCEL_PROJECT_PRODUCTION_URL: 'lab-incident.vercel.app' }, 'lab-incident-abc123-team.vercel.app');
    assert.equal(target.origin, 'https://lab-incident.vercel.app');
    assert.deepEqual(target.headers, {});
  });
  test(`${name}: falls back to the request host, then the known domain`, () => {
    assert.equal(selfFetchTarget({}, 'localhost:3000').origin, 'https://localhost:3000');
    assert.equal(selfFetchTarget({}, undefined).origin, 'https://lab-incident.vercel.app');
  });
  test(`${name}: sends the protection bypass header when Vercel provides one`, () => {
    const target = selfFetchTarget({ VERCEL_PROJECT_PRODUCTION_URL: 'lab-incident.vercel.app', VERCEL_AUTOMATION_BYPASS_SECRET: 'bp' }, 'x');
    assert.deepEqual(target.headers, { 'x-vercel-protection-bypass': 'bp' });
  });
  test(`${name}: an HTML page (deployment protection) gives a clear error instead of a JSON SyntaxError`, async () => {
    await assert.rejects(readAppJson(htmlResponse(), '/api/data'), /\/api\/data returned 401 text\/html/);
    await assert.rejects(readAppJson(jsonResponse({ error: 'x' }, 500), '/api/data'), /returned 500/);
    assert.deepEqual(await readAppJson(jsonResponse({ data: [1] }), '/api/data'), { data: [1] });
  });
}
