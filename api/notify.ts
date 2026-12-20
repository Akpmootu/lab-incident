import crypto from 'node:crypto';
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

type TelegramChat = { id: string; title: string; type: string };
const CHAT_ORDER = ['supergroup', 'group', 'channel', 'private'];

/** Every chat the bot has seen in getUpdates, once each with its latest title; groups first. */
export function chatsFromUpdates(updates: any[]): TelegramChat[] {
  const seen = new Map<string, TelegramChat>();
  for (const update of updates || []) {
    for (const holder of [update.message, update.edited_message, update.channel_post, update.my_chat_member, update.chat_member, update.callback_query?.message]) {
      const chat = holder?.chat;
      if (!chat?.id) continue;
      const id = String(chat.id);
      const title = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || id;
      seen.set(id, { id, title, type: chat.type || '' });
    }
  }
  const rank = (type: string) => (CHAT_ORDER.indexOf(type) + CHAT_ORDER.length + 1) % (CHAT_ORDER.length + 1);
  return [...seen.values()].map((chat, index) => ({ chat, index })).sort((a, b) => rank(a.chat.type) - rank(b.chat.type) || a.index - b.index).map(({ chat }) => chat);
}

const missingVars = (botToken: string, chatId: string) => [!botToken && 'TELEGRAM_BOT_TOKEN', !chatId && 'TELEGRAM_CHAT_ID'].filter(Boolean);

// --- admin session: keep this block identical in api/auth.ts, api/data.ts and api/notify.ts ---
const MAX_AGE_S = 12 * 3600;

export function adminEmails(): string[] {
  return String(process.env.ADMIN_EMAILS || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
}

function sessionSign(body: string): string {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!secret) throw new Error('Admin session secret is not configured');
  const key = crypto.createHash('sha256').update(`lab-admin-session\n${secret}`).digest();
  return crypto.createHmac('sha256', key).update(body).digest('base64url');
}

/** The admin email of a valid, unexpired `lab_admin` cookie whose email is still in ADMIN_EMAILS; otherwise null. */
export function readSession(cookieHeader: string | undefined, now = Date.now()): string | null {
  const token = String(cookieHeader || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('lab_admin='))?.slice('lab_admin='.length);
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  let expected: Buffer;
  try { expected = Buffer.from(sessionSign(body)); } catch { return null; }
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return typeof e === 'string' && Number(x) > now && adminEmails().includes(e) ? e : null;
  } catch { return null; }
}
// --- end admin session ---

export default async function handler(req: any, res: any) {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

  // GET ?view=chats: which bot the token belongs to and which chats it can see (helps find the right TELEGRAM_CHAT_ID).
  if (req.method === 'GET' && req.query?.view === 'chats') {
    if (!readSession(req.headers?.cookie)) return res.status(401).json({ error: 'ต้องเข้าสู่ระบบผู้ดูแลก่อน' });
    if (!botToken) return res.status(500).json({ error: 'Telegram credentials are not configured', missing: ['TELEGRAM_BOT_TOKEN'] });
    try {
      const call = async (method: string) => { const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`); const data: any = await response.json().catch(() => ({})); if (!response.ok || !data.ok) throw new Error(data.description || `${method} failed`); return data.result; };
      const me = await call('getMe');
      const updates = await call('getUpdates?allowed_updates=%5B%22message%22%2C%22my_chat_member%22%2C%22channel_post%22%5D');
      return res.status(200).json({ bot: { username: me.username, name: me.first_name }, configuredChatId: chatId, chats: chatsFromUpdates(updates) });
    } catch (error: any) {
      return res.status(502).json({ error: error.message || 'Telegram lookup failed' });
    }
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!botToken || !chatId) return res.status(500).json({ error: 'Telegram credentials are not configured', missing: missingVars(botToken, chatId) });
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
