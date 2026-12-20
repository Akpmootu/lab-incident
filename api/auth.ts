import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';

/**
 * Admin login for /admin: Google Sign-In (ID token) → an HMAC-signed, HttpOnly session cookie.
 * Env: GOOGLE_OAUTH_CLIENT_ID (Web client), ADMIN_EMAILS (comma list). The signing key is
 * ADMIN_SESSION_SECRET, or else derived from the service-account key, so no extra secret is required.
 * `readSession` is kept identical in every api/ file that guards admin actions.
 */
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

export function signSession(email: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ e: email.toLowerCase(), x: now + MAX_AGE_S * 1000 })).toString('base64url');
  return `${body}.${sessionSign(body)}`;
}

export function sessionCookie(token: string): string {
  return `lab_admin=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? MAX_AGE_S : 0}`;
}

export default async function handler(req: any, res: any) {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  const configured = Boolean(clientId && adminEmails().length);

  if (req.method === 'GET' && req.query?.view === 'config') return res.status(200).json({ data: { clientId, configured } });
  if (req.method === 'GET') {
    const email = readSession(req.headers?.cookie);
    return email ? res.status(200).json({ data: { email } }) : res.status(401).json({ error: 'ยังไม่ได้เข้าสู่ระบบ' });
  }
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', sessionCookie(''));
    return res.status(200).json({ success: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!configured) return res.status(503).json({ error: 'ยังไม่ได้ตั้งค่าการเข้าสู่ระบบผู้ดูแล (GOOGLE_OAUTH_CLIENT_ID, ADMIN_EMAILS)' });

  try {
    const ticket = await new OAuth2Client(clientId).verifyIdToken({ idToken: String(req.body?.credential || ''), audience: clientId });
    const payload = ticket.getPayload();
    const email = String(payload?.email || '').toLowerCase();
    if (!payload?.email_verified || !adminEmails().includes(email)) return res.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ' });
    res.setHeader('Set-Cookie', sessionCookie(signSession(email)));
    return res.status(200).json({ data: { email } });
  } catch (error) {
    console.error('Admin login failed:', error);
    return res.status(401).json({ error: 'ยืนยันตัวตนกับ Google ไม่สำเร็จ' });
  }
}
