import { Link } from 'react-router-dom';
import AdminGate, { ADMIN_TOOLS } from '../components/admin/AdminGate';

export default function AdminHome() {
  return (
    <AdminGate active="/admin">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.16em] text-maroon-700">Governance</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">ผู้ดูแลระบบ</h2>
        <p className="mt-1 text-sm text-slate-500">การกำกับดูแล ตั้งค่า และตรวจสอบสถานะของระบบ Lab Incident</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {ADMIN_TOOLS.map((tool) => (
          <Link key={tool.path} to={tool.path} data-testid="admin-tool" className="group rounded-[22px] border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-maroon-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-maroon-300">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-maroon-50 text-lg text-maroon-700"><i className={tool.icon} /></span>
            <p className="mt-4 font-bold text-slate-900">{tool.label}</p>
            <p className="mt-1 text-sm text-slate-500">{tool.description}</p>
            <span className="mt-4 inline-flex items-center text-xs font-bold text-maroon-700">เปิด <i className="fa-solid fa-arrow-right ml-1.5 transition group-hover:translate-x-0.5" /></span>
          </Link>
        ))}
      </div>
    </AdminGate>
  );
}
