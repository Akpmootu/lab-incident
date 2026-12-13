import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatsFromUpdates } from '../../api/notify.ts';

test('chatsFromUpdates lists each group the bot has seen once, newest title, groups first', () => {
  const updates = [
    { update_id: 1, my_chat_member: { chat: { id: -4291546267, title: 'Lab old', type: 'group' } } },
    { update_id: 2, message: { chat: { id: 555, first_name: 'Mootu', type: 'private' } } },
    { update_id: 3, message: { chat: { id: -1009876543210, title: 'Lab Risk', type: 'supergroup' }, migrate_from_chat_id: -4291546267 } },
    { update_id: 4, message: { chat: { id: -1009876543210, title: 'Lab Risk 2026', type: 'supergroup' } } },
    { update_id: 5, channel_post: { chat: { id: -1001111111111, title: 'Announcements', type: 'channel' } } },
  ];
  assert.deepEqual(chatsFromUpdates(updates), [
    { id: '-1009876543210', title: 'Lab Risk 2026', type: 'supergroup' },
    { id: '-4291546267', title: 'Lab old', type: 'group' },
    { id: '-1001111111111', title: 'Announcements', type: 'channel' },
    { id: '555', title: 'Mootu', type: 'private' },
  ]);
});

test('chatsFromUpdates handles no updates', () => {
  assert.deepEqual(chatsFromUpdates([]), []);
});
