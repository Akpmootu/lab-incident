import { impactGuide, type RiskType } from "../../lib/riskEntries";

interface Props {
  id: string;
  level: string;
  riskType: RiskType;
  /** Position inside the impact grid, in px: horizontal start and distance from the grid's bottom edge. */
  left: number;
  bottom: number;
  width: number;
}

/** Floating explanation of one impact level: what it means, its group and how it must be reported. */
export default function ImpactTooltip({ id, level, riskType, left, bottom, width }: Props) {
  const guide = impactGuide(level, riskType);
  if (!guide) return null;
  return (
    <div id={id} role="tooltip" data-testid="impact-tooltip" style={{ left, bottom, width }} className="impact-tooltip pointer-events-none absolute z-30 rounded-xl border border-slate-200 bg-white p-3 text-left text-slate-700 shadow-[0_12px_32px_rgba(15,35,50,.16)]">
      <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-slate-900 px-1.5 text-xs text-white">{level}</span>
        <span>{guide.group.emoji} {guide.group.name}</span>
      </p>
      <ul className="mt-2 space-y-1 text-xs leading-relaxed">
        <li className="flex gap-1.5"><span aria-hidden>📌</span><span><b className="font-semibold text-slate-900">ผลกระทบ:</b> {guide.meaning}</span></li>
        <li className="flex gap-1.5"><span aria-hidden>📋</span><b className="font-semibold text-slate-900">การรายงานและทบทวน:</b></li>
      </ul>
      <ul className="mt-1 space-y-0.5 pl-6 text-xs leading-relaxed text-slate-600">
        {guide.group.report.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </div>
  );
}
