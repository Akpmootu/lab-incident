const APP_URL = `${(process.env.APP_URL || 'https://lab-incident.vercel.app').replace(/\/+$/, '')}/`;
function bangkokDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function bangkokHourMinute() { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); }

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
    if (settings.dailyReminder === false || settings.enabled === false) return res.status(200).json({ success: true, skipped: true });
    if (settings.reminderTime && bangkokHourMinute().slice(0, 2) !== String(settings.reminderTime).slice(0, 2)) return res.status(200).json({ success: true, skipped: true, reason: 'outside_configured_time', configuredTime: settings.reminderTime });
    const today = bangkokDate();
    const todayRows = incidents.filter((item: any) => String(item.incident_date).slice(0, 10) === today);
    const todayCount = todayRows.length;
    const todayEvents = new Set(todayRows.map((item: any) => item.event_id || item.id)).size;
    const unresolved = incidents.filter((item: any) => !item.resolution_status || item.resolution_status === 'Open' || item.resolution_status === 'In Progress');
    const overdue = unresolved.filter((item: any) => item.target_resolution_date && String(item.target_resolution_date).slice(0, 10) < today).length;
    const repeatOverdue = unresolved.filter((item: any) => { if (!item.target_resolution_date) return false; const days = (new Date(`${today}T00:00:00`).getTime() - new Date(`${String(item.target_resolution_date).slice(0, 10)}T00:00:00`).getTime()) / 86400000; return days >= 3; }).length;
    const verifyQueue = incidents.filter((item: any) => item.resolution_status === 'Resolved').length;
    if (todayCount === 0 && settings.notifyEmptyDay === false && overdue === 0 && verifyQueue === 0) return res.status(200).json({ success: true, skipped: true, reason: 'empty_day' });
    const message = `📊 <b>สรุปการกำกับความเสี่ยงประจำวัน</b>\n\n• 🆕 <b>บันทึกใหม่วันนี้:</b> ${todayEvents} เหตุการณ์ (${todayCount} รายการความเสี่ยง)\n• 🔓 <b>ยังไม่ปิด:</b> ${unresolved.length} รายการ\n• ⏰ <b>เกินกำหนด SLA:</b> ${overdue} รายการ\n• 🔁 <b>เกิน SLA ต่อเนื่อง ≥3 วัน:</b> ${repeatOverdue} รายการ\n• 🔎 <b>รอการ Verify:</b> ${verifyQueue} รายการ\n\n${todayCount === 0 ? '💡 หากพบเหตุการณ์ความเสี่ยง กรุณาบันทึกข้อมูลผ่านระบบ' : '👉 กรุณาตรวจสอบความครบถ้วนและดำเนินการรายการค้างตามลำดับ'}`;
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
    const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
    if (!botToken || !chatId) throw new Error('Telegram credentials are not configured');
    const sent = await postTelegram(botToken, chatId, { text: message, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'เปิดระบบ Lab Incident', url: APP_URL }], [{ text: `ดูรายการเกิน SLA (${overdue})`, url: `${APP_URL}data?status=open` }, { text: `ดูรายการรอ Verify (${verifyQueue})`, url: `${APP_URL}data?status=Resolved` }]] } });
    if (sent.migratedTo) console.warn(`Telegram group moved: set TELEGRAM_CHAT_ID=${sent.migratedTo}`);
    return res.status(200).json({ success: true, date: today, todayCount, overdue, repeatOverdue, verifyQueue, migratedChatId: sent.migratedTo });
  } catch (error: any) {
    console.error('Daily reminder error:', error);
    return res.status(500).json({ error: error.message || 'Daily reminder failed' });
  }
}
