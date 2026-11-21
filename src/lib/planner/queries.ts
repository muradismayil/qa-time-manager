import "server-only";
import { prisma } from "@/lib/prisma";
import { getModulesWithStats, type ModuleWithStats } from "@/lib/checklist/queries";
import { bugReserveMinutes, calculatePlan, suggestedOrder, type PlanResult, type OrderEntry } from "./plan";

const DAY_MS = 24 * 60 * 60 * 1000;

export type TimeOverview = {
  budgetMinutes: number;
  testingMinutes: number;
  bugReserveMinutes: number;
  bugSpentMinutes: number;
  testingSpentMinutes: number;
  /** testing time − testing spent (negative = over). */
  testingRemainingMinutes: number;
  plannedTotalMinutes: number;
  /** Whole days from today (UTC) to the deadline; negative if passed. */
  daysUntilDeadline: number;
  deadline: string;
};

export type ProjectTime = {
  serverNow: string;
  overview: TimeOverview;
  modules: ModuleWithStats[];
  order: OrderEntry[];
};

export function daysUntil(deadline: Date, now: Date): number {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const due = Date.UTC(deadline.getUTCFullYear(), deadline.getUTCMonth(), deadline.getUTCDate());
  return Math.round((due - today) / DAY_MS);
}

/** Everything the project page needs about time, computed at one serverNow. */
export async function getProjectTime(projectId: string): Promise<ProjectTime | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { timeBudgetMinutes: true, bugReservePercent: true, deadline: true },
  });
  if (!project) return null;
  // Taken after the first DB read (Cache Components: no clock before I/O).
  const serverNow = new Date();
  const modules = await getModulesWithStats(projectId, serverNow);

  const reserve = bugReserveMinutes(project.timeBudgetMinutes, project.bugReservePercent);
  const testing = project.timeBudgetMinutes - reserve;
  const spent = modules.reduce((s, m) => s + m.time.spentMinutes, 0);

  return {
    serverNow: serverNow.toISOString(),
    overview: {
      budgetMinutes: project.timeBudgetMinutes,
      testingMinutes: testing,
      bugReserveMinutes: reserve,
      bugSpentMinutes: 0, // BUG_REPORTING tracking arrives in Phase 6
      testingSpentMinutes: spent,
      testingRemainingMinutes: testing - spent,
      plannedTotalMinutes: modules.reduce((s, m) => s + (m.time.plannedMinutes ?? 0), 0),
      daysUntilDeadline: daysUntil(project.deadline, serverNow),
      deadline: project.deadline.toISOString().slice(0, 10),
    },
    modules,
    order: suggestedOrder(
      modules.map((m) => ({ id: m.id, name: m.name, allCounts: m.allCounts, finished: !!m.time.finishedAt })),
    ),
  };
}

/** Server-side plan for a project (preview and apply use the same code). */
export async function computeProjectPlan(projectId: string): Promise<PlanResult | null> {
  const data = await getProjectTime(projectId);
  if (!data) return null;
  return calculatePlan(
    data.overview.testingMinutes,
    data.modules.map((m) => ({
      id: m.id,
      name: m.name,
      allCounts: m.allCounts,
      notRunCounts: m.notRunCounts,
      spentMinutes: m.time.spentMinutes,
      finished: !!m.time.finishedAt,
      plannedMinutes: m.time.plannedMinutes,
    })),
  );
}

export type RunningTimer = {
  moduleId: string;
  moduleName: string;
  projectId: string;
  projectLabel: string;
  startedAt: string;
  serverNow: string;
};

/** The single open timer in the app, if any. */
export async function getRunningTimer(): Promise<RunningTimer | null> {
  const entry = await prisma.timeEntry.findFirst({
    where: { endedAt: null, kind: "TESTING" },
    orderBy: { startedAt: "desc" },
    select: {
      startedAt: true,
      module: {
        select: { id: true, name: true, project: { select: { id: true, name: true, version: true } } },
      },
    },
  });
  if (!entry) return null;
  return {
    moduleId: entry.module.id,
    moduleName: entry.module.name,
    projectId: entry.module.project.id,
    projectLabel: `${entry.module.project.name} v${entry.module.project.version}`,
    startedAt: entry.startedAt.toISOString(),
    serverNow: new Date().toISOString(),
  };
}
