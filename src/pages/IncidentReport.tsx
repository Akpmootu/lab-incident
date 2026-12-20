import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { fetchIncidents } from '../lib/dataApi';
import { eventReport, reportFileName, type EventReport } from '../lib/eventReport';
import { downloadBlob, incidentUrl, qrDataUrl, reportToPdf, whenRendered } from '../lib/reportPdf';
import EventReportSheet from '../components/report/EventReportSheet';

export default function IncidentReport() {
  const { id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const [report, setReport] = useState<EventReport | null>(null);
  const [qr, setQr] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [exporting, setExporting] = useState(false);
  const [printedAt] = useState(() => new Date().toISOString());
  const paperRef = useRef<HTMLDivElement>(null);
  const autoPrinted = useRef(false);

  // On narrow screens the A4 sheet (210 mm ≈ 794 px) is scaled down whole instead of reflowing; print is always 1:1.
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 16) / 794));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    fetchIncidents()
      .then(async (items) => {
        const r = eventReport(items, id);
        if (r) setQr(await qrDataUrl(incidentUrl(r.header.id)));
        setReport(r);
        setState(r ? 'ready' : 'missing');
      })
      .catch(() => setState('error'));
  }, [id]);

  useEffect(() => {
    if (!report) return;
    const previous = document.title;
    document.title = reportFileName(report).replace(/\.pdf$/, '');
    return () => { document.title = previous; };
  }, [report]);

  // Opened from the table's print button (?print=1): print as soon as the sheet is fully drawn.
  useEffect(() => {
    if (state !== 'ready' || !qr || autoPrinted.current || searchParams.get('print') !== '1' || !paperRef.current) return;
    autoPrinted.current = true;
    whenRendered(paperRef.current).then(() => window.print());
  }, [state, qr, searchParams]);

  const exportPdf = async () => {
    const content = paperRef.current?.querySelector<HTMLElement>('.report-content');
    if (!content || !report) return;
    setExporting(true);
    const previousZoom = zoom;
    try {
      setZoom(1);
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      downloadBlob(await reportToPdf(content), reportFileName(report));
    } finally {
      setZoom(previousZoom);
      setExporting(false);
    }
  };

  if (state === 'loading') return <div className="min-h-screen bg-slate-200 p-8"><div className="skeleton mx-auto h-[297mm] w-full max-w-[210mm]" /></div>;
  if (!report) return <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6"><div className="rounded-2xl border border-rose-200 bg-white p-8 text-center"><p className="font-bold text-rose-800">{state === 'error' ? 'โหลดข้อมูลไม่สำเร็จ' : 'ไม่พบเหตุการณ์นี้'}</p><Link to="/data" className="primary-button mt-4 inline-flex">กลับไปรายการความเสี่ยง</Link></div></div>;

  return (
    <div className="report-page min-h-screen bg-slate-200 pb-10 text-slate-900">
      <div className="report-toolbar sticky top-0 z-10 border-b border-slate-300 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to={`/incident/${id}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"><i className="fa-solid fa-arrow-left mr-2" />กลับ</Link>
          <div className="flex gap-2">
            <button type="button" data-testid="export-pdf" onClick={exportPdf} disabled={exporting} className="rounded-xl border border-maroon-200 bg-white px-4 py-2.5 text-sm font-bold text-maroon-700 transition hover:bg-maroon-50 disabled:opacity-60"><i className={exporting ? 'fa-solid fa-spinner fa-spin mr-2' : 'fa-solid fa-file-pdf mr-2'} />{exporting ? 'กำลังสร้าง PDF…' : 'Export PDF'}</button>
            <button type="button" data-testid="print-now" onClick={() => window.print()} className="primary-button"><i className="fa-solid fa-print" />พิมพ์</button>
          </div>
        </div>
      </div>

      <div ref={paperRef} data-testid="report-sheet" style={{ zoom }} className="report-paper mx-auto mt-6 min-h-[297mm] w-[210mm] bg-white px-[15mm] pb-[16mm] pt-[12mm] shadow-xl">
        <EventReportSheet report={report} qrDataUrl={qr} printedAt={printedAt} />
      </div>
    </div>
  );
}
