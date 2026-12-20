import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import JSZip from 'jszip';
import EventReportSheet from '../components/report/EventReportSheet';
import type { IncidentRecord } from './dataApi';
import { eventReport, eventRepresentatives, reportFileName } from './eventReport';
import { incidentUrl, qrDataUrl, reportToPdf } from './reportPdf';

/**
 * One PDF per event for the given (already filtered) rows, packed in a zip.
 * Each event's rows are taken from `all`, so an event is complete even if a filter hid some of its entries.
 */
export async function eventReportsZip(rows: IncidentRecord[], all: IncidentRecord[], onProgress: (done: number, total: number) => void): Promise<{ zip: Blob; count: number }> {
  const ids = eventRepresentatives(rows);
  const zip = new JSZip();
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff;';
  document.body.appendChild(host);
  const root = createRoot(host);
  const printedAt = new Date().toISOString();
  const used = new Set<string>();
  try {
    for (const [index, id] of ids.entries()) {
      const report = eventReport(all, id);
      if (!report) continue;
      const qr = await qrDataUrl(incidentUrl(report.header.id));
      flushSync(() => root.render(<EventReportSheet report={report} qrDataUrl={qr} printedAt={printedAt} />));
      const content = host.querySelector<HTMLElement>('.report-content')!;
      let name = reportFileName(report);
      for (let n = 2; used.has(name); n += 1) name = reportFileName(report).replace(/\.pdf$/, `_${n}.pdf`);
      used.add(name);
      zip.file(name, await reportToPdf(content));
      onProgress(index + 1, ids.length);
    }
  } finally {
    root.unmount();
    host.remove();
  }
  return { zip: await zip.generateAsync({ type: 'blob' }), count: used.size };
}
