import "server-only";
import { prisma } from "@/lib/prisma";
import type { ChecklistItemView, ChecklistTypeValue } from "./constants";
import { emptyCounts, type SeverityCounts } from "@/lib/planner/plan";

type Progress = { executed: number; total: number };

export type TimerState = "not-started" | "running" | "paused" | "finished";

export type ModuleTime = {
  /** Seconds of closed TESTING entries. */
  closedSeconds: number;
  /** ISO start of the open TESTING entry, if the timer runs. */
  runningStartedAt: string | null;
  /** Whole minutes spent up to serverNow (closed + running). */
  spentMinutes: number;
  plannedMinutes: number | null;
  finishedAt: string | null;
  state: TimerState;
};

export type ModuleWithStats = {
  id: string;
  name: string;
  position: number;
  functional: Progress;
  gui: Progress;
  failed: number;
  totalItems: number;
  notRunItems: number;
  allCounts: SeverityCounts;
  notRunCounts: SeverityCounts;
  time: ModuleTime;
};

export function moduleTimeFrom(
  entries: { startedAt: Date; endedAt: Date | null }[],
  plannedMinutes: number | null,
  finishedAt: Date | null,
  serverNow: Date,
): ModuleTime {
  let closedMs = 0;
  let running: Date | null = null;
  for (const e of entries) {
    if (e.endedAt) closedMs += Math.max(0, e.endedAt.getTime() - e.startedAt.getTime());
    else running = e.startedAt;
  }
  const runningMs = running ? Math.max(0, serverNow.getTime() - running.getTime()) : 0;
  const state: TimerState = running
    ? "running"
    : finishedAt
      ? "finished"
      : entries.length > 0
        ? "paused"
        : "not-started";
  return {
    closedSeconds: Math.floor(closedMs / 1000),
    runningStartedAt: running ? running.toISOString() : null,
    spentMinutes: Math.floor((closedMs + runningMs) / 60_000),
    plannedMinutes,
    finishedAt: finishedAt ? finishedAt.toISOString() : null,
    state,
  };
}

/** Modules of a project with checklist stats, severity counts and time data. */
export async function getModulesWithStats(
  projectId: string,
  serverNow: Date = new Date(),
): Promise<ModuleWithStats[]> {
  const [modules, groups, entries] = await Promise.all([
    prisma.module.findMany({
      where: { projectId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, position: true, plannedMinutes: true, finishedAt: true },
    }),
    prisma.checklistItem.groupBy({
      by: ["moduleId", "checklistType", "status", "severity"],
      where: { module: { projectId } },
      _count: { _all: true },
    }),
    prisma.timeEntry.findMany({
      where: { kind: "TESTING", module: { projectId } },
      select: { moduleId: true, startedAt: true, endedAt: true },
    }),
  ]);

  type Stats = Omit<ModuleWithStats, "id" | "name" | "position" | "time">;
  const stats = new Map<string, Stats>();
  for (const m of modules) {
    stats.set(m.id, {
      functional: { executed: 0, total: 0 },
      gui: { executed: 0, total: 0 },
      failed: 0,
      totalItems: 0,
      notRunItems: 0,
      allCounts: emptyCounts(),
      notRunCounts: emptyCounts(),
    });
  }
  for (const g of groups) {
    const s = stats.get(g.moduleId);
    if (!s) continue;
    const n = g._count._all;
    const progress = g.checklistType === "FUNCTIONAL" ? s.functional : s.gui;
    progress.total += n;
    if (g.status !== "NOT_RUN") progress.executed += n;
    else {
      s.notRunItems += n;
      s.notRunCounts[g.severity] += n;
    }
    if (g.status === "FAIL") s.failed += n;
    s.allCounts[g.severity] += n;
    s.totalItems += n;
  }

  const byModule = new Map<string, { startedAt: Date; endedAt: Date | null }[]>();
  for (const e of entries) {
    const list = byModule.get(e.moduleId) ?? [];
    list.push(e);
    byModule.set(e.moduleId, list);
  }

  return modules.map((m) => ({
    id: m.id,
    name: m.name,
    position: m.position,
    ...stats.get(m.id)!,
    time: moduleTimeFrom(byModule.get(m.id) ?? [], m.plannedMinutes, m.finishedAt, serverNow),
  }));
}

/** Time data for one module (checklist page header). */
export async function getModuleTime(moduleId: string, serverNow: Date = new Date()) {
  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    select: {
      plannedMinutes: true,
      finishedAt: true,
      timeEntries: { where: { kind: "TESTING" }, select: { startedAt: true, endedAt: true } },
    },
  });
  if (!mod) return null;
  return moduleTimeFrom(mod.timeEntries, mod.plannedMinutes, mod.finishedAt, serverNow);
}

export async function getChecklistPage(
  projectId: string,
  moduleId: string,
  type: ChecklistTypeValue,
) {
  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    include: {
      project: { select: { id: true, name: true, version: true } },
      checklistItems: {
        where: { checklistType: type },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        include: { bugReport: { select: { id: true, number: true, status: true } } },
      },
    },
  });
  if (!mod || mod.projectId !== projectId) return null;

  const items: ChecklistItemView[] = mod.checklistItems.map((i) => ({
    id: i.id,
    text: i.text,
    expectedResult: i.expectedResult,
    severity: i.severity,
    category: i.category,
    status: i.status,
    comment: i.comment,
    actualResult: i.actualResult,
    position: i.position,
    createdAt: i.createdAt.toISOString(),
    bugReport: i.bugReport,
  }));

  return {
    projectId,
    project: mod.project,
    module: { id: mod.id, name: mod.name },
    description:
      (type === "FUNCTIONAL" ? mod.functionalDescription : mod.guiDescription) ?? "",
    items,
  };
}
