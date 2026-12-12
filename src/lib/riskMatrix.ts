import type { IncidentRecord } from './dataApi';

// Criteria follow the lab's "การวิเคราะห์ความเสี่ยง" reference sheet.

export const LIKELIHOOD_LEVELS = [
  { value: 1, label: 'Rare', th: 'ไม่เชื่อว่าจะเกิดได้ / ไม่เคยเกิด', rule: 'น้อยกว่า 5 ครั้งต่อปี' },
  { value: 2, label: 'Unlikely', th: 'ไม่คาดว่าจะเกิด', rule: '≥5 ครั้งต่อปี' },
  { value: 3, label: 'Possible', th: 'เป็นครั้งคราว', rule: '≥5 ครั้งต่อเดือน' },
  { value: 4, label: 'Likely', th: 'บ่อย', rule: '≥5 ครั้งต่อสัปดาห์' },
  { value: 5, label: 'Frequent', th: 'บ่อยมาก', rule: '≥5 ครั้งต่อวัน' },
] as const;

export const CONSEQUENCE_LEVELS = [
  { value: 1, label: 'Negligible', clinic: 'A-B', nonClinic: '0', nonClinicText: 'แทบไม่มีผลกระทบต่อผู้ป่วย/บุคลากร/องค์กร' },
  { value: 2, label: 'Minor', clinic: 'C', nonClinic: '1', nonClinicText: 'มีผลกระทบ แต่แก้ไขเหตุการณ์ได้ มีผลน่าพึงพอใจ' },
  { value: 3, label: 'Moderate', clinic: 'D', nonClinic: '2', nonClinicText: 'มีผลกระทบ แก้ไขได้ระดับหนึ่ง ไม่เกิดความเสียหายระยะยาว' },
  { value: 4, label: 'Major', clinic: 'E-F', nonClinic: '3', nonClinicText: 'เกิดความเสียหายระยะยาว เช่น บาดเจ็บสาหัสถึงขั้นพักงานหรือพิการ' },
  { value: 5, label: 'Catastrophic', clinic: 'G-I', nonClinic: '4', nonClinicText: 'แก้ไขไม่ได้ มีผลเสียร้ายแรง เช่น เสียชีวิตหรือเสียชื่อเสียง' },
] as const;

export type RiskDegree = 'Low' | 'Medium' | 'High' | 'Extreme';

// Colours sampled from the reference sheet's colour bands.
export const RISK_DEGREES: Record<RiskDegree, { th: string; range: string; bg: string; text: string; meaning: string }> = {
  Low: { th: 'ต่ำ', range: '1-3', bg: '#5cab2e', text: '#ffffff', meaning: 'ยอมรับได้โดยไม่ต้องมีการควบคุมหรือจัดการเพิ่มเติม' },
  Medium: { th: 'ปานกลาง', range: '4-9', bg: '#f5e52a', text: '#3f3a00', meaning: 'พอยอมรับได้ แต่ต้องควบคุมไม่ให้เลื่อนไปยังระดับที่ยอมรับไม่ได้' },
  High: { th: 'สูง', range: '10-16', bg: '#f0a35c', text: '#4a2300', meaning: 'ยอมรับไม่ได้ ต้องจัดการความเสี่ยงให้อยู่ในระดับที่ยอมรับได้' },
  Extreme: { th: 'สูงมาก', range: '20-25', bg: '#d9474f', text: '#ffffff', meaning: 'ยอมรับไม่ได้ ต้องเร่งจัดการความเสี่ยงให้อยู่ในระดับที่ยอมรับได้ทันที' },
};

export function riskDegree(score: number): RiskDegree {
  if (score >= 20) return 'Extreme';
  if (score >= 10) return 'High';
  if (score >= 4) return 'Medium';
  return 'Low';
}

/** Maps a recorded impact level (Clinic A-I or Non-clinic 0-4) to Consequence 1-5. */
export function consequenceFromImpact(impact: string | null | undefined): number | null {
  const value = String(impact ?? '').trim().toUpperCase();
  const clinic: Record<string, number> = { A: 1, B: 1, C: 2, D: 3, E: 4, F: 4, G: 5, H: 5, I: 5 };
  if (value in clinic) return clinic[value];
  if (/^[0-4]$/.test(value)) return Number(value) + 1;
  return null;
}

export function riskItemName(incident: Pick<IncidentRecord, 'risk_items' | 'other_risk_item'>): string {
  const items = Array.isArray(incident.risk_items) ? incident.risk_items.filter(Boolean).map(String) : [];
  const other = String(incident.other_risk_item || '').trim();
  return [...items, ...(other ? [other] : [])].join(', ') || 'ไม่ระบุรายการ';
}

// ---- Fiscal periods (Thai fiscal year: 1 Oct - 30 Sep, Buddhist era) ----

export type PeriodMode = 'year' | 'quarter' | 'month';

export const FISCAL_MONTHS = ['ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.'];
export const FISCAL_QUARTERS = ['ไตรมาส 1 (ต.ค.-ธ.ค.)', 'ไตรมาส 2 (ม.ค.-มี.ค.)', 'ไตรมาส 3 (เม.ย.-มิ.ย.)', 'ไตรมาส 4 (ก.ค.-ก.ย.)'];

export function fiscalYearOf(dateString: string): number {
  const date = new Date(dateString);
  return date.getFullYear() + 543 + (date.getMonth() >= 9 ? 1 : 0);
}

/** Returns [start, endExclusive) for a fiscal period. index = quarter 0-3 or fiscal month 0-11. */
export function fiscalPeriodRange(fiscalYearBE: number, mode: PeriodMode, index = 0): [Date, Date] {
  const startYear = fiscalYearBE - 543 - 1; // fiscal year starts in October of the previous CE year
  const firstMonth = mode === 'year' ? 0 : mode === 'quarter' ? index * 3 : index;
  const length = mode === 'year' ? 12 : mode === 'quarter' ? 3 : 1;
  return [new Date(startYear, 9 + firstMonth, 1), new Date(startYear, 9 + firstMonth + length, 1)];
}

export function inRange(dateString: string, start: Date, endExclusive: Date): boolean {
  const day = String(dateString).slice(0, 10);
  const toKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return day >= toKey(start) && day < toKey(endExclusive);
}

export interface IncidentAssessment {
  incident: IncidentRecord;
  item: string;
  likelihood: number | null;
  consequence: number | null;
  score: number | null;
  degree: RiskDegree | null;
}

/** Net risk score of one incident from its own recorded Likelihood and impact level. */
export function assessIncident(incident: IncidentRecord): IncidentAssessment {
  const recorded = Number(incident.likelihood);
  const likelihood = Number.isInteger(recorded) && recorded >= 1 && recorded <= 5 ? recorded : null;
  const consequence = consequenceFromImpact(incident.impact_level);
  const score = likelihood && consequence ? likelihood * consequence : null;
  return { incident, item: riskItemName(incident), likelihood, consequence, score, degree: score ? riskDegree(score) : null };
}

/** Assess every incident; those with a score come first (highest first), then unassessed ones by date. */
export function assessIncidents(incidents: IncidentRecord[]): IncidentAssessment[] {
  return incidents.map(assessIncident).sort((a, b) =>
    (b.score ?? -1) - (a.score ?? -1) || String(b.incident.incident_date).localeCompare(String(a.incident.incident_date)));
}
