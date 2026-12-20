import type { ReactNode } from 'react';
import type { EventReport } from '../../lib/eventReport';
import { RISK_DEGREES } from '../../lib/riskMatrix';
import { impactGuide, type RiskType } from '../../lib/riskEntries';

export const REPORT_ORG = 'กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลกงหรา';
const thaiDate = (value?: string | null) => (value ? new Date(value.length <= 10 ? `${value}T00:00:00` : value).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' }) : '-');
const thaiDateTime = (value?: string | null) => (value ? `${new Date(value).toLocaleString('th-TH', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })} น.` : '-');

function Section({ title, en, children }: { title: string; en: string; children: ReactNode }) {
  return (
    <section className="report-section mt-[4mm] border border-black">
      <h2 data-block className="border-b border-black bg-[#eef1f5] px-[3mm] py-[1mm] text-[16pt] font-bold leading-tight">{title} <span className="font-normal">({en})</span></h2>
      <div className="px-[3mm] py-[1.5mm]">{children}</div>
    </section>
  );
}

function Signature({ role, note, name }: { role: string; note: string; name?: string | null }) {
  return (
    <div className="text-center leading-[1.6]">
      <p className="flex items-end gap-[2mm]"><span>ลงชื่อ</span><span className="mb-[1.6mm] flex-1 border-b border-dotted border-black" /></p>
      <p className="flex items-end gap-[1mm]"><span>(</span>{name ? <span className="flex-1">{name}</span> : <span className="mb-[1.6mm] flex-1 border-b border-dotted border-black" />}<span>)</span></p>
      <p className="font-bold">{role}</p>
      <p className="text-[14pt]">{note}</p>
      <p className="flex items-end gap-[2mm]"><span>วันที่</span><span className="mb-[1.6mm] flex-1 border-b border-dotted border-black" /></p>
    </div>
  );
}

interface Props {
  report: EventReport;
  qrDataUrl: string;
  printedAt: string;
}

/**
 * The A4 incident report of one event. `.report-content` is the 180 mm printable area;
 * elements marked data-block are the places a PDF page may end.
 */
export default function EventReportSheet({ report, qrDataUrl, printedAt }: Props) {
  const { header, entries, highest } = report;
  const top = highest?.degree ? RISK_DEGREES[highest.degree] : null;
  const topGuide = highest ? impactGuide(String(highest.incident.impact_level), (highest.incident.risk_type === 'Non-clinic' ? 'Non-clinic' : 'Clinic') as RiskType) : null;

  return (
    <div className="report-content report-font w-[180mm] text-[16pt] leading-[1.35] text-black">
      <header data-block className="flex items-center gap-[4mm] border-b-[3px] border-double border-black pb-[2.5mm]">
        <img src="/krh-logo.png" alt="โรงพยาบาลกงหรา" className="h-[17mm] w-auto shrink-0" />
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[20pt] font-bold leading-[1.15]">แบบบันทึกรายงานอุบัติการณ์ความเสี่ยง<br />และการแก้ไขสิ่งที่ไม่สอดคล้องกับข้อกำหนด</h1>
          <p className="mt-[0.5mm] text-[16pt] leading-tight">{REPORT_ORG}</p>
        </div>
        <figure className="shrink-0 text-center">
          <img data-testid="report-qr" src={qrDataUrl} alt="QR code ไปยังหน้ารายละเอียดในระบบ" className="h-[21mm] w-[21mm]" />
          <figcaption className="text-[11pt] leading-tight">สแกนดูข้อมูลในระบบ</figcaption>
        </figure>
      </header>

      <table data-block className="report-info mt-[3.5mm] w-full border-collapse">
        <tbody>
          <tr><th>วันที่เกิดอุบัติการณ์</th><td>{thaiDate(header.incident_date)}</td><th>วันที่บันทึกเข้าระบบ</th><td>{thaiDateTime(header.created_at)}</td></tr>
          <tr><th>ประเภทเหตุการณ์</th><td data-testid="report-group">{header.group_type || '-'}</td><th>ผู้บันทึกรายงาน</th><td>{header.responsible_person || '-'}</td></tr>
        </tbody>
      </table>

      <Section title="๑. รายละเอียดเหตุการณ์" en="Problem description">
        <p data-block className="whitespace-pre-wrap">{header.incident_details || '-'}</p>
      </Section>

      <Section title="๒. รายการความเสี่ยงและการประเมินระดับความเสี่ยง" en="Likelihood × Consequence">
        <table data-testid="report-entries" className="report-grid w-full border-collapse text-[14pt]">
          <thead><tr data-block><th className="w-[7mm]">ที่</th><th>รายการความเสี่ยง</th><th className="w-[18mm]">ประเภท</th><th className="w-[17mm]">หน่วยงาน</th><th className="w-[15mm] whitespace-nowrap">ผลกระทบ</th><th className="w-[7mm]">L</th><th className="w-[7mm]">C</th><th className="w-[12mm]">คะแนน</th><th className="w-[18mm]">ระดับ</th></tr></thead>
          <tbody>
            {entries.map((entry, index) => {
              const degree = entry.degree ? RISK_DEGREES[entry.degree] : null;
              return (
                <tr key={entry.incident.id} data-block>
                  <td className="text-center">{index + 1}</td>
                  <td>{entry.item}</td>
                  <td className="text-center">{entry.incident.risk_type || '-'}</td>
                  <td className="text-center">{entry.incident.causing_department || '-'}</td>
                  <td className="text-center">{entry.incident.impact_level || '-'}</td>
                  <td className="text-center">{entry.likelihood ?? '-'}</td>
                  <td className="text-center">{entry.consequence ?? '-'}</td>
                  <td className="text-center font-bold">{entry.score ?? '-'}</td>
                  <td className="text-center">{degree ? <span className="report-degree inline-block whitespace-nowrap rounded-[1mm] px-[1.5mm] font-bold" style={{ background: degree.bg, color: degree.text }}>{degree.th}</span> : 'ยังไม่ประเมิน'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p data-block className="mt-[1mm] text-[14pt] leading-snug">เกณฑ์คะแนน L × C: ต่ำ 1–3 · ปานกลาง 4–9 · สูง 10–16 · สูงมาก 20–25{top && highest ? <> · <b>ระดับสูงสุดของเหตุการณ์ {highest.score} ({top.th})</b></> : null}</p>
        {topGuide && <p data-block className="text-[14pt] leading-snug">การรายงานตามระดับผลกระทบ {highest?.incident.impact_level} ({topGuide.group.name}): {topGuide.group.report.map((line) => line.replace(/^\S+\s/, '')).join(' · ')}</p>}
      </Section>

      <Section title="๓. การแก้ไขเบื้องต้น" en="Correction">
        <ol>
          {entries.map((entry, index) => (
            <li key={entry.incident.id} data-block className="flex gap-[2mm]"><span className="font-bold">{index + 1}.</span><span className="min-w-0 flex-1 whitespace-pre-wrap">{String(entry.incident.initial_response || '').trim() || '-'}</span></li>
          ))}
        </ol>
      </Section>

      <section data-block data-testid="report-signatures" className="report-signatures mt-[9mm] grid grid-cols-2 gap-[24mm] px-[8mm]">
        <Signature role="ผู้บันทึกรายงาน" note="ผู้พบ / รายงานเหตุการณ์" name={header.responsible_person} />
        <Signature role="หัวหน้ากลุ่มงานเทคนิคการแพทย์" note="ผู้ทบทวน / รับรอง" />
      </section>

      <footer data-block className="mt-[6mm] flex justify-between gap-[4mm] border-t border-black pt-[1mm] text-[12pt]">
        <span>{REPORT_ORG} · เอกสารพิมพ์จากระบบ Lab Incident</span>
        <span>พิมพ์เมื่อ {thaiDateTime(printedAt)}</span>
      </footer>
    </div>
  );
}
