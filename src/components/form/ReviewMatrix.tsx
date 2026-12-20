import { RISK_DEGREES, riskDegree } from "../../lib/riskMatrix";
import { entryScore, matrixPlacements, type RiskEntry } from "../../lib/riskEntries";
import { cn } from "../../lib/utils";

/** Risk matrix of the event about to be saved: every entry's number sits on its Likelihood × Consequence cell. */
export default function ReviewMatrix({ entries }: { entries: RiskEntry[] }) {
  const cells = matrixPlacements(entries);
  return (
    <section data-testid="review-matrix" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><i className="fa-solid fa-table-cells text-maroon-600" />ตำแหน่งใน Risk Matrix ของรายการที่จะบันทึก</p>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex shrink-0 items-stretch gap-2 self-center" role="img" aria-label={entries.map((entry, index) => { const s = entryScore(entry); return s ? `รายการที่ ${index + 1}: Likelihood ${s.likelihood} × Consequence ${s.consequence} = ${s.score}` : ""; }).filter(Boolean).join(", ")}>
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 [writing-mode:vertical-rl] rotate-180 text-center">Likelihood (โอกาสเกิดซ้ำ)</span>
          <div>
            <div className="grid grid-cols-[auto_repeat(5,minmax(0,1fr))] gap-1">
              {[5, 4, 3, 2, 1].map((l) => [
                <span key={`l${l}`} className="flex items-center justify-end pr-1 text-xs font-bold text-slate-500">{l}</span>,
                ...[1, 2, 3, 4, 5].map((c) => {
                  const numbers = cells.get(`${l}-${c}`) || [];
                  const band = RISK_DEGREES[riskDegree(l * c)];
                  const filled = numbers.length > 0;
                  return (
                    <div key={`${l}-${c}`} data-testid={filled ? "review-matrix-cell" : undefined} data-cell={`${l}-${c}`} className={cn("relative flex h-12 w-12 flex-wrap content-center items-center justify-center gap-0.5 rounded-lg p-0.5 transition sm:h-14 sm:w-14", filled && "z-10 shadow-md ring-2 ring-slate-900")} style={{ background: band.bg, opacity: filled ? 1 : 0.28 }}>
                      {filled ? numbers.map((n) => <span key={n} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-black text-slate-900 shadow-sm">{n}</span>) : <span className="text-[10px] font-bold" style={{ color: band.text }}>{l * c}</span>}
                    </div>
                  );
                }),
              ])}
              <span />
              {[1, 2, 3, 4, 5].map((c) => <span key={`c${c}`} className="pt-1 text-center text-xs font-bold text-slate-500">{c}</span>)}
            </div>
            <p className="mt-1 pl-5 text-center text-[10px] font-bold uppercase tracking-wide text-slate-400">Consequence (ผลกระทบ)</p>
          </div>
        </div>
        <ol className="min-w-0 flex-1 space-y-2">
          {entries.map((entry, index) => {
            const score = entryScore(entry);
            const degree = score ? RISK_DEGREES[score.degree] : null;
            return (
              <li key={entry.key} data-testid="review-matrix-legend" className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-black text-white">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-slate-800">{entry.item}</p>
                  {score && degree && <p className="mt-1 text-xs text-slate-500">ผลกระทบ {entry.impact_level} (C{score.consequence}) × โอกาสเกิดซ้ำ {score.likelihood} = <b className="text-slate-800">{score.score}</b></p>}
                </div>
                {score && degree && <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: degree.bg, color: degree.text }}>{degree.th}</span>}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
