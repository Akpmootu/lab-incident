import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchIncidents } from '../lib/dataApi';
import { eventReport, type EventReport } from '../lib/eventReport';
import { RISK_DEGREES } from '../lib/riskMatrix';
import { impactGuide, type RiskType } from '../lib/riskEntries';

const ORG = 'กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลกงหรา';
const thaiDate = (value?: string | null) => (value ? new Date(value.length <= 10 ? `${value}T00:00:00` : value).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' }) : '');
const thaiDateTime = (value?: string | null) => (value ? new Date(value).toLocaleString('th-TH', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' น.' : '');
const box = (checked: boolean) => (checked ? '☑' : '☐');

/** Recorded text, or dotted lines to write on by hand. */
function Fill({ text, lines = 2 }: { text?: string | null; lines?: number }) {
  const value = String(text || '').trim();
  if (value) return <p className="whitespace-pre-wrap leading-7">{value}</p>;
  return <div aria-hidden>{Array.from({ length: lines }, (_, i) => <div key={i} className="h-7 border-b border-dotted border-slate-500" />)}</div>;
}

function Section({ no, title, en, children }: { no: string; title: string; en: string; children: ReactNode }) {
  return (
    <section className="report-section mt-4 border border-slate-800">
      <h2 className="border-b border-slate-800 bg-slate-100 px-3 py-1.5 text-[13px] font-bold">{no}. {title} <span className="font-semibold text-slate-600">({en})</span></h2>
      <div className="px-3 py-2.5">{children}</div>
    </section>
  );
}

function Line({ label }: { label: string }) {
  return <p className="flex items-end gap-1.5"><span className="shrink-0">{label}</span><span className="mb-1.5 flex-1 border-b border-dotted border-slate-600" /></p>;
}

function Signature({ role, note, name }: { role: string; note?: string; name?: string | null }) {
  return (
    <div className="text-center text-[12.5px] leading-8">
      <Line label="ลงชื่อ" />
      <p className="flex items-end gap-1"><span>(</span>{name ? <span className="flex-1 font-semibold">{name}</span> : <span className="mb-1.5 flex-1 border-b border-dotted border-slate-600" />}<span>)</span></p>
      <p className="font-bold leading-5">{role}</p>
      {note && <p className="text-[11px] leading-5 text-slate-600">{note}</p>}
      <Line label="ตำแหน่ง" />
      <Line label="วันที่" />
    </div>
  );
}

export default function IncidentReport() {
  const { id = '' } = useParams();
  const [report, setReport] = useState<EventReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [printedAt] = useState(() => new Date().toISOString());
  // On narrow screens the A4 sheet (210mm ≈ 794px) is scaled down whole instead of reflowing; print is always 1:1.
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 16) / 794));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    fetchIncidents().then((items) => { const r = eventReport(items, id); setReport(r); setState(r ? 'ready' : 'missing'); }).catch(() => setState('error'));
  }, [id]);

  useEffect(() => {
    if (!report) return;
    const previous = document.title;
    document.title = `รายงานอุบัติการณ์ ${report.eventId}`;
    return () => { document.title = previous; };
  }, [report]);

  if (state === 'loading') return <div className="min-h-screen bg-slate-200 p-8"><div className="skeleton mx-auto h-[297mm] w-full max-w-[210mm]" /></div>;
  if (!report) return <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6"><div className="rounded-2xl border border-rose-200 bg-white p-8 text-center"><p className="font-bold text-rose-800">{state === 'error' ? 'โหลดข้อมูลไม่สำเร็จ' : 'ไม่พบเหตุการณ์นี้'}</p><Link to="/data" className="primary-button mt-4 inline-flex">กลับไปรายการความเสี่ยง</Link></div></div>;

  const { header, entries, highest } = report;
  const top = highest?.degree ? RISK_DEGREES[highest.degree] : null;
  const topGuide = highest ? impactGuide(String(highest.incident.impact_level), (highest.incident.risk_type === 'Non-clinic' ? 'Non-clinic' : 'Clinic') as RiskType) : null;

  return (
    <div className="report-page min-h-screen bg-slate-200 pb-10 text-slate-900">
      <div className="report-toolbar sticky top-0 z-10 border-b border-slate-300 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to={`/incident/${id}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"><i className="fa-solid fa-arrow-left mr-2" />กลับหน้ารายละเอียด</Link>
          <button type="button" data-testid="print-now" onClick={() => window.print()} className="primary-button"><i className="fa-solid fa-print" />พิมพ์รายงาน</button>
        </div>
      </div>

      <article data-testid="report-sheet" style={{ zoom }} className="report-sheet mx-auto mt-6 w-[210mm] bg-white px-[14mm] py-[12mm] text-[13px] leading-6 shadow-xl">
        {/* Header */}
        <header className="flex items-start gap-4 border-b-[3px] border-double border-slate-900 pb-3">
          <img src="/icon.svg" alt="" className="h-16 w-16 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-slate-600">{ORG}</p>
            <h1 className="mt-0.5 text-[17px] font-bold leading-snug">แบบบันทึกรายงานอุบัติการณ์ความเสี่ยงและการแก้ไขสิ่งที่ไม่สอดคล้องกับข้อกำหนด</h1>
            <p className="text-[11.5px] text-slate-600">Nonconformity &amp; Risk Incident Report · ตามมาตรฐานงานเทคนิคการแพทย์ หมวด 7 การควบคุมสิ่งที่ไม่สอดคล้องและการบริหารความเสี่ยง</p>
          </div>
          <div className="shrink-0 border border-slate-900 px-3 py-1.5 text-center">
            <p className="text-[10px] font-semibold text-slate-600">เลขที่เหตุการณ์</p>
            <p data-testid="report-event-id" className="font-mono text-[12px] font-bold">{report.eventId}</p>
          </div>
        </header>

        {/* Event information */}
        <table className="report-info mt-4 w-full border-collapse text-[12.5px]">
          <tbody>
            <tr><th>วันที่เกิดอุบัติการณ์</th><td>{thaiDate(header.incident_date)}</td><th>วันที่บันทึกเข้าระบบ</th><td>{thaiDateTime(header.created_at)}</td></tr>
            <tr><th>ประเภทเหตุการณ์</th><td>{box(header.group_type === 'Near Miss')} Near Miss&nbsp;&nbsp;&nbsp;{box(header.group_type === 'Miss')} Miss</td><th>ขั้นตอน (Phase)</th><td>{header.process_type || '-'}</td></tr>
            <tr><th>ผู้บันทึก / ผู้รับผิดชอบ</th><td>{header.responsible_person || '-'}</td><th>จำนวนรายการความเสี่ยง</th><td>{entries.length} รายการ</td></tr>
          </tbody>
        </table>

        <Section no="1" title="รายละเอียดเหตุการณ์" en="Problem description">
          <Fill text={header.incident_details} lines={3} />
        </Section>

        <Section no="2" title="รายการความเสี่ยงและการประเมินระดับความเสี่ยง" en="Risk assessment: Likelihood × Consequence">
          <table data-testid="report-entries" className="report-grid w-full border-collapse text-[12px]">
            <thead><tr><th className="w-8">ที่</th><th>รายการความเสี่ยง</th><th className="w-20">ประเภท</th><th className="w-16">หน่วยงาน</th><th className="w-[4.5rem] whitespace-nowrap">ผลกระทบ</th><th className="w-8">L</th><th className="w-8">C</th><th className="w-12">คะแนน</th><th className="w-20">ระดับ</th></tr></thead>
            <tbody>
              {entries.map((entry, index) => {
                const degree = entry.degree ? RISK_DEGREES[entry.degree] : null;
                return (
                  <tr key={entry.incident.id}>
                    <td className="text-center">{index + 1}</td>
                    <td>{entry.item}</td>
                    <td className="text-center">{entry.incident.risk_type || '-'}</td>
                    <td className="text-center">{entry.incident.causing_department || '-'}</td>
                    <td className="text-center">{entry.incident.impact_level || '-'}</td>
                    <td className="text-center">{entry.likelihood ?? '-'}</td>
                    <td className="text-center">{entry.consequence ?? '-'}</td>
                    <td className="text-center font-bold">{entry.score ?? '-'}</td>
                    <td className="text-center">{degree ? <span className="report-degree inline-block rounded px-1.5 py-0.5 text-[11px] font-bold" style={{ background: degree.bg, color: degree.text }}>{degree.th}</span> : 'ยังไม่ประเมิน'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-slate-600">เกณฑ์คะแนน L × C: ต่ำ 1–3 · ปานกลาง 4–9 · สูง 10–16 · สูงมาก 20–25{top && highest ? <> · <b>ระดับสูงสุดของเหตุการณ์: {highest.score} ({top.th})</b></> : null}</p>
          {topGuide && <p className="text-[11px] text-slate-600">การรายงานตามระดับผลกระทบ {highest?.incident.impact_level} ({topGuide.group.name}): {topGuide.group.report.map((line) => line.replace(/^\S+\s/, '')).join(' · ')}</p>}
        </Section>

        <Section no="3" title="การแก้ไขเบื้องต้น" en="Correction · ข้อ 7.2">
          <ol className="space-y-1.5">
            {entries.map((entry, index) => (
              <Fragment key={entry.incident.id}>
                <li className="flex gap-2"><span className="font-bold">{index + 1}.</span><div className="min-w-0 flex-1"><Fill text={entry.incident.initial_response} lines={1} /></div></li>
              </Fragment>
            ))}
          </ol>
        </Section>

        <Section no="4" title="การวิเคราะห์สาเหตุและแผนแก้ไข / ป้องกัน" en="Root cause analysis & CAPA · ข้อ 7.2–7.3">
          <dl className="space-y-2">
            <div><dt className="font-bold">4.1 สาเหตุรากของปัญหา (Root cause)</dt><dd><Fill lines={2} /></dd></div>
            <div><dt className="font-bold">4.2 การแก้ไขเพื่อป้องกันการเกิดซ้ำ (Corrective action)</dt><dd><Fill text={header.resolution_note} lines={2} /></dd></div>
            <div><dt className="font-bold">4.3 การป้องกันความเสี่ยง (Preventive action)</dt><dd><Fill lines={2} /></dd></div>
            <div className="grid grid-cols-2 gap-4">
              <div><dt className="font-bold">4.4 กำหนดแล้วเสร็จ</dt><dd><Fill text={thaiDate(header.target_resolution_date)} lines={1} /></dd></div>
              <div><dt className="font-bold">4.5 ผลการติดตาม / ทวนสอบ</dt><dd><Fill text={[header.verification_note, header.verified_by ? `โดย ${header.verified_by}` : ''].filter(Boolean).join(' ')} lines={1} /></dd></div>
            </div>
          </dl>
        </Section>

        {/* Signatures */}
        <section className="report-signatures mt-8 grid grid-cols-3 gap-8" data-testid="report-signatures">
          <Signature role="ผู้บันทึกรายงาน" note="ผู้พบ / รายงานเหตุการณ์" name={header.responsible_person} />
          <Signature role="ผู้รับผิดชอบดำเนินการแก้ไข" note="ผู้แก้ไขและติดตามผล" />
          <Signature role="หัวหน้ากลุ่มงานเทคนิคการแพทย์" note="ผู้ทบทวน / รับรอง" />
        </section>

        {/* Footer */}
        <footer className="mt-8 flex items-end justify-between gap-4 border-t border-slate-400 pt-2 text-[10.5px] text-slate-600">
          <p>{ORG}<br />เอกสารพิมพ์จากระบบ Lab Incident · อ้างอิง {report.eventId}</p>
          <p className="text-right">พิมพ์เมื่อ {thaiDateTime(printedAt)}</p>
        </footer>
      </article>
    </div>
  );
}
