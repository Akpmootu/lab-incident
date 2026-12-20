import { useMemo, useState } from "react";
import { cn } from "../../lib/utils";
import { CONSEQUENCE_LEVELS, LIKELIHOOD_LEVELS, RISK_DEGREES, consequenceFromImpact, riskDegree, type RiskDegree } from "../../lib/riskMatrix";
import { DEPARTMENTS, IMPACT_LEVELS, RISK_ITEMS, riskTypeOfItem, entryErrors, entryScore, impactColor, likelihoodColor, setEntryItem, type RiskEntry, type RiskType } from "../../lib/riskEntries";
import ImpactTooltip from "./ImpactTooltip";
import { RISK_TAB_THEME, riskTypeBadge, type RiskTab } from "./riskTypeTheme";

type Tab = RiskTab;

interface Props {
  entry: RiskEntry;
  index: number;
  open: boolean;
  attempted: boolean;
  canRemove: boolean;
  processType: string;
  popularity: Record<string, number>;
  pastCustomItems: string[];
  deptCounts: Record<string, number>;
  onChange: (entry: RiskEntry) => void;
  onOpen: () => void;
  onRemove: () => void;
  onDone: () => void;
}

const CLINIC_PROCESSES = ["Pre-analytical", "Analytical", "Post-analytical"] as const;
const ALL_CLINIC = CLINIC_PROCESSES.flatMap((process) => RISK_ITEMS[process]);

function FieldError({ show, children }: { show: boolean; children: string }) {
  if (!show) return null;
  return <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600"><i className="fa-solid fa-circle-exclamation" />{children}</p>;
}

function ScoreBadge({ entry, compact = false }: { entry: RiskEntry; compact?: boolean }) {
  const score = entryScore(entry);
  if (!score) return <span data-testid="entry-score" className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-400">ยังไม่มีคะแนน</span>;
  const degree = RISK_DEGREES[score.degree];
  return <span data-testid="entry-score" className={cn("inline-flex items-center gap-1 rounded-full font-bold", compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs")} style={{ background: degree.bg, color: degree.text }}>{score.likelihood} × {score.consequence} = {score.score} · {degree.th}</span>;
}

const DEGREE_ORDER: RiskDegree[] = ["Low", "Medium", "High", "Extreme"];

/** Big L × C result, where it falls on the 5×5 matrix, and which band it is in. */
function ScorePanel({ entry }: { entry: RiskEntry }) {
  const score = entryScore(entry);
  if (!score) {
    return (
      <div className="flex items-center gap-4 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-4">
        <span data-testid="entry-score" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl font-black text-slate-300 ring-1 ring-slate-200">?</span>
        <p className="text-sm text-slate-500"><b className="block text-slate-700">คะแนนความเสี่ยงสุทธิ (L × C)</b>เลือกระดับผลกระทบและโอกาสเกิดซ้ำ ระบบจะคำนวณคะแนนและบอกตำแหน่งใน Risk Matrix ให้</p>
      </div>
    );
  }
  const degree = RISK_DEGREES[score.degree];
  return (
    <div data-testid="score-panel" className="overflow-hidden rounded-2xl border-2 bg-white" style={{ borderColor: degree.bg }}>
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4 sm:flex-1">
          <div data-testid="entry-score" className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl shadow-lg" style={{ background: degree.bg, color: degree.text }}>
            <span className="text-5xl font-black leading-none tabular-nums">{score.score}</span>
            <span className="mt-1 text-[11px] font-bold opacity-90">L{score.likelihood} × C{score.consequence}</span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">คะแนนความเสี่ยงสุทธิ (L × C)</p>
            <p className="mt-0.5 text-xl font-black text-slate-900">ความเสี่ยง{degree.th} <span className="text-sm font-bold text-slate-400">({score.degree} · {degree.range})</span></p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{degree.meaning}</p>
          </div>
        </div>
        {/* Mini risk matrix: Likelihood 5→1 from top, Consequence 1→5 from left */}
        <div className="flex shrink-0 items-center gap-1.5 self-center" aria-label={`ตำแหน่งใน Risk Matrix: Likelihood ${score.likelihood}, Consequence ${score.consequence}`}>
          <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400 [writing-mode:vertical-rl] rotate-180">Likelihood</span>
          <div>
            <div className="grid grid-cols-5 gap-0.5">
              {[5, 4, 3, 2, 1].flatMap((l) => [1, 2, 3, 4, 5].map((c) => {
                const here = l === score.likelihood && c === score.consequence;
                const cell = RISK_DEGREES[riskDegree(l * c)];
                return <span key={`${l}-${c}`} data-testid={here ? "matrix-cell-active" : undefined} className={cn("flex h-6 w-6 items-center justify-center rounded text-[9px] font-bold sm:h-7 sm:w-7", here && "z-10 scale-125 shadow-lg ring-2 ring-slate-900")} style={{ background: cell.bg, color: cell.text, opacity: here ? 1 : 0.35 }}>{here ? l * c : ""}</span>;
              }))}
            </div>
            <p className="mt-1 text-center text-[9px] font-bold uppercase tracking-wide text-slate-400">Consequence</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-4 border-t border-slate-100">
        {DEGREE_ORDER.map((name) => {
          const band = RISK_DEGREES[name];
          const active = name === score.degree;
          return <span key={name} className={cn("px-1 py-1.5 text-center text-[10px] font-bold transition sm:text-[11px]", !active && "opacity-30")} style={{ background: band.bg, color: band.text }}>{band.th} {band.range}{active && <i className="fa-solid fa-caret-up ml-1" />}</span>;
        })}
      </div>
    </div>
  );
}

export default function RiskEntryCard({ entry, index, open, attempted, canRemove, processType, popularity, pastCustomItems, deptCounts, onChange, onOpen, onRemove, onDone }: Props) {
  const [tab, setTab] = useState<Tab>(entry.custom ? "custom" : entry.risk_type === "Non-clinic" ? "Non-clinic" : "Clinic");
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(!entry.item);
  const [impactTip, setImpactTip] = useState<{ level: string; left: number; bottom: number; width: number } | null>(null);
  const showImpactTip = (level: string, button: HTMLElement) => {
    const grid = button.parentElement;
    if (!grid) return;
    const width = Math.min(300, grid.clientWidth);
    const center = button.offsetLeft + button.offsetWidth / 2;
    const left = Math.max(0, Math.min(center - width / 2, grid.clientWidth - width));
    setImpactTip({ level, left, bottom: grid.clientHeight - button.offsetTop + 8, width });
  };
  const missing = entryErrors(entry);
  const show = (field: string) => attempted && missing.includes(field as never);
  const set = (patch: Partial<RiskEntry>) => onChange({ ...entry, ...patch });
  const choose = (item: string, custom: boolean, customType?: "" | RiskType) => { onChange(setEntryItem(entry, item, custom, customType)); if (!custom) { setPicking(false); setQuery(""); } };

  const byPopularity = (a: string, b: string) => (popularity[b] || 0) - (popularity[a] || 0);
  const clinicItems = processType && processType in RISK_ITEMS ? RISK_ITEMS[processType as keyof typeof RISK_ITEMS] : ALL_CLINIC;
  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return [
        ...CLINIC_PROCESSES.flatMap((process) => RISK_ITEMS[process].map((item) => ({ item, tag: `Clinic · ${process}` }))),
        ...RISK_ITEMS["Non-clinic"].map((item) => ({ item, tag: "Non-clinic" })),
      ].filter((option) => option.item.toLowerCase().includes(q)).sort((a, b) => byPopularity(a.item, b.item));
    }
    const list = tab === "Non-clinic" ? RISK_ITEMS["Non-clinic"] : clinicItems;
    return [...list].sort(byPopularity).map((item) => ({ item, tag: "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab, processType, popularity]);

  const score = entryScore(entry);
  const scale = entry.risk_type ? IMPACT_LEVELS[entry.risk_type] : [];

  if (!open) {
    const degree = score ? RISK_DEGREES[score.degree] : null;
    return (
      <div data-testid="entry-card" className="group flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-maroon-200 sm:flex-row sm:items-center" style={degree ? { borderLeft: `6px solid ${degree.bg}` } : undefined}>
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-label={`แก้ไขรายการความเสี่ยงที่ ${index + 1}`}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-maroon-50 text-sm font-bold text-maroon-700">{index + 1}</span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-sm text-slate-900">{entry.item || "ยังไม่ได้เลือกรายการความเสี่ยง"}</b>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              {entry.risk_type && <span className={cn("rounded-full px-2 py-0.5 font-semibold", riskTypeBadge(entry.risk_type))}>{entry.custom ? "ระบุเอง · " : ""}{entry.risk_type}</span>}
              {entry.impact_level && <span>ผลกระทบ {entry.impact_level}</span>}
              {entry.causing_department && <span>· {entry.causing_department}</span>}
              <ScoreBadge entry={entry} compact />
            </span>
          </span>
        </button>
        <div className="flex items-center gap-2 sm:shrink-0">
          {missing.length > 0 ? <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700" data-error={attempted ? "true" : undefined}>ค้าง {missing.length} ช่อง</span> : <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700"><i className="fa-solid fa-check mr-1" />ครบ</span>}
          <button type="button" onClick={onOpen} className="icon-button" title="แก้ไข" aria-label="แก้ไข"><i className="fa-solid fa-pen" /></button>
          {canRemove && <button type="button" data-testid="remove-entry" onClick={onRemove} className="icon-button hover:!text-rose-600" title="ลบรายการ" aria-label="ลบรายการ"><i className="fa-solid fa-trash-can" /></button>}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="entry-card" id={`entry-${entry.key}`} className="rounded-2xl border-2 border-maroon-200 bg-white shadow-[0_14px_34px_rgba(128,0,0,.07)]">
      <div className="flex items-center justify-between gap-3 rounded-t-2xl border-b border-maroon-100 bg-maroon-50/60 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-maroon-700 text-sm font-bold text-white">{index + 1}</span><b className="text-sm text-maroon-900">รายการความเสี่ยงที่ {index + 1}</b></div>
        {canRemove && <button type="button" data-testid="remove-entry" onClick={onRemove} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"><i className="fa-solid fa-trash-can mr-1.5" />ลบรายการนี้</button>}
      </div>

      <div className="space-y-6 p-4 sm:p-5">
        {/* Risk item */}
        <section data-field="item" data-error={show("item") || show("risk_type") ? "true" : undefined}>
          <p className="mb-2 text-sm font-bold text-slate-800">รายการความเสี่ยง <span className="text-rose-500">*</span></p>
          {entry.item && !picking && !entry.custom ? (
            <div data-testid="chosen-item" className={cn("flex items-start gap-3 rounded-xl border-2 p-3", RISK_TAB_THEME[entry.risk_type === "Non-clinic" ? "Non-clinic" : "Clinic"].chosen)}>
              <i className={cn("fa-solid fa-circle-check mt-0.5", RISK_TAB_THEME[entry.risk_type === "Non-clinic" ? "Non-clinic" : "Clinic"].chosenIcon)} />
              <div className="min-w-0 flex-1"><b className={cn("block text-sm", RISK_TAB_THEME[entry.risk_type === "Non-clinic" ? "Non-clinic" : "Clinic"].chosenText)}>{entry.item}</b><span className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600"><span className={cn("rounded-full px-2 py-0.5 font-bold", riskTypeBadge(entry.risk_type))}>{entry.risk_type}</span>ใช้ระดับผลกระทบ {entry.risk_type === "Clinic" ? "A–I" : "0–4"}</span></div>
              <button type="button" onClick={() => setPicking(true)} className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">เปลี่ยน</button>
            </div>
          ) : (
            <div className={cn("rounded-xl border-2 p-3 transition-colors", show("item") || show("risk_type") ? "border-rose-300 bg-rose-50/30" : query.trim() ? "border-slate-200 bg-slate-50/70" : RISK_TAB_THEME[tab].panel)}>
              <div className="relative">
                <i className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                <input data-testid="item-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="พิมพ์ค้นหารายการความเสี่ยง..." className="w-full border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-maroon-400 focus:ring-4 focus:ring-maroon-500/10" />
              </div>
              {!query.trim() && (
                <div role="tablist" className="mt-3 grid grid-cols-3 gap-2">
                  {([["Clinic", "fa-stethoscope", processType || "ทุกขั้นตอน"], ["Non-clinic", "fa-building", "ทั่วไป"], ["custom", "fa-pen", "ไม่มีในรายการ"]] as const).map(([id, icon, sub]) => (
                    <button key={id} type="button" role="tab" data-testid={`tab-${id}`} aria-selected={tab === id} onClick={() => setTab(id)} className={cn("rounded-xl px-2 py-2 text-center text-xs font-bold transition", tab === id ? RISK_TAB_THEME[id].tabActive : RISK_TAB_THEME[id].tab)}>
                      <i className={cn("fa-solid mb-0.5 block sm:mr-1.5 sm:inline", icon)} /><span className="whitespace-nowrap">{id === "custom" ? "ระบุเอง" : id}</span><span className={cn("mt-0.5 block text-[10px] font-medium", tab === id ? "text-white/85" : "opacity-70")}>{sub}</span>
                    </button>
                  ))}
                </div>
              )}
              {tab === "custom" && !query.trim() ? (
                <div className="mt-3 space-y-3">
                  <input name="custom_item" value={entry.custom ? entry.item : ""} onChange={(event) => choose(event.target.value, true, entry.custom ? entry.risk_type : "")} placeholder="ระบุรายการความเสี่ยง" className="w-full border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-maroon-400 focus:ring-4 focus:ring-maroon-500/10" />
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-slate-600">รายการนี้เป็นประเภท <span className="text-rose-500">*</span></p>
                    <div className="grid grid-cols-2 gap-2">{(["Clinic", "Non-clinic"] as const).map((type) => <button key={type} type="button" onClick={() => choose(entry.custom ? entry.item : "", true, type)} className={cn("rounded-xl py-2.5 text-sm font-bold transition", entry.custom && entry.risk_type === type ? RISK_TAB_THEME[type].tabActive : RISK_TAB_THEME[type].tab)}>{type}</button>)}</div>
                  </div>
                  {pastCustomItems.length > 0 && <div><p className="mb-1.5 text-[11px] font-semibold text-slate-500">เคยบันทึก:</p><div className="flex flex-wrap gap-1.5">{pastCustomItems.slice(0, 8).map((item) => <button key={item} type="button" onClick={() => choose(item, true, entry.custom ? entry.risk_type : "")} className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200 hover:text-maroon-700 hover:ring-maroon-200">{item}</button>)}</div></div>}
                </div>
              ) : (
                <div role="radiogroup" className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {options.length === 0 && <p className="py-6 text-center text-sm text-slate-400">ไม่พบรายการ ลองแท็บ “ระบุเอง”</p>}
                  {options.map(({ item, tag }) => {
                    const selected = !entry.custom && entry.item === item;
                    const theme = RISK_TAB_THEME[riskTypeOfItem(item)];
                    return (
                      <button key={item} type="button" role="radio" aria-checked={selected} onClick={() => choose(item, false)} className={cn("flex w-full items-start gap-3 rounded-xl border-2 px-3 py-2.5 text-left text-sm transition", selected ? theme.selected : "border-transparent bg-white text-slate-700 hover:border-slate-200")}>
                        <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2", selected ? theme.dot.split(" ")[0] : "border-slate-300")}>{selected && <span className={cn("h-2 w-2 rounded-full", theme.dot.split(" ")[1])} />}</span>
                        <span className="min-w-0 flex-1 leading-snug">{item}{tag && <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold", theme.badge)}>{tag}</span>}</span>
                        {(popularity[item] || 0) > 0 && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{popularity[item]} ครั้ง</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <FieldError show={show("item")}>กรุณาเลือกหรือระบุรายการความเสี่ยง</FieldError>
          <FieldError show={!show("item") && show("risk_type")}>กรุณาเลือกประเภท Clinic หรือ Non-clinic ของรายการที่ระบุเอง</FieldError>
        </section>

        {/* Details */}
        <label data-field="initial_response" data-error={show("initial_response") ? "true" : undefined} className="block">
          <span className="mb-1.5 block text-sm font-bold text-slate-800">การแก้ไขเบื้องต้น (Correction) <span className="text-rose-500">*</span><span className="ml-2 text-xs font-medium text-slate-400">ของรายการความเสี่ยงนี้</span></span>
          <textarea name="initial_response" rows={3} value={entry.initial_response} onChange={(event) => set({ initial_response: event.target.value })} placeholder="ทำอะไรไปแล้วทันทีเพื่อแก้ไขความเสี่ยงนี้" className={cn("w-full resize-y border bg-white px-3 py-2.5 text-sm leading-relaxed outline-none transition focus:ring-4 focus:ring-maroon-500/10", show("initial_response") ? "border-rose-300" : "border-slate-200 focus:border-maroon-400")} />
          <FieldError show={show("initial_response")}>กรุณากรอกการแก้ไขเบื้องต้น</FieldError>
        </label>

        {/* Impact */}
        <section data-field="impact_level" data-error={show("impact_level") ? "true" : undefined}>
          <p className="mb-2 text-sm font-bold text-slate-800">ระดับผลกระทบ (Consequence) <span className="text-rose-500">*</span>{entry.risk_type && <span className="ml-2 text-xs font-medium text-slate-400">{entry.risk_type === "Clinic" ? "Clinic: A–I" : "Non-clinic: 0–4"}</span>}</p>
          {!entry.risk_type ? <p className="rounded-xl border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500"><i className="fa-solid fa-circle-info mr-1.5" />เลือกรายการความเสี่ยงก่อน ระบบจะแสดงระดับผลกระทบที่ตรงกับประเภทให้</p> : (
            <div className={cn("relative grid gap-2", entry.risk_type === "Clinic" ? "grid-cols-3 sm:grid-cols-9" : "grid-cols-1 sm:grid-cols-5")}>
              {scale.map((level) => {
                const c = consequenceFromImpact(level) || 1;
                const info = CONSEQUENCE_LEVELS[c - 1];
                const selected = entry.impact_level === level;
                const color = impactColor(level, entry.risk_type as RiskType);
                return (
                  <button key={level} type="button" data-testid={`impact-${level}`} aria-pressed={selected} onClick={() => set({ impact_level: level })} onMouseEnter={(event) => showImpactTip(level, event.currentTarget)} onFocus={(event) => showImpactTip(level, event.currentTarget)} onMouseLeave={() => setImpactTip(null)} onBlur={() => setImpactTip(null)} aria-describedby={impactTip?.level === level ? `${entry.key}-impact-tip` : undefined} style={{ backgroundColor: selected ? color.active : color.bg, opacity: entry.impact_level && !selected ? 0.55 : 1, textShadow: "0 1px 2px rgba(0,0,0,.25)" }} className={cn("rounded-xl px-2 py-2 text-center text-white transition hover:opacity-100", selected ? "scale-105 shadow-lg ring-4 ring-slate-300" : "hover:scale-[1.03]")}>
                    <b className="block text-lg leading-none">{level}</b>
                    <span className="mt-1 block text-[10px] font-semibold text-white/90">{info.label}</span>
                    {entry.risk_type === "Non-clinic" && <span className="mt-1 block text-[10px] leading-snug text-white">{info.nonClinicText}</span>}
                    {selected && <i className="fa-solid fa-check mt-1 block text-xs" />}
                  </button>
                );
              })}
              {impactTip && <ImpactTooltip id={`${entry.key}-impact-tip`} level={impactTip.level} riskType={entry.risk_type as RiskType} left={impactTip.left} bottom={impactTip.bottom} width={impactTip.width} />}
            </div>
          )}
          <FieldError show={show("impact_level")}>กรุณาเลือกระดับผลกระทบ</FieldError>
        </section>

        {/* Likelihood */}
        <section data-field="likelihood" data-error={show("likelihood") ? "true" : undefined}>
          <p className="mb-2 text-sm font-bold text-slate-800">โอกาสเกิดซ้ำ (Likelihood) <span className="text-rose-500">*</span></p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {LIKELIHOOD_LEVELS.map((level) => {
              const selected = entry.likelihood === String(level.value);
              const color = likelihoodColor(level.value);
              return (
                <button key={level.value} type="button" data-testid={`likelihood-${level.value}`} aria-pressed={selected} onClick={() => set({ likelihood: String(level.value) })} style={{ backgroundColor: selected ? color.active : color.bg, opacity: entry.likelihood && !selected ? 0.55 : 1, textShadow: "0 1px 2px rgba(0,0,0,.25)" }} className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-left text-white transition hover:opacity-100 sm:flex-col sm:items-center sm:text-center", selected ? "scale-[1.03] shadow-lg ring-4 ring-slate-300" : "hover:scale-[1.02]")}>
                  <b className="text-lg leading-none">{level.value}</b>
                  <span className="min-w-0 flex-1"><span className="block text-xs font-bold">{level.label} · {level.th}</span><span className="block text-[10px] text-white/90">{level.rule}</span></span>
                  {selected && <i className="fa-solid fa-check text-xs" />}
                </button>
              );
            })}
          </div>
          <FieldError show={show("likelihood")}>กรุณาเลือกโอกาสเกิดซ้ำ</FieldError>
        </section>

        <ScorePanel entry={entry} />

        {/* Department */}
        <section data-field="causing_department" data-error={show("causing_department") ? "true" : undefined}>
          <p className="mb-2 text-sm font-bold text-slate-800">หน่วยงานที่ทำให้เกิดอุบัติการณ์ <span className="text-rose-500">*</span></p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" data-testid="dept-LAB" onClick={() => set({ causing_department: "LAB" })} className={cn("inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-bold transition", entry.causing_department === "LAB" ? "border-maroon-500 bg-maroon-50 text-maroon-800" : "border-slate-200 bg-white text-slate-600 hover:border-maroon-200")}><i className="fa-solid fa-flask" />ห้องปฏิบัติการ (LAB)</button>
            <div className="relative flex-1">
              <select data-testid="dept-select" value={entry.causing_department} onChange={(event) => set({ causing_department: event.target.value })} className={cn("w-full appearance-none border bg-white py-2.5 pl-3 pr-9 text-sm outline-none focus:ring-4 focus:ring-maroon-500/10", show("causing_department") ? "border-rose-300" : "border-slate-200 focus:border-maroon-400")}>
                <option value="">— หน่วยงานอื่น —</option>
                {[...DEPARTMENTS].sort((a, b) => (deptCounts[b] || 0) - (deptCounts[a] || 0)).map((dept) => <option key={dept} value={dept}>{dept}{deptCounts[dept] ? ` (${deptCounts[dept]} ครั้ง)` : ""}</option>)}
              </select>
              <i className="fa-solid fa-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400" />
            </div>
          </div>
          <FieldError show={show("causing_department")}>กรุณาเลือกหน่วยงานที่ทำให้เกิดอุบัติการณ์</FieldError>
        </section>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button type="button" data-testid="entry-done" onClick={onDone} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"><i className="fa-solid fa-check" />เสร็จรายการนี้</button>
        </div>
      </div>
    </div>
  );
}
