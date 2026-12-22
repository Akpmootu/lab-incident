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

/** One incident id per event (its first entry), in the order the events first appear; rows without event_id stand alone. */
export function eventRepresentatives(incidents: IncidentRecord[]): string[] {
  const first = new Map<string, IncidentRecord>();
  for (const item of incidents) {
    const key = String(item.event_id || '').trim() || `row:${item.id}`;
    const seen = first.get(key);
    if (!seen || Number(item.entry_no || 0) < Number(seen.entry_no || 0)) first.set(key, item);
  }
  return [...first.values()].map((item) => item.id);
}

const eventKey = (item: IncidentRecord) => String(item.event_id || '').trim() || `row:${item.id}`;
const itemLabel = (item: IncidentRecord) => [...(item.risk_items || []), ...(item.other_risk_item ? [item.other_risk_item] : [])].filter(Boolean).join(', ') || 'ไม่ระบุ';

export interface EventSize {
  /** This row's place in its event (1-based, by entry_no). */
  no: number;
  /** How many risk entries the event has. */
  total: number;
  /** The event's risk items, in entry order. */
  items: string[];
}

/** For each row id: how many risk entries its event has and which number this row is. Rows without event_id are events of one. */
export function eventSizes(incidents: IncidentRecord[]): Map<string, EventSize> {
  const groups = new Map<string, IncidentRecord[]>();
  for (const item of incidents) groups.set(eventKey(item), [...(groups.get(eventKey(item)) || []), item]);
  const sizes = new Map<string, EventSize>();
  for (const rows of groups.values()) {
    const ordered = [...rows].sort((a, b) => Number(a.entry_no || 0) - Number(b.entry_no || 0));
    const items = ordered.map(itemLabel);
    ordered.forEach((item, index) => sizes.set(item.id, { no: index + 1, total: ordered.length, items }));
  }
  return sizes;
}

/**
 * A colour slot (0 … paletteSize-1) for each row of an event with more than one entry, given in the order the
 * rows are shown: events take the next slot as they first appear, so neighbouring events always differ.
 */
export function eventColors(shown: IncidentRecord[], sizes: Map<string, EventSize>, paletteSize: number): Map<string, number> {
  const slots = new Map<string, number>();
  const colors = new Map<string, number>();
  for (const item of shown) {
    if ((sizes.get(item.id)?.total || 1) < 2) continue;
    const key = eventKey(item);
    if (!slots.has(key)) slots.set(key, slots.size % paletteSize);
    colors.set(item.id, slots.get(key)!);
  }
  return colors;
}

/** Tie-break for table sorting: rows of one event side by side, in entry order. */
export function compareEventOrder(a: IncidentRecord, b: IncidentRecord): number {
  return eventKey(a).localeCompare(eventKey(b)) || Number(a.entry_no || 0) - Number(b.entry_no || 0);
}

/**
 * Where to cut a tall report into pages: the lowest block boundary that still fits on each page.
 * `boundaries` are the bottoms of blocks that must not be split (px from the top), `total` the full height.
 * A block taller than a page is cut at the page edge.
 */
export function pageBreaks(boundaries: number[], total: number, pageHeight: number): number[] {
  const cuts: number[] = [];
  let top = 0;
  while (total - top > pageHeight) {
    const limit = top + pageHeight;
    const fit = boundaries.filter((b) => b > top && b <= limit && b < total);
    const cut = fit.length ? Math.max(...fit) : limit;
    cuts.push(cut);
    top = cut;
  }
  return cuts;
}

export function reportFileName(report: Pick<EventReport, 'eventId'> & { header: Pick<IncidentRecord, 'incident_date'> }): string {
  const safe = String(report.eventId).replace(/[^\p{L}\p{N}_-]+/gu, '-');
  const date = String(report.header.incident_date || '').slice(0, 10);
  return `รายงานอุบัติการณ์_${date ? `${date}_` : ''}${safe}.pdf`;
}
