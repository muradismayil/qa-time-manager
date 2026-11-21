import "server-only";
import { prisma } from "@/lib/prisma";
import { compareVersions } from "./version";

const toIsoDate = (d: Date) => d.toISOString().slice(0, 10);

export type ProjectListItem = {
  id: string;
  name: string;
  version: string;
  type: "WEB" | "MOBILE";
  os: string;
  browser: string | null;
  device: string | null;
  deadline: string;
  timeBudgetMinutes: number;
};

/** All projects grouped by name (A→Z), versions newest first. */
export async function listProjectGroups(): Promise<ProjectListItem[][]> {
  const rows = await prisma.project.findMany({
    select: {
      id: true,
      name: true,
      version: true,
      type: true,
      os: true,
      browser: true,
      device: true,
      deadline: true,
      timeBudgetMinutes: true,
    },
  });

  const groups = new Map<string, ProjectListItem[]>();
  for (const r of rows) {
    const item = { ...r, deadline: toIsoDate(r.deadline) };
    const list = groups.get(r.name);
    if (list) list.push(item);
    else groups.set(r.name, [item]);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map(([, list]) =>
      list.sort((a, b) => compareVersions(b.version, a.version)),
    );
}

export async function getProjectDetail(id: string) {
  const p = await prisma.project.findUnique({
    where: { id },
    include: {
      previousVersion: { select: { id: true, version: true } },
      nextVersions: { select: { id: true, version: true } },
    },
  });
  if (!p) return null;

  const siblings = await prisma.project.findMany({
    where: { name: p.name },
    select: { version: true },
  });

  return {
    id: p.id,
    name: p.name,
    type: p.type,
    version: p.version,
    os: p.os,
    browser: p.browser,
    device: p.device,
    appUrl: p.appUrl,
    deadline: toIsoDate(p.deadline),
    timeBudgetMinutes: p.timeBudgetMinutes,
    bugReservePercent: p.bugReservePercent,
    createdAt: p.createdAt.toISOString(),
    previousVersion: p.previousVersion,
    nextVersions: p.nextVersions.sort((a, b) =>
      compareVersions(a.version, b.version),
    ),
    allVersions: siblings.map((s) => s.version),
  };
}

export type ProjectDetail = NonNullable<
  Awaited<ReturnType<typeof getProjectDetail>>
>;
