/** Sends one Telegram message. When the group was upgraded to a supergroup, Telegram answers with the new chat id:
 *  send again there and report it, so the owner can update TELEGRAM_CHAT_ID. (Kept identical in every api/ file that sends.) */
export async function postTelegram(botToken: string, chatId: string, payload: Record<string, unknown>, fetchFn: typeof fetch = fetch): Promise<{ chatId: string; migratedTo: string | null }> {
  const send = async (id: string) => {
    const response = await fetchFn(`https://api.telegram.org/bot${botToken}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: id, ...payload }) });
    return { ok: response.ok, data: await response.json().catch(() => ({})) as any };
  };
  const first = await send(chatId);
  if (first.ok) return { chatId, migratedTo: null };
  const migrated = first.data?.parameters?.migrate_to_chat_id;
  if (!migrated) throw new Error(first.data?.description || 'Telegram send failed');
  const newId = String(migrated);
  const second = await send(newId);
  if (!second.ok) throw Object.assign(new Error(second.data?.description || 'Telegram send failed'), { migratedTo: newId });
  return { chatId: newId, migratedTo: newId };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return res.status(500).json({ error: 'Telegram credentials are not configured' });
  try {
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ error: 'Missing message' });
    const appUrl = process.env.APP_URL || 'https://lab-incident.vercel.app/';
    const sent = await postTelegram(botToken, chatId, { text: message, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'เปิดระบบ Lab Incident', url: appUrl }]] } });
    return res.status(200).json({ success: true, migratedChatId: sent.migratedTo });
  } catch (error: any) {
    console.error('Telegram notification error:', error);
    return res.status(500).json({ error: error.message || 'Telegram notification failed', migratedChatId: error.migratedTo || null });
  }
}
