import type { BadgeTone } from "@/components/ui";

// Checklist enums, labels, colors and sorting (client-safe).
// Array order matches the Prisma enum order in prisma/schema.prisma.

export const SEVERITIES = ["CRITICAL", "MAJOR", "AVERAGE", "MINOR", "ENHANCEMENT"] as const;
/** Test design technique — Functional items only (GUI items have no category). */
export const CATEGORIES = ["POSITIVE", "NEGATIVE", "BOUNDARY", "EDGE"] as const;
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
};

/** Shown for Functional items without a category (e.g. after migration). */
export const NO_CATEGORY_LABEL = "No category";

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

/** Badge tone per severity (see Badge in src/components/ui.tsx). */
export const SEVERITY_TONE: Record<SeverityValue, BadgeTone> = {
  CRITICAL: "red",
  MAJOR: "orange",
  AVERAGE: "amber",
  MINOR: "sky",
  ENHANCEMENT: "emerald",
};

/** Kept for selects that are tinted by severity. */
export const SEVERITY_BADGE: Record<SeverityValue, string> = {
  CRITICAL: "bg-red-50 text-red-700 border-red-200",
  MAJOR: "bg-orange-50 text-orange-700 border-orange-200",
  AVERAGE: "bg-amber-50 text-amber-800 border-amber-200",
  MINOR: "bg-sky-50 text-sky-700 border-sky-200",
  ENHANCEMENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

/** Status select colors. */
export const STATUS_STYLE: Record<StatusValue, string> = {
  NOT_RUN: "border-slate-300 bg-white text-slate-700",
  PASS: "border-emerald-300 bg-emerald-50 text-emerald-800",
  FAIL: "border-red-300 bg-red-50 text-red-800",
  BLOCKED: "border-amber-300 bg-amber-50 text-amber-800",
  SKIPPED: "border-slate-300 bg-slate-100 text-slate-600",
};

/** Left border of a checklist item card, by status. */
export const STATUS_BORDER: Record<StatusValue, string> = {
  NOT_RUN: "border-l-slate-200",
  PASS: "border-l-emerald-500",
  FAIL: "border-l-red-500",
  BLOCKED: "border-l-amber-500",
  SKIPPED: "border-l-slate-400",
};

/** Item shape used by the checklist UI (dates as ISO strings). */
export type ChecklistItemView = {
  id: string;
  text: string;
  expectedResult: string | null;
  severity: SeverityValue;
  /** Functional only; null for GUI items and uncategorized Functional items. */
  category: CategoryValue | null;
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
const catRank = (c: CategoryValue | null) => (c === null ? CATEGORIES.length : CATEGORIES.indexOf(c));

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
