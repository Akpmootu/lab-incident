import { RISK_DEGREES, consequenceFromImpact, riskDegree, type RiskDegree } from './riskMatrix';

export const PROCESS_TYPES = ['Pre-analytical', 'Analytical', 'Post-analytical'] as const;

/** Risk items from the risk profile (บัญชีความเสี่ยง) of fiscal year 2570. */
export const RISK_ITEMS = {
  'Pre-analytical': [
    'สิ่งส่งตรวจเก็บในภาชนะที่ไม่ถูกต้อง,ใช้สารกันเลือดแข็งไม่ถูกต้อง,สัดส่วนของปริมาณเลือดต่อสารกันเลือดแข็งไม่ถูกต้อง',
    'สิ่งส่งตรวจน้อยไม่เพียงพอกับปริมาณที่กำหนด',
    'สิ่งส่งตรวจอยู่ในสภาพที่ไม่เหมาะสม เช่น หกเลอะเทอะ',
    'ชื่อ-สกุล,HN ที่สิ่งส่งตรวจไม่มี ไม่ถูกต้อง หรือผิดพลาด',
    'พบก้อน Clot ในสิ่งส่งตรวจที่ใส่สารกันเลือดแข็ง เช่น CBC',
    'สิ่งส่งตรวจ Hemolysis',
    'ไม่มีตัวอย่างส่งตรวจ',
    'สิ่งส่งตรวจที่เก็บไว้นานเกินไป ไม่ตรงตามข้อกำหนดทางห้องปฏิบัติการ',
    'เจ้าหน้าที่โดนเข็มตำ',
    'ผู้ป่วยเป็นลมขณะเจาะเลือด',
    'เจาะเลือดผิดคน/สลับคน',
    'ติดบาร์โค้ดสลับTube',
    'ผู้ป่วยโดนเจาะเลือดเกิน 3 ครั้ง',
    'การส่งต่อ Out Lab ผิดพลาด',
  ],
  Analytical: [
    'ตรวจวิเคราะห์ไม่ครบ,ไม่ตรง ตามรายการที่แพทย์สั่ง',
    'น้ำยา,Stripตรวจวิเคราะห์ไม่พร้อมใช้งาน',
    'เครื่องตรวจวิเคราะห์ขัดข้อง(เกิน 24 ชม.)',
    'QC ไม่ผ่านเกณฑ์ที่กำหนด ไม่สามารถแก้ไขได้',
    'ระบบ HIS,LIS ขัดข้อง มีปัญหา ไม่สามารถใช้งานได้ (เกิน 24 ชม.)',
    'การให้เลือดผิดหมู่',
    'เกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/เกิดอาการข้างเคียง',
  ],
  'Post-analytical': [
    'รายงานผลการตรวจวิเคราะห์ผิดพลาด(near miss)',
    'รายงานผลการตรวจวิเคราะห์ผิดพลาด(miss)',
    'ลงผลการตรวจวิเคราะห์ ผิดพลาด,ผิดคน,ไม่ครบถ้วน',
    'การออกใบนัดให้ผู้ป่วย ไม่ระบุรายละเอียดให้ครบถ้วน/ ผิดพลาด',
    'ออกผลการตรวจวิเคราะห์ล่าช้าตามระยะเวลาที่ห้องปฏิบัติการกำหนด',
    'ไม่เก็บสิ่งส่งตรวจตามแนวทางที่ห้องปฏิบัติการกำหนด',
    'ทำลายสิ่งส่งตรวจ ไม่ถูกต้อง ตามแนวทางห้องปฏิบัติการสอดคล้องแนวทาง IC โรงพยาบาล',
    'ไม่ได้รายงานค่าวิกฤตในระบบ/ไม่ได้โทรแจ้งค่าวิกฤต',
  ],
  'Non-clinic': [
    'ระบบไฟฟ้าเครื่องสำรองไฟ ขัดข้อง,เสียหาย ไม่พร้อมใช้งาน',
    'หลังคารั่วซึม มีการชำรุด',
    'น้ำประปาไม่ไหล',
    'เครื่องทำความเย็น ชำรุดเสียหาย,รั่วซึม',
    'โทรศัพท์ คอมพิวเตอร์ เสียหายไม่พร้อมใช้งาน',
    'ระบบสารสนเทศ อินเตอร์เน็ตล่าช้า เสียหายไม่พร้อมใช้งาน',
    'อุปกรณ์ วัสดุ เครื่องมือต่างๆ ไม่มี,ไม่พร้อมใช้งาน',
    'ส่ง EQA ไม่ทันเวลา',
    'เอกสารสูญหาย',
    'เครื่องมือเสียหาย/ชำรุด/ไม่พร้อมใช้งาน',
    'ไม่เบิกหรือจ่ายของตามระยะเวลาที่กำหนด',
    'จ่ายของไม่ครบตามรายการเบิก',
    'สิ้นเปลืองอุปกรณ์/ทรัพยากร/งบประมาณ และเวลาโดยไม่จำเป็น',
  ],
};

/** Items renamed in the risk profile (old name → current name), so older sheet rows still count under the current item. */
export const RENAMED_ITEMS: Record<string, string> = {
  'การเกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/มีอาการข้างเคียงหลังการให้เลือด': 'เกิดปฏิกิริยาหลังการให้เลือด/แพ้เลือด/เกิดอาการข้างเคียง',
  // Typed as a custom item ("อื่นๆ") before it was added to the list, with this spelling.
  'สิ้นเปลืองอุปกรณ์/ทรัพยากรณ์/งบประมาณ และเวลาโดยไม่จำเป็น': 'สิ้นเปลืองอุปกรณ์/ทรัพยากร/งบประมาณ และเวลาโดยไม่จำเป็น',
};

export function currentItemName(item: string): string {
  return RENAMED_ITEMS[item] ?? item;
}

const LISTED_ITEMS = new Set<string>(Object.values(RISK_ITEMS).flat());

/**
 * A saved row's items under their current names. A custom item ("อื่นๆ") that has since been added
 * to the list counts as that listed item, so older rows join its totals and trends.
 */
export function recordItems(record: { risk_items?: unknown; other_risk_item?: string | null }): { risk_items: string[]; other_risk_item: string | null } {
  const items = Array.isArray(record.risk_items) ? record.risk_items.map((item) => currentItemName(String(item))) : [];
  const custom = record.other_risk_item ?? null;
  const listed = currentItemName(String(custom || '').trim());
  if (!items.length && LISTED_ITEMS.has(listed)) return { risk_items: [listed], other_risk_item: null };
  return { risk_items: items, other_risk_item: custom };
}

export const IMPACT_LEVELS = { Clinic: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], 'Non-clinic': ['0', '1', '2', '3', '4'] };

export interface ImpactGroup { name: 'Near miss' | 'Low Risk' | 'Moderate Risk' | 'High Risk'; emoji: string; report: string[] }

const BASIC_REPORT = ['💻 บันทึกในระบบ Hos-XP'];
const IMPACT_GROUPS: Record<ImpactGroup['name'], ImpactGroup> = {
  'Near miss': { name: 'Near miss', emoji: '🟢', report: BASIC_REPORT },
  'Low Risk': { name: 'Low Risk', emoji: '🟡', report: BASIC_REPORT },
  'Moderate Risk': { name: 'Moderate Risk', emoji: '🟠', report: [...BASIC_REPORT, '📄 เขียนใบรายงานอุบัติการณ์', '📮 ส่งเลขาฯ RM ภายใน 3 วัน', '🔍 ทำ RCA'] },
  'High Risk': { name: 'High Risk', emoji: '🔴', report: [...BASIC_REPORT, '📄 เขียนใบรายงานอุบัติการณ์', '⏰ ส่งเลขาฯ RM ภายใน 24 ชั่วโมง', '🔍 ทำ RCA'] },
};

/** Meaning of each impact level, from the hospital's severity table (Clinic 9 levels, general 5 levels). */
const IMPACT_GUIDE: Record<RiskType, Record<string, { meaning: string; group: ImpactGroup['name'] }>> = {
  Clinic: {
    A: { meaning: 'ยังไม่เกิดอุบัติการณ์ แต่มีโอกาสทำให้เกิดขึ้นได้', group: 'Near miss' },
    B: { meaning: 'เกิดความคลาดเคลื่อนขึ้น แต่ยังไม่ถึงตัวผู้ป่วย', group: 'Near miss' },
    C: { meaning: 'ความคลาดเคลื่อนถึงตัวผู้ป่วย แต่ไม่ทำให้เกิดอันตราย', group: 'Low Risk' },
    D: { meaning: 'ความคลาดเคลื่อนถึงตัวผู้ป่วย ต้องเฝ้าระวังเพื่อให้มั่นใจว่าไม่เกิดอันตราย', group: 'Low Risk' },
    E: { meaning: 'ผู้ป่วยต้องได้รับการรักษาเพิ่มขึ้น', group: 'Moderate Risk' },
    F: { meaning: 'ผู้ป่วยต้องนอนรักษาตัวในโรงพยาบาล', group: 'Moderate Risk' },
    G: { meaning: 'ผู้ป่วยพิการอย่างถาวร', group: 'High Risk' },
    H: { meaning: 'ผู้ป่วยต้องได้รับการช่วยฟื้นคืนชีพ', group: 'High Risk' },
    I: { meaning: 'ผู้ป่วยเสียชีวิต', group: 'High Risk' },
  },
  'Non-clinic': {
    '0': { meaning: 'เหตุการณ์ที่อาจก่อกวนหรือสร้างความรำคาญ ยังไม่เกิดความเสียหาย', group: 'Near miss' },
    '1': { meaning: 'มีผลกระทบ แต่ไม่เสียชื่อเสียงหรือทรัพย์สิน', group: 'Low Risk' },
    '2': { meaning: 'มีผลกระทบ ไม่เกิดผลเสียต่อชื่อเสียง หรือทรัพย์สินเสียหายมูลค่าไม่เกิน 5,000 บาท', group: 'Moderate Risk' },
    '3': { meaning: 'มีผลกระทบ และเสียชื่อเสียงหรือทรัพย์สินมูลค่า 5,000 บาทขึ้นไป', group: 'Moderate Risk' },
    '4': { meaning: 'อาจนำไปสู่การร้องเรียน แจ้งความ หรือฟ้องร้อง / เครื่องมือจำเป็นหรือเครื่องมือช่วยชีวิตที่มีจำนวนจำกัดเสียหาย / ทรัพย์สินเสียหาย 50,000 บาทขึ้นไป', group: 'High Risk' },
  },
};

export function impactGuide(level: string, riskType: RiskType): { meaning: string; group: ImpactGroup } | null {
  const guide = IMPACT_GUIDE[riskType]?.[level];
  return guide ? { meaning: guide.meaning, group: IMPACT_GROUPS[guide.group] } : null;
}

export const DEPARTMENTS = ['ER', 'OPD', 'IPD', 'LR', 'PCU', 'NCD', 'ANC', 'ARV', 'IT/งานประกัน', 'LAB', 'X-Ray', 'จ่ายกลาง', 'IC', 'บริหาร', 'แพทย์แผนไทย', 'แพทย์', 'ห้องบัตร', 'ห้องฟัน', 'ห้องยา', 'ห้องยา NCD', 'เวชปฏิบัติ', 'สุขภาพจิต', 'กายภาพ', 'กลุ่มการพยาบาล', 'การเงิน', 'คลังยา', 'ENV'];

export const RESPONSIBLE_PEOPLE = ['วัลดี สังแก้ว', 'พรทิพย์ อินริสพงส์', 'วรัญญา เพิ่มเดช', 'นลิน ฤทธิ์โต', 'อำพล เส็นบัตร'];

export type RiskType = 'Clinic' | 'Non-clinic';

export interface RiskEntry {
  key: string;
  item: string;
  custom: boolean;
  risk_type: '' | RiskType;
  initial_response: string;
  impact_level: string;
  likelihood: string;
  causing_department: string;
}

export interface EventHeader {
  incident_date: string;
  group_type: string;
  process_type: string;
  /** What happened — one description for the whole event, shared by all its risk entries. */
  incident_details: string;
  responsible_person: string;
}

export type EntryField = 'item' | 'risk_type' | 'initial_response' | 'impact_level' | 'likelihood' | 'causing_department';

let keySeq = 0;
export function emptyEntry(): RiskEntry {
  keySeq += 1;
  return { key: `e${Date.now().toString(36)}${keySeq}`, item: '', custom: false, risk_type: '', initial_response: '', impact_level: '', likelihood: '', causing_department: '' };
}

export function riskTypeOfItem(item: string): RiskType {
  return RISK_ITEMS['Non-clinic'].includes(item) ? 'Non-clinic' : 'Clinic';
}

/** Sets the entry's risk item; the impact level is kept only while the impact scale stays the same. */
export function setEntryItem(entry: RiskEntry, item: string, custom: boolean, customType?: '' | RiskType): RiskEntry {
  const riskType: '' | RiskType = custom ? (customType ?? entry.risk_type) : item ? riskTypeOfItem(item) : '';
  return { ...entry, item, custom, risk_type: riskType, impact_level: riskType === entry.risk_type ? entry.impact_level : '' };
}

export function entryErrors(entry: RiskEntry): EntryField[] {
  const missing: EntryField[] = [];
  if (!entry.item.trim()) missing.push('item');
  if (!entry.risk_type) missing.push('risk_type');
  if (!entry.initial_response.trim()) missing.push('initial_response');
  if (!entry.impact_level) missing.push('impact_level');
  if (!entry.likelihood) missing.push('likelihood');
  if (!entry.causing_department) missing.push('causing_department');
  return missing;
}

export function headerErrors(header: EventHeader): (keyof EventHeader)[] {
  return (['incident_date', 'group_type', 'process_type', 'incident_details', 'responsible_person'] as const).filter((key) => !String(header[key] || '').trim());
}

export function entryScore(entry: Pick<RiskEntry, 'impact_level' | 'likelihood'>): { likelihood: number; consequence: number; score: number; degree: RiskDegree } | null {
  const consequence = consequenceFromImpact(entry.impact_level);
  const likelihood = Number(entry.likelihood);
  if (!consequence || !likelihood) return null;
  const score = likelihood * consequence;
  return { likelihood, consequence, score, degree: riskDegree(score) };
}

/** Entry numbers (1-based) on each risk matrix cell, keyed `${likelihood}-${consequence}`; unscored entries are left out. */
export function matrixPlacements(entries: Pick<RiskEntry, 'impact_level' | 'likelihood'>[]): Map<string, number[]> {
  const cells = new Map<string, number[]>();
  entries.forEach((entry, index) => {
    const score = entryScore(entry);
    if (!score) return;
    const key = `${score.likelihood}-${score.consequence}`;
    cells.set(key, [...(cells.get(key) || []), index + 1]);
  });
  return cells;
}

/** One sheet row per entry; all rows of the event share its header and event_id. */
export function buildRows(header: EventHeader, entries: RiskEntry[], eventId: string) {
  return entries.map((entry, index) => ({
    event_id: eventId,
    entry_no: index + 1,
    incident_date: header.incident_date,
    group_type: header.group_type,
    process_type: header.process_type || null,
    responsible_person: header.responsible_person,
    risk_type: entry.risk_type,
    risk_items: entry.custom ? [] : [entry.item],
    other_risk_item: entry.custom ? entry.item.trim() : '',
    incident_details: header.incident_details.trim(),
    initial_response: entry.initial_response.trim(),
    impact_level: entry.impact_level,
    likelihood: Number(entry.likelihood) || null,
    causing_department: entry.causing_department,
    resolution_status: 'Open' as const,
  }));
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const DEGREE_ICON: Record<RiskDegree, string> = { Low: '🟢', Medium: '🟡', High: '🟠', Extreme: '🔴' };

export function eventMessage(header: EventHeader, entries: RiskEntry[]): string {
  const date = new Date(`${header.incident_date}T00:00:00`).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' });
  const details = header.incident_details.trim().replace(/\s+/g, ' ');
  const excerpt = details.length > 200 ? `${details.slice(0, 200)}…` : details;
  const lines = entries.map((entry, index) => {
    const score = entryScore(entry);
    const grade = score ? `${DEGREE_ICON[score.degree]} ${score.score} ${RISK_DEGREES[score.degree].th}` : '-';
    return `${index + 1}. ${escapeHtml(entry.item)}\n    ${entry.risk_type} · ผลกระทบ ${entry.impact_level} · โอกาส ${entry.likelihood} → <b>${grade}</b> · ${escapeHtml(entry.causing_department)}`;
  });
  return `🚨 <b>บันทึกอุบัติการณ์ใหม่</b> (${header.group_type})\n• 📅 ${date} · ${header.process_type}\n• 👤 ผู้รับผิดชอบ: ${escapeHtml(header.responsible_person)}${excerpt ? `\n• 📝 ${escapeHtml(excerpt)}` : ''}\n\n<b>รายการความเสี่ยง ${entries.length} รายการ</b>\n${lines.join('\n')}`;
}

/** Green (index 0) to red (last index) across a scale of `length` steps. */
function scaleColor(index: number, length: number): { bg: string; active: string } {
  const hue = Math.round((1 - Math.max(0, index) / (length - 1)) * 120);
  return { bg: `hsl(${hue}, 80%, 45%)`, active: `hsl(${hue}, 80%, 35%)` };
}

/** Impact button colours: green (mildest) to red (most severe) across the entry's scale, as in the old form. */
export function impactColor(level: string, riskType: RiskType): { bg: string; active: string } {
  const scale = IMPACT_LEVELS[riskType];
  return scaleColor(scale.indexOf(level), scale.length);
}

/** Likelihood button colours: 1 (rare) green to 5 (frequent) red. */
export function likelihoodColor(value: number): { bg: string; active: string } {
  return scaleColor(value - 1, 5);
}

/** Share of required fields filled: 5 for the event, 5 per risk entry. */
export function formProgress(header: EventHeader, entries: RiskEntry[]): { filled: number; total: number; percent: number } {
  const headerFilled = 5 - headerErrors(header).length;
  const entryFilled = entries.reduce((sum, entry) => {
    const missing = entryErrors(entry);
    const itemMissing = missing.includes('item') || missing.includes('risk_type') ? 1 : 0;
    return sum + 5 - itemMissing - missing.filter((field) => field !== 'item' && field !== 'risk_type').length;
  }, 0);
  const filled = headerFilled + entryFilled;
  const total = 5 + entries.length * 5;
  return { filled, total, percent: Math.round((filled / total) * 100) };
}

/** Drafts saved before v2.8 kept the details on each entry; move the first one up to the event. */
export function normalizeDraft(header: Partial<EventHeader>, entries: (RiskEntry & { incident_details?: string })[]): { header: EventHeader; entries: RiskEntry[] } {
  const fromEntries = entries.map((entry) => String(entry.incident_details || '').trim()).find(Boolean) || '';
  const cleaned = entries.map(({ incident_details: _drop, ...entry }) => entry as RiskEntry);
  return {
    header: { incident_date: '', group_type: '', process_type: '', responsible_person: '', ...header, incident_details: String(header.incident_details || '') || fromEntries },
    entries: cleaned,
  };
}
