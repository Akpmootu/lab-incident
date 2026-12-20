import { RISK_DEGREES, type RiskDegree } from "../../lib/riskMatrix";
import { entryScore, type EventHeader, type RiskEntry } from "../../lib/riskEntries";
import { riskTypeBadge } from "./riskTypeTheme";
import ReviewMatrix from "./ReviewMatrix";

interface Props {
  header: EventHeader;
  entries: RiskEntry[];
  saving: boolean;
  onBack: () => void;
  onConfirm: () => void;
}

const thaiDate = (date: string) => (date ? new Date(`${date}T00:00:00`).toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric" }) : "-");

export default function ReviewSummary({ header, entries, saving, onBack, onConfirm }: Props) {
  const degreeCounts = entries.reduce<Partial<Record<RiskDegree, number>>>((acc, entry) => {
    const score = entryScore(entry);
    if (score) acc[score.degree] = (acc[score.degree] || 0) + 1;
    return acc;
  }, {});

  return (
    <div data-testid="review-panel" className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <i className="fa-solid fa-clipboard-check mt-0.5 text-sky-600" />
        <p><b>ตรวจสอบข้อมูลก่อนบันทึก</b> หากถูกต้องแล้วกด “ยืนยันการบันทึก” ระบบจะบันทึก {entries.length} รายการความเสี่ยงเป็นเหตุการณ์เดียวกัน</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><i className="fa-solid fa-calendar-day text-maroon-600" />ข้อมูลเหตุการณ์</p>
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-500">วันที่เกิดอุบัติการณ์</dt><dd className="font-bold text-slate-900">{thaiDate(header.incident_date)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">ประเภทกลุ่ม</dt><dd><span className={header.group_type === "Miss" ? "rounded-full bg-rose-100 px-2.5 py-0.5 font-bold text-rose-700" : "rounded-full bg-violet-100 px-2.5 py-0.5 font-bold text-violet-700"}>{header.group_type}</span></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">ขั้นตอนอุบัติการณ์</dt><dd className="font-bold text-slate-900">{header.process_type}</dd></div>
          </dl>
          <div className="mt-4 rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-400">รายละเอียดอุบัติการณ์</p><p data-testid="review-details" className="mt-1 whitespace-pre-line text-sm text-slate-700">{header.incident_details}</p></div>
        </section>
        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5 shadow-sm">
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-violet-700"><i className="fa-solid fa-user-check" />ผู้รับผิดชอบ</p>
          <p className="text-lg font-bold text-violet-950">{header.responsible_person}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(Object.keys(RISK_DEGREES) as RiskDegree[]).filter((degree) => degreeCounts[degree]).map((degree) => (
              <span key={degree} className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: RISK_DEGREES[degree].bg, color: RISK_DEGREES[degree].text }}>{RISK_DEGREES[degree].th} {degreeCounts[degree]}</span>
            ))}
          </div>
        </section>
      </div>

      <ReviewMatrix entries={entries} />

      <section className="space-y-3">
        <p className="text-sm font-bold text-slate-800">รายการความเสี่ยง {entries.length} รายการ</p>
        {entries.map((entry, index) => {
          const score = entryScore(entry);
          const degree = score ? RISK_DEGREES[score.degree] : null;
          return (
            <article key={entry.key} data-testid="review-entry" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" style={degree ? { borderLeft: `8px solid ${degree.bg}` } : undefined}>
              <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><span className="text-xs font-bold text-slate-400">รายการที่ {index + 1} <span className={`ml-1 rounded-full px-2 py-0.5 ${riskTypeBadge(entry.risk_type)}`}>{entry.risk_type}</span></span><b className="block text-sm text-slate-900">{entry.item}</b></div>
                {score && degree && <span className="shrink-0 self-start rounded-full px-3 py-1.5 text-xs font-bold sm:self-center" style={{ background: degree.bg, color: degree.text }}>{score.likelihood} × {score.consequence} = {score.score} · {degree.th}</span>}
              </div>
              <div className="grid gap-4 px-5 py-4 text-sm md:grid-cols-[1fr_auto]">
                <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs font-semibold text-emerald-700">การแก้ไขเบื้องต้น</p><p className="mt-1 whitespace-pre-line text-emerald-900">{entry.initial_response}</p></div>
                <dl className="grid grid-cols-3 gap-3 text-center md:w-56 md:grid-cols-1 md:text-left">
                  <div><dt className="text-xs text-slate-400">ผลกระทบ</dt><dd className="font-bold text-slate-800">{entry.impact_level}</dd></div>
                  <div><dt className="text-xs text-slate-400">โอกาสเกิดซ้ำ</dt><dd className="font-bold text-slate-800">{entry.likelihood}</dd></div>
                  <div><dt className="text-xs text-slate-400">หน่วยงาน</dt><dd className="font-bold text-slate-800">{entry.causing_department}</dd></div>
                </dl>
              </div>
            </article>
          );
        })}
      </section>

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-between">
        <button type="button" onClick={onBack} disabled={saving} className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"><i className="fa-solid fa-arrow-left mr-2" />กลับไปแก้ไข</button>
        <button type="button" data-testid="confirm-save" onClick={onConfirm} disabled={saving} className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"><i className={saving ? "fa-solid fa-spinner fa-spin mr-2" : "fa-solid fa-floppy-disk mr-2"} />{saving ? "กำลังบันทึก..." : "ยืนยันการบันทึก"}</button>
      </div>
    </div>
  );
}
