// Checklist enums, labels, colors and sorting (client-safe).
// Array order matches the Prisma enum order in prisma/schema.prisma.

export const SEVERITIES = ["CRITICAL", "MAJOR", "AVERAGE", "MINOR", "ENHANCEMENT"] as const;
export const CATEGORIES = [
  "POSITIVE",
  "NEGATIVE",
  "BOUNDARY",
  "EDGE",
  "UI",
  "USABILITY",
  "COMPATIBILITY",
  "PERFORMANCE",
  "SECURITY",
  "OTHER",
] as const;
export const STATUSES = ["NOT_RUN", "PASS", "FAIL", "BLOCKED", "SKIPPED"] as const;
export const CHECKLIST_TYPES = ["FUNCTIONAL", "GUI"] as const;

export type SeverityValue = (typeof SEVERITIES)[number];
export type CategoryValue = (typeof CATEGORIES)[number];
export type StatusValue = (typeof STATUSES)[number];
export type ChecklistTypeValue = (typeof CHECKLIST_TYPES)[number];

export const SEVERITY_LABELS: Record<SeverityValue, string> = {
  CRITICAL: "Critical",
  MAJOR: "Major",
  AVERAGE: "Average",
  MINOR: "Minor",
  ENHANCEMENT: "Enhancement",
};

export const CATEGORY_LABELS: Record<CategoryValue, string> = {
  POSITIVE: "Positive",
  NEGATIVE: "Negative",
  BOUNDARY: "Boundary",
  EDGE: "Edge",
  UI: "UI",
  USABILITY: "Usability",
  COMPATIBILITY: "Compatibility",
  PERFORMANCE: "Performance",
  SECURITY: "Security",
  OTHER: "Other",
};

export const STATUS_LABELS: Record<StatusValue, string> = {
  NOT_RUN: "Not run",
  PASS: "Pass",
  FAIL: "Fail",
  BLOCKED: "Blocked",
  SKIPPED: "Skipped",
};

export const TYPE_LABELS: Record<ChecklistTypeValue, string> = {
  FUNCTIONAL: "Functional",
  GUI: "GUI",
};

export const TYPE_SLUGS: Record<ChecklistTypeValue, "functional" | "gui"> = {
  FUNCTIONAL: "functional",
  GUI: "gui",
};

export const SEVERITY_BADGE: Record<SeverityValue, string> = {
  CRITICAL: "bg-red-100 text-red-800",
  MAJOR: "bg-orange-100 text-orange-800",
  AVERAGE: "bg-amber-100 text-amber-800",
  MINOR: "bg-sky-100 text-sky-800",
  ENHANCEMENT: "bg-emerald-100 text-emerald-800",
};

export const STATUS_STYLE: Record<StatusValue, string> = {
  NOT_RUN: "border-slate-300 bg-white text-slate-700",
  PASS: "border-emerald-300 bg-emerald-50 text-emerald-800",
  FAIL: "border-red-300 bg-red-50 text-red-800",
  BLOCKED: "border-amber-300 bg-amber-50 text-amber-800",
  SKIPPED: "border-slate-300 bg-slate-100 text-slate-600",
};

/** Item shape used by the checklist UI (dates as ISO strings). */
export type ChecklistItemView = {
  id: string;
  text: string;
  expectedResult: string | null;
  severity: SeverityValue;
  category: CategoryValue;
  status: StatusValue;
  comment: string | null;
  actualResult: string | null;
  position: number;
  createdAt: string;
  /** The item's bug report (Phase 6), if any. */
  bugReport: { id: string; number: number; status: "DRAFT" | "READY" | "REPORTED" } | null;
};

export type SortKey = "severity" | "status" | "category" | "newest";

export const SORT_LABELS: Record<SortKey, string> = {
  severity: "Severity (Critical → Enhancement)",
  status: "Status",
  category: "Category",
  newest: "Newest first",
};

const rank = <T extends string>(list: readonly T[]) => (v: T) => list.indexOf(v);
const sevRank = rank(SEVERITIES);
const statusRank = rank(STATUSES);
const catRank = rank(CATEGORIES);

export function sortItems(items: ChecklistItemView[], key: SortKey): ChecklistItemView[] {
  const byPosition = (a: ChecklistItemView, b: ChecklistItemView) => a.position - b.position;
  const bySeverity = (a: ChecklistItemView, b: ChecklistItemView) =>
    sevRank(a.severity) - sevRank(b.severity) || byPosition(a, b);
  const cmp: Record<SortKey, (a: ChecklistItemView, b: ChecklistItemView) => number> = {
    severity: bySeverity,
    status: (a, b) => statusRank(a.status) - statusRank(b.status) || bySeverity(a, b),
    category: (a, b) => catRank(a.category) - catRank(b.category) || bySeverity(a, b),
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt) || byPosition(a, b),
  };
  return [...items].sort(cmp[key]);
}
