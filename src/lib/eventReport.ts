import type { IncidentRecord } from './dataApi';
import { assessIncident, type IncidentAssessment } from './riskMatrix';

export interface EventReport {
  eventId: string;
  /** The first row of the event: date, group, phase, details and person are the same on every row. */
  header: IncidentRecord;
  entries: IncidentAssessment[];
  /** The entry with the highest risk score, if any entry is scored. */
  highest: IncidentAssessment | null;
}

/** All risk entries recorded with the incident `id` (same event_id), in entry order, each with its risk score. */
export function eventReport(incidents: IncidentRecord[], id: string): EventReport | null {
  const current = incidents.find((item) => item.id === id);
  if (!current) return null;
  const eventId = String(current.event_id || '').trim();
  const rows = eventId ? incidents.filter((item) => item.event_id === eventId).sort((a, b) => Number(a.entry_no || 0) - Number(b.entry_no || 0)) : [current];
  const entries = rows.map(assessIncident);
  const highest = entries.filter((entry) => entry.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0] || null;
  return { eventId: eventId || current.id, header: rows[0], entries, highest };
}
