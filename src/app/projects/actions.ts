"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  duplicateMessage,
  serverMinDeadline,
  validateNewVersionInput,
  validateProjectInput,
  type FieldErrors,
  type ProjectData,
} from "@/lib/projects/validation";

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error?: string; fieldErrors?: FieldErrors };

const GENERIC_ERROR = "Something went wrong. Please try again.";

function isPrismaError(e: unknown, code: string): boolean {
  return (
    typeof e === "object" && e !== null && "code" in e && e.code === code
  );
}

function duplicateResult(name: string, version: string): ActionResult<never> {
  return { ok: false, fieldErrors: { version: duplicateMessage(name, version) } };
}

const toDbDate = (isoDate: string) => new Date(`${isoDate}T00:00:00.000Z`);

function toDbData(d: ProjectData) {
  return { ...d, deadline: toDbDate(d.deadline) };
}

function logError(action: string, e: unknown) {
  const code =
    typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
  console.error(`[projects] ${action} failed`, code, e instanceof Error ? e.message : "");
}

export async function createProject(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const v = validateProjectInput(input, { minDeadline: serverMinDeadline() });
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  const data = v.data;

  try {
    const existing = await prisma.project.findUnique({
      where: { name_version: { name: data.name, version: data.version } },
      select: { id: true },
    });
    if (existing) return duplicateResult(data.name, data.version);

    const project = await prisma.project.create({
      data: toDbData(data),
      select: { id: true },
    });
    revalidatePath("/projects", "layout");
    return { ok: true, id: project.id };
  } catch (e) {
    // Race condition: unique (name, version) enforced by the DB.
    if (isPrismaError(e, "P2002")) return duplicateResult(data.name, data.version);
    logError("create", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

export async function updateProject(
  id: unknown,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  if (typeof id !== "string" || !id) return { ok: false, error: "Project not found" };

  // Past deadlines are allowed when editing (only blocked on create).
  const v = validateProjectInput(input);
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  const data = v.data;

  try {
    const clash = await prisma.project.findFirst({
      where: { name: data.name, version: data.version, NOT: { id } },
      select: { id: true },
    });
    if (clash) return duplicateResult(data.name, data.version);

    await prisma.project.update({ where: { id }, data: toDbData(data) });
    revalidatePath("/projects", "layout");
    return { ok: true, id };
  } catch (e) {
    if (isPrismaError(e, "P2002")) return duplicateResult(data.name, data.version);
    if (isPrismaError(e, "P2025")) return { ok: false, error: "Project not found" };
    logError("update", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

class ActionError extends Error {
  constructor(public result: ActionResult<never>) {
    super("ActionError");
  }
}

/**
 * Creates a new version of a project in ONE transaction: copies all modules
 * and checklist items, resets statuses/comments/actual results and module
 * planning/tracking data. Bug reports and time entries are not copied.
 */
export async function createNewVersion(
  sourceId: unknown,
  input: unknown,
): Promise<ActionResult<{ id: string; version: string }>> {
  if (typeof sourceId !== "string" || !sourceId)
    return { ok: false, error: "Source project not found" };

  let name = "";
  let version = "";
  try {
    const created = await prisma.$transaction(
      async (tx) => {
        const source = await tx.project.findUnique({
          where: { id: sourceId },
          include: {
            modules: {
              orderBy: { position: "asc" },
              include: { checklistItems: { orderBy: { position: "asc" } } },
            },
          },
        });
        if (!source)
          throw new ActionError({ ok: false, error: "Source project not found" });

        const v = validateNewVersionInput(input, source.type, {
          minDeadline: serverMinDeadline(),
        });
        if (!v.ok) throw new ActionError({ ok: false, fieldErrors: v.fieldErrors });
        name = source.name;
        version = v.data.version;

        const existing = await tx.project.findUnique({
          where: { name_version: { name, version } },
          select: { id: true },
        });
        if (existing) throw new ActionError(duplicateResult(name, version));

        return tx.project.create({
          data: {
            name: source.name,
            type: source.type,
            version,
            os: v.data.os,
            browser: v.data.browser,
            device: v.data.device,
            appUrl: v.data.appUrl,
            deadline: toDbDate(v.data.deadline),
            timeBudgetMinutes: v.data.timeBudgetMinutes,
            bugReservePercent: source.bugReservePercent,
            previousVersionId: source.id,
            modules: {
              create: source.modules.map((m) => ({
                name: m.name,
                functionalDescription: m.functionalDescription,
                guiDescription: m.guiDescription,
                position: m.position,
                // plannedMinutes / finishedAt are reset (left empty).
                checklistItems: {
                  create: m.checklistItems.map((i) => ({
                    checklistType: i.checklistType,
                    text: i.text,
                    expectedResult: i.expectedResult,
                    severity: i.severity,
                    category: i.category,
                    position: i.position,
                    // status defaults to NOT_RUN; comment/actualResult empty.
                  })),
                },
              })),
            },
          },
          select: { id: true, version: true },
        });
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
    revalidatePath("/projects", "layout");
    return { ok: true, id: created.id, version: created.version };
  } catch (e) {
    if (e instanceof ActionError) return e.result;
    if (isPrismaError(e, "P2002")) return duplicateResult(name, version);
    logError("createNewVersion", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/**
 * Deletes a project with all modules, checklist items, bug reports and time
 * entries (DB cascade). Versions copied from it stay; their link is cleared.
 */
export async function deleteProject(
  id: unknown,
): Promise<ActionResult<{ name: string; version: string }>> {
  if (typeof id !== "string" || !id) return { ok: false, error: "Project not found" };
  try {
    const deleted = await prisma.project.delete({
      where: { id },
      select: { name: true, version: true },
    });
    revalidatePath("/projects", "layout");
    return { ok: true, name: deleted.name, version: deleted.version };
  } catch (e) {
    if (isPrismaError(e, "P2025")) return { ok: false, error: "Project not found" };
    logError("delete", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}
