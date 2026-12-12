import { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { fetchIncidents, updateIncident, IncidentRecord } from '../lib/dataApi';
import { cn } from '../lib/utils';
import { PageSkeleton } from '../components/Skeleton';
import {
  CONSEQUENCE_LEVELS, FISCAL_MONTHS, FISCAL_QUARTERS, LIKELIHOOD_LEVELS, PeriodMode, RISK_DEGREES, RiskDegree,
  IncidentAssessment, assessIncidents, fiscalPeriodRange, fiscalYearOf, inRange, riskDegree,
} from '../lib/riskMatrix';

const DEGREE_ORDER: RiskDegree[] = ['Extreme', 'High', 'Medium', 'Low'];

function DegreeChip({ degree }: { degree: RiskDegree }) {
  const d = RISK_DEGREES[degree];
  return <span className="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold whitespace-nowrap" style={{ backgroundColor: d.bg, color: d.text }}>{d.th} ({degree})</span>;
}

export default function RiskMatrix() {
  const today = new Date();
  const currentFY = fiscalYearOf(today.toISOString());
  const currentFiscalMonth = (today.getMonth() + 3) % 12;

  const [data, setData] = useState<IncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [fiscalYear, setFiscalYear] = useState(currentFY);
  const [mode, setMode] = useState<PeriodMode>('quarter');
  const [periodIndex, setPeriodIndex] = useState(Math.floor(currentFiscalMonth / 3));
  const [riskType, setRiskType] = useState('all');
  const [processType, setProcessType] = useState('all');
  const [groupType, setGroupType] = useState('all');
  const [selectedCell, setSelectedCell] = useState<{ l: number; c: number } | null>(null);
  const [showCriteria, setShowCriteria] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    fetchIncidents().then(setData).catch(() => Swal.fire('ข้อผิดพลาด', 'ไม่สามารถโหลดข้อมูลได้', 'error')).finally(() => setLoading(false));
  }, []);

  const years = useMemo(() => Array.from(new Set([currentFY, ...data.map(d => fiscalYearOf(d.incident_date))])).sort((a, b) => b - a), [data, currentFY]);

  const changeMode = (next: PeriodMode) => {
    setMode(next);
    setPeriodIndex(next === 'month' ? currentFiscalMonth : next === 'quarter' ? Math.floor(currentFiscalMonth / 3) : 0);
  };

  const [start, end] = fiscalPeriodRange(fiscalYear, mode, periodIndex);
  const isFuture = start > today;
  const periodLabel = mode === 'year' ? `ปีงบประมาณ ${fiscalYear}` : `${mode === 'quarter' ? FISCAL_QUARTERS[periodIndex] : FISCAL_MONTHS[periodIndex]} ปีงบประมาณ ${fiscalYear}`;

  const filtered = useMemo(() => data.filter(d =>
    inRange(d.incident_date, start, end)
    && (riskType === 'all' || d.risk_type === riskType)
    && (processType === 'all' || d.process_type === processType)
    && (groupType === 'all' || d.group_type === groupType),
  ), [data, start.getTime(), end.getTime(), riskType, processType, groupType]);

  const allAssessments = useMemo(() => assessIncidents(filtered), [filtered]);
  const assessments = allAssessments.filter(a => a.score !== null);
  const unassessed = allAssessments.filter(a => a.score === null);

  const saveLikelihood = async (a: IncidentAssessment, likelihood: number) => {
    setSavingId(a.incident.id);
    try {
      const updated = await updateIncident(a.incident.id, { likelihood });
      setData(prev => prev.map(item => item.id === a.incident.id ? { ...item, ...updated } : item));
    } catch (error: any) {
      Swal.fire('บันทึกไม่สำเร็จ', error?.message || 'ไม่สามารถบันทึกโอกาสเกิดซ้ำได้', 'error');
    } finally {
      setSavingId(null);
    }
  };

  useEffect(() => setSelectedCell(null), [fiscalYear, mode, periodIndex, riskType, processType, groupType]);

  const cellItems = (l: number, c: number) => assessments.filter(a => a.likelihood === l && a.consequence === c);
  const listed = selectedCell ? cellItems(selectedCell.l, selectedCell.c) : assessments;
  const degreeCounts = DEGREE_ORDER.map(degree => ({ degree, count: assessments.filter(a => a.degree === degree).length }));

  if (loading) return <PageSkeleton />;

  const selectClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-maroon-500 focus:ring-2 focus:ring-maroon-500/10';

  return <div className="space-y-6">
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-maroon-800 to-maroon-900 px-6 py-7 text-white shadow-xl shadow-maroon-900/15 sm:px-8">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-maroon-200">Risk Assessment Matrix</p>
      <h2 className="mt-2 text-2xl font-bold sm:text-3xl">แผนผังประเมินความเสี่ยง</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-maroon-100">ทุกเหตุการณ์ที่บันทึกจะมี <b>โอกาสเกิดซ้ำ (Likelihood)</b> ที่ผู้บันทึกประเมิน และ <b>ความรุนแรง (Consequence)</b> แปลงจากระดับผลกระทบ แล้วคำนวณคะแนนความเสี่ยงสุทธิ = Likelihood × Consequence ของแต่ละเหตุการณ์</p>
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className="space-y-1.5 text-xs font-bold text-slate-500">ปีงบประมาณ
          <select className={selectClass} value={fiscalYear} onChange={e => setFiscalYear(Number(e.target.value))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        </label>
        <div className="space-y-1.5 text-xs font-bold text-slate-500">ช่วงเวลา
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {([['year', 'ทั้งปี'], ['quarter', 'ไตรมาส'], ['month', 'เดือน']] as const).map(([value, label]) => <button key={value} onClick={() => changeMode(value)} className={cn('rounded-lg py-2 text-xs font-bold transition', mode === value ? 'bg-white text-maroon-700 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>{label}</button>)}
          </div>
        </div>
        {mode !== 'year' && <label className="space-y-1.5 text-xs font-bold text-slate-500">{mode === 'quarter' ? 'ไตรมาส' : 'เดือน'}
          <select className={selectClass} value={periodIndex} onChange={e => setPeriodIndex(Number(e.target.value))}>{(mode === 'quarter' ? FISCAL_QUARTERS : FISCAL_MONTHS).map((label, i) => <option key={label} value={i}>{label}</option>)}</select>
        </label>}
        <label className="space-y-1.5 text-xs font-bold text-slate-500">ประเภทความเสี่ยง
          <select className={selectClass} value={riskType} onChange={e => setRiskType(e.target.value)}><option value="all">ทั้งหมด</option><option value="Clinic">Clinic</option><option value="Non-clinic">Non-clinic</option></select>
        </label>
        <label className="space-y-1.5 text-xs font-bold text-slate-500">ขั้นตอนอุบัติการณ์
          <select className={selectClass} value={processType} onChange={e => setProcessType(e.target.value)}><option value="all">ทั้งหมด</option><option value="Pre-analytical">Pre-analytical</option><option value="Analytical">Analytical</option><option value="Post-analytical">Post-analytical</option></select>
        </label>
        <label className="space-y-1.5 text-xs font-bold text-slate-500">ประเภทกลุ่ม
          <select className={selectClass} value={groupType} onChange={e => setGroupType(e.target.value)}><option value="all">ทั้งหมด</option><option value="Miss">Miss</option><option value="Near Miss">Near Miss</option></select>
        </label>
      </div>
      <p className="mt-4 text-xs text-slate-500"><i className="fa-regular fa-calendar mr-1.5" />{periodLabel} · {filtered.length} เหตุการณ์ · พล็อตในแผนผัง {assessments.length} เหตุการณ์{unassessed.length > 0 && <> · <a href="#unassessed" className="font-semibold text-amber-700 underline">ยังไม่ประเมินโอกาสเกิดซ้ำ {unassessed.length} เหตุการณ์</a></>}</p>
    </section>

    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {degreeCounts.map(({ degree, count }) => <div key={degree} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: RISK_DEGREES[degree].bg }} /><span className="text-xs font-bold text-slate-500">{RISK_DEGREES[degree].th} ({degree})</span></div>
        <p className="mt-2 text-3xl font-bold text-slate-900">{count}</p>
        <p className="text-[11px] text-slate-400">เหตุการณ์ · คะแนน {RISK_DEGREES[degree].range}</p>
      </div>)}
    </section>

    <section className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-bold text-slate-900">แผนผังประเมินความเสี่ยง (Risk Assessment Matrix)</h3>
        <p className="mt-1 text-xs text-slate-500">จุด 1 จุด = 1 เหตุการณ์ พล็อตตาม L × C ของเหตุการณ์นั้น · ตัวเลขมุมซ้าย = คะแนนความเสี่ยง · มุมขวา = จำนวนเหตุการณ์ · คลิกช่องเพื่อดูรายการ</p>
        <div className="mt-5 overflow-x-auto">
          <div className="min-w-[340px]">
            <div className="flex">
              <div className="flex w-8 items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[11px] font-bold text-slate-500">Consequence (ความรุนแรง)</span></div>
              <div className="flex-1">
                {[5, 4, 3, 2, 1].map(c => <div key={c} className="flex">
                  <div className="flex w-20 shrink-0 flex-col items-center justify-center border-r border-slate-200 pr-2 text-center"><span className="text-xs font-semibold text-slate-700">{CONSEQUENCE_LEVELS[c - 1].label}</span><span className="text-xs font-bold text-slate-400">{c}</span></div>
                  {[1, 2, 3, 4, 5].map(l => {
                    const score = l * c;
                    const degree = RISK_DEGREES[riskDegree(score)];
                    const items = cellItems(l, c);
                    const active = selectedCell?.l === l && selectedCell?.c === c;
                    return <button key={l} onClick={() => setSelectedCell(active ? null : { l, c })} title={`Likelihood ${l} × Consequence ${c} = ${score} (${items.length} เหตุการณ์)`}
                      className={cn('relative m-0.5 flex h-20 min-w-0 flex-1 items-center justify-center rounded-md transition focus:outline-none focus:ring-4 focus:ring-slate-300', active ? 'ring-4 ring-slate-900 z-10' : 'hover:brightness-95', selectedCell && !active && 'opacity-50')}
                      style={{ backgroundColor: degree.bg, color: degree.text }}>
                      <span className="absolute left-1.5 top-1 text-[10px] font-semibold opacity-80">{score}</span>
                      {items.length > 0 && <span className="absolute right-1.5 top-1 rounded bg-white/85 px-1 text-[10px] font-bold text-slate-900">{items.length}</span>}
                      {items.length > 0 && <span className="mt-3 flex max-w-full flex-wrap items-center justify-center gap-1 px-1.5">
                        {items.slice(0, 12).map(a => <span key={a.incident.id} title={`${String(a.incident.incident_date).slice(0, 10)} · ${a.item} · L${a.likelihood} × C${a.consequence} = ${a.score}`} className="h-3 w-3 rounded-full border-2 border-white bg-slate-900 shadow-sm" />)}
                        {items.length > 12 && <span className="text-[10px] font-bold">+{items.length - 12}</span>}
                      </span>}
                    </button>;
                  })}
                </div>)}
                <div className="ml-20 flex border-t border-slate-200 pt-1">
                  {LIKELIHOOD_LEVELS.map(l => <div key={l.value} className="flex-1 text-center"><span className="block text-xs font-semibold text-slate-700">{l.label}</span><span className="text-xs font-bold text-slate-400">{l.value}</span></div>)}
                </div>
                <p className="ml-20 mt-1 text-center text-[11px] font-bold text-slate-500">Likelihood (โอกาสเกิด/ความถี่)</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900">เหตุการณ์ {selectedCell ? `(L${selectedCell.l} × C${selectedCell.c} = ${selectedCell.l * selectedCell.c})` : 'เรียงตามคะแนนสุทธิ'}</h3>
            <p className="mt-1 text-xs text-slate-500">{listed.length} เหตุการณ์</p>
          </div>
          {selectedCell && <button onClick={() => setSelectedCell(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50">แสดงทั้งหมด</button>}
        </div>
        <div className="mt-4 max-h-[460px] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="py-2 pr-2">รายการความเสี่ยง</th><th className="px-2 text-center">วันที่</th><th className="px-2 text-center">L</th><th className="px-2 text-center">C</th><th className="px-2 text-center">คะแนน</th><th className="pl-2">ระดับ</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {listed.map(a => <tr key={a.incident.id} className="align-top">
                <td className="py-3 pr-2"><p className="font-medium text-slate-800">{a.item}</p><p className="mt-0.5 text-[11px] text-slate-400">{[a.incident.risk_type, a.incident.process_type, a.incident.group_type, a.incident.impact_level && `ระดับ ${a.incident.impact_level}`].filter(Boolean).join(' · ')}</p></td>
                <td className="whitespace-nowrap px-2 py-3 text-center text-xs text-slate-600">{String(a.incident.incident_date).slice(0, 10)}</td>
                <td className="px-2 py-3 text-center text-slate-600" title={LIKELIHOOD_LEVELS[a.likelihood! - 1].label}>{a.likelihood}</td>
                <td className="px-2 py-3 text-center text-slate-600" title={CONSEQUENCE_LEVELS[a.consequence! - 1].label}>{a.consequence}</td>
                <td className="px-2 py-3 text-center font-bold text-slate-900">{a.score}</td>
                <td className="py-3 pl-2"><DegreeChip degree={a.degree!} /></td>
              </tr>)}
              {!listed.length && <tr><td colSpan={6} className="py-10 text-center text-sm text-slate-400">{isFuture ? 'ช่วงเวลานี้ยังมาไม่ถึง' : filtered.length ? 'ยังไม่มีเหตุการณ์ที่ประเมินโอกาสเกิดซ้ำในช่วงเวลานี้' : 'ไม่มีข้อมูลในช่วงเวลาที่เลือก'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>


    {unassessed.length > 0 && <section id="unassessed" className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
      <h3 className="font-bold text-slate-900"><i className="fa-solid fa-triangle-exclamation mr-2 text-amber-500" />เหตุการณ์ที่ยังไม่ประเมินโอกาสเกิดซ้ำ ({unassessed.length})</h3>
      <p className="mt-1 text-xs text-slate-500">เหตุการณ์เหล่านี้บันทึกก่อนมีช่อง Likelihood จึงยังพล็อตในแผนผังไม่ได้ เลือกโอกาสเกิดซ้ำ 1–5 ระบบจะบันทึกลง Google Sheet และพล็อตลงแผนผังทันที</p>
      <div className="mt-4 max-h-[520px] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="py-2 pr-2">วันที่</th><th className="px-2">รายการความเสี่ยง</th><th className="px-2 text-center">ระดับผลกระทบ</th><th className="px-2 text-center">C</th><th className="pl-2">โอกาสเกิดซ้ำ (L)</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {unassessed.map(a => <tr key={a.incident.id} className="align-top">
              <td className="whitespace-nowrap py-3 pr-2 text-xs text-slate-600">{String(a.incident.incident_date).slice(0, 10)}</td>
              <td className="px-2 py-3"><p className="font-medium text-slate-800">{a.item}</p><p className="mt-0.5 text-[11px] text-slate-400">{[a.incident.risk_type, a.incident.process_type, a.incident.group_type].filter(Boolean).join(' · ')}</p></td>
              <td className="px-2 py-3 text-center text-slate-600">{a.incident.impact_level || '-'}</td>
              <td className="px-2 py-3 text-center text-slate-600">{a.consequence ?? '-'}</td>
              <td className="py-3 pl-2">{a.consequence === null ? <span className="text-xs text-slate-400">ไม่มีระดับผลกระทบ</span> : <div className="flex gap-1">
                {LIKELIHOOD_LEVELS.map(l => { const preview = l.value * a.consequence!; const d = RISK_DEGREES[riskDegree(preview)]; return <button key={l.value} disabled={savingId !== null} onClick={() => saveLikelihood(a, l.value)} title={`${l.label} (${l.rule}) → คะแนน ${preview} ${d.th}`} className="h-8 w-8 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 transition hover:scale-105 disabled:opacity-40" style={{ boxShadow: `inset 0 -3px 0 ${d.bg}` }}>{savingId === a.incident.id ? '…' : l.value}</button>; })}
              </div>}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>}

    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button onClick={() => setShowCriteria(v => !v)} className="flex w-full items-center justify-between px-5 py-4 text-left">
        <span className="font-bold text-slate-900"><i className="fa-solid fa-book-medical mr-2 text-maroon-600" />เกณฑ์การพิจารณา Likelihood, Consequence และระดับความเสี่ยง</span>
        <i className={cn('fa-solid fa-chevron-down text-slate-400 transition', showCriteria && 'rotate-180')} />
      </button>
      {showCriteria && <div className="grid gap-6 border-t border-slate-100 p-5 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-2 text-left">ระดับ</th><th className="p-2 text-left">Likelihood (โอกาสเกิด)</th><th className="p-2 text-left">Consequence ด้าน Clinic</th><th className="p-2 text-left">ด้าน Non-clinic</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{LIKELIHOOD_LEVELS.map((l, i) => { const c = CONSEQUENCE_LEVELS[i]; return <tr key={l.value} className="align-top">
              <td className="p-2 font-bold text-slate-700">{l.value}</td>
              <td className="p-2"><b className="text-slate-800">{l.label}</b> <span className="text-slate-500">({l.th})</span><br /><span className="text-xs text-slate-400">{l.rule}</span></td>
              <td className="p-2"><b className="text-slate-800">{c.label}</b><br /><span className="text-xs text-slate-400">Score {c.clinic}</span></td>
              <td className="p-2 text-xs text-slate-600">{c.nonClinicText} <span className="text-slate-400">(Score {c.nonClinic})</span></td>
            </tr>; })}</tbody>
          </table>
        </div>
        <div className="space-y-2">
          {(['Low', 'Medium', 'High', 'Extreme'] as RiskDegree[]).map(degree => { const d = RISK_DEGREES[degree]; return <div key={degree} className="flex overflow-hidden rounded-xl border border-slate-200">
            <div className="flex w-32 shrink-0 flex-col items-center justify-center p-3 text-center" style={{ backgroundColor: d.bg, color: d.text }}><b>{d.th}</b><span className="text-xs">({degree})</span></div>
            <div className="p-3"><p className="text-xs font-bold text-slate-500">คะแนน {d.range}</p><p className="text-sm text-slate-700">{d.meaning}</p></div>
          </div>; })}
          <p className="pt-2 text-xs leading-5 text-slate-500"><b>วิธีคำนวณในระบบ:</b> แต่ละเหตุการณ์พล็อตเป็น 1 จุด ที่ตำแหน่ง Likelihood ที่ผู้บันทึกเลือก × Consequence ที่แปลงจากระดับผลกระทบ (Clinic A-I / Non-clinic 0-4) ตามตารางด้านซ้าย เหตุการณ์ที่ยังไม่มี Likelihood จะยังไม่ถูกพล็อตจนกว่าจะประเมิน</p>
        </div>
      </div>}
    </section>
  </div>;
}
