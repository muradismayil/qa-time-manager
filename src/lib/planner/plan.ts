// Pure planning functions (no I/O). Called from server code; safe to unit test.

import { SEVERITIES, type SeverityValue } from "@/lib/checklist/constants";
import { PLAN_STEP_MINUTES, PROGRESS_WARN, SEVERITY_WEIGHTS } from "./config";

export type SeverityCounts = Record<SeverityValue, number>;

export const emptyCounts = (): SeverityCounts =>
  Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as SeverityCounts;

export function weightOf(counts: SeverityCounts): number {
  return SEVERITIES.reduce((sum, s) => sum + counts[s] * SEVERITY_WEIGHTS[s], 0);
}

const countOf = (counts: SeverityCounts) => SEVERITIES.reduce((sum, s) => sum + counts[s], 0);

/** Bug reporting reserve in whole minutes. */
export function bugReserveMinutes(budgetMinutes: number, reservePercent: number): number {
  return Math.round((budgetMinutes * reservePercent) / 100);
}

/**
 * Splits `minutes` by `weights` in PLAN_STEP_MINUTES units using the largest
 * remainder method. Leftover minutes (minutes % step) go to the heaviest
 * module so the total is exact. All-zero weights → nothing allocated.
 */
export function splitByWeight(minutes: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const result = weights.map(() => 0);
  if (minutes <= 0 || total <= 0) return result;

  const units = Math.floor(minutes / PLAN_STEP_MINUTES);
  const leftover = minutes - units * PLAN_STEP_MINUTES;
  const quotas = weights.map((w) => (units * w) / total);
  const base = quotas.map(Math.floor);
  let remainingUnits = units - base.reduce((a, b) => a + b, 0);

  // Largest fractional part first; ties → higher weight, then earlier index.
  const order = weights
    .map((w, i) => ({ i, w, frac: quotas[i] - base[i] }))
    .filter((x) => x.w > 0)
    .sort((a, b) => b.frac - a.frac || b.w - a.w || a.i - b.i);
  for (const { i } of order) {
    if (remainingUnits <= 0) break;
    base[i]++;
    remainingUnits--;
  }

  base.forEach((u, i) => (result[i] = u * PLAN_STEP_MINUTES));
  if (leftover > 0) {
    let heaviest = 0;
    weights.forEach((w, i) => {
      if (w > weights[heaviest]) heaviest = i;
    });
    result[heaviest] += leftover;
  }
  return result;
}

export type PlanModuleInput = {
  id: string;
  name: string;
  /** Severity counts of ALL items (Functional + GUI). */
  allCounts: SeverityCounts;
  /** Severity counts of NOT RUN items only (used when re-planning). */
  notRunCounts: SeverityCounts;
  spentMinutes: number;
  finished: boolean;
  plannedMinutes: number | null;
};

export type PlanRow = {
  id: string;
  name: string;
  items: number;
  /** Weight used for the split (all items, or Not run items when re-planning). */
  weight: number;
  sharePct: number;
  spentMinutes: number;
  finished: boolean;
  oldPlanned: number | null;
  newPlanned: number;
  warning?: string;
};

export type PlanResult = {
  mode: "initial" | "replan";
  testingMinutes: number;
  /** Time being split (testing time, or remaining time when re-planning). */
  splitMinutes: number;
  spentMinutes: number;
  rows: PlanRow[];
  totalPlanned: number;
  canApply: boolean;
  /** Re-plan only: testing time already used up. */
  usedUp?: { overBy: number };
  message?: string;
};

export const NO_ITEMS_WARNING = "No checklist items — add items before planning";

/**
 * Initial plan: split testing time by the weight of all items.
 * Re-plan (any time spent or any module finished): finished modules keep
 * their spent time; the remaining time is split across unfinished modules
 * by the weight of their Not run items, added to their spent time.
 */
export function calculatePlan(testingMinutes: number, modules: PlanModuleInput[]): PlanResult {
  const replan = modules.some((m) => m.spentMinutes > 0 || m.finished);
  const spentTotal = modules.reduce((s, m) => s + m.spentMinutes, 0);

  if (!replan) {
    const weights = modules.map((m) => weightOf(m.allCounts));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const alloc = splitByWeight(testingMinutes, weights);
    const rows: PlanRow[] = modules.map((m, i) => ({
      id: m.id,
      name: m.name,
      items: countOf(m.allCounts),
      weight: weights[i],
      sharePct: totalWeight ? (weights[i] / totalWeight) * 100 : 0,
      spentMinutes: 0,
      finished: false,
      oldPlanned: m.plannedMinutes,
      newPlanned: alloc[i],
      warning: weights[i] === 0 ? NO_ITEMS_WARNING : undefined,
    }));
    return {
      mode: "initial",
      testingMinutes,
      splitMinutes: testingMinutes,
      spentMinutes: 0,
      rows,
      totalPlanned: alloc.reduce((a, b) => a + b, 0),
      canApply: totalWeight > 0,
      message:
        modules.length === 0
          ? "Add modules before planning"
          : totalWeight === 0
            ? "No module has checklist items — add items before planning"
            : undefined,
    };
  }

  const remaining = testingMinutes - spentTotal;
  if (remaining <= 0) {
    const rows: PlanRow[] = modules.map((m) => ({
      id: m.id,
      name: m.name,
      items: countOf(m.allCounts),
      weight: 0,
      sharePct: 0,
      spentMinutes: m.spentMinutes,
      finished: m.finished,
      oldPlanned: m.plannedMinutes,
      newPlanned: m.plannedMinutes ?? 0,
    }));
    return {
      mode: "replan",
      testingMinutes,
      splitMinutes: 0,
      spentMinutes: spentTotal,
      rows,
      totalPlanned: rows.reduce((s, r) => s + r.newPlanned, 0),
      canApply: false,
      usedUp: { overBy: -remaining },
    };
  }

  const weights = modules.map((m) => (m.finished ? 0 : weightOf(m.notRunCounts)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const alloc = splitByWeight(remaining, weights);
  const rows: PlanRow[] = modules.map((m, i) => {
    const items = countOf(m.allCounts);
    let warning: string | undefined;
    if (!m.finished && items === 0) warning = NO_ITEMS_WARNING;
    else if (!m.finished && weights[i] === 0) warning = "No Not run items";
    return {
      id: m.id,
      name: m.name,
      items,
      weight: weights[i],
      sharePct: totalWeight ? (weights[i] / totalWeight) * 100 : 0,
      spentMinutes: m.spentMinutes,
      finished: m.finished,
      oldPlanned: m.plannedMinutes,
      newPlanned: m.spentMinutes + alloc[i],
      warning,
    };
  });
  return {
    mode: "replan",
    testingMinutes,
    splitMinutes: remaining,
    spentMinutes: spentTotal,
    rows,
    totalPlanned: rows.reduce((s, r) => s + r.newPlanned, 0),
    canApply: true,
    message:
      totalWeight === 0
        ? "No unfinished module has Not run items — remaining time is not assigned"
        : undefined,
  };
}

export type OrderEntry = { id: string; name: string; finished: boolean; reason: string };

/** Critical count desc → Major desc → weight desc. No-item and finished modules last. */
export function suggestedOrder(
  modules: { id: string; name: string; allCounts: SeverityCounts; finished: boolean }[],
): OrderEntry[] {
  const rank = (m: (typeof modules)[number]) => {
    const empty = countOf(m.allCounts) === 0;
    return m.finished ? 2 : empty ? 1 : 0;
  };
  return modules
    .map((m, index) => ({ m, index }))
    .sort(
      (a, b) =>
        rank(a.m) - rank(b.m) ||
        b.m.allCounts.CRITICAL - a.m.allCounts.CRITICAL ||
        b.m.allCounts.MAJOR - a.m.allCounts.MAJOR ||
        weightOf(b.m.allCounts) - weightOf(a.m.allCounts) ||
        a.index - b.index,
    )
    .map(({ m }) => {
      const parts: string[] = [];
      if (m.allCounts.CRITICAL) parts.push(`${m.allCounts.CRITICAL} Critical`);
      if (m.allCounts.MAJOR) parts.push(`${m.allCounts.MAJOR} Major`);
      const reason =
        countOf(m.allCounts) === 0
          ? "no items"
          : parts.length
            ? parts.join(", ")
            : `weight ${weightOf(m.allCounts)}`;
      return { id: m.id, name: m.name, finished: m.finished, reason };
    });
}

export type ProgressColor = "not-planned" | "green" | "yellow" | "red";

/** Planned vs actual (minutes) → color + label. */
export function progress(
  plannedMinutes: number | null,
  actualMinutes: number,
): { color: ProgressColor; label: string } {
  if (plannedMinutes === null) return { color: "not-planned", label: "Not planned" };
  const diff = plannedMinutes - actualMinutes;
  if (diff < 0) return { color: "red", label: `+${formatMinutes(-diff)} over plan` };
  const ratio = plannedMinutes === 0 ? 1 : actualMinutes / plannedMinutes;
  return {
    color: ratio < PROGRESS_WARN ? "green" : "yellow",
    label: `${formatMinutes(diff)} left`,
  };
}

/** 95 → "1h 35m", 40 → "40m", 0 → "0m". */
export function formatMinutes(total: number): string {
  const m = Math.max(0, Math.round(total));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}h ${r}m`;
  if (h) return `${h}h`;
  return `${r}m`;
}
