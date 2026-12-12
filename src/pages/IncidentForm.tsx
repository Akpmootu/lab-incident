import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Swal from "sweetalert2";
import { createIncident, fetchIncidentPopularity, fetchNotificationSettings } from "../lib/dataApi";
import { cn } from "../lib/utils";
import { CONSEQUENCE_LEVELS, LIKELIHOOD_LEVELS, RISK_DEGREES, consequenceFromImpact, riskDegree } from "../lib/riskMatrix";

const PROCESS_TYPES = [
  { id: "Pre-analytical", label: "Pre-analytical", icon: "fa-solid fa-vial" },
  { id: "Analytical", label: "Analytical", icon: "fa-solid fa-microscope" },
  {
    id: "Post-analytical",
    label: "Post-analytical",
    icon: "fa-solid fa-file-medical",
  },
];

const RISK_ITEMS = {
  "Pre-analytical": [
    "สิ่งส่งตรวจเก็บในภาชนะที่ไม่ถูกต้อง,ใช้สารกันเลือดแข็งไม่ถูกต้อง,สัดส่วนของปริมาณเลือดต่อสารกันเลือดแข็งไม่ถูกต้อง",
    "สิ่งส่งตรวจน้อยไม่เพียงพอกับปริมาณที่กำหนด",
    "สิ่งส่งตรวจอยู่ในสภาพที่ไม่เหมาะสม เช่น หกเลอะเทอะ",
    "ชื่อ-สกุล,HN ที่สิ่งส่งตรวจไม่มี ไม่ถูกต้อง หรือผิดพลาด",
    "พบก้อน Clot ในสิ่งส่งตรวจที่ใส่สารกันเลือดแข็ง เช่น CBC",
    "สิ่งส่งตรวจ Hemolysis",
    "ไม่มีตัวอย่างส่งตรวจ",
    "สิ่งส่งตรวจที่เก็บไว้นานเกินไป ไม่ตรงตามข้อกำหนดทางห้องปฏิบัติการ",
    "เจ้าหน้าที่โดนเข็มตำ",
    "ผู้ป่วยเป็นลมขณะเจาะเลือด",
  ],
  Analytical: [
    "ตรวจวิเคราะห์ไม่ครบ,ไม่ตรง ตามรายการที่แพทย์สั่ง",
    "น้ำยา,Stripตรวจวิเคราะห์ไม่พร้อมใช้งาน",
    "เครื่องตรวจวิเคราะห์ขัดข้อง(เกิน 24 ชม.)",
    "QC ไม่ผ่านเกณฑ์ที่กำหนด ไม่สามารถแก้ไขได้",
    "ระบบ HIS,LIS ขัดข้อง มีปัญหา ไม่สามารถใช้งานได้ (เกิน 24 ชม.)",
    "การให้เลือดผิดหมู่",
    "การเกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/มีอาการข้างเคียงหลังการให้เลือด",
  ],
  "Post-analytical": [
    "รายงานผลการตรวจวิเคราะห์ผิดพลาด(near miss)",
    "รายงานผลการตรวจวิเคราะห์ผิดพลาด(miss)",
    "ลงผลการตรวจวิเคราะห์ ผิดพลาด,ผิดคน,ไม่ครบถ้วน",
    "การออกใบนัดให้ผู้ป่วย ไม่ระบุรายละเอียดให้ครบถ้วน/ ผิดพลาด",
    "ออกผลการตรวจวิเคราะห์ล่าช้าตามระยะเวลาที่ห้องปฏิบัติการกำหนด",
    "ไม่เก็บสิ่งส่งตรวจตามแนวทางที่ห้องปฏิบัติการกำหนด",
    "ทำลายสิ่งส่งตรวจ ไม่ถูกต้อง ตามแนวทางห้องปฏิบัติการสอดคล้องแนวทาง IC โรงพยาบาล",
  ],
  "Non-clinic": [
    "ระบบไฟฟ้าเครื่องสำรองไฟ ขัดข้อง,เสียหาย ไม่พร้อมใช้งาน",
    "หลังคารั่วซึม มีการชำรุด",
    "น้ำประปาไม่ไหล",
    "เครื่องทำความเย็น ชำรุดเสียหาย,รั่วซึม",
    "โทรศัพท์ คอมพิวเตอร์ เสียหายไม่พร้อมใช้งาน",
    "ระบบสารสนเทศ อินเตอร์เน็ตล่าช้า เสียหายไม่พร้อมใช้งาน",
    "อุปกรณ์ วัสดุ เครื่องมือต่างๆ ไม่มี,ไม่พร้อมใช้งาน",
    "ส่ง EQA ไม่ทันเวลา",
    "เอกสารสูญหาย",
    "เครื่องมือเสียหาย/ชำรุด/ไม่พร้อมใช้งาน",
  ],
};

const IMPACT_LEVELS_CLINIC = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];
const IMPACT_LEVELS_NON_CLINIC = ["0", "1", "2", "3", "4"];
const STEP_META = [
  { num: 1, label: "ประเภทเหตุการณ์", description: "ระบุวันที่ ประเภทกลุ่ม และขั้นตอนอุบัติการณ์" },
  { num: 2, label: "รายการความเสี่ยง", description: "เลือกได้มากกว่า 1 รายการ ประเภท Clinic/Non-clinic กำหนดจากรายการที่เลือก" },
  { num: 3, label: "รายละเอียด", description: "เล่าเหตุการณ์และการแก้ไขเบื้องต้น" },
  { num: 4, label: "ระดับผลกระทบ", description: "ประเมินความรุนแรงและแนวทางป้องกัน" },
  { num: 5, label: "ผู้รับผิดชอบ", description: "มอบหมายหน่วยงานและผู้ดูแล" },
  { num: 6, label: "ตรวจสอบและบันทึก", description: "ตรวจทานข้อมูลก่อนส่งเข้าระบบ" },
];

export default function IncidentForm() {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<"idle" | "sent" | "skipped" | "error">("idle");
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [inlineError, setInlineError] = useState("");
  const [riskItemSearch, setRiskItemSearch] = useState("");
  const [riskTab, setRiskTab] = useState<"Clinic" | "Non-clinic" | "custom">("Clinic");
  const [riskItemPopularity, setRiskItemPopularity] = useState<
    Record<string, number>
  >({});
  const [personCounts, setPersonCounts] = useState<Record<string, number>>({});
  const [deptCounts, setDeptCounts] = useState<Record<string, number>>({});
  const [customRiskItems, setCustomRiskItems] = useState<string[]>([]);
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const hydrated = useRef(false);
  const DRAFT_KEY = "lab-incident-form-draft";
  const PENDING_KEY = "lab-incident-pending-submit";

  const [formData, setFormData] = useState({
    incident_date: new Date().toISOString().split("T")[0],
    risk_type: "",
    process_type: "",
    risk_items: [] as string[],
    other_risk_item: "",
    other_risk_type: "" as "" | "Clinic" | "Non-clinic",
    incident_details: "",
    initial_response: "",
    impact_level: "",
    likelihood: "",
    group_type: "",
    guideline: "",
    responsible_person: "",
    causing_department: "",
    resolution_status: "Open" as "Open" | "In Progress" | "Resolved" | "Verified",
  });

  useEffect(() => {
    fetchRiskItemPopularity();
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (draft) setFormData((prev) => ({ ...prev, ...draft }));
    } catch { /* ignore malformed local draft */ }
    hydrated.current = true;
    const online = () => setIsOffline(false);
    const offline = () => setIsOffline(true);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  useEffect(() => {
    if (step !== 2) return;
    setRiskTab("Clinic");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    const heading = document.getElementById("step-heading");
    if (heading) {
      const top = heading.getBoundingClientRect().top + window.scrollY - 110; // clear the fixed header
      if (top < window.scrollY) window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }
    // Skip auto-focus on touch screens so the keyboard does not cover the options.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const firstField = document.querySelector(`[data-step-field="${step}"]`) as HTMLElement | null;
    if (firstField && !touch) window.setTimeout(() => firstField.focus({ preventScroll: true }), 180);
  }, [step]);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(formData));
    setDraftSavedAt(new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }));
  }, [formData]);

  useEffect(() => {
    const flushPending = async () => {
      if (!navigator.onLine) return;
      try {
        const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
        if (!pending?.data) return;
        await createIncident(pending.data);
        localStorage.removeItem(PENDING_KEY);
        localStorage.removeItem(DRAFT_KEY);
        setSaveStatus("saved");
      } catch { /* keep pending until the next online event */ }
    };
    window.addEventListener("online", flushPending);
    flushPending();
    return () => window.removeEventListener("online", flushPending);
  }, []);

  const fetchRiskItemPopularity = async () => {
    try {
      const { counts, pCounts, dCounts, incidents } = await fetchIncidentPopularity();
      setRiskItemPopularity(counts);
      setPersonCounts(pCounts);
      setDeptCounts(dCounts);
      setCustomRiskItems(Array.from(new Set((incidents || []).map((incident) => String(incident.other_risk_item || '').trim()).filter(Boolean))));
    } catch (err) {
      console.error("Error fetching popularity:", err);
    }
  };
  const handleInputChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: false }));
    }
    setInlineError("");
  };

  /** Clinic when any selected item is Clinic, otherwise Non-clinic; "" when nothing is selected. */
  const deriveRiskType = (items: string[], other: string, otherType: string) => {
    const types = new Set<string>(items.map((item) => (RISK_ITEMS["Non-clinic"].includes(item) ? "Non-clinic" : "Clinic")));
    if (other.trim() && otherType) types.add(otherType);
    return types.has("Clinic") ? "Clinic" : types.has("Non-clinic") ? "Non-clinic" : "";
  };

  /** Applies a change to the risk selection, re-deriving the risk type and clearing an impact level from the other scale. */
  const updateRiskSelection = (change: Partial<{ risk_items: string[]; other_risk_item: string; other_risk_type: "" | "Clinic" | "Non-clinic" }>) => {
    setFormData((prev) => {
      const next = { ...prev, ...change };
      const riskType = deriveRiskType(next.risk_items, next.other_risk_item, next.other_risk_type);
      return { ...next, risk_type: riskType, impact_level: riskType === prev.risk_type ? prev.impact_level : "" };
    });
    if (errors.risk_items || errors.other_risk_type) setErrors((prev) => ({ ...prev, risk_items: false, other_risk_type: false }));
    setInlineError("");
  };

  const toggleRiskItem = (item: string) =>
    updateRiskSelection({ risk_items: formData.risk_items.includes(item) ? formData.risk_items.filter((i) => i !== item) : [...formData.risk_items, item] });

  const validateStep = () => {
    const newErrors: Record<string, boolean> = {};
    let isValid = true;

    if (step === 1) {
      if (!formData.incident_date) newErrors.incident_date = true;
      if (!formData.group_type) newErrors.group_type = true;
      if (!formData.process_type) newErrors.process_type = true;
    } else if (step === 2) {
      if (formData.risk_items.length === 0 && !formData.other_risk_item.trim())
        newErrors.risk_items = true;
      if (formData.other_risk_item.trim() && !formData.other_risk_type)
        newErrors.other_risk_type = true;
      if (formData.other_risk_item && formData.risk_items.length > 0) {
        // If they typed in "other", we should probably clear the predefined selection, but we handle that in UI
      }
    } else if (step === 3) {
      if (!formData.incident_details) newErrors.incident_details = true;
      if (!formData.initial_response) newErrors.initial_response = true;
    } else if (step === 4) {
      if (!formData.impact_level) newErrors.impact_level = true;
      if (!formData.likelihood) newErrors.likelihood = true;
      if (!formData.guideline) newErrors.guideline = true;
    } else if (step === 5) {
      if (!formData.responsible_person) newErrors.responsible_person = true;
      if (!formData.causing_department) newErrors.causing_department = true;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      isValid = false;
      setInlineError(`กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (${Object.keys(newErrors).length} ช่อง)`);
    } else {
      setInlineError("");
    }

    return isValid;
  };

  const missingForStep = (stepNumber: number) => {
    if (stepNumber === 1) return [!formData.incident_date, !formData.group_type, !formData.process_type].filter(Boolean).length;
    if (stepNumber === 2) return [formData.risk_items.length === 0 && !formData.other_risk_item.trim(), Boolean(formData.other_risk_item.trim()) && !formData.other_risk_type].filter(Boolean).length;
    if (stepNumber === 3) return [!formData.incident_details, !formData.initial_response].filter(Boolean).length;
    if (stepNumber === 4) return [!formData.impact_level, !formData.likelihood, !formData.guideline].filter(Boolean).length;
    if (stepNumber === 5) return [!formData.responsible_person, !formData.causing_department].filter(Boolean).length;
    return 0;
  };

  const saveDraftNow = () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(formData));
    setDraftSavedAt(new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }));
    setSaveStatus("idle");
  };

  const startNewIncident = () => {
    setLastSavedId(null);
    setNotificationStatus("idle");
    setSaveStatus("idle");
    setInlineError("");
    setFormData({ incident_date: new Date().toISOString().split("T")[0], risk_type: "", process_type: "", risk_items: [], other_risk_item: "", other_risk_type: "", incident_details: "", initial_response: "", impact_level: "", likelihood: "", group_type: "", guideline: "", responsible_person: "", causing_department: "", resolution_status: "Open" });
    setStep(1);
    setRiskItemSearch("");
  };

  const nextStep = () => {
    if (validateStep()) {
      setStep((prev) => Math.min(prev + 1, 6));
    }
  };

  const prevStep = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    if (!validateStep()) return;

    setIsSubmitting(true);
    setSaveStatus("saving");
    try {
      // 1. Save to Google Sheets through the server API
      const createdIncident = await createIncident({
        incident_date: formData.incident_date,
        risk_type: formData.risk_type,
        process_type: formData.process_type || null,
        risk_items: formData.risk_items,
        other_risk_item: formData.other_risk_item,
        incident_details: formData.incident_details,
        initial_response: formData.initial_response,
        impact_level: formData.impact_level,
        likelihood: Number(formData.likelihood) || null,
        group_type: formData.group_type,
        guideline: formData.guideline,
        responsible_person: formData.responsible_person,
        causing_department: formData.causing_department,
        resolution_status: formData.resolution_status,
      });
      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem(PENDING_KEY);
      setSaveStatus("saved");
      setLastSavedId(createdIncident?.id || null);

      // 2. Send Telegram Notification via Backend
      const message = `
🚨 <b>แจ้งเตือนอุบัติการณ์ใหม่</b>
• 📅 <b>วันที่:</b> ${new Date(formData.incident_date).toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric" })}
• 🏥 <b>ประเภท:</b> ${formData.risk_type} ${formData.process_type ? `(${formData.process_type})` : ""}
• ⚠️ <b>ความรุนแรง:</b> ระดับ ${formData.impact_level} (${formData.group_type})
• 🎯 <b>คะแนนความเสี่ยงสุทธิ:</b> ${netRisk ? `${netRisk.score} (${RISK_DEGREES[netRisk.degree].th})` : "-"}
• 🏢 <b>หน่วยงานที่เกิดเหตุ:</b> ${formData.causing_department}
• 👤 <b>ผู้รับผิดชอบ:</b> ${formData.responsible_person}
• 📝 <b>รายละเอียด:</b> ${formData.incident_details.substring(0, 100)}${formData.incident_details.length > 100 ? "..." : ""}
      `;

      const notificationSettings = await fetchNotificationSettings().catch(() => ({ enabled: true, notifyNearMiss: true, notifyMiss: true, notifyNoHarm: false }));
      const shouldNotify = notificationSettings.enabled && ((formData.group_type === "Near Miss" && notificationSettings.notifyNearMiss) || (formData.group_type === "Miss" && notificationSettings.notifyMiss) || (formData.group_type === "No Harm" && notificationSettings.notifyNoHarm));
      if (!shouldNotify) setNotificationStatus("skipped");
      else {
        try {
          const notificationResponse = await fetch("/api/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
          setNotificationStatus(notificationResponse.ok ? "sent" : "error");
        } catch { setNotificationStatus("error"); }
      }
      fetchRiskItemPopularity();
    } catch (error: any) {
      console.error("Error saving incident:", error);
      localStorage.setItem(PENDING_KEY, JSON.stringify({ data: { ...formData, resolution_status: formData.resolution_status || "Open" }, queuedAt: new Date().toISOString(), status: isOffline ? "pending" : "error" }));
      setSaveStatus("error");
      setInlineError(isOffline ? "บันทึกแบบร่างไว้แล้ว ระบบจะส่งข้อมูลให้อัตโนมัติเมื่อกลับมาออนไลน์" : (error.message || "ไม่สามารถบันทึกข้อมูลได้"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const netRisk = (() => {
    const consequence = consequenceFromImpact(formData.impact_level);
    const likelihood = Number(formData.likelihood);
    if (!consequence || !likelihood) return null;
    const score = likelihood * consequence;
    return { likelihood, consequence, score, degree: riskDegree(score) };
  })();

  const sortAndSearch = (list: string[]) => {
    const query = riskItemSearch.toLowerCase();
    return [...list]
      .filter((item) => !query || item.toLowerCase().includes(query))
      .sort((a, b) => (riskItemPopularity[b] || 0) - (riskItemPopularity[a] || 0));
  };

  const ALL_CLINIC_ITEMS = [...RISK_ITEMS["Pre-analytical"], ...RISK_ITEMS.Analytical, ...RISK_ITEMS["Post-analytical"]];
  const clinicTabItems = formData.process_type
    ? RISK_ITEMS[formData.process_type as keyof typeof RISK_ITEMS] || []
    : ALL_CLINIC_ITEMS;
  const pastCustomItems = customRiskItems
    .filter((item) => !ALL_CLINIC_ITEMS.includes(item) && !RISK_ITEMS["Non-clinic"].includes(item))
    .sort((a, b) => (riskItemPopularity[b] || 0) - (riskItemPopularity[a] || 0));

  /** Search runs across every category; each result keeps the risk type it belongs to. */
  const searchResults = () => {
    const query = riskItemSearch.trim().toLowerCase();
    const pool: { item: string; riskType: "Clinic" | "Non-clinic"; tag: string }[] = [
      ...(["Pre-analytical", "Analytical", "Post-analytical"] as const).flatMap((process) => RISK_ITEMS[process].map((item) => ({ item, riskType: "Clinic" as const, tag: `Clinic · ${process}` }))),
      ...RISK_ITEMS["Non-clinic"].map((item) => ({ item, riskType: "Non-clinic" as const, tag: "Non-clinic" })),
    ];
    return pool.filter((entry) => entry.item.toLowerCase().includes(query)).sort((a, b) => (riskItemPopularity[b.item] || 0) - (riskItemPopularity[a.item] || 0));
  };



  const renderStepIndicator = () => (
    <div className="mb-10 px-2 sm:px-8">
      <div className="flex items-center justify-between relative">
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1.5 bg-slate-100 rounded-full z-0"></div>
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2 h-1.5 bg-maroon-600 rounded-full z-0 transition-all duration-500 ease-out"
          style={{ width: `${((step - 1) / 5) * 100}%` }}
        ></div>

        {STEP_META.map((s) => (
          <div key={s.num} className="relative z-10 flex flex-col items-center gap-2">
            <div
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all duration-300 border-[3px]",
                step > s.num
                  ? "bg-maroon-600 text-white border-maroon-600 shadow-md shadow-maroon-200/50"
                  : step === s.num
                  ? "bg-white text-maroon-600 border-maroon-600 shadow-lg shadow-maroon-200 scale-110"
                  : "bg-white text-slate-300 border-slate-200"
              )}
            >
              {s.num < step ? <i className="fa-solid fa-check"></i> : s.num}
            </div>
            <span className={cn(
              "absolute top-12 text-center text-xs font-medium whitespace-nowrap transition-colors duration-300",
              s.num === step ? "block" : "hidden sm:block",
              step === s.num ? "text-maroon-700 font-bold" : step > s.num ? "text-slate-600" : "text-slate-400"
            )}>
              {s.label}
              {s.num < 6 && missingForStep(s.num) > 0 && <span className="mt-0.5 block text-[10px] text-amber-600">ค้าง {missingForStep(s.num)}</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="relative bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
      <AnimatePresence>
        {saveStatus !== "idle" && <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className={cn("fixed right-4 top-24 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-xl", saveStatus === "saved" ? "bg-emerald-600 text-white" : saveStatus === "error" ? "bg-rose-600 text-white" : "bg-slate-900 text-white")} role="status" aria-live="polite">
          <i className={saveStatus === "saving" ? "fa-solid fa-spinner fa-spin" : saveStatus === "saved" ? "fa-solid fa-circle-check" : "fa-solid fa-circle-exclamation"} />
          {saveStatus === "saving" ? "กำลังบันทึกลง Google Sheets…" : saveStatus === "saved" ? "บันทึกข้อมูลเรียบร้อยแล้ว" : "บันทึกไม่สำเร็จ กรุณาลองใหม่"}
        </motion.div>}
      </AnimatePresence>
      <div className="bg-gradient-to-r from-maroon-700 to-maroon-900 p-6 text-white">
        <h2 className="text-2xl font-bold flex items-center gap-3">
          <i className="fa-solid fa-file-signature"></i>
          แบบบันทึกอุบัติการณ์ความเสี่ยง
        </h2>
        <p className="text-maroon-100 mt-1 opacity-90">
          กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลกงหรา
        </p>
      </div>
      <div className={cn("mx-6 mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-medium md:mx-8", isOffline ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200" : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100")} role="status">
        <span><i className={cn("mr-2", isOffline ? "fa-solid fa-cloud-arrow-down" : "fa-solid fa-cloud-check")} />{isOffline ? "ออฟไลน์: ระบบจะเก็บแบบร่างไว้ในเครื่อง" : "ออนไลน์: พร้อมบันทึกลง Google Sheets"}</span>
        {draftSavedAt && <span className="opacity-75">Draft ล่าสุด {draftSavedAt}</span>}
      </div>
      <div className={cn("mx-6 mt-3 flex flex-col gap-3 rounded-xl border px-4 py-3 md:mx-8 sm:flex-row sm:items-center sm:justify-between", isOffline ? "border-amber-200 bg-amber-50/60" : saveStatus === "saving" ? "border-slate-200 bg-slate-50" : saveStatus === "error" ? "border-rose-200 bg-rose-50" : lastSavedId ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200 bg-white")} role="status" aria-live="polite">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><i className={cn("w-4 text-center", isOffline ? "fa-solid fa-cloud-slash text-amber-600" : saveStatus === "saving" ? "fa-solid fa-spinner fa-spin text-slate-500" : saveStatus === "error" ? "fa-solid fa-circle-exclamation text-rose-600" : lastSavedId ? "fa-solid fa-circle-check text-emerald-600" : "fa-solid fa-pen-to-square text-slate-400")} />{isOffline ? "รอเชื่อมต่อเพื่อซิงก์" : saveStatus === "saving" ? "กำลังบันทึกข้อมูล..." : saveStatus === "error" ? "บันทึกไม่สำเร็จ" : lastSavedId ? "บันทึกลงระบบแล้ว" : draftSavedAt ? `บันทึกแบบร่างแล้ว ${draftSavedAt}` : "ยังไม่ได้บันทึก"}</div>
        {lastSavedId && <div className="flex flex-wrap items-center gap-2"><span className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">{lastSavedId}</span><button onClick={() => navigator.clipboard?.writeText(lastSavedId)} className="text-xs font-semibold text-emerald-700 hover:underline" title="คัดลอกเลขอ้างอิง"><i className="fa-regular fa-copy mr-1" />คัดลอก</button><a href="#incident-preview" className="text-xs font-semibold text-emerald-700 hover:underline">ดูรายละเอียด</a><a href="/data" className="text-xs font-semibold text-emerald-700 hover:underline">แก้ไข</a><button onClick={startNewIncident} className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700">บันทึกเหตุการณ์ใหม่</button></div>}
        {saveStatus === "error" && !lastSavedId && <button onClick={handleSubmit} disabled={isSubmitting} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700">ลองใหม่</button>}
      </div>
      {lastSavedId && <div id="incident-preview" className="mx-6 mt-3 rounded-xl border border-emerald-100 bg-white px-4 py-3 text-xs text-slate-600 md:mx-8"><i className="fa-solid fa-shield-check mr-2 text-emerald-600" />ข้อมูลถูกบันทึกใน Google Sheets แล้ว · Telegram {notificationStatus === "sent" ? "ส่งแจ้งเตือนแล้ว" : notificationStatus === "skipped" ? "ข้ามตามการตั้งค่า" : notificationStatus === "error" ? "ส่งไม่สำเร็จ แต่ข้อมูลหลักถูกบันทึกแล้ว" : "กำลังตรวจสอบ"}</div>}

      <div className="p-6 md:p-8">
        {renderStepIndicator()}
        <div className="mb-6 flex items-end justify-between gap-4 border-b border-slate-100 pb-5">
          <div id="step-heading"><p className="text-xs font-bold uppercase tracking-[.16em] text-maroon-700">ขั้นตอนที่ {step} จาก 6</p><h3 className="mt-1 text-xl font-bold text-slate-900">{STEP_META[step - 1].label}</h3><p className="mt-1 text-sm text-slate-500">{STEP_META[step - 1].description}</p></div>
          {step < 6 && <span className={cn("rounded-full px-3 py-1.5 text-xs font-bold", missingForStep(step) ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700")}>{missingForStep(step) ? `ค้าง ${missingForStep(step)} ช่อง` : "ครบแล้ว"}</span>}
        </div>
        {inlineError && <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800" role="alert"><i className="fa-solid fa-circle-exclamation" />{inlineError}</div>}

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
          >
            {/* Step 1: General Info */}
            {step === 1 && (
              <div className="space-y-8">
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-700">
                    วันที่เกิดอุบัติการณ์ <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-maroon-600">
                      <i className="fa-regular fa-calendar-days text-lg"></i>
                    </div>
                    <input
                      type="date"
                      id="incident_date"
                      data-step-field="1"
                      value={formData.incident_date}
                      onChange={(e) =>
                        handleInputChange("incident_date", e.target.value)
                      }
                      className={cn(
                        "w-full pl-12 pr-4 py-3.5 bg-slate-50 border rounded-xl outline-none transition-all text-slate-800 font-medium focus:bg-white focus:ring-4 focus:ring-maroon-500/10",
                        errors.incident_date
                          ? "border-red-400 focus:border-red-500 shake"
                          : "border-slate-200 focus:border-maroon-500"
                      )}
                    />
                  </div>
                  {errors.incident_date && (
                    <p className="text-red-500 text-xs font-medium flex items-center gap-1 mt-1">
                      <i className="fa-solid fa-circle-exclamation"></i> กรุณาระบุวันที่เกิดอุบัติการณ์
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-bold text-slate-700">
                    1. ประเภทกลุ่ม <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-4">
                    {["Miss", "Near Miss"].map((type) => (
                      <button
                        key={type}
                        onClick={() => handleInputChange("group_type", type)}
                        className={cn(
                          "flex-1 py-3 px-4 rounded-xl border-2 font-medium transition-all",
                          formData.group_type === type
                            ? "border-maroon-500 bg-maroon-50 text-maroon-700 shadow-sm"
                            : cn(
                                "border-slate-200 text-slate-600 hover:bg-slate-50",
                                errors.group_type && "border-red-300 shake",
                              ),
                        )}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                  {errors.group_type && (
                    <p className="text-red-500 text-xs font-medium flex items-center gap-1">
                      <i className="fa-solid fa-circle-exclamation"></i> กรุณาเลือกประเภทกลุ่ม
                    </p>
                  )}
                  {formData.group_type === "Near Miss" && <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50 px-4 py-3 text-xs leading-5 text-violet-800"><i className="fa-solid fa-lightbulb mr-2" /><b>คำแนะนำ:</b> บันทึกจุดที่ตรวจพบก่อนเกิดผลกระทบ และระบุแนวทางป้องกันเพื่อให้ทีมเรียนรู้จากเหตุการณ์นี้</div>}
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-bold text-slate-700">
                    2. ขั้นตอนอุบัติการณ์ <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {PROCESS_TYPES.map((type) => (
                      <button
                        key={type.id}
                        onClick={() => handleInputChange("process_type", type.id)}
                        className={cn(
                          "flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all duration-200 text-center",
                          formData.process_type === type.id
                            ? "border-maroon-500 bg-maroon-50 text-maroon-700 shadow-sm"
                            : cn(
                                "border-slate-200 hover:border-slate-300 text-slate-600",
                                errors.process_type && "border-red-300 shake",
                              ),
                        )}
                      >
                        <i className={cn(type.icon, "text-2xl mb-1")}></i>
                        <span className="font-medium text-sm">{type.label}</span>
                      </button>
                    ))}
                  </div>
                  {errors.process_type && (
                    <p className="text-red-500 text-xs font-medium flex items-center gap-1">
                      <i className="fa-solid fa-circle-exclamation"></i> กรุณาเลือกขั้นตอนอุบัติการณ์
                    </p>
                  )}
                </div>


              </div>
            )}

            {/* Step 2: Risk Items */}
            {step === 2 && (() => {
              const searching = riskItemSearch.trim().length > 0;
              const tabItems = sortAndSearch(riskTab === "Non-clinic" ? RISK_ITEMS["Non-clinic"] : clinicTabItems);
              const topUsed = new Set(tabItems.filter((item) => (riskItemPopularity[item] || 0) > 0).slice(0, 3));
              const selectedCount = formData.risk_items.length + (formData.other_risk_item.trim() ? 1 : 0);
              const clinicSelected = formData.risk_items.filter((item) => !RISK_ITEMS["Non-clinic"].includes(item)).length + (formData.other_risk_item.trim() && formData.other_risk_type === "Clinic" ? 1 : 0);
              const nonClinicSelected = formData.risk_items.filter((item) => RISK_ITEMS["Non-clinic"].includes(item)).length + (formData.other_risk_item.trim() && formData.other_risk_type === "Non-clinic" ? 1 : 0);
              const mixed = clinicSelected > 0 && nonClinicSelected > 0;
              const tabs = [
                { id: "Clinic" as const, label: "Clinic", sub: formData.process_type || "ทุกขั้นตอน", icon: "fa-solid fa-stethoscope", count: clinicTabItems.length, picked: formData.risk_items.filter((item) => clinicTabItems.includes(item)).length },
                { id: "Non-clinic" as const, label: "Non-clinic", sub: "ทั่วไป", icon: "fa-solid fa-building", count: RISK_ITEMS["Non-clinic"].length, picked: formData.risk_items.filter((item) => RISK_ITEMS["Non-clinic"].includes(item)).length },
                { id: "custom" as const, label: "ระบุเอง", sub: "ไม่มีในรายการ", icon: "fa-solid fa-pen", count: null, picked: formData.other_risk_item.trim() ? 1 : 0 },
              ];
              const renderRow = (item: string, riskType: "Clinic" | "Non-clinic", tag?: string) => {
                const isSelected = formData.risk_items.includes(item);
                const count = riskItemPopularity[item] || 0;
                return (
                  <button
                    key={`${riskType}-${item}`}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => toggleRiskItem(item)}
                    className={cn(
                      "flex w-full min-h-[52px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition",
                      isSelected ? "border-maroon-500 bg-maroon-50 ring-2 ring-maroon-500/15" : "border-slate-200 bg-white hover:border-maroon-200 hover:bg-maroon-50/40",
                    )}
                  >
                    <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-[11px] text-white", isSelected ? "border-maroon-600 bg-maroon-600" : "border-slate-300")}>
                      {isSelected && <i className="fa-solid fa-check" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm leading-6", isSelected ? "font-semibold text-maroon-900" : "text-slate-700")}>{item}</span>
                      {tag && <span className="mt-0.5 block text-[11px] font-semibold text-slate-400">{tag}</span>}
                    </span>
                    {topUsed.has(item) && !tag && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">ใช้บ่อย</span>}
                    {count > 0 && <span className="shrink-0 text-[11px] font-medium text-slate-400">{count} ครั้ง</span>}
                  </button>
                );
              };
              return (
                <div className="space-y-5">
                  <div className="relative">
                    <i className="fa-solid fa-search absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"></i>
                    <input
                      type="search"
                      data-step-field="2"
                      placeholder="ค้นหารายการความเสี่ยงจากทุกหมวด..."
                      value={riskItemSearch}
                      onChange={(e) => setRiskItemSearch(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm outline-none transition focus:border-maroon-500 focus:bg-white focus:ring-4 focus:ring-maroon-500/10"
                    />
                  </div>

                  {!searching && (
                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1.5" role="tablist" aria-label="หมวดรายการความเสี่ยง">
                      {tabs.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={riskTab === tab.id}
                          onClick={() => setRiskTab(tab.id)}
                          className={cn("flex flex-col items-center gap-0.5 rounded-xl px-2 py-2.5 text-center transition sm:flex-row sm:justify-center sm:gap-2", riskTab === tab.id ? "bg-white text-maroon-700 shadow-sm" : "text-slate-500 hover:text-slate-800")}
                        >
                          <i className={cn(tab.icon, "text-sm")} aria-hidden="true"></i>
                          <span className="text-sm font-bold">{tab.label}</span>
                          <span className="text-[11px] font-medium opacity-70">{tab.sub}{tab.count !== null ? ` · ${tab.count}` : ""}</span>
                          {tab.picked > 0 && <span className="rounded-full bg-maroon-700 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">เลือก {tab.picked}</span>}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className={cn("space-y-2", errors.risk_items && "rounded-xl p-1 ring-2 ring-red-300 shake")} role="group" aria-label="รายการความเสี่ยง (เลือกได้หลายรายการ)">
                    {searching ? (
                      <>
                        <p className="text-xs font-semibold text-slate-500">ผลการค้นหา {searchResults().length} รายการ</p>
                        {searchResults().map((entry) => renderRow(entry.item, entry.riskType, entry.tag))}
                        {searchResults().length === 0 && (
                          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                            ไม่พบ “{riskItemSearch}”
                            <button type="button" onClick={() => { updateRiskSelection({ other_risk_item: riskItemSearch.trim() }); setRiskItemSearch(""); setRiskTab("custom"); }} className="mt-3 block w-full rounded-lg bg-maroon-700 px-4 py-2 text-sm font-bold text-white hover:bg-maroon-800">ใช้ “{riskItemSearch.trim()}” เป็นรายการที่ระบุเอง</button>
                          </div>
                        )}
                      </>
                    ) : riskTab === "custom" ? (
                      <div className="space-y-4 rounded-2xl border border-slate-200 p-4">
                        <label htmlFor="other_risk_item" className="block text-sm font-bold text-slate-700">ระบุรายการความเสี่ยงที่ไม่มีในบัญชี <span className="font-normal text-slate-400">(เลือกร่วมกับรายการอื่นได้)</span></label>
                        <input
                          type="text"
                          id="other_risk_item"
                          value={formData.other_risk_item}
                          onChange={(e) => updateRiskSelection({ other_risk_item: e.target.value })}
                          placeholder="เช่น ฉลากสิ่งส่งตรวจหลุด"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-maroon-500 focus:bg-white focus:ring-4 focus:ring-maroon-500/10"
                        />
                        <div>
                          <p className="mb-2 text-xs font-semibold text-slate-500">รายการนี้เป็นประเภท {formData.other_risk_item.trim() && <span className="text-red-500">*</span>}</p>
                          <div className="grid grid-cols-2 gap-2">
                            {(["Clinic", "Non-clinic"] as const).map((type) => (
                              <button key={type} type="button" onClick={() => updateRiskSelection({ other_risk_type: type })} className={cn("rounded-xl border-2 px-3 py-2 text-sm font-bold transition", formData.other_risk_type === type ? "border-maroon-500 bg-maroon-50 text-maroon-800" : cn("border-slate-200 text-slate-600 hover:bg-slate-50", errors.other_risk_type && "border-red-300 shake"))}>{type}</button>
                            ))}
                          </div>
                          {errors.other_risk_type && <p className="mt-1 text-xs font-medium text-red-500">กรุณาเลือกประเภทของรายการที่ระบุเอง</p>}
                        </div>
                        {pastCustomItems.length > 0 && (
                          <div>
                            <p className="mb-2 text-xs font-semibold text-slate-500">เคยระบุไว้ก่อนหน้า (กดเพื่อใช้)</p>
                            <div className="flex flex-wrap gap-2">
                              {pastCustomItems.slice(0, 12).map((item) => (
                                <button key={item} type="button" onClick={() => updateRiskSelection({ other_risk_item: item })} className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition", formData.other_risk_item === item ? "border-maroon-500 bg-maroon-50 text-maroon-800" : "border-slate-200 text-slate-600 hover:border-maroon-200")}>{item}</button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      tabItems.map((item) => renderRow(item, riskTab === "Non-clinic" ? "Non-clinic" : "Clinic"))
                    )}
                  </div>

                  {selectedCount > 0 ? (
                    <div className="sticky bottom-3 z-10 rounded-xl border border-emerald-200 bg-emerald-50/95 px-4 py-3 text-sm text-emerald-900 shadow-lg backdrop-blur">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold"><i className="fa-solid fa-circle-check mr-2 text-emerald-600" aria-hidden="true"></i>เลือกแล้ว {selectedCount} รายการ</p>
                        <p className="text-xs">ประเภทความเสี่ยงที่บันทึก: <b>{formData.risk_type || "-"}</b></p>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {formData.risk_items.map((item) => (
                          <span key={item} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs text-slate-700 ring-1 ring-emerald-200">
                            <span className="truncate">{item}</span>
                            <button type="button" onClick={() => toggleRiskItem(item)} className="text-slate-400 hover:text-red-600" aria-label={`เอา ${item} ออก`}><i className="fa-solid fa-xmark" /></button>
                          </span>
                        ))}
                        {formData.other_risk_item.trim() && (
                          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs text-slate-700 ring-1 ring-emerald-200">
                            <span className="truncate">ระบุเอง: {formData.other_risk_item}</span>
                            <button type="button" onClick={() => updateRiskSelection({ other_risk_item: "", other_risk_type: "" })} className="text-slate-400 hover:text-red-600" aria-label="เอารายการที่ระบุเองออก"><i className="fa-solid fa-xmark" /></button>
                          </span>
                        )}
                      </div>
                      {mixed && <p className="mt-2 text-xs text-emerald-800"><i className="fa-solid fa-circle-info mr-1" aria-hidden="true" />มีทั้งรายการ Clinic และ Non-clinic ระบบบันทึกเป็นประเภท Clinic และใช้ระดับผลกระทบ A–I</p>}
                    </div>
                  ) : errors.risk_items ? (
                    <p className="flex items-center gap-1 text-xs font-medium text-red-500"><i className="fa-solid fa-circle-exclamation"></i> กรุณาเลือกรายการความเสี่ยงอย่างน้อย 1 รายการ</p>
                  ) : (
                    <p className="text-xs text-slate-500"><i className="fa-solid fa-circle-info mr-1" aria-hidden="true" />เลือกได้มากกว่า 1 รายการ และเลือกข้ามหมวด Clinic / Non-clinic ได้</p>
                  )}
                </div>
              );
            })()}

            {/* Step 3: Details */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="space-y-1">
                  <div
                    className={cn(
                      "floating-label-group bg-slate-50 rounded-xl border",
                      errors.incident_details
                        ? "border-red-300 shake"
                        : "border-slate-200",
                    )}
                  >
                    <textarea
                      id="incident_details"
                      data-step-field="3"
                      rows={4}
                      value={formData.incident_details}
                      onChange={(e) =>
                        handleInputChange("incident_details", e.target.value)
                      }
                      className="w-full bg-transparent outline-none text-slate-800 resize-none"
                      placeholder=" "
                    ></textarea>
                    <label htmlFor="incident_details">
                      รายละเอียดอุบัติการณ์
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 pl-2">
                    <i className="fa-solid fa-circle-info mr-1"></i>
                    อธิบายเหตุการณ์ที่เกิดขึ้นอย่างชัดเจน (ใคร ทำอะไร ที่ไหน อย่างไร)
                  </p>
                  <div className="flex justify-end px-2 text-[11px] font-medium text-slate-400">{formData.incident_details.length} / 1000 ตัวอักษร</div>
                </div>

                <div className="space-y-1">
                  <div
                    className={cn(
                      "floating-label-group bg-slate-50 rounded-xl border",
                      errors.initial_response
                        ? "border-red-300 shake"
                        : "border-slate-200",
                    )}
                  >
                    <textarea
                      id="initial_response"
                      rows={4}
                      value={formData.initial_response}
                      onChange={(e) =>
                        handleInputChange("initial_response", e.target.value)
                      }
                      className="w-full bg-transparent outline-none text-slate-800 resize-none"
                      placeholder=" "
                    ></textarea>
                    <label htmlFor="initial_response">การแก้ไขเบื้องต้น</label>
                  </div>
                  <p className="text-xs text-slate-500 pl-2">
                    <i className="fa-solid fa-circle-info mr-1"></i>
                    ระบุการจัดการหรือการแก้ไขปัญหาเฉพาะหน้าทันทีที่เกิดเหตุ
                  </p>
                </div>
              </div>
            )}

            {/* Step 4: Impact & Guidelines */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-3">
                    <i className="fa-solid fa-gauge-high text-maroon-500 mr-2"></i>
                    ระดับผลกระทบ (ความรุนแรง) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(formData.risk_type === "Clinic"
                      ? IMPACT_LEVELS_CLINIC
                      : IMPACT_LEVELS_NON_CLINIC
                    ).map((level, index, array) => {
                      // Gradient Color coding logic
                      const percentage = index / (array.length - 1);
                      
                      // Calculate color from green (120) to red (0)
                      const hue = (1 - percentage) * 120;
                      const bgColor = `hsl(${hue}, 80%, 45%)`;
                      const bgHover = `hsl(${hue}, 80%, 40%)`;
                      const bgActive = `hsl(${hue}, 80%, 35%)`;

                      const isSelected = formData.impact_level === level;

                      return (
                        <button
                          key={level}
                          onClick={() =>
                            handleInputChange("impact_level", level)
                          }
                          style={{
                            backgroundColor: isSelected ? bgActive : bgColor,
                            borderColor: isSelected ? bgActive : 'transparent',
                            opacity: isSelected ? 1 : 0.85
                          }}
                          className={cn(
                            "w-12 h-12 rounded-xl border-2 font-bold text-lg text-white transition-all flex items-center justify-center hover:opacity-100 hover:scale-105",
                            isSelected && "shadow-lg scale-110 ring-4 ring-slate-200",
                            errors.impact_level &&
                              !formData.impact_level &&
                              "border-red-300 shake",
                          )}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>


                <div className="space-y-3">
                  <label className="block text-sm font-bold text-slate-700">
                    <i className="fa-solid fa-repeat text-maroon-500 mr-2"></i>
                    โอกาสในการเกิดซ้ำ (Likelihood) <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                    {LIKELIHOOD_LEVELS.map((level) => (
                      <button
                        key={level.value}
                        onClick={() => handleInputChange("likelihood", String(level.value))}
                        className={cn(
                          "flex flex-row items-center gap-3 rounded-xl border-2 p-3 text-left transition-all sm:flex-col sm:items-start sm:gap-1",
                          formData.likelihood === String(level.value)
                            ? "border-maroon-500 bg-maroon-50 text-maroon-800 shadow-sm"
                            : cn("border-slate-200 text-slate-600 hover:bg-slate-50", errors.likelihood && "border-red-300 shake"),
                        )}
                      >
                        <span className="text-lg font-bold">{level.value}</span>
                        <span>
                          <span className="block text-sm font-bold">{level.label}</span>
                          <span className="block text-[11px] leading-4 text-slate-500">{level.th}</span>
                          <span className="block text-[11px] font-semibold text-slate-400">{level.rule}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  {errors.likelihood && (
                    <p className="text-red-500 text-xs font-medium flex items-center gap-1">
                      <i className="fa-solid fa-circle-exclamation"></i> กรุณาเลือกโอกาสในการเกิดซ้ำ
                    </p>
                  )}
                </div>

                <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="text-sm text-slate-600">
                    <p className="font-bold text-slate-800">คะแนนความเสี่ยงสุทธิ = Likelihood × Consequence</p>
                    <p className="mt-1">
                      Likelihood <b>{netRisk?.likelihood ?? "-"}</b> × Consequence <b>{netRisk?.consequence ?? consequenceFromImpact(formData.impact_level) ?? "-"}</b>
                      {consequenceFromImpact(formData.impact_level) && <span className="text-slate-400"> ({CONSEQUENCE_LEVELS[consequenceFromImpact(formData.impact_level)! - 1].label} จากระดับ {formData.impact_level})</span>}
                    </p>
                    {netRisk && <p className="mt-1 text-xs text-slate-500">{RISK_DEGREES[netRisk.degree].meaning}</p>}
                  </div>
                  <div
                    className="flex min-w-[150px] flex-col items-center justify-center rounded-2xl px-5 py-3 text-center shadow-sm"
                    style={netRisk ? { backgroundColor: RISK_DEGREES[netRisk.degree].bg, color: RISK_DEGREES[netRisk.degree].text } : { backgroundColor: "#e2e8f0", color: "#64748b" }}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wide opacity-80">คะแนนสุทธิ</span>
                    <span className="text-4xl font-bold leading-tight">{netRisk?.score ?? "-"}</span>
                    <span className="text-xs font-bold">{netRisk ? `${RISK_DEGREES[netRisk.degree].th} (${netRisk.degree})` : "เลือกให้ครบเพื่อคำนวณ"}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div
                    className={cn(
                      "floating-label-group bg-slate-50 rounded-xl border",
                      errors.guideline
                        ? "border-red-300 shake"
                        : "border-slate-200",
                    )}
                  >
                    <textarea
                      id="guideline"
                      rows={4}
                      value={formData.guideline}
                      onChange={(e) =>
                        handleInputChange("guideline", e.target.value)
                      }
                      className="w-full bg-transparent outline-none text-slate-800 resize-none"
                      placeholder=" "
                    ></textarea>
                    <label htmlFor="guideline">แนวทางปฏิบัติ (เพื่อป้องกัน)</label>
                  </div>
                  <p className="text-xs text-slate-500 pl-2">
                    <i className="fa-solid fa-circle-info mr-1"></i>
                    ระบุแนวทางหรือมาตรการเพื่อป้องกันไม่ให้เกิดเหตุการณ์นี้ซ้ำอีก
                  </p>
                </div>
              </div>
            )}

            {/* Step 5: Responsible Person & Department */}
            {step === 5 && (
              <div className="space-y-8">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-3">
                    <i className="fa-solid fa-building text-maroon-500 mr-2"></i>
                    หน่วยงานที่ทำให้เกิดอุบัติการณ์ <span className="text-red-500">*</span>
                  </label>
                  <button type="button" onClick={() => handleInputChange("causing_department", "LAB")} className={cn("mb-3 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition", formData.causing_department === "LAB" ? "border-maroon-300 bg-maroon-50 text-maroon-800 ring-2 ring-maroon-100" : "border-slate-200 bg-white text-slate-600 hover:border-maroon-200 hover:text-maroon-700")}>
                    <i className="fa-solid fa-flask" /> ห้องปฏิบัติการ (LAB) <span className="text-[10px] font-normal text-slate-400">เลือกด่วน</span>
                  </button>
                  <div className="relative">
                    <select
                      value={formData.causing_department}
                      onChange={(e) => handleInputChange("causing_department", e.target.value)}
                      className={cn(
                        "w-full pl-4 pr-10 py-3.5 bg-slate-50 border rounded-xl outline-none transition-all text-slate-800 font-medium appearance-none focus:bg-white focus:ring-4 focus:ring-maroon-500/10",
                        errors.causing_department ? "border-red-400 focus:border-red-500 shake" : "border-slate-200 focus:border-maroon-500"
                      )}
                    >
                      <option value="" disabled>-- เลือกหน่วยงาน --</option>
                      {[
                        "ER", "OPD", "IPD", "LR", "PCU", "NCD", "ANC", "ARV", 
                        "IT/งานประกัน", "LAB", "X-Ray", "จ่ายกลาง", "IC", "บริหาร", 
                        "แพทย์แผนไทย", "แพทย์", "ห้องบัตร", "ห้องฟัน", "ห้องยา", 
                        "ห้องยา NCD", "เวชปฏิบัติ", "สุขภาพจิต", "กายภาพ", 
                        "กลุ่มการพยาบาล", "การเงิน", "คลังยา", "ENV"
                      ]
                        .sort((a, b) => (deptCounts[b] || 0) - (deptCounts[a] || 0))
                        .map((dept) => (
                          <option key={dept} value={dept}>
                            {dept} {deptCounts[dept] ? `(${deptCounts[dept]} ครั้ง)` : ""}
                          </option>
                        ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-slate-400">
                      <i className="fa-solid fa-chevron-down"></i>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-400"><i className="fa-solid fa-circle-info mr-1" />เลือก LAB หากเหตุการณ์เกิดจากห้องปฏิบัติการโดยตรง</p>
                  {errors.causing_department && (
                    <p className="text-red-500 text-xs font-medium flex items-center gap-1 mt-1">
                      <i className="fa-solid fa-circle-exclamation"></i> กรุณาเลือกหน่วยงานที่ทำให้เกิดอุบัติการณ์
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-3">
                    <i className="fa-solid fa-users text-maroon-500 mr-2"></i>
                    ผู้รับผิดชอบ <span className="text-red-500">*</span>
                  </label>
                  <div
                    className={cn(
                      "grid grid-cols-1 sm:grid-cols-2 gap-4",
                      errors.responsible_person &&
                        "p-2 border border-red-300 rounded-xl shake",
                    )}
                  >
                  {[
                    "วัลดี สังแก้ว",
                    "พรทิพย์ อินริสพงส์",
                    "วรัญญา เพิ่มเดช",
                    "นลิน ฤทธิ์โต",
                    "อำพล เส็นบัตร",
                  ].map((person) => {
                    const count = personCounts[person] || 0;
                    return (
                    <button
                      key={person}
                      onClick={() =>
                        handleInputChange("responsible_person", person)
                      }
                      className={cn(
                        "flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left group",
                        formData.responsible_person === person
                          ? "border-maroon-500 bg-maroon-50 text-maroon-800 shadow-md"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300",
                      )}
                    >
                      <div
                        className={cn(
                          "w-12 h-12 rounded-xl flex items-center justify-center text-xl shadow-sm transition-transform group-hover:scale-110",
                          formData.responsible_person === person
                            ? "bg-maroon-600 text-white"
                            : "bg-white text-slate-400 border border-slate-200",
                        )}
                      >
                        <i className="fa-solid fa-user-doctor"></i>
                      </div>
                      <div className="flex-1">
                        <span className="font-bold block text-lg">{person}</span>
                        <span className="text-xs font-medium text-slate-500 flex items-center gap-1 mt-0.5">
                          <i className="fa-solid fa-chart-simple text-maroon-400"></i> บันทึกแล้ว {count} ครั้ง
                        </span>
                      </div>
                      <div className={cn(
                        "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors",
                        formData.responsible_person === person ? "border-maroon-500" : "border-slate-300"
                      )}>
                        {formData.responsible_person === person && (
                          <div className="w-3 h-3 rounded-full bg-maroon-500"></div>
                        )}
                      </div>
                    </button>
                  )})}
                  </div>
                </div>
              </div>
            )}

            {/* Step 6: Summary */}
            {step === 6 && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                    <div className="w-10 h-10 rounded-xl bg-maroon-50 text-maroon-600 flex items-center justify-center text-xl">
                      <i className="fa-solid fa-clipboard-check"></i>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-slate-800">สรุปข้อมูลก่อนบันทึก</h3>
                      <p className="text-xs text-slate-500">กรุณาตรวจสอบความถูกต้องก่อนยืนยัน</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* General Info Card */}
                    <div className="bg-slate-50 p-5 rounded-xl border border-slate-100 space-y-4">
                      <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                        <i className="fa-regular fa-calendar text-maroon-500"></i> ข้อมูลทั่วไป
                      </h4>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">วันที่เกิดเหตุ</span>
                          <span className="text-sm font-bold text-slate-800">
                            {new Date(formData.incident_date).toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric" })}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">ประเภทความเสี่ยง</span>
                          <span className="text-sm font-bold text-slate-800">
                            {formData.risk_type} {formData.process_type && <span className="text-maroon-600">({formData.process_type})</span>}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">ผู้รับผิดชอบ</span>
                          <span className="text-sm font-bold text-slate-800">
                            <i className="fa-solid fa-user-doctor text-slate-400 mr-1"></i> {formData.responsible_person || "-"}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">หน่วยงานที่เกิดเหตุ</span>
                          <span className="text-sm font-bold text-slate-800">
                            <i className="fa-solid fa-building text-slate-400 mr-1"></i> {formData.causing_department || "-"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Impact Card */}
                    <div className="bg-slate-50 p-5 rounded-xl border border-slate-100 space-y-4">
                      <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                        <i className="fa-solid fa-bolt text-orange-500"></i> ผลกระทบและการจัดกลุ่ม
                      </h4>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">ระดับผลกระทบ</span>
                          <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                            {(() => {
                              const array = formData.risk_type === "Clinic" ? IMPACT_LEVELS_CLINIC : IMPACT_LEVELS_NON_CLINIC;
                              const index = array.indexOf(formData.impact_level);
                              const percentage = Math.max(0, index / (array.length - 1 || 1));
                              const hue = (1 - percentage) * 120;
                              return (
                                <span 
                                  className="px-3 py-1 rounded-lg text-white font-bold shadow-sm"
                                  style={{ backgroundColor: `hsl(${hue}, 80%, 45%)` }}
                                >
                                  ระดับ {formData.impact_level || "-"}
                                </span>
                              );
                            })()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">การจัดกลุ่ม</span>
                          <span className={cn(
                            "text-sm font-bold px-3 py-1 rounded-lg",
                            formData.group_type === "Miss" ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"
                          )}>
                            {formData.group_type || "-"}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                          <span className="text-sm text-slate-500">คะแนนความเสี่ยงสุทธิ</span>
                          {netRisk ? (
                            <span className="text-sm font-bold px-3 py-1 rounded-lg" style={{ backgroundColor: RISK_DEGREES[netRisk.degree].bg, color: RISK_DEGREES[netRisk.degree].text }}>
                              {netRisk.likelihood} × {netRisk.consequence} = {netRisk.score} · {RISK_DEGREES[netRisk.degree].th}
                            </span>
                          ) : <span className="text-sm font-bold text-slate-400">-</span>}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Details Section */}
                  <div className="space-y-4 pt-2">
                    <div className="bg-maroon-50/50 p-4 rounded-xl border border-maroon-100">
                      <h4 className="text-sm font-bold text-maroon-800 mb-2 flex items-center gap-2">
                        <i className="fa-solid fa-triangle-exclamation text-maroon-500"></i> รายการความเสี่ยง
                      </h4>
                      <ul className="list-disc list-inside text-sm font-medium text-slate-700 space-y-1 ml-1">
                        {formData.risk_items.map((item, i) => <li key={i}>{item}</li>)}
                        {formData.other_risk_item && <li>อื่นๆ: {formData.other_risk_item}</li>}
                        {formData.risk_items.length === 0 && !formData.other_risk_item && <li className="text-slate-400 italic list-none">ไม่ได้ระบุ</li>}
                      </ul>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <i className="fa-solid fa-align-left text-slate-400"></i> รายละเอียด
                        </h4>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {formData.incident_details || "-"}
                        </p>
                      </div>
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <i className="fa-solid fa-wrench text-orange-400"></i> การแก้ไขเบื้องต้น
                        </h4>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {formData.initial_response || "-"}
                        </p>
                      </div>
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <i className="fa-solid fa-shield-halved text-emerald-400"></i> แนวทางปฏิบัติ
                        </h4>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {formData.guideline || "-"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-12 flex flex-wrap justify-between items-center gap-3 pt-6 border-t border-slate-100">
          <button onClick={saveDraftNow} type="button" className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-600 transition hover:border-maroon-200 hover:bg-maroon-50 hover:text-maroon-700 focus:ring-4 focus:ring-maroon-500/10" title="บันทึกแบบร่างไว้ในอุปกรณ์นี้"><i className="fa-solid fa-bookmark mr-2" />บันทึกแบบร่าง{draftSavedAt ? ` · ${draftSavedAt}` : ""}</button>
          <button
            onClick={prevStep}
            disabled={step === 1 || isSubmitting}
            className={cn(
              "px-6 py-3 rounded-xl font-bold transition-all flex items-center gap-3 border-2 border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300 focus:ring-4 focus:ring-slate-100",
              step === 1 && "opacity-0 pointer-events-none"
            )}
            aria-label="ย้อนกลับ"
          >
            <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>{" "}
            ย้อนกลับ
          </button>

          {step < 6 ? (
            <button
              onClick={nextStep}
              className="px-8 py-3 bg-maroon-600 hover:bg-maroon-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-maroon-200 flex items-center gap-3 hover:scale-105 focus:ring-4 focus:ring-maroon-500/20"
              aria-label="ถัดไป"
            >
              ถัดไป{" "}
              <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-200 flex items-center gap-3 hover:scale-105 focus:ring-4 focus:ring-emerald-500/20 disabled:opacity-70 disabled:hover:scale-100"
              aria-label="ยืนยันการบันทึก"
            >
              {isSubmitting ? (
                <>
                  <i
                    className="fa-solid fa-circle-notch fa-spin"
                    aria-hidden="true"
                  ></i>{" "}
                  กำลังบันทึก...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i>{" "}
                  ยืนยันการบันทึก
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
