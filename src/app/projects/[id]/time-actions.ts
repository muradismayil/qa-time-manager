"use server";

import { revalidatePath } from "next/cache";
import { touchProject } from "@/lib/projects/touch";
import { prisma } from "@/lib/prisma";
import type { ActionResult } from "@/app/projects/actions";
import { computeProjectPlan } from "@/lib/planner/queries";
import type { PlanResult } from "@/lib/planner/plan";
import { MAX_PLANNED_HOURS } from "@/lib/planner/config";
import {
  Confirm,
  Fail,
  closeEntry,
  findOpenEntry,
  pausedMessage,
  runLocked,
  type TimerConfirm,
  type TimerOptions,
  type Tx,
} from "@/lib/timers/core";

const GENERIC_ERROR = "Something went wrong. Please try again.";
const MODULE_NOT_FOUND = "Module not found";

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const refreshAll = () => revalidatePath("/", "layout");

function logError(action: string, e: unknown) {
  const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
  console.error(`[time] ${action} failed`, code, e instanceof Error ? e.message : "");
}

// ---------- Planner ----------

export async function calculatePlan(projectId: unknown): Promise<ActionResult<{ plan: PlanResult }>> {
  if (!isId(projectId)) return { ok: false, error: "Project not found" };
  try {
    const plan = await computeProjectPlan(projectId);
    if (!plan) return { ok: false, error: "Project not found" };
    return { ok: true, plan };
  } catch (e) {
    logError("calculatePlan", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Recomputes the plan on the server (client numbers are not trusted) and saves it. */
export async function applyPlan(projectId: unknown): Promise<ActionResult<{ plan: PlanResult }>> {
  if (!isId(projectId)) return { ok: false, error: "Project not found" };
  try {
    const plan = await computeProjectPlan(projectId);
    if (!plan) return { ok: false, error: "Project not found" };
    if (!plan.canApply)
      return {
        ok: false,
        error: plan.usedUp ? "Testing time is used up — the plan was not changed" : (plan.message ?? "Nothing to plan"),
      };
    await prisma.$transaction(
      plan.rows.map((r) =>
        prisma.module.update({ where: { id: r.id }, data: { plannedMinutes: r.newPlanned } }),
      ),
    );
    await touchProject({ projectId });
    refreshAll();
    return { ok: true, plan };
  } catch (e) {
    logError("applyPlan", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Manual planned time for one module. `null` clears it ("Not planned"). */
export async function setPlannedMinutes(
  moduleId: unknown,
  value: { hours: unknown; minutes: unknown } | null,
): Promise<ActionResult<{ plannedMinutes: number | null }>> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  let planned: number | null = null;
  if (value !== null) {
    const parse = (v: unknown) =>
      typeof v === "string" && v.trim() === "" ? 0 : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : typeof v === "number" && Number.isInteger(v) ? v : NaN;
    const h = parse(value.hours);
    const m = parse(value.minutes);
    if (!Number.isFinite(h) || h < 0 || h > MAX_PLANNED_HOURS)
      return { ok: false, error: `Hours must be a whole number from 0 to ${MAX_PLANNED_HOURS}` };
    if (!Number.isFinite(m) || m < 0 || m > 59)
      return { ok: false, error: "Minutes must be a whole number from 0 to 59" };
    planned = h * 60 + m;
  }
  try {
    await prisma.module.update({ where: { id: moduleId }, data: { plannedMinutes: planned } });
    await touchProject({ moduleId });
    refreshAll();
    return { ok: true, plannedMinutes: planned };
  } catch (e) {
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2025")
      return { ok: false, error: MODULE_NOT_FOUND };
    logError("setPlannedMinutes", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

// ---------- Timers ----------
// Core helpers (lock, closeEntry, labels) live in src/lib/timers/core.ts.

export type { TimerConfirm, TimerOptions } from "@/lib/timers/core";

export type TimerResult =
  | { ok: true; pausedMessage?: string }
  | { ok: false; error: string }
  | { ok: false; confirm: TimerConfirm };

async function timerAction(
  name: string,
  moduleId: unknown,
  fn: (tx: Tx, now: Date) => Promise<{ pausedMessage?: string }>,
): Promise<TimerResult> {
  const result = await runLocked(name, fn);
  if (result.ok) {
    if (typeof moduleId === "string") await touchProject({ moduleId });
    refreshAll();
  }
  return result;
}

/**
 * Start / Resume the TESTING timer of a module. Only one timer may run
 * app-wide: any other open entry (testing or bug reporting) is paused first.
 * Clears finishedAt (reopens a finished module).
 */
export async function startTimer(moduleId: unknown, opts: TimerOptions = {}): Promise<TimerResult> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  return timerAction("startTimer", moduleId, async (tx, now) => {
    const mod = await tx.module.findUnique({ where: { id: moduleId }, select: { id: true } });
    if (!mod) throw new Fail(MODULE_NOT_FOUND);

    const open = await findOpenEntry(tx);
    if (open?.moduleId === moduleId && open.kind === "TESTING") return {}; // already running

    let paused: string | undefined;
    if (open) {
      await closeEntry(tx, open, now, "previous", opts?.confirmedMinutes);
      paused = pausedMessage(open);
    }
    await tx.module.update({ where: { id: moduleId }, data: { finishedAt: null } });
    await tx.timeEntry.create({ data: { moduleId, kind: "TESTING", startedAt: now } });
    return { pausedMessage: paused };
  });
}

export async function pauseTimer(moduleId: unknown, opts: TimerOptions = {}): Promise<TimerResult> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  return timerAction("pauseTimer", moduleId, async (tx, now) => {
    const open = await findOpenEntry(tx, { moduleId, kind: "TESTING" });
    if (!open) throw new Fail("The timer is not running for this module");
    await closeEntry(tx, open, now, "current", opts?.confirmedMinutes);
    return {};
  });
}

/** Closes the open TESTING entry of the module and marks it finished. */
export async function finishModule(moduleId: unknown, opts: TimerOptions = {}): Promise<TimerResult> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  return timerAction("finishModule", moduleId, async (tx, now) => {
    const mod = await tx.module.findUnique({
      where: { id: moduleId },
      select: { _count: { select: { checklistItems: { where: { status: "NOT_RUN" } } } } },
    });
    if (!mod) throw new Fail(MODULE_NOT_FOUND);
    const notRun = mod._count.checklistItems;
    if (notRun > 0 && !opts?.confirmNotRun) throw new Confirm({ kind: "notRun", count: notRun });

    const open = await findOpenEntry(tx, { moduleId, kind: "TESTING" });
    if (open) await closeEntry(tx, open, now, "current", opts?.confirmedMinutes);
    await tx.module.update({ where: { id: moduleId }, data: { finishedAt: now } });
    return {};
  });
}
