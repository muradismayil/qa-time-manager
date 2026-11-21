"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { ActionResult } from "@/app/projects/actions";
import {
  isChecklistType,
  moduleDuplicateMessage,
  validateDescription,
  validateItemInput,
  validateModuleName,
  validateStatusChange,
} from "@/lib/checklist/validation";

const GENERIC_ERROR = "Something went wrong. Please try again.";
const MODULE_NOT_FOUND = "Module not found";
const ITEM_NOT_FOUND = "Checklist item not found";

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;

function prismaCode(e: unknown): string | undefined {
  return typeof e === "object" && e !== null && "code" in e ? String(e.code) : undefined;
}

function fail(action: string, e: unknown, notFound: string): ActionResult<never> {
  if (prismaCode(e) === "P2025") {
    // Removed elsewhere: refresh so the stale row disappears from the UI.
    revalidatePath("/projects", "layout");
    return { ok: false, error: notFound };
  }
  console.error(`[modules] ${action} failed`, prismaCode(e) ?? "", e instanceof Error ? e.message : "");
  return { ok: false, error: GENERIC_ERROR };
}

const refresh = () => revalidatePath("/projects", "layout");

/** Case-insensitive name clash inside a project. */
async function nameTaken(projectId: string, name: string, excludeId?: string) {
  const clash = await prisma.module.findFirst({
    where: {
      projectId,
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true },
  });
  return !!clash;
}

// ---------- Modules ----------

export async function createModule(
  projectId: unknown,
  name: unknown,
): Promise<ActionResult<{ id: string; name: string }>> {
  if (!isId(projectId)) return { ok: false, error: "Project not found" };
  const v = validateModuleName(name);
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  try {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return { ok: false, error: "Project not found" };
    if (await nameTaken(projectId, v.data))
      return { ok: false, fieldErrors: { name: moduleDuplicateMessage(v.data) } };

    const last = await prisma.module.aggregate({ where: { projectId }, _max: { position: true } });
    const created = await prisma.module.create({
      data: { projectId, name: v.data, position: (last._max.position ?? -1) + 1 },
      select: { id: true, name: true },
    });
    refresh();
    return { ok: true, ...created };
  } catch (e) {
    if (prismaCode(e) === "P2002")
      return { ok: false, fieldErrors: { name: moduleDuplicateMessage(v.data) } };
    return fail("createModule", e, "Project not found");
  }
}

export async function renameModule(
  moduleId: unknown,
  name: unknown,
): Promise<ActionResult<{ name: string }>> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  const v = validateModuleName(name);
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  try {
    const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { projectId: true } });
    if (!mod) return { ok: false, error: MODULE_NOT_FOUND };
    if (await nameTaken(mod.projectId, v.data, moduleId))
      return { ok: false, fieldErrors: { name: moduleDuplicateMessage(v.data) } };
    await prisma.module.update({ where: { id: moduleId }, data: { name: v.data } });
    refresh();
    return { ok: true, name: v.data };
  } catch (e) {
    if (prismaCode(e) === "P2002")
      return { ok: false, fieldErrors: { name: moduleDuplicateMessage(v.data) } };
    return fail("renameModule", e, MODULE_NOT_FOUND);
  }
}

export async function deleteModule(
  moduleId: unknown,
): Promise<ActionResult<{ name: string; itemCount: number }>> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  try {
    const deleted = await prisma.module.delete({
      where: { id: moduleId },
      select: { name: true, _count: { select: { checklistItems: true } } },
    });
    refresh();
    return { ok: true, name: deleted.name, itemCount: deleted._count.checklistItems };
  } catch (e) {
    return fail("deleteModule", e, MODULE_NOT_FOUND);
  }
}

/** Swaps a module with its neighbour and rewrites positions as 0..n-1. */
export async function moveModule(
  moduleId: unknown,
  direction: unknown,
): Promise<ActionResult> {
  if (!isId(moduleId) || (direction !== "up" && direction !== "down"))
    return { ok: false, error: MODULE_NOT_FOUND };
  try {
    const moved = await prisma.$transaction(async (tx) => {
      const mod = await tx.module.findUnique({ where: { id: moduleId }, select: { projectId: true } });
      if (!mod) return null;
      const list = await tx.module.findMany({
        where: { projectId: mod.projectId },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, position: true },
      });
      const i = list.findIndex((m) => m.id === moduleId);
      const j = direction === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return true; // already at the edge
      [list[i], list[j]] = [list[j], list[i]];
      await Promise.all(
        list
          .map((m, index) => ({ ...m, index }))
          .filter((m) => m.position !== m.index)
          .map((m) => tx.module.update({ where: { id: m.id }, data: { position: m.index } })),
      );
      return true;
    });
    if (!moved) return { ok: false, error: MODULE_NOT_FOUND };
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("moveModule", e, MODULE_NOT_FOUND);
  }
}

export async function updateModuleDescription(
  moduleId: unknown,
  checklistType: unknown,
  text: unknown,
): Promise<ActionResult> {
  if (!isId(moduleId) || !isChecklistType(checklistType))
    return { ok: false, error: MODULE_NOT_FOUND };
  const v = validateDescription(text);
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  try {
    await prisma.module.update({
      where: { id: moduleId },
      data:
        checklistType === "FUNCTIONAL"
          ? { functionalDescription: v.data }
          : { guiDescription: v.data },
    });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("updateModuleDescription", e, MODULE_NOT_FOUND);
  }
}

// ---------- Checklist items ----------

export async function createItem(
  moduleId: unknown,
  checklistType: unknown,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  if (!isId(moduleId) || !isChecklistType(checklistType))
    return { ok: false, error: MODULE_NOT_FOUND };
  const v = validateItemInput(input);
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  try {
    const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true } });
    if (!mod) return { ok: false, error: MODULE_NOT_FOUND };
    const last = await prisma.checklistItem.aggregate({
      where: { moduleId, checklistType },
      _max: { position: true },
    });
    const item = await prisma.checklistItem.create({
      data: {
        ...v.data,
        moduleId,
        checklistType,
        position: (last._max.position ?? -1) + 1,
        // status defaults to NOT_RUN
      },
      select: { id: true },
    });
    refresh();
    return { ok: true, id: item.id };
  } catch (e) {
    return fail("createItem", e, MODULE_NOT_FOUND);
  }
}

export async function updateItem(itemId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(itemId)) return { ok: false, error: ITEM_NOT_FOUND };
  const v = validateItemInput(input);
  if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
  try {
    await prisma.checklistItem.update({ where: { id: itemId }, data: v.data });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("updateItem", e, ITEM_NOT_FOUND);
  }
}

export async function deleteItem(itemId: unknown): Promise<ActionResult> {
  if (!isId(itemId)) return { ok: false, error: ITEM_NOT_FOUND };
  try {
    await prisma.checklistItem.delete({ where: { id: itemId } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("deleteItem", e, ITEM_NOT_FOUND);
  }
}

/**
 * Saves the status together with its required field in one update.
 * Fail ⇒ actualResult required; Blocked/Skipped ⇒ comment required;
 * the field that does not apply is cleared.
 */
export async function setItemStatus(
  itemId: unknown,
  status: unknown,
  fields: { actualResult?: unknown; comment?: unknown } = {},
): Promise<ActionResult> {
  if (!isId(itemId)) return { ok: false, error: ITEM_NOT_FOUND };
  const v = validateStatusChange(status, fields ?? {});
  if (!v.ok) {
    const msg = Object.values(v.fieldErrors)[0];
    return { ok: false, error: msg, fieldErrors: v.fieldErrors };
  }
  try {
    await prisma.checklistItem.update({ where: { id: itemId }, data: v.data });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("setItemStatus", e, ITEM_NOT_FOUND);
  }
}
