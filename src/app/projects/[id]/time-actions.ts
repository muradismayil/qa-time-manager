"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { ActionResult } from "@/app/projects/actions";
import { computeProjectPlan } from "@/lib/planner/queries";
import type { PlanResult } from "@/lib/planner/plan";
import { LONG_ENTRY_MINUTES, MAX_PLANNED_HOURS } from "@/lib/planner/config";
import type { Prisma } from "@/generated/prisma/client";

const GENERIC_ERROR = "Something went wrong. Please try again.";
const MODULE_NOT_FOUND = "Module not found";
/** Key for pg_advisory_xact_lock: serializes all timer changes app-wide. */
const TIMER_LOCK_KEY = 5_150_001;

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

export type TimerConfirm =
  | { kind: "long"; target: "current" | "previous"; moduleName: string; minutes: number }
  | { kind: "notRun"; count: number };

export type TimerResult =
  | { ok: true; pausedModule?: string }
  | { ok: false; error: string }
  | { ok: false; confirm: TimerConfirm };

export type TimerOptions = {
  /** Real duration for an entry that ran longer than LONG_ENTRY_MINUTES. */
  confirmedMinutes?: number;
  /** Finish even though Not run items remain. */
  confirmNotRun?: boolean;
};

class Confirm extends Error {
  constructor(public confirm: TimerConfirm) {
    super("confirm");
  }
}
class Fail extends Error {}

type Tx = Prisma.TransactionClient;

async function lock(tx: Tx) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(${TIMER_LOCK_KEY})`;
}

/**
 * Closes an open entry. Entries longer than LONG_ENTRY_MINUTES need a
 * confirmed duration (1..elapsed minutes); otherwise endedAt = now.
 */
async function closeEntry(
  tx: Tx,
  entry: { id: string; startedAt: Date; moduleName: string },
  now: Date,
  target: "current" | "previous",
  confirmedMinutes: unknown,
) {
  const elapsedMinutes = (now.getTime() - entry.startedAt.getTime()) / 60_000;
  let endedAt = now;
  if (elapsedMinutes > LONG_ENTRY_MINUTES) {
    if (confirmedMinutes === undefined || confirmedMinutes === null)
      throw new Confirm({ kind: "long", target, moduleName: entry.moduleName, minutes: Math.floor(elapsedMinutes) });
    if (
      typeof confirmedMinutes !== "number" ||
      !Number.isInteger(confirmedMinutes) ||
      confirmedMinutes < 1 ||
      confirmedMinutes > Math.ceil(elapsedMinutes)
    )
      throw new Fail(`Duration must be between 1 minute and ${Math.floor(elapsedMinutes)} minutes`);
    endedAt = new Date(entry.startedAt.getTime() + confirmedMinutes * 60_000);
  }
  await tx.timeEntry.update({ where: { id: entry.id }, data: { endedAt } });
}

async function runTimerAction(
  name: string,
  fn: (tx: Tx, now: Date) => Promise<{ pausedModule?: string }>,
): Promise<TimerResult> {
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lock(tx);
      return fn(tx, new Date());
    });
    refreshAll();
    return { ok: true, ...result };
  } catch (e) {
    if (e instanceof Confirm) return { ok: false, confirm: e.confirm };
    if (e instanceof Fail) return { ok: false, error: e.message };
    logError(name, e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

const openEntrySelect = {
  id: true,
  startedAt: true,
  moduleId: true,
  module: { select: { name: true } },
} as const;

/**
 * Start / Resume. Only one timer may run app-wide: a timer running on another
 * module is paused first. Clears finishedAt (reopens a finished module).
 */
export async function startTimer(moduleId: unknown, opts: TimerOptions = {}): Promise<TimerResult> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  return runTimerAction("startTimer", async (tx, now) => {
    const mod = await tx.module.findUnique({ where: { id: moduleId }, select: { id: true } });
    if (!mod) throw new Fail(MODULE_NOT_FOUND);

    const open = await tx.timeEntry.findFirst({ where: { endedAt: null }, select: openEntrySelect });
    if (open?.moduleId === moduleId) return {}; // already running

    let pausedModule: string | undefined;
    if (open) {
      await closeEntry(tx, { ...open, moduleName: open.module.name }, now, "previous", opts?.confirmedMinutes);
      pausedModule = open.module.name;
    }
    await tx.module.update({ where: { id: moduleId }, data: { finishedAt: null } });
    await tx.timeEntry.create({ data: { moduleId, kind: "TESTING", startedAt: now } });
    return { pausedModule };
  });
}

export async function pauseTimer(moduleId: unknown, opts: TimerOptions = {}): Promise<TimerResult> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  return runTimerAction("pauseTimer", async (tx, now) => {
    const open = await tx.timeEntry.findFirst({
      where: { moduleId, endedAt: null },
      select: openEntrySelect,
    });
    if (!open) throw new Fail("The timer is not running for this module");
    await closeEntry(tx, { ...open, moduleName: open.module.name }, now, "current", opts?.confirmedMinutes);
    return {};
  });
}

/** Closes any open entry and marks the module finished. */
export async function finishModule(moduleId: unknown, opts: TimerOptions = {}): Promise<TimerResult> {
  if (!isId(moduleId)) return { ok: false, error: MODULE_NOT_FOUND };
  return runTimerAction("finishModule", async (tx, now) => {
    const mod = await tx.module.findUnique({
      where: { id: moduleId },
      select: { _count: { select: { checklistItems: { where: { status: "NOT_RUN" } } } } },
    });
    if (!mod) throw new Fail(MODULE_NOT_FOUND);
    const notRun = mod._count.checklistItems;
    if (notRun > 0 && !opts?.confirmNotRun) throw new Confirm({ kind: "notRun", count: notRun });

    const open = await tx.timeEntry.findFirst({
      where: { moduleId, endedAt: null },
      select: openEntrySelect,
    });
    if (open) await closeEntry(tx, { ...open, moduleName: open.module.name }, now, "current", opts?.confirmedMinutes);
    await tx.module.update({ where: { id: moduleId }, data: { finishedAt: now } });
    return {};
  });
}
