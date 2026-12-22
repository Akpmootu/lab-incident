import { GoogleAuth } from 'google-auth-library';
import crypto, { randomUUID } from 'node:crypto';

export const INCIDENT_HEADERS = ['id', 'incident_date', 'risk_type', 'process_type', 'risk_items', 'other_risk_item', 'incident_details', 'initial_response', 'impact_level', 'group_type', 'guideline', 'created_at', 'causing_department', 'responsible_person', 'resolution_status', 'assigned_at', 'in_progress_at', 'resolved_at', 'verified_at', 'target_resolution_date', 'verified_by', 'verified_role', 'status_reason', 'resolution_note', 'verification_note', 'likelihood', 'consequence', 'risk_score', 'risk_level', 'event_id', 'entry_no'] as const;
const HISTORY_HEADERS = ['id', 'incident_id', 'edited_at', 'edited_by', 'changes'] as const;
const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const INCIDENT_RANGE = 'Incidents!A:AE';
const HISTORY_RANGE = "'Edit History'!A:E";
const SETTINGS_RANGE = 'Settings!A:B';
const DEFAULT_SETTINGS = { enabled: true, notifyNearMiss: true, notifyMiss: true, notifyNoHarm: false, dailyReminder: true, notifyEmptyDay: true, reminderTime: '08:00', weeklySummary: true };

type Row = Record<string, any>;

function configError() {
  return new Error('Google Sheets is not configured. Set GOOGLE_SHEET_ID and GOOGLE_SERVICE_ACCOUNT_JSON.');
}

function parseCredentials(raw: string) {
  let credentials: any = JSON.parse(raw);
  if (typeof credentials === 'string') credentials = JSON.parse(credentials);
  if (typeof credentials.private_key === 'string') {
    const key = credentials.private_key
      .replace(/\\u([0-9a-f]{4})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
      .replace(/\\+n/g, '\n')
      .replace(/\\+r/g, '')
      .replace(/\r/g, '')
      .trim();
    const body = key
      .replace('-----BEGIN PRIVATE KEY-----', '')
      .replace('-----END PRIVATE KEY-----', '')
      .replace(/\s+/g, '');
    credentials.private_key = `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join('\n') || body}\n-----END PRIVATE KEY-----\n`;
  }
  return credentials;
}

function getCredentials() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  if (raw) return parseCredentials(raw);
  if (email && privateKey) {
    const key = privateKey.replace(/\\u([0-9a-f]{4})/gi, (_, code) => String.fromCharCode(parseInt(code, 16))).replace(/\\+n/g, '\n').replace(/\\+r/g, '').replace(/\r/g, '').trim();
    const body = key.replace('-----BEGIN PRIVATE KEY-----', '').replace('-----END PRIVATE KEY-----', '').replace(/\s+/g, '');
    return { client_email: email, private_key: `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join('\n') || body}\n-----END PRIVATE KEY-----\n`, project_id: 'today-prayer-app' };
  }
  throw configError();
}

async function sheetsRequest(path: string, init: RequestInit = {}) {
  const credentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!SHEET_ID || (!credentials && !process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL)) throw configError();
  const auth = new GoogleAuth({ credentials: getCredentials(), scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const client = await auth.getClient();
  const token = await client.getAccessToken();
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.token}`, ...(init.headers || {}) },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message || 'Google Sheets request failed');
  return body;
}

function parseCell(value: any, key: string) {
  if (value === undefined || value === '') return key === 'risk_items' ? [] : null;
  if (key === 'risk_items' || key === 'changes') {
    try { return JSON.parse(value); } catch { return key === 'risk_items' ? [value] : {}; }
  }
  return value;
}

function rowsToObjects(values: any[][] = [], headers: readonly string[]) {
  return values.slice(1).filter(row => row?.[0]).map(row => Object.fromEntries(headers.map((key, i) => [key, parseCell(row[i], key)])));
}

function objectToRow(item: Row, headers: readonly string[]) {
  return headers.map(key => {
    const value = item[key];
    if (value === null || value === undefined) return '';
    return Array.isArray(value) || (typeof value === 'object' && value !== null) ? JSON.stringify(value) : value;
  });
}


// Net risk score = Likelihood (1-5) x Consequence (1-5), per the lab's risk analysis sheet.
function withRiskScore(item: Row): Row {
  const impact = String(item.impact_level ?? '').trim().toUpperCase();
  const clinic: Record<string, number> = { A: 1, B: 1, C: 2, D: 3, E: 4, F: 4, G: 5, H: 5, I: 5 };
  const consequence = clinic[impact] ?? (/^[0-4]$/.test(impact) ? Number(impact) + 1 : null);
  const likelihood = Number(item.likelihood);
  if (!consequence || !Number.isInteger(likelihood) || likelihood < 1 || likelihood > 5) {
    return { ...item, likelihood: item.likelihood || null, consequence, risk_score: null, risk_level: null };
  }
  const score = likelihood * consequence;
  const level = score >= 20 ? 'Extreme' : score >= 10 ? 'High' : score >= 4 ? 'Medium' : 'Low';
  return { ...item, likelihood, consequence, risk_score: score, risk_level: level };
}

async function getValues(range: string) {
  return sheetsRequest(`/values/${encodeURIComponent(range)}`);
}

/** Widens the Incidents grid when it has fewer columns than INCIDENT_HEADERS (new columns AD:AE). */
async function ensureIncidentColumns() {
  const meta = await sheetsRequest('?fields=sheets.properties');
  const sheet = (meta.sheets || []).find((item: any) => item.properties?.title === 'Incidents');
  const columnCount = sheet?.properties?.gridProperties?.columnCount ?? INCIDENT_HEADERS.length;
  if (columnCount >= INCIDENT_HEADERS.length) return;
  await sheetsRequest(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ appendDimension: { sheetId: sheet.properties.sheetId, dimension: 'COLUMNS', length: INCIDENT_HEADERS.length - columnCount } }] }) });
}

async function ensureIncidentHeaders() {
  const result = await getValues(INCIDENT_RANGE);
  const header = result.values?.[0] || [];
  if (INCIDENT_HEADERS.some((key, index) => header[index] !== key)) {
    await ensureIncidentColumns();
    await updateRange('Incidents!A1:AE1', [Array.from(INCIDENT_HEADERS)]);
  }
  return result;
}

async function updateRange(range: string, values: any[][]) {
  return sheetsRequest(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ range, majorDimension: 'ROWS', values }) });
}

async function appendRange(range: string, values: any[][]) {
  return sheetsRequest(`/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', body: JSON.stringify({ range, majorDimension: 'ROWS', values }) });
}

async function clearRange(range: string) {
  return sheetsRequest(`/values/${encodeURIComponent(range)}:clear`, { method: 'POST', body: JSON.stringify({}) });
}

async function ensureSettingsSheet() {
  try { await getValues(SETTINGS_RANGE); } catch {
    await sheetsRequest(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: 'Settings' } } }] }) });
    await updateRange(SETTINGS_RANGE, [['key', 'value'], ...Object.entries(DEFAULT_SETTINGS)]);
  }
}

async function getSettings() {
  await ensureSettingsSheet();
  const result = await getValues(SETTINGS_RANGE);
  return parseSettings(result.values || []);
}

/** Settings rows → values. Sheets stores booleans and reads them back as "TRUE"/"FALSE", so compare case-insensitively. */
export function parseSettings(values: any[][]): typeof DEFAULT_SETTINGS {
  const parsed = values.slice(1).filter((row) => row?.[0] && row[0] in DEFAULT_SETTINGS).map((row) => {
    const key = row[0] as keyof typeof DEFAULT_SETTINGS;
    return [key, typeof DEFAULT_SETTINGS[key] === 'boolean' ? String(row[1]).trim().toLowerCase() === 'true' : String(row[1] || DEFAULT_SETTINGS[key])];
  });
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(parsed) };
}

async function saveSettings(settings: Record<string, boolean>) {
  await ensureSettingsSheet();
  await updateRange(SETTINGS_RANGE, [['key', 'value'], ...Object.entries({ ...DEFAULT_SETTINGS, ...settings })]);
  return getSettings();
}

async function sendTelegramMessage(message: string) {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return;
  const appUrl = `${(process.env.APP_URL || 'https://lab-incident.vercel.app').replace(/\/+$/, '')}/`;
  const sent = await postTelegram(botToken, chatId, { text: message, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'เปิดระบบ Lab Incident', url: appUrl }]] } });
  if (sent.migratedTo) console.warn(`Telegram group moved: set TELEGRAM_CHAT_ID=${sent.migratedTo}`);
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


/** Drops rows whose event_id + entry_no already exist in the sheet, so a retried save never duplicates an event. */
export function dropExistingEntries(rows: Row[], values: any[][] = []): Row[] {
  const eventCol = INCIDENT_HEADERS.indexOf('event_id');
  const entryCol = INCIDENT_HEADERS.indexOf('entry_no');
  const existing = new Set(values.slice(1).filter((row) => row?.[eventCol]).map((row) => `${row[eventCol]}#${row[entryCol]}`));
  return rows.filter((row) => !row.event_id || !existing.has(`${row.event_id}#${row.entry_no}`));
}

/** Form fields a staff member fills in; a retry with different values here means edits made after the first save. */
const FORM_FIELDS = ['incident_date', 'group_type', 'process_type', 'responsible_person', 'risk_type', 'risk_items', 'other_risk_item', 'incident_details', 'initial_response', 'impact_level', 'likelihood', 'causing_department'] as const;

/** entry_no of rows that already exist in the sheet (same event_id + entry_no) but whose form fields differ from this request.
 *  Those rows are not overwritten, so the caller can tell the user which edits were not saved. */
export function changedExistingEntries(rows: Row[], values: any[][] = []): number[] {
  const eventCol = INCIDENT_HEADERS.indexOf('event_id');
  const entryCol = INCIDENT_HEADERS.indexOf('entry_no');
  const stored = new Map<string, any[]>();
  values.slice(1).forEach((row) => { if (row?.[0] && row[eventCol]) { const key = `${row[eventCol]}#${row[entryCol]}`; if (!stored.has(key)) stored.set(key, row); } });
  const cell = (value: any) => String(value ?? '');
  return rows.filter((row) => {
    if (!row.event_id) return false;
    const existing = stored.get(`${row.event_id}#${row.entry_no}`);
    if (!existing) return false;
    const incoming = objectToRow(row, INCIDENT_HEADERS);
    return FORM_FIELDS.some((key) => { const i = INCIDENT_HEADERS.indexOf(key); return cell(incoming[i]) !== cell(existing[i]); });
  }).map((row) => Number(row.entry_no));
}

/** Sheet row numbers (1-based) of rows written by this request (ownIds) whose event_id + entry_no already appear in an earlier row.
 *  Two requests racing with the same event both append; each then clears only its own later copies, so exactly one copy stays. */
export function laterDuplicateRows(values: any[][] = [], ownIds: string[]): number[] {
  const eventCol = INCIDENT_HEADERS.indexOf('event_id');
  const entryCol = INCIDENT_HEADERS.indexOf('entry_no');
  const own = new Set(ownIds);
  const seen = new Set<string>();
  const duplicates: number[] = [];
  values.forEach((row, index) => {
    if (index === 0 || !row?.[0] || !row[eventCol]) return;
    const key = `${row[eventCol]}#${row[entryCol]}`;
    if (seen.has(key) && own.has(row[0])) duplicates.push(index + 1);
    seen.add(key);
  });
  return duplicates;
}

/** Builds the new rows for a POST body: `{ entries: [...] }` (one row per risk entry) or a single incident object. */
export function prepareNewIncidents(body: Row, nowIso: string): Row[] {
  const inputs: Row[] = Array.isArray(body?.entries) ? body.entries : [body || {}];
  return inputs.map((input) => {
    const createdAt = input.created_at || nowIso;
    const defaultTarget = new Date(createdAt); defaultTarget.setDate(defaultTarget.getDate() + 7);
    return withRiskScore({ ...input, id: input.id || randomUUID(), created_at: createdAt, resolution_status: 'Open', assigned_at: input.responsible_person ? createdAt : null, in_progress_at: null, resolved_at: null, verified_at: null, target_resolution_date: input.target_resolution_date || defaultTarget.toISOString().slice(0, 10), verified_by: null, verified_role: null, status_reason: input.status_reason || 'เปิดประเด็นใหม่', resolution_note: input.resolution_note || null, verification_note: input.verification_note || null });
  });
}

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
  try {
    if (req.query?.view === 'settings') {
      if (req.method === 'GET') return res.status(200).json({ data: await getSettings() });
      if ((req.method === 'PUT' || req.method === 'PATCH') && !readSession(req.headers?.cookie)) return res.status(401).json({ error: 'ต้องเข้าสู่ระบบผู้ดูแลก่อน' });
      if (req.method === 'PUT' || req.method === 'PATCH') return res.status(200).json({ data: await saveSettings(req.body || {}) });
    }
    if (req.method === 'GET') {
      if (req.query?.view === 'history') {
        const result = await getValues(HISTORY_RANGE);
        return res.status(200).json({ data: rowsToObjects(result.values, HISTORY_HEADERS) });
      }
      const result = await ensureIncidentHeaders();
      return res.status(200).json({ data: rowsToObjects(result.values, INCIDENT_HEADERS) });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const incidents = prepareNewIncidents(body, new Date().toISOString());
      if (!incidents.length) return res.status(400).json({ error: 'No risk entries to save' });
      const current = await ensureIncidentHeaders();
      const changed = changedExistingEntries(incidents, current.values);
      let fresh = dropExistingEntries(incidents, current.values);
      if (!fresh.length) return res.status(200).json({ data: Array.isArray(body.entries) ? [] : incidents[0], duplicate: true, changed });
      await appendRange(INCIDENT_RANGE, fresh.map((incident) => objectToRow(incident, INCIDENT_HEADERS)));
      // A concurrent save of the same event may have appended the same entries; keep only the first copy.
      const duplicateRows = laterDuplicateRows((await getValues(INCIDENT_RANGE)).values, fresh.map((incident) => incident.id));
      for (const rowNumber of duplicateRows) await clearRange(`Incidents!A${rowNumber}:AE${rowNumber}`);
      if (duplicateRows.length) {
        const after = (await getValues(INCIDENT_RANGE)).values || [];
        const kept = new Set(after.map((row: any[]) => row?.[0]));
        fresh = fresh.filter((incident) => kept.has(incident.id));
        if (!fresh.length) return res.status(200).json({ data: Array.isArray(body.entries) ? [] : incidents[0], duplicate: true, changed });
      }
      const loggedAt = new Date().toISOString();
      await appendRange(HISTORY_RANGE, fresh.map((incident) => [randomUUID(), incident.id, loggedAt, 'System', JSON.stringify({ action: 'created', event_id: incident.event_id || null })]));
      return res.status(201).json({ data: Array.isArray(body.entries) ? fresh : fresh[0], changed });
    }

    if (req.method === 'PATCH') {
      const id = req.body?.id;
      if (!id) return res.status(400).json({ error: 'Missing incident id' });
      const current = await ensureIncidentHeaders();
      const values = current.values || [];
      const rowIndex = values.findIndex((row: any[], i: number) => i > 0 && row[0] === id);
      if (rowIndex < 1) return res.status(404).json({ error: 'Incident not found' });
      const original = Object.fromEntries(INCIDENT_HEADERS.map((key, i) => [key, parseCell(values[rowIndex][i], key)]));
      const requestedStatus = req.body?.resolution_status;
      const previousStatus = original.resolution_status || 'Open';
      const order = ['Open', 'In Progress', 'Resolved', 'Verified'];
      if (requestedStatus && requestedStatus !== previousStatus) {
        if (requestedStatus === 'Reopened' || requestedStatus === 'Cancelled') { if (!['Resolved', 'Verified', 'In Progress'].includes(previousStatus)) return res.status(400).json({ error: 'This incident cannot be reopened or cancelled from its current status' }); }
        else if (!order.includes(requestedStatus) || order.indexOf(requestedStatus) !== order.indexOf(previousStatus) + 1) return res.status(400).json({ error: 'Status must move one step at a time' });
        if (!req.body?.status_reason || String(req.body.status_reason).trim().length < 3) return res.status(400).json({ error: 'A reason is required when changing status' });
        if (requestedStatus === 'Verified' && !['reviewer', 'admin'].includes(String(req.body.verified_role || '').toLowerCase())) return res.status(403).json({ error: 'Only an authenticated reviewer or administrator may verify an incident' });
      }
      const now = new Date().toISOString();
      const updated = withRiskScore({ ...original, ...req.body });
      if (requestedStatus === 'In Progress' && previousStatus !== 'In Progress') updated.in_progress_at = req.body.in_progress_at || now;
      if (requestedStatus === 'Resolved' && previousStatus !== 'Resolved') updated.resolved_at = req.body.resolved_at || now;
      if (requestedStatus === 'Verified' && previousStatus !== 'Verified') { updated.verified_at = req.body.verified_at || now; updated.verified_by = req.body.verified_by; updated.verified_role = String(req.body.verified_role).toLowerCase(); }
      if (requestedStatus === 'Reopened') { updated.resolved_at = null; updated.verified_at = null; updated.verified_by = null; updated.verified_role = null; }
      delete updated.id;
      updated.id = id;
      await updateRange(`Incidents!A${rowIndex + 1}:AE${rowIndex + 1}`, [objectToRow(updated, INCIDENT_HEADERS)]);
      const changes: Row = {};
      for (const key of INCIDENT_HEADERS) if (JSON.stringify(original[key]) !== JSON.stringify(updated[key])) changes[key] = { old: original[key], new: updated[key] };
      if (Object.keys(changes).length) await appendRange(HISTORY_RANGE, [[randomUUID(), id, new Date().toISOString(), 'Admin', JSON.stringify(changes)]]);
      if (requestedStatus === 'Resolved') {
        try { const settings = await getSettings(); if (settings.enabled) await sendTelegramMessage(`✅ <b>ปิดประเด็นเพื่อรอการ Verify</b>\n\n• <b>Incident:</b> ${id}\n• <b>สถานะ:</b> Resolved\n• <b>ผู้รับผิดชอบ:</b> ${updated.responsible_person || '-'}\n• <b>หลักฐานการแก้ไข:</b> ${updated.resolution_note || '-'}\n\n🔎 กรุณาตรวจสอบและดำเนินการ Verify`); } catch (notificationError) { console.error('Resolved Telegram notification error:', notificationError); }
      }
      return res.status(200).json({ data: updated });
    }

    if (req.method === 'DELETE') {
      const id = String(req.query.id || req.body?.id || '');
      if (!id) return res.status(400).json({ error: 'Missing incident id' });
      const current = await ensureIncidentHeaders();
      const values = current.values || [];
      const rowIndex = values.findIndex((row: any[], i: number) => i > 0 && row[0] === id);
      if (rowIndex < 1) return res.status(404).json({ error: 'Incident not found' });
      await clearRange(`Incidents!A${rowIndex + 1}:AE${rowIndex + 1}`);
      await appendRange(HISTORY_RANGE, [[randomUUID(), id, new Date().toISOString(), 'Admin', JSON.stringify({ action: 'deleted' })]]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error: any) {
    console.error('Google Sheets API error:', error);
    return res.status(500).json({ error: error.message || 'Google Sheets request failed' });
  }
}
