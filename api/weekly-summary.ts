// Weekly Telegram summary (Vercel Cron, Monday 08:00 Asia/Bangkok). Self-contained: Vercel functions here import nothing from src/.
type Row = Record<string, any>;

const DEGREES = [
  { key: 'Extreme', th: 'สูงมาก', icon: '🔴', min: 20 },
  { key: 'High', th: 'สูง', icon: '🟠', min: 10 },
  { key: 'Medium', th: 'ปานกลาง', icon: '🟡', min: 4 },
  { key: 'Low', th: 'ต่ำ', icon: '🟢', min: 1 },
] as const;

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const shiftDate = (isoDate: string, days: number) => { const d = new Date(`${isoDate}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const thaiShort = (isoDate: string, withYear = false) => new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
const itemsOf = (row: Row): string[] => [...(Array.isArray(row.risk_items) ? row.risk_items : []), String(row.other_risk_item || '').trim()].filter(Boolean);

/** Summary of the 7 days before `today` (YYYY-MM-DD, Bangkok date). */
export function buildWeeklySummary(rows: Row[], today: string): { text: string; total: number; events: number } {
  const start = shiftDate(today, -7);
  const end = shiftDate(today, -1);
  const week = rows.filter((row) => { const date = String(row.incident_date || '').slice(0, 10); return date >= start && date <= end; });
  const events = new Set(week.map((row) => row.event_id || row.id)).size;
  const range = `${thaiShort(start)} – ${thaiShort(end, true)}`;
  const open = rows.filter((row) => !row.resolution_status || row.resolution_status === 'Open' || row.resolution_status === 'In Progress');
  const overdue = open.filter((row) => row.target_resolution_date && String(row.target_resolution_date).slice(0, 10) < today).length;
  const footer = `\n\n📌 <b>ค้างแก้ไขทั้งหมด:</b> ${open.length} รายการ · ⏰ <b>เกินกำหนด:</b> ${overdue} รายการ`;

  if (!week.length) return { text: `📅 <b>สรุปความเสี่ยงรายสัปดาห์</b>\n${range}\n\nไม่มีรายการความเสี่ยงที่บันทึกในสัปดาห์นี้${footer}`, total: 0, events: 0 };

  const degreeCounts = DEGREES.map((degree) => ({ ...degree, count: 0 }));
  let unassessed = 0;
  for (const row of week) {
    const score = Number(row.risk_score);
    const bucket = score ? degreeCounts.find((degree) => score >= degree.min) : undefined;
    if (bucket) bucket.count += 1; else unassessed += 1;
  }
  const itemCounts = new Map<string, number>();
  for (const row of week) for (const item of itemsOf(row)) itemCounts.set(item, (itemCounts.get(item) || 0) + 1);
  const top = [...itemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const degreeLines = degreeCounts.filter((degree) => degree.count).map((degree) => `${degree.icon} ${degree.th}: ${degree.count}`);
  if (unassessed) degreeLines.push(`⚪ ยังไม่ประเมิน: ${unassessed}`);
  const text = `📅 <b>สรุปความเสี่ยงรายสัปดาห์</b>\n${range}\n\n• 🧾 <b>เหตุการณ์:</b> ${events} · <b>รายการความเสี่ยง:</b> ${week.length}\n\n<b>ระดับความเสี่ยง</b>\n${degreeLines.join('\n')}\n\n<b>รายการที่เกิดบ่อย</b>\n${top.map(([item, count], i) => `${i + 1}. ${escapeHtml(item)} — ${count} ครั้ง`).join('\n')}${footer}`;
  return { text, total: week.length, events };
}

function bangkokDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

/** Why this cron call is refused, or null to run it. On Vercel the call must carry `Authorization: Bearer <CRON_SECRET>`
 *  (Vercel Cron adds it when the CRON_SECRET env var is set); a user-agent alone can be faked by anyone. */
export function cronAuthError(headers: Record<string, any> = {}, env: Record<string, string | undefined> = {}): string | null {
  const secret = (env.CRON_SECRET || '').trim();
  if (secret) return headers.authorization === `Bearer ${secret}` ? null : 'Unauthorized';
  if (env.VERCEL || env.NODE_ENV === 'production') return 'CRON_SECRET is not set; add it in the Vercel project environment variables';
  return null; // local development
}

/** Where a cron run reads this app's own /api/data. The request host can be the deployment's own URL, which
 *  Vercel Deployment Protection answers with an HTML sign-in page, so prefer the production domain that
 *  Vercel provides, and send the automation bypass secret when the project has one. */
export function selfFetchTarget(env: Record<string, string | undefined> = {}, host?: string): { origin: string; headers: Record<string, string> } {
  const base = (env.VERCEL_PROJECT_PRODUCTION_URL || host || 'lab-incident.vercel.app').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const bypass = (env.VERCEL_AUTOMATION_BYPASS_SECRET || '').trim();
  return { origin: `https://${base}`, headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {} };
}

/** Parses a JSON answer from /api/data, or throws an error that says what came back (status and content type). */
export async function readAppJson(response: Response, label: string): Promise<any> {
  const type = response.headers.get('content-type') || 'no content-type';
  if (!response.ok || !type.includes('application/json')) throw new Error(`${label} returned ${response.status} ${type.split(';')[0]} instead of JSON (check Deployment Protection and the production domain)`);
  return response.json();
}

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
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const authError = cronAuthError(req.headers, process.env);
  if (authError) return res.status(401).json({ error: authError });
  try {
    const { origin, headers } = selfFetchTarget(process.env, req.headers.host);
    const [incidentResponse, settingsResponse] = await Promise.all([fetch(`${origin}/api/data`, { headers }), fetch(`${origin}/api/data?view=settings`, { headers })]);
    const incidents = (await readAppJson(incidentResponse, '/api/data')).data || [];
    const settings = (await readAppJson(settingsResponse, '/api/data?view=settings')).data || {};
    if (settings.weeklySummary === false || settings.weeklySummary === 'false' || settings.enabled === false) return res.status(200).json({ success: true, skipped: true });
    const summary = buildWeeklySummary(incidents, bangkokDate());
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
    const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
    if (!botToken || !chatId) throw new Error('Telegram credentials are not configured');
    const appUrl = `${(process.env.APP_URL || 'https://lab-incident.vercel.app').replace(/\/+$/, '')}/`;
    const sent = await postTelegram(botToken, chatId, { text: summary.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'ดูแผนผังความเสี่ยง', url: `${appUrl}risk-matrix` }, { text: 'ดูรายการ', url: `${appUrl}data` }]] } });
    if (sent.migratedTo) console.warn(`Telegram group moved: set TELEGRAM_CHAT_ID=${sent.migratedTo}`);
    return res.status(200).json({ success: true, total: summary.total, events: summary.events, migratedChatId: sent.migratedTo });
  } catch (error: any) {
    console.error('Weekly summary error:', error);
    return res.status(500).json({ error: error.message || 'Weekly summary failed' });
  }
}
