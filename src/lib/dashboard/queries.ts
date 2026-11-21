import "server-only";
import { prisma } from "@/lib/prisma";
import { getProjectTime } from "@/lib/planner/queries";
import { compareVersions } from "@/lib/projects/version";
import { SEVERITIES, STATUSES, type SeverityValue, type StatusValue } from "@/lib/checklist/constants";
import { BUG_STATUSES, type BugStatusValue } from "@/lib/bugs/format";

export type DashboardProjectOption = { id: string; name: string; version: string };

/** Selector options, most recently updated first (the first one is the default). */
export async function listDashboardProjects(): Promise<DashboardProjectOption[]> {
  return prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, version: true },
  });
}

const zeroBy = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

const ratio = (num: number, den: number) => (den > 0 ? num / den : null);

export type VersionRow = {
  id: string;
  version: string;
  current: boolean;
  bugsBySeverity: Record<SeverityValue, number>;
  totalBugs: number;
  passRate: number | null;
  testingSpentMinutes: number;
};

export type DashboardData = {
  project: { id: string; name: string; version: string };
  kpi: {
    items: number;
    executed: number;
    pass: number;
    executedPct: number | null;
    passRate: number | null;
    bugs: number;
    testingSpentMinutes: number;
    testingMinutes: number;
    bugSpentMinutes: number;
    bugReserveMinutes: number;
  };
  itemStatus: Record<StatusValue, number>;
  bugsBySeverity: Record<SeverityValue, number>;
  bugStatus: Record<BugStatusValue, number>;
  modules: { id: string; name: string; plannedMinutes: number | null; spentMinutes: number; over: boolean }[];
  insights: {
    avgBugReportMinutes: number | null;
    trackedReports: number;
    mostBugs: { names: string[]; count: number } | null;
    overPlan: { name: string; overBy: number }[];
  };
  versions: VersionRow[];
};

/** Everything the dashboard shows for one project, computed on the server. */
export async function getDashboard(projectId: string): Promise<DashboardData | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, version: true },
  });
  if (!project) return null;

  const [time, statusGroups, bugs, bugEntries, siblings] = await Promise.all([
    getProjectTime(projectId), // same numbers as the project page
    prisma.checklistItem.groupBy({
      by: ["status"],
      where: { module: { projectId } },
      _count: { _all: true },
    }),
    prisma.bugReport.findMany({
      where: { projectId },
      select: { severity: true, status: true, checklistItem: { select: { module: { select: { id: true, name: true } } } } },
    }),
    prisma.timeEntry.findMany({
      where: { kind: "BUG_REPORTING", bugReportId: { not: null }, module: { projectId } },
      select: { bugReportId: true, startedAt: true, endedAt: true },
    }),
    prisma.project.findMany({ where: { name: project.name }, select: { id: true, version: true } }),
  ]);
  if (!time) return null;
  const now = new Date(time.serverNow);

  // Items
  const itemStatus = zeroBy(STATUSES);
  for (const g of statusGroups) itemStatus[g.status] = g._count._all;
  const items = STATUSES.reduce((s, k) => s + itemStatus[k], 0);
  const executed = items - itemStatus.NOT_RUN;

  // Bugs
  const bugsBySeverity = zeroBy(SEVERITIES);
  const bugStatus = zeroBy(BUG_STATUSES);
  const perModule = new Map<string, { name: string; count: number }>();
  for (const b of bugs) {
    bugsBySeverity[b.severity]++;
    bugStatus[b.status]++;
    const m = b.checklistItem.module;
    perModule.set(m.id, { name: m.name, count: (perModule.get(m.id)?.count ?? 0) + 1 });
  }
  const maxBugs = Math.max(0, ...[...perModule.values()].map((m) => m.count));
  const mostBugs =
    maxBugs > 0
      ? { names: [...perModule.values()].filter((m) => m.count === maxBugs).map((m) => m.name), count: maxBugs }
      : null;

  // Average time per bug report (only reports with tracked time).
  const perReportMs = new Map<string, number>();
  for (const e of bugEntries) {
    const ms = Math.max(0, (e.endedAt ?? now).getTime() - e.startedAt.getTime());
    perReportMs.set(e.bugReportId!, (perReportMs.get(e.bugReportId!) ?? 0) + ms);
  }
  const tracked = [...perReportMs.values()].filter((ms) => ms > 0);
  const avgBugReportMinutes = tracked.length
    ? tracked.reduce((a, b) => a + b, 0) / tracked.length / 60_000
    : null;

  // Planned vs actual per module
  const modules = time.modules.map((m) => ({
    id: m.id,
    name: m.name,
    plannedMinutes: m.time.plannedMinutes,
    spentMinutes: m.time.spentMinutes,
    over: m.time.plannedMinutes !== null && m.time.spentMinutes > m.time.plannedMinutes,
  }));

  return {
    project,
    kpi: {
      items,
      executed,
      pass: itemStatus.PASS,
      executedPct: ratio(executed, items),
      passRate: ratio(itemStatus.PASS, executed),
      bugs: bugs.length,
      testingSpentMinutes: time.overview.testingSpentMinutes,
      testingMinutes: time.overview.testingMinutes,
      bugSpentMinutes: time.overview.bugSpentMinutes,
      bugReserveMinutes: time.overview.bugReserveMinutes,
    },
    itemStatus,
    bugsBySeverity,
    bugStatus,
    modules,
    insights: {
      avgBugReportMinutes,
      trackedReports: tracked.length,
      mostBugs,
      overPlan: modules
        .filter((m) => m.over)
        .map((m) => ({ name: m.name, overBy: m.spentMinutes - (m.plannedMinutes ?? 0) })),
    },
    versions: siblings.length > 1 ? await versionRows(siblings, projectId, now) : [],
  };
}

/** Per-version comparison for projects with the same name. */
async function versionRows(
  siblings: { id: string; version: string }[],
  currentId: string,
  now: Date,
): Promise<VersionRow[]> {
  const ids = siblings.map((s) => s.id);
  const [bugGroups, items, entries] = await Promise.all([
    prisma.bugReport.groupBy({ by: ["projectId", "severity"], where: { projectId: { in: ids } }, _count: { _all: true } }),
    prisma.checklistItem.findMany({
      where: { module: { projectId: { in: ids } } },
      select: { status: true, module: { select: { projectId: true } } },
    }),
    prisma.timeEntry.findMany({
      where: { kind: "TESTING", module: { projectId: { in: ids } } },
      select: { startedAt: true, endedAt: true, module: { select: { projectId: true } } },
    }),
  ]);

  return siblings
    .map((s) => {
      const bugsBySeverity = zeroBy(SEVERITIES);
      for (const g of bugGroups) if (g.projectId === s.id) bugsBySeverity[g.severity] = g._count._all;
      const mine = items.filter((i) => i.module.projectId === s.id);
      const exec = mine.filter((i) => i.status !== "NOT_RUN").length;
      const pass = mine.filter((i) => i.status === "PASS").length;
      const spentMs = entries
        .filter((e) => e.module.projectId === s.id)
        .reduce((sum, e) => sum + Math.max(0, (e.endedAt ?? now).getTime() - e.startedAt.getTime()), 0);
      return {
        id: s.id,
        version: s.version,
        current: s.id === currentId,
        bugsBySeverity,
        totalBugs: SEVERITIES.reduce((sum, k) => sum + bugsBySeverity[k], 0),
        passRate: ratio(pass, exec),
        testingSpentMinutes: Math.floor(spentMs / 60_000),
      };
    })
    .sort((a, b) => compareVersions(a.version, b.version));
}
