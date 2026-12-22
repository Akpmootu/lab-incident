import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { createIncident, createIncidentEvent, fetchIncidentPopularity, fetchNotificationSettings } from "../lib/dataApi";
import { cn } from "../lib/utils";
import { RISK_DEGREES } from "../lib/riskMatrix";
import { PROCESS_TYPES, RESPONSIBLE_PEOPLE, RISK_ITEMS, buildRows, emptyEntry, entryErrors, entryScore, eventMessage, formProgress, headerErrors, normalizeDraft, type EventHeader, type RiskEntry } from "../lib/riskEntries";
import { setFormProgress } from "../lib/formProgressStore";
import { draftAfterFlush, flushPendingSave, postTelegram, shouldNotify } from "../lib/pendingSave";
import RiskEntryCard from "../components/form/RiskEntryCard";
import ReviewSummary from "../components/form/ReviewSummary";

const DRAFT_KEY = "lab-incident-form-draft";
const PENDING_KEY = "lab-incident-pending-submit";
const DRAFT_VERSION = 2;

const PROCESS_META: Record<string, { icon: string; hint: string }> = {
  "Pre-analytical": { icon: "fa-solid fa-vial", hint: "ก่อนการตรวจวิเคราะห์" },
  Analytical: { icon: "fa-solid fa-microscope", hint: "ระหว่างการตรวจวิเคราะห์" },
  "Post-analytical": { icon: "fa-solid fa-file-medical", hint: "หลังการตรวจวิเคราะห์" },
};
const GROUP_META = [
  { id: "Miss", hint: "เกิดเหตุการณ์และส่งผลแล้ว", tone: "rose" },
  { id: "Near Miss", hint: "ตรวจพบก่อนเกิดผลกระทบ", tone: "violet" },
] as const;

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const emptyHeader = (): EventHeader => ({ incident_date: today(), group_type: "", process_type: "", incident_details: "", responsible_person: "" });
const isPristine = (header: EventHeader, entries: RiskEntry[]) =>
  !header.group_type && !header.process_type && !header.incident_details.trim() && !header.responsible_person
  && entries.every((entry) => !entry.item && !entry.initial_response && !entry.impact_level && !entry.likelihood && !entry.causing_department);
const newEventId = () => `EVT-${today().replace(/-/g, "")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

function loadDraft(): { header: EventHeader; entries: RiskEntry[]; eventId: string | null } | null {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if (draft?.version === DRAFT_VERSION && draft.header && Array.isArray(draft.entries) && draft.entries.length) {
      const { header, entries } = normalizeDraft({ ...emptyHeader(), ...draft.header }, draft.entries.map((entry: RiskEntry) => ({ ...emptyEntry(), ...entry })));
      return { header, entries, eventId: typeof draft.eventId === "string" ? draft.eventId : null };
    }
    if (draft) localStorage.removeItem(DRAFT_KEY); // draft from the old step-by-step form
  } catch { localStorage.removeItem(DRAFT_KEY); }
  return null;
}

function SectionTitle({ n, title, hint, done }: { n: number; title: string; hint: string; done: boolean }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold transition", done ? "bg-emerald-600 text-white" : "bg-maroon-700 text-white")}>{done ? <i className="fa-solid fa-check" /> : n}</span>
      <div><h3 className="text-lg font-bold text-slate-900">{title}</h3><p className="text-sm text-slate-500">{hint}</p></div>
    </div>
  );
}

export default function IncidentForm() {
  const initial = useMemo(loadDraft, []);
  const [header, setHeader] = useState<EventHeader>(initial?.header || emptyHeader());
  const [entries, setEntries] = useState<RiskEntry[]>(initial?.entries || [emptyEntry()]);
  const [openKey, setOpenKey] = useState<string | null>((initial?.entries || entries)[0]?.key ?? null);
  const [attempted, setAttempted] = useState(false);
  const [attemptedEntries, setAttemptedEntries] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<"edit" | "review" | "saved">("edit");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState<{ eventId: string; count: number; notification: "sent" | "skipped" | "error"; changed: number[] } | null>(null);
  const [popularity, setPopularity] = useState<Record<string, number>>({});
  const [personCounts, setPersonCounts] = useState<Record<string, number>>({});
  const [deptCounts, setDeptCounts] = useState<Record<string, number>>({});
  const [customItems, setCustomItems] = useState<string[]>([]);
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [flushed, setFlushed] = useState<false | "reset" | "kept">(false); // "kept": the draft holds a newer event or later edits
  const hydrated = useRef(false);
  // One id per filled-in form, kept in the draft: retries, double clicks and a second tab on the same draft all send the same event.
  const eventIdRef = useRef<string | null>(initial?.eventId ?? null);
  const savingRef = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  const refreshPopularity = async () => {
    try {
      const { counts, pCounts, dCounts, incidents } = await fetchIncidentPopularity();
      setPopularity(counts); setPersonCounts(pCounts); setDeptCounts(dCounts);
      const known = new Set([...Object.values(RISK_ITEMS).flat()]);
      setCustomItems(Array.from(new Set((incidents || []).map((incident) => String(incident.other_risk_item || "").trim()).filter((item) => item && !known.has(item)))));
    } catch (error) { console.error("Error fetching popularity:", error); }
  };

  useEffect(() => {
    refreshPopularity();
    hydrated.current = true;
    const online = () => setIsOffline(false);
    const offline = () => setIsOffline(true);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    const flushPending = async () => {
      if (!navigator.onLine) return;
      try {
        const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
        if (!pending?.data) return;
        // body is { entries } or an old single incident; the API takes both. The Telegram alert queued with it goes out now.
        await flushPendingSave(pending, { save: createIncident, settings: fetchNotificationSettings, notify: postTelegram });
        localStorage.removeItem(PENDING_KEY);
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
        if (draftAfterFlush(draft, pending.data) === "keep") { setFlushed("kept"); return; } // a newer event or edits made after queuing stay in the form
        localStorage.removeItem(DRAFT_KEY); // the draft is the record that was just sent
        const fresh = emptyEntry();
        setHeader(emptyHeader()); setEntries([fresh]); setOpenKey(fresh.key); setMode("edit"); setSaveError(""); eventIdRef.current = null;
        setFlushed("reset");
      } catch { /* keep it queued until the next online event */ }
    };
    window.addEventListener("online", flushPending);
    flushPending();
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); window.removeEventListener("online", flushPending); };
  }, []);

  useEffect(() => {
    if (!hydrated.current || mode === "saved") return;
    if (isPristine(header, entries)) { localStorage.removeItem(DRAFT_KEY); setDraftSavedAt(null); return; }
    eventIdRef.current = eventIdRef.current || newEventId();
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: DRAFT_VERSION, eventId: eventIdRef.current, header, entries }));
    setDraftSavedAt(new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }));
  }, [header, entries, mode]);

  useEffect(() => {
    const progress = formProgress(header, entries);
    setFormProgress(mode === "edit" ? { ...progress, stage: "edit" } : { ...progress, filled: progress.total, percent: 100, stage: mode });
  }, [header, entries, mode]);
  useEffect(() => () => setFormProgress(null), []);

  const missingHeader = headerErrors(header);
  const showHeader = (field: keyof EventHeader) => attempted && missingHeader.includes(field);
  const completeEntries = entries.filter((entry) => entryErrors(entry).length === 0).length;
  const sectionsDone = [missingHeader.filter((f) => f !== "responsible_person").length === 0, completeEntries === entries.length, Boolean(header.responsible_person)];

  const setHeaderField = (field: keyof EventHeader, value: string) => { setHeader((prev) => ({ ...prev, [field]: value })); setSaveError(""); };
  const updateEntry = (next: RiskEntry) => setEntries((prev) => prev.map((entry) => (entry.key === next.key ? next : entry)));

  const scrollToFirstError = () => window.setTimeout(() => {
    const target = document.querySelector('[data-error="true"]') as HTMLElement | null;
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 120, behavior: "smooth" });
  }, 60);

  /** Validates the open entry; returns true when it is complete. */
  const finishOpenEntry = () => {
    const open = entries.find((entry) => entry.key === openKey);
    if (!open) return true;
    if (entryErrors(open).length) { setAttemptedEntries((prev) => new Set(prev).add(open.key)); scrollToFirstError(); return false; }
    return true;
  };

  const addEntry = () => {
    if (!finishOpenEntry()) return;
    const fresh = emptyEntry();
    setEntries((prev) => [...prev, fresh]);
    setOpenKey(fresh.key);
    window.setTimeout(() => document.getElementById(`entry-${fresh.key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const removeEntry = (key: string) => {
    setEntries((prev) => {
      const next = prev.filter((entry) => entry.key !== key);
      return next.length ? next : [emptyEntry()];
    });
    if (openKey === key) setOpenKey(null);
  };

  const goReview = () => {
    setAttempted(true);
    setAttemptedEntries(new Set(entries.map((entry) => entry.key)));
    const firstBad = entries.find((entry) => entryErrors(entry).length);
    if (missingHeader.length || firstBad) {
      if (firstBad && !missingHeader.filter((f) => f !== "responsible_person").length) setOpenKey(firstBad.key);
      scrollToFirstError();
      return;
    }
    setMode("review");
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const save = async () => {
    if (savingRef.current) return; // a second click before the button re-renders as disabled
    savingRef.current = true;
    setSaving(true); setSaveError("");
    eventIdRef.current = eventIdRef.current || newEventId(); // the same id on every retry, so the API can skip rows it already has
    const eventId = eventIdRef.current;
    const rows = buildRows(header, entries, eventId);
    try {
      const result = await createIncidentEvent(rows);
      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem(PENDING_KEY);
      eventIdRef.current = null;
      let notification: "sent" | "skipped" | "error" = "skipped";
      try {
        const settings = await fetchNotificationSettings().catch(() => ({ enabled: true, notifyNearMiss: true, notifyMiss: true }));
        if (shouldNotify(settings, header.group_type)) notification = (await postTelegram(eventMessage(header, entries))) ? "sent" : "error";
      } catch { notification = "error"; }
      setSaved({ eventId, count: rows.length, notification, changed: result.changed });
      setMode("saved");
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      refreshPopularity();
    } catch (error: any) {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ data: { entries: rows }, queuedAt: new Date().toISOString(), status: isOffline ? "pending" : "error", notify: { group_type: header.group_type, message: eventMessage(header, entries) } }));
      setSaveError(isOffline ? "ออฟไลน์อยู่ ระบบเก็บข้อมูลไว้ในเครื่องและจะส่งให้อัตโนมัติเมื่อกลับมาออนไลน์" : `บันทึกไม่สำเร็จ: ${error?.message || "ไม่ทราบสาเหตุ"} (เก็บสำเนาไว้ในเครื่องแล้ว กดยืนยันอีกครั้งเพื่อลองใหม่)`);
    } finally { savingRef.current = false; setSaving(false); }
  };

  const startNew = () => {
    const fresh = emptyEntry();
    setHeader(emptyHeader()); setEntries([fresh]); setOpenKey(fresh.key);
    setAttempted(false); setAttemptedEntries(new Set()); setSaved(null); setSaveError(""); setMode("edit"); setFlushed(false); eventIdRef.current = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const optionClass = (selected: boolean, error: boolean) => cn("rounded-2xl border-2 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-maroon-200", selected ? "border-maroon-600 bg-maroon-50 text-maroon-900 shadow-sm" : cn("border-slate-200 bg-white text-slate-700 hover:border-maroon-200 hover:bg-maroon-50/30", error && "border-rose-300"));

  return (
    <div ref={topRef} className="mx-auto max-w-5xl scroll-mt-28">
      {/* Page header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-maroon-700">Incident report</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">บันทึกอุบัติการณ์ความเสี่ยง</h2>
          <p className="mt-1 text-sm text-slate-500">1 เหตุการณ์ บันทึกได้หลายรายการความเสี่ยง แต่ละรายการถูกประเมินและลงแผนผังความเสี่ยงแยกกัน</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5", isOffline ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200" : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100")}><i className={isOffline ? "fa-solid fa-cloud-slash" : "fa-solid fa-cloud-check"} />{isOffline ? "ออฟไลน์" : "ออนไลน์"}</span>
          {draftSavedAt && mode !== "saved" && <span className="rounded-full bg-white px-3 py-1.5 text-slate-500 ring-1 ring-slate-200"><i className="fa-regular fa-floppy-disk mr-1.5" />แบบร่าง {draftSavedAt}</span>}
        </div>
      </div>

      {flushed && <div data-testid="flushed-notice" role="status" className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"><span><i className="fa-solid fa-cloud-arrow-up mr-2" />{flushed === "kept" ? "ส่งรายการที่ค้างไว้ในเครื่องเข้าระบบเรียบร้อยแล้ว ข้อมูลที่กรอกอยู่ในฟอร์มยังเก็บไว้ตามเดิม" : "ส่งรายการที่ค้างไว้ในเครื่องเข้าระบบเรียบร้อยแล้ว ฟอร์มนี้พร้อมสำหรับเหตุการณ์ใหม่"}</span><button type="button" onClick={() => setFlushed(false)} className="text-emerald-700" aria-label="ปิดข้อความ"><i className="fa-solid fa-xmark" /></button></div>}
      {saveError && <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"><i className="fa-solid fa-circle-exclamation mt-0.5" />{saveError}</div>}

      <AnimatePresence mode="wait">
        {mode === "saved" && saved && (
          <motion.div key="saved" data-testid="saved-panel" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-10">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-600"><i className="fa-solid fa-circle-check" /></span>
            <h3 className="mt-4 text-2xl font-bold text-slate-900">บันทึกเรียบร้อยแล้ว</h3>
            <p className="mt-1 text-sm text-slate-500">บันทึก {saved.count} รายการความเสี่ยงลง Google Sheets แล้ว</p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-sm font-bold text-slate-700 ring-1 ring-slate-200">{saved.eventId}<button type="button" onClick={() => navigator.clipboard?.writeText(saved.eventId)} className="text-xs text-maroon-700 hover:underline" title="คัดลอกรหัสเหตุการณ์"><i className="fa-regular fa-copy" /></button></p>
            <p className="mt-3 text-xs text-slate-500"><i className="fa-brands fa-telegram mr-1.5 text-sky-500" />Telegram: {saved.notification === "sent" ? "ส่งแจ้งเตือนแล้ว" : saved.notification === "skipped" ? "ไม่ส่งตามการตั้งค่า" : "ส่งไม่สำเร็จ (ข้อมูลหลักบันทึกแล้ว)"}</p>
            {saved.changed.length > 0 && <p data-testid="changed-warning" role="alert" className="mx-auto mt-4 max-w-xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm font-medium text-amber-900"><i className="fa-solid fa-triangle-exclamation mr-2" />รายการที่ {saved.changed.join(", ")} บันทึกเข้าระบบไปแล้วตั้งแต่การส่งครั้งก่อน ข้อมูลที่แก้หลังจากนั้นยังไม่ถูกบันทึก กรุณาแก้ไขรายการนั้นในหน้ารายละเอียด</p>}
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button type="button" onClick={startNew} className="primary-button"><i className="fa-solid fa-plus" />บันทึกเหตุการณ์ใหม่</button>
              <Link to="/data" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">ดูรายการความเสี่ยง</Link>
              <Link to="/risk-matrix" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">ดูแผนผังความเสี่ยง</Link>
            </div>
          </motion.div>
        )}

        {mode === "review" && (
          <motion.div key="review" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <ReviewSummary header={header} entries={entries} saving={saving} onBack={() => setMode("edit")} onConfirm={save} />
          </motion.div>
        )}

        {mode === "edit" && (
          <motion.div key="edit" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-6">
            {/* 1. Event */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <SectionTitle n={1} title="ข้อมูลเหตุการณ์" hint="วันที่ ประเภทกลุ่ม ขั้นตอน และรายละเอียดของเหตุการณ์" done={sectionsDone[0]} />
              <div className="space-y-6">
                <label className="block max-w-xs" data-error={showHeader("incident_date") ? "true" : undefined}>
                  <span className="mb-1.5 block text-sm font-bold text-slate-800">วันที่เกิดอุบัติการณ์ <span className="text-rose-500">*</span></span>
                  <input type="date" value={header.incident_date} max={today()} onChange={(event) => setHeaderField("incident_date", event.target.value)} className={cn("w-full border bg-white px-3 py-2.5 text-sm font-medium outline-none focus:ring-4 focus:ring-maroon-500/10", showHeader("incident_date") ? "border-rose-300" : "border-slate-200 focus:border-maroon-400")} />
                </label>
                <div data-error={showHeader("group_type") ? "true" : undefined}>
                  <p className="mb-2 text-sm font-bold text-slate-800">ประเภทกลุ่ม <span className="text-rose-500">*</span></p>
                  <div className="grid grid-cols-2 gap-3">
                    {GROUP_META.map((group) => (
                      <button key={group.id} type="button" data-testid={`group-${group.id}`} aria-pressed={header.group_type === group.id} onClick={() => setHeaderField("group_type", group.id)} className={cn(optionClass(header.group_type === group.id, showHeader("group_type")), "px-4 py-3")}>
                        <b className="block text-base">{group.id}</b><span className="text-xs text-slate-500">{group.hint}</span>
                      </button>
                    ))}
                  </div>
                  {showHeader("group_type") && <p className="mt-1.5 text-xs font-semibold text-rose-600"><i className="fa-solid fa-circle-exclamation mr-1.5" />กรุณาเลือกประเภทกลุ่ม</p>}
                </div>
                <div data-error={showHeader("process_type") ? "true" : undefined}>
                  <p className="mb-2 text-sm font-bold text-slate-800">ขั้นตอนอุบัติการณ์ <span className="text-rose-500">*</span></p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {PROCESS_TYPES.map((process) => (
                      <button key={process} type="button" data-testid={`process-${process}`} aria-pressed={header.process_type === process} onClick={() => setHeaderField("process_type", process)} className={cn(optionClass(header.process_type === process, showHeader("process_type")), "flex items-center gap-3 px-4 py-3 sm:flex-col sm:text-center")}>
                        <i className={cn(PROCESS_META[process].icon, "text-xl", header.process_type === process ? "text-maroon-700" : "text-slate-400")} />
                        <span><b className="block text-sm">{process}</b><span className="text-xs text-slate-500">{PROCESS_META[process].hint}</span></span>
                      </button>
                    ))}
                  </div>
                  {showHeader("process_type") && <p className="mt-1.5 text-xs font-semibold text-rose-600"><i className="fa-solid fa-circle-exclamation mr-1.5" />กรุณาเลือกขั้นตอนอุบัติการณ์</p>}
                </div>
                <label className="block" data-error={showHeader("incident_details") ? "true" : undefined}>
                  <span className="mb-1.5 block text-sm font-bold text-slate-800">รายละเอียดอุบัติการณ์ <span className="text-rose-500">*</span><span className="ml-2 text-xs font-medium text-slate-400">เขียนครั้งเดียว ใช้กับทุกรายการความเสี่ยงของเหตุการณ์นี้</span></span>
                  <textarea name="incident_details" rows={4} value={header.incident_details} onChange={(event) => setHeaderField("incident_details", event.target.value)} placeholder="เกิดอะไรขึ้น ที่ไหน พบได้อย่างไร" className={cn("w-full resize-y border bg-white px-3 py-2.5 text-sm leading-relaxed outline-none transition focus:ring-4 focus:ring-maroon-500/10", showHeader("incident_details") ? "border-rose-300" : "border-slate-200 focus:border-maroon-400")} />
                  {showHeader("incident_details") && <p className="mt-1.5 text-xs font-semibold text-rose-600"><i className="fa-solid fa-circle-exclamation mr-1.5" />กรุณากรอกรายละเอียดอุบัติการณ์</p>}
                </label>
              </div>
            </section>

            {/* 2. Risk entries */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <SectionTitle n={2} title="รายการความเสี่ยง" hint="1 เหตุการณ์อาจพบได้หลายความเสี่ยง กด “เพิ่มรายการความเสี่ยง” เพื่อบันทึกต่อ" done={sectionsDone[1]} />
                <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">ครบ {completeEntries}/{entries.length} รายการ</span>
              </div>
              <div className="space-y-3">
                {entries.map((entry, index) => (
                  <Fragment key={entry.key}><RiskEntryCard
                    entry={entry}
                    index={index}
                    open={openKey === entry.key}
                    attempted={attemptedEntries.has(entry.key)}
                    canRemove={entries.length > 1}
                    processType={header.process_type}
                    popularity={popularity}
                    pastCustomItems={customItems}
                    deptCounts={deptCounts}
                    onChange={updateEntry}
                    onOpen={() => { if (openKey === entry.key || finishOpenEntry()) setOpenKey(entry.key); }}
                    onRemove={() => removeEntry(entry.key)}
                    onDone={() => { if (finishOpenEntry()) setOpenKey(null); }}
                  /></Fragment>
                ))}
              </div>
              <button type="button" data-testid="add-entry" onClick={addEntry} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-maroon-200 bg-maroon-50/40 px-4 py-4 text-sm font-bold text-maroon-700 transition hover:border-maroon-400 hover:bg-maroon-50"><i className="fa-solid fa-plus" />เพิ่มรายการความเสี่ยง</button>
            </section>

            {/* 3. Responsible person */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" data-error={showHeader("responsible_person") ? "true" : undefined}>
              <SectionTitle n={3} title="ผู้รับผิดชอบ" hint="ผู้ติดตามการแก้ไขและป้องกันการเกิดซ้ำ" done={sectionsDone[2]} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {RESPONSIBLE_PEOPLE.map((person) => {
                  const selected = header.responsible_person === person;
                  return (
                    <button key={person} type="button" data-testid={`person-${person}`} aria-pressed={selected} onClick={() => setHeaderField("responsible_person", person)} className={cn(optionClass(selected, showHeader("responsible_person")), "flex items-center gap-3 px-4 py-3")}>
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", selected ? "bg-maroon-700 text-white" : "bg-slate-100 text-slate-400")}><i className="fa-solid fa-user-doctor" /></span>
                      <span className="min-w-0 flex-1"><b className="block truncate text-sm">{person}</b><span className="text-xs text-slate-500">บันทึกแล้ว {personCounts[person] || 0} ครั้ง</span></span>
                      {selected && <i className="fa-solid fa-circle-check text-maroon-700" />}
                    </button>
                  );
                })}
              </div>
              {showHeader("responsible_person") && <p className="mt-2 text-xs font-semibold text-rose-600"><i className="fa-solid fa-circle-exclamation mr-1.5" />กรุณาเลือกผู้รับผิดชอบ</p>}
            </section>

            {/* Sticky action bar */}
            <div className="sticky bottom-[92px] z-20 md:bottom-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_12px_32px_rgba(36,31,32,.14)] backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-4">
                <div className="flex items-center gap-3 px-1">
                  <div className="flex gap-1">{sectionsDone.map((done, index) => <span key={index} className={cn("h-2 w-8 rounded-full", done ? "bg-emerald-500" : "bg-slate-200")} />)}</div>
                  <span className="text-xs font-semibold text-slate-600">{sectionsDone.every(Boolean) ? "ข้อมูลครบ พร้อมตรวจสอบ" : `ครบ ${sectionsDone.filter(Boolean).length}/3 ส่วน · ${entries.length} รายการความเสี่ยง`}</span>
                  {(() => { const top = entries.map((entry) => entryScore(entry)).filter(Boolean).sort((a, b) => b!.score - a!.score)[0]; return top ? <span className="hidden rounded-full px-2 py-0.5 text-[11px] font-bold sm:inline" style={{ background: RISK_DEGREES[top.degree].bg, color: RISK_DEGREES[top.degree].text }}>สูงสุด {top.score}</span> : null; })()}
                </div>
                <button type="button" data-testid="review-button" onClick={goReview} className="primary-button !rounded-xl !px-6 !py-3"><i className="fa-solid fa-clipboard-check" />ตรวจสอบก่อนบันทึก</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
