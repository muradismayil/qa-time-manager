import "server-only";
import { prisma } from "@/lib/prisma";

export type TouchTarget = { projectId: string } | { moduleId: string } | { itemId: string } | { reportId: string };

/**
 * Marks a project as recently active (Project.updatedAt = now) after any
 * change inside it — the dashboard picks the most recently updated project
 * as its default. Best effort: errors are logged (code only) and ignored.
 */
export async function touchProject(target: TouchTarget): Promise<void> {
  const where =
    "projectId" in target
      ? { id: target.projectId }
      : "moduleId" in target
        ? { modules: { some: { id: target.moduleId } } }
        : "itemId" in target
          ? { modules: { some: { checklistItems: { some: { id: target.itemId } } } } }
          : { bugReports: { some: { id: target.reportId } } };
  try {
    await prisma.project.updateMany({ where, data: { updatedAt: new Date() } });
  } catch (e) {
    const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
    console.error("[touchProject] failed", code);
  }
}
