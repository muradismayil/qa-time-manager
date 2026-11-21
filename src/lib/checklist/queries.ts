import "server-only";
import { prisma } from "@/lib/prisma";
import type { ChecklistItemView, ChecklistTypeValue } from "./constants";

type Progress = { executed: number; total: number };

export type ModuleWithStats = {
  id: string;
  name: string;
  position: number;
  functional: Progress;
  gui: Progress;
  failed: number;
  totalItems: number;
};

export async function getModulesWithStats(projectId: string): Promise<ModuleWithStats[]> {
  const [modules, groups] = await Promise.all([
    prisma.module.findMany({
      where: { projectId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, position: true },
    }),
    prisma.checklistItem.groupBy({
      by: ["moduleId", "checklistType", "status"],
      where: { module: { projectId } },
      _count: { _all: true },
    }),
  ]);

  const stats = new Map<string, Omit<ModuleWithStats, "id" | "name" | "position">>();
  for (const m of modules) {
    stats.set(m.id, {
      functional: { executed: 0, total: 0 },
      gui: { executed: 0, total: 0 },
      failed: 0,
      totalItems: 0,
    });
  }
  for (const g of groups) {
    const s = stats.get(g.moduleId);
    if (!s) continue;
    const n = g._count._all;
    const progress = g.checklistType === "FUNCTIONAL" ? s.functional : s.gui;
    progress.total += n;
    if (g.status !== "NOT_RUN") progress.executed += n;
    if (g.status === "FAIL") s.failed += n;
    s.totalItems += n;
  }

  return modules.map((m) => ({ ...m, ...stats.get(m.id)! }));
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
  }));

  return {
    project: mod.project,
    module: { id: mod.id, name: mod.name },
    description:
      (type === "FUNCTIONAL" ? mod.functionalDescription : mod.guiDescription) ?? "",
    items,
  };
}
