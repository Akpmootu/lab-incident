import QRCode from 'qrcode';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { pageBreaks } from './eventReport';

/** A4 page (ISO 216, 210 × 297 mm) and the margins around the 180 mm wide report content. */
export const PAGE = { width: 210, height: 297, top: 12, bottom: 16, side: 15 } as const;

/** The web page a printed report's QR code opens: the incident's detail page. */
export function incidentUrl(id: string): string {
  return `${window.location.origin}/incident/${encodeURIComponent(id)}`;
}

export function qrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, { margin: 0, width: 300, errorCorrectionLevel: 'M' });
}

/** Waits until the report's fonts and images are ready so nothing is captured half-loaded. */
export async function whenRendered(root: HTMLElement): Promise<void> {
  await document.fonts.ready;
  await Promise.all([...root.querySelectorAll('img')].map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => undefined))));
}

/** Renders `.report-content` into an A4 PDF, ending pages only between data-block elements. */
export async function reportToPdf(content: HTMLElement): Promise<Blob> {
  await whenRendered(content);
  const scale = 2.5;
  const canvas = await html2canvas(content, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false });
  const box = content.getBoundingClientRect();
  const pxPerMm = box.width / (PAGE.width - PAGE.side * 2);
  const boundaries = [...content.querySelectorAll<HTMLElement>('[data-block]')].map((el) => el.getBoundingClientRect().bottom - box.top);
  const pageHeightPx = (PAGE.height - PAGE.top - PAGE.bottom) * pxPerMm;
  const cuts = [...pageBreaks(boundaries, box.height, pageHeightPx), box.height];

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  let start = 0;
  cuts.forEach((end, index) => {
    if (index > 0) pdf.addPage();
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = Math.max(1, Math.round((end - start) * scale));
    slice.getContext('2d')!.drawImage(canvas, 0, Math.round(start * scale), canvas.width, slice.height, 0, 0, canvas.width, slice.height);
    pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', PAGE.side, PAGE.top, PAGE.width - PAGE.side * 2, (end - start) / pxPerMm);
    if (cuts.length > 1) {
      pdf.setFontSize(9);
      pdf.setTextColor(90);
      pdf.text(`${index + 1} / ${cuts.length}`, PAGE.width - PAGE.side, PAGE.height - 8, { align: 'right' });
    }
    start = end;
  });
  return pdf.output('blob');
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
