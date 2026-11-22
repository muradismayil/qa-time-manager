"use server";

import { revalidatePath } from "next/cache";
import { touchProject } from "@/lib/projects/touch";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import type { ActionResult } from "@/app/projects/actions";
import {
  GENERATE_MAX_ITEMS,
  generateBlockReason,
  isChecklistType,
  moduleDuplicateMessage,
  validateDescription,
  validateItemInput,
  validateModuleName,
  validateStatusChange,
  type GeneratedItemView,
  type ItemData,
} from "@/lib/checklist/validation";
import { normalizeText } from "@/lib/checklist/normalize";
import { environmentSummary } from "@/lib/projects/format";
import { AiUnavailableError, generateChecklistItems } from "@/lib/ai/generate";
import { AI_UNAVAILABLE_MESSAGE } from "@/lib/ai/config";
import { checkAiRateLimit } from "@/lib/rate-limit";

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
    await touchProject({ projectId });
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
    await touchProject({ projectId: mod.projectId });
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
      select: { name: true, projectId: true, _count: { select: { checklistItems: true } } },
    });
    await touchProject({ projectId: deleted.projectId });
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
    await touchProject({ moduleId });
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
    await touchProject({ moduleId });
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
  const v = validateItemInput(input, checklistType);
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
    await touchProject({ moduleId });
    refresh();
    return { ok: true, id: item.id };
  } catch (e) {
    return fail("createItem", e, MODULE_NOT_FOUND);
  }
}

export async function updateItem(itemId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(itemId)) return { ok: false, error: ITEM_NOT_FOUND };
  try {
    // The checklist type comes from the DB (decides whether a category applies).
    const current = await prisma.checklistItem.findUnique({ where: { id: itemId }, select: { checklistType: true } });
    if (!current) return { ok: false, error: ITEM_NOT_FOUND };
    const v = validateItemInput(input, current.checklistType);
    if (!v.ok) return { ok: false, fieldErrors: v.fieldErrors };
    await prisma.checklistItem.update({ where: { id: itemId }, data: v.data });
    await touchProject({ itemId });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("updateItem", e, ITEM_NOT_FOUND);
  }
}

export async function deleteItem(itemId: unknown): Promise<ActionResult> {
  if (!isId(itemId)) return { ok: false, error: ITEM_NOT_FOUND };
  try {
    const removed = await prisma.checklistItem.delete({ where: { id: itemId }, select: { moduleId: true } });
    await touchProject({ moduleId: removed.moduleId });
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
/**
 * Saves the status together with its required field in one update.
 * Fail ⇒ actualResult required; Blocked/Skipped ⇒ comment required;
 * the field that does not apply is cleared.
 * Leaving Fail when the item has a bug report deletes the report — only
 * with `confirmDeleteReport: true` (the UI asks first).
 */
export async function setItemStatus(
  itemId: unknown,
  status: unknown,
  fields: { actualResult?: unknown; comment?: unknown; confirmDeleteReport?: unknown } = {},
): Promise<ActionResult | { ok: false; error: string; confirmReport: { number: number; status: string } }> {
  if (!isId(itemId)) return { ok: false, error: ITEM_NOT_FOUND };
  const v = validateStatusChange(status, fields ?? {});
  if (!v.ok) {
    const msg = Object.values(v.fieldErrors)[0];
    return { ok: false, error: msg, fieldErrors: v.fieldErrors };
  }
  try {
    const item = await prisma.checklistItem.findUnique({
      where: { id: itemId },
      select: { bugReport: { select: { id: true, number: true, status: true } } },
    });
    if (!item) return { ok: false, error: ITEM_NOT_FOUND };
    const report = item.bugReport;
    if (report && v.data.status !== "FAIL") {
      if (fields?.confirmDeleteReport !== true)
        return {
          ok: false,
          error: `The bug report BUG-${report.number} will be deleted — confirm first`,
          confirmReport: { number: report.number, status: report.status },
        };
      await prisma.$transaction([
        prisma.bugReport.delete({ where: { id: report.id } }),
        prisma.checklistItem.update({ where: { id: itemId }, data: v.data }),
      ]);
    } else {
      await prisma.checklistItem.update({ where: { id: itemId }, data: v.data });
    }
    await touchProject({ itemId });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail("setItemStatus", e, ITEM_NOT_FOUND);
  }
}

// ---------- AI checklist generation ----------

/**
 * Generates checklist items from the SAVED description. Nothing is written
 * to the database; the result is shown in a preview. Rate limited per IP.
 */
export async function generateChecklist(
  moduleId: unknown,
  checklistType: unknown,
): Promise<ActionResult<{ provider: "Gemini" | "Groq"; items: GeneratedItemView[] }>> {
  if (!isId(moduleId) || !isChecklistType(checklistType))
    return { ok: false, error: MODULE_NOT_FOUND };

  const limit = checkAiRateLimit(await headers());
  if (!limit.ok) return { ok: false, error: limit.error };

  try {
    const mod = await prisma.module.findUnique({
      where: { id: moduleId },
      select: {
        name: true,
        functionalDescription: true,
        guiDescription: true,
        project: { select: { type: true, os: true, browser: true, device: true } },
        checklistItems: { where: { checklistType }, select: { text: true } },
      },
    });
    if (!mod) return { ok: false, error: MODULE_NOT_FOUND };

    const description =
      (checklistType === "FUNCTIONAL" ? mod.functionalDescription : mod.guiDescription) ?? "";
    const blocked = generateBlockReason(description);
    if (blocked) return { ok: false, error: blocked };

    const result = await generateChecklistItems(checklistType, {
      moduleName: mod.name,
      projectType: mod.project.type,
      environment: environmentSummary(mod.project),
      description: description.trim(),
    });

    const existing = new Set(mod.checklistItems.map((i) => normalizeText(i.text)));
    return {
      ok: true,
      provider: result.provider,
      items: result.items.map((i) => ({ ...i, duplicate: existing.has(normalizeText(i.text)) })),
    };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
    return fail("generateChecklist", e, MODULE_NOT_FOUND);
  }
}

/** Saves the selected preview items as Not run, in one transaction. */
export async function addGeneratedItems(
  moduleId: unknown,
  checklistType: unknown,
  items: unknown,
): Promise<ActionResult<{ count: number }>> {
  if (!isId(moduleId) || !isChecklistType(checklistType))
    return { ok: false, error: MODULE_NOT_FOUND };
  if (!Array.isArray(items) || items.length === 0)
    return { ok: false, error: "Select at least one item" };
  if (items.length > GENERATE_MAX_ITEMS)
    return { ok: false, error: `You can add at most ${GENERATE_MAX_ITEMS} items at once` };

  const valid: ItemData[] = [];
  for (const [index, raw] of items.entries()) {
    const v = validateItemInput(raw, checklistType);
    if (!v.ok) {
      const msg = Object.values(v.fieldErrors)[0];
      return { ok: false, error: `Item ${index + 1}: ${msg}` };
    }
    valid.push(v.data);
  }

  try {
    const count = await prisma.$transaction(async (tx) => {
      const mod = await tx.module.findUnique({ where: { id: moduleId }, select: { id: true } });
      if (!mod) return null;
      const last = await tx.checklistItem.aggregate({
        where: { moduleId, checklistType },
        _max: { position: true },
      });
      const start = (last._max.position ?? -1) + 1;
      const created = await tx.checklistItem.createMany({
        data: valid.map((item, i) => ({
          ...item,
          moduleId,
          checklistType,
          position: start + i,
          // status defaults to NOT_RUN
        })),
      });
      return created.count;
    });
    if (count === null) return { ok: false, error: MODULE_NOT_FOUND };
    await touchProject({ moduleId });
    refresh();
    return { ok: true, count };
  } catch (e) {
    return fail("addGeneratedItems", e, MODULE_NOT_FOUND);
  }
}
