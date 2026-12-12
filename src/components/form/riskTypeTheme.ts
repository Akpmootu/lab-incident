// One colour per kind of risk item, used on the tabs, the option list, the chosen item and the review.
export type RiskTab = "Clinic" | "Non-clinic" | "custom";

export const RISK_TAB_THEME: Record<RiskTab, { tab: string; tabActive: string; panel: string; selected: string; dot: string; badge: string; chosen: string; chosenText: string; chosenIcon: string }> = {
  Clinic: {
    tab: "bg-sky-50 text-sky-700 ring-1 ring-sky-200 hover:bg-sky-100",
    tabActive: "bg-sky-600 text-white shadow-md shadow-sky-600/25 ring-1 ring-sky-600",
    panel: "border-sky-200 bg-sky-50/50",
    selected: "border-sky-500 bg-sky-50 text-sky-950",
    dot: "border-sky-600 bg-sky-600",
    badge: "bg-sky-100 text-sky-800",
    chosen: "border-sky-200 bg-sky-50",
    chosenText: "text-sky-900",
    chosenIcon: "text-sky-600",
  },
  "Non-clinic": {
    tab: "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100",
    tabActive: "bg-amber-500 text-white shadow-md shadow-amber-500/25 ring-1 ring-amber-500",
    panel: "border-amber-200 bg-amber-50/50",
    selected: "border-amber-500 bg-amber-50 text-amber-950",
    dot: "border-amber-600 bg-amber-600",
    badge: "bg-amber-100 text-amber-800",
    chosen: "border-amber-200 bg-amber-50",
    chosenText: "text-amber-900",
    chosenIcon: "text-amber-600",
  },
  custom: {
    tab: "bg-violet-50 text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100",
    tabActive: "bg-violet-600 text-white shadow-md shadow-violet-600/25 ring-1 ring-violet-600",
    panel: "border-violet-200 bg-violet-50/50",
    selected: "border-violet-500 bg-violet-50 text-violet-950",
    dot: "border-violet-600 bg-violet-600",
    badge: "bg-violet-100 text-violet-800",
    chosen: "border-violet-200 bg-violet-50",
    chosenText: "text-violet-900",
    chosenIcon: "text-violet-600",
  },
};

/** Badge classes for a saved entry's type (Clinic / Non-clinic). */
export const riskTypeBadge = (riskType: string) => (riskType === "Non-clinic" ? RISK_TAB_THEME["Non-clinic"].badge : riskType === "Clinic" ? RISK_TAB_THEME.Clinic.badge : "bg-slate-100 text-slate-600");
