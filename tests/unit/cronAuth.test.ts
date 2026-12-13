import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cronAuthError as weekly } from '../../api/weekly-summary.ts';
import { cronAuthError as daily } from '../../api/daily-reminder.ts';

for (const [name, cronAuthError] of [['weekly', weekly], ['daily', daily]] as const) {
  test(`${name}: with CRON_SECRET only the matching bearer token passes`, () => {
    const env = { CRON_SECRET: 's3', VERCEL: '1' };
    assert.equal(cronAuthError({ authorization: 'Bearer s3' }, env), null);
    assert.equal(cronAuthError({ authorization: 'Bearer nope' }, env), 'Unauthorized');
    assert.equal(cronAuthError({ 'user-agent': 'vercel-cron/1.0' }, env), 'Unauthorized');
  });
  test(`${name}: on Vercel without CRON_SECRET a faked vercel-cron user-agent is refused`, () => {
    assert.match(String(cronAuthError({ 'user-agent': 'vercel-cron/1.0' }, { VERCEL: '1' })), /CRON_SECRET/);
    assert.match(String(cronAuthError({}, { NODE_ENV: 'production' })), /CRON_SECRET/);
  });
  test(`${name}: local development runs without a secret`, () => {
    assert.equal(cronAuthError({}, {}), null);
  });
}
