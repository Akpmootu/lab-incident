import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { adminLogin, adminLogout, adminPasswordLogin, fetchAdminConfig, fetchAdminSession, loadGoogleIdentity, NO_ADMIN_CONFIG, type AdminConfig } from '../../lib/adminAuth';
import { cn } from '../../lib/utils';

export const ADMIN_TOOLS = [
  { path: '/admin/audit', icon: 'fa-solid fa-clock-rotate-left', label: 'Audit Log', description: 'ประวัติการเปลี่ยนแปลงข้อมูล' },
  { path: '/admin/notifications', icon: 'fa-solid fa-bell', label: 'Notification Settings', description: 'ตั้งค่าการแจ้งเตือน Telegram' },
  { path: '/admin/system-status', icon: 'fa-solid fa-heart-pulse', label: 'System Status', description: 'สถานะการเชื่อมต่อระบบ' },
];

/** Shows its children only to a signed-in admin; otherwise the sign-in card (Google and/or the temporary password). */
export default function AdminGate({ children, active }: { children: ReactNode; active?: string }) {
  const [state, setState] = useState<'checking' | 'signed-out' | 'signed-in'>('checking');
  const [email, setEmail] = useState('');
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchAdminSession().then((found) => {
      if (found) { setEmail(found); setState('signed-in'); return; }
      setState('signed-out');
      fetchAdminConfig().then(setConfig).catch(() => setConfig(NO_ADMIN_CONFIG));
    }).catch(() => setState('signed-out'));
  }, []);

  useEffect(() => {
    if (state !== 'signed-out' || !config?.google || !buttonRef.current) return;
    let cancelled = false;
    loadGoogleIdentity().then((google) => {
      if (cancelled || !buttonRef.current) return;
      google.accounts.id.initialize({
        client_id: config.clientId,
        callback: async ({ credential }: { credential: string }) => {
          setError('');
          try { setEmail(await adminLogin(credential)); setState('signed-in'); } catch (e: any) { setError(e.message); }
        },
      });
      google.accounts.id.renderButton(buttonRef.current, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'th' });
    }).catch((e) => setError(e.message));
    return () => { cancelled = true; };
  }, [state, config]);

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true); setError('');
    try { setEmail(await adminPasswordLogin(password)); setPassword(''); setState('signed-in'); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const logout = async () => { await adminLogout(); setEmail(''); setState('signed-out'); setConfig(await fetchAdminConfig().catch(() => null)); };

  if (state === 'checking') return <div className="space-y-4"><div className="skeleton h-8 w-48" /><div className="skeleton h-48 w-full" /></div>;

  if (state === 'signed-out') return (
    <div className="mx-auto max-w-md py-10" data-testid="admin-login">
      <div className="rounded-[22px] border border-slate-200 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-maroon-50 text-2xl text-maroon-700"><i className="fa-solid fa-user-shield" /></span>
        <h2 className="mt-4 text-xl font-bold text-slate-900">เข้าสู่ระบบผู้ดูแล</h2>
        <p className="mt-1 text-sm text-slate-500">ส่วนการกำกับดูแลระบบ สำหรับผู้ที่ได้รับสิทธิ์เท่านั้น</p>
        {config && !config.configured
          ? <p data-testid="admin-not-configured" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-xs leading-relaxed text-amber-900"><i className="fa-solid fa-triangle-exclamation mr-1.5" />ยังไม่ได้ตั้งค่าการเข้าสู่ระบบ: ต้องกำหนด <code>ADMIN_EMAILS</code> และ <code>GOOGLE_OAUTH_CLIENT_ID</code> หรือ <code>ADMIN_PASSWORD</code> ใน Vercel</p>
          : <>
            {config?.google && <div ref={buttonRef} data-testid="google-button" className="mt-6 flex min-h-11 justify-center" />}
            {config?.google && config.password && <p className="mt-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />หรือ<span className="h-px flex-1 bg-slate-200" /></p>}
            {config?.password && (
              <form onSubmit={submitPassword} data-testid="password-form" className={cn('space-y-3 text-left', config.google ? 'mt-5' : 'mt-6')}>
                <label htmlFor="admin-password" className="block text-xs font-bold text-slate-600">รหัสผ่านผู้ดูแล</label>
                <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="admin-password" className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-maroon-400 focus:ring-2 focus:ring-maroon-100" />
                <button type="submit" disabled={busy || !password} data-testid="password-submit" className="w-full rounded-xl bg-maroon-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-maroon-800 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><i className="fa-solid fa-spinner fa-spin mr-1.5" />กำลังตรวจสอบ</> : <><i className="fa-solid fa-right-to-bracket mr-1.5" />เข้าสู่ระบบ</>}</button>
              </form>
            )}
          </>}
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700"><i className="fa-solid fa-circle-exclamation mr-1.5" />{error}</p>}
        <Link to="/" className="mt-6 inline-block text-xs font-semibold text-slate-500 hover:text-maroon-700">กลับหน้าหลัก</Link>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-slate-200 bg-white px-4 py-3 shadow-sm" data-testid="admin-bar">
        <nav className="flex flex-wrap gap-1.5" aria-label="เมนูผู้ดูแล">
          <Link to="/admin" className={cn('rounded-xl px-3 py-2 text-xs font-bold transition', active === '/admin' ? 'bg-maroon-700 text-white' : 'text-slate-600 hover:bg-maroon-50 hover:text-maroon-700')}><i className="fa-solid fa-user-shield mr-1.5" />Admin</Link>
          {ADMIN_TOOLS.map((tool) => <Link key={tool.path} to={tool.path} className={cn('rounded-xl px-3 py-2 text-xs font-bold transition', active === tool.path ? 'bg-maroon-700 text-white' : 'text-slate-600 hover:bg-maroon-50 hover:text-maroon-700')}><i className={cn(tool.icon, 'mr-1.5')} />{tool.label}</Link>)}
        </nav>
        <div className="flex items-center gap-3 text-xs text-slate-500"><span data-testid="admin-email"><i className="fa-solid fa-circle-user mr-1.5 text-emerald-600" />{email}</span><button type="button" data-testid="admin-logout" onClick={logout} className="rounded-xl border border-slate-200 px-3 py-2 font-bold text-slate-600 transition hover:bg-slate-50"><i className="fa-solid fa-right-from-bracket mr-1.5" />ออกจากระบบ</button></div>
      </div>
      {children}
    </div>
  );
}
