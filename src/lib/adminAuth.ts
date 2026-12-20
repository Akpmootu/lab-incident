export interface AdminConfig { clientId: string; configured: boolean }

async function call<T>(options: RequestInit = {}, query = ''): Promise<{ ok: boolean; status: number; body: T & { error?: string } }> {
  const response = await fetch(`/api/auth${query}`, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
}

export async function fetchAdminConfig(): Promise<AdminConfig> {
  const { body } = await call<{ data: AdminConfig }>({}, '?view=config');
  return body.data || { clientId: '', configured: false };
}

/** The signed-in admin's email, or null. */
export async function fetchAdminSession(): Promise<string | null> {
  const { ok, body } = await call<{ data: { email: string } }>();
  return ok ? body.data?.email || null : null;
}

export async function adminLogin(credential: string): Promise<string> {
  const { ok, body } = await call<{ data: { email: string } }>({ method: 'POST', body: JSON.stringify({ credential }) });
  if (!ok) throw new Error(body.error || 'เข้าสู่ระบบไม่สำเร็จ');
  return body.data.email;
}

export async function adminLogout(): Promise<void> {
  await call({ method: 'DELETE' });
}

/** Loads Google Identity Services once. */
let gisPromise: Promise<any> | null = null;
export function loadGoogleIdentity(): Promise<any> {
  const w = window as any;
  if (w.google?.accounts?.id) return Promise.resolve(w.google);
  gisPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve(w.google);
    script.onerror = () => { gisPromise = null; reject(new Error('โหลด Google Sign-In ไม่สำเร็จ')); };
    document.head.appendChild(script);
  });
  return gisPromise;
}
