import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postTelegram as fromNotify } from '../../api/notify.ts';
import { postTelegram as fromDaily } from '../../api/daily-reminder.ts';
import { postTelegram as fromWeekly } from '../../api/weekly-summary.ts';
import { postTelegram as fromData } from '../../api/data.ts';

function fakeFetch(responses: { ok: boolean; body: any }[]) {
  const calls: any[] = [];
  const fn = async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body) }); const r = responses[calls.length - 1]; return { ok: r.ok, json: async () => r.body } as any; };
  return { fn, calls };
}
const upgraded = { ok: false, body: { ok: false, error_code: 400, description: 'Bad Request: group chat was upgraded to a supergroup chat', parameters: { migrate_to_chat_id: -1001234567890 } } };

for (const [name, postTelegram] of [['notify', fromNotify], ['daily', fromDaily], ['weekly', fromWeekly], ['data', fromData]] as const) {
  test(`${name}: resends to the supergroup id when the group was upgraded, and reports the new id`, async () => {
    const { fn, calls } = fakeFetch([upgraded, { ok: true, body: { ok: true } }]);
    const result = await postTelegram('TOKEN', '-4291546267', { text: 'hi' }, fn);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].body.chat_id, '-4291546267');
    assert.equal(String(calls[1].body.chat_id), '-1001234567890');
    assert.equal(calls[1].body.text, 'hi');
    assert.deepEqual(result, { chatId: '-1001234567890', migratedTo: '-1001234567890' });
  });

  test(`${name}: when the resend to the supergroup fails, the error still carries the new id`, async () => {
    const { fn } = fakeFetch([upgraded, { ok: false, body: { ok: false, description: 'Forbidden: bot is not a member of the supergroup chat' } }]);
    await assert.rejects(postTelegram('TOKEN', '-4291546267', { text: 'hi' }, fn), (error: any) => /not a member/.test(error.message) && error.migratedTo === '-1001234567890');
  });

  test(`${name}: other Telegram errors are thrown with Telegram's description`, async () => {
    const { fn } = fakeFetch([{ ok: false, body: { ok: false, description: 'Forbidden: bot was kicked' } }]);
    await assert.rejects(postTelegram('TOKEN', '-1', { text: 'hi' }, fn), /bot was kicked/);
  });

  test(`${name}: a normal send makes one call and no migration`, async () => {
    const { fn, calls } = fakeFetch([{ ok: true, body: { ok: true } }]);
    assert.deepEqual(await postTelegram('TOKEN', '-1', { text: 'hi' }, fn), { chatId: '-1', migratedTo: null });
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/botTOKEN\/sendMessage$/);
  });
}
