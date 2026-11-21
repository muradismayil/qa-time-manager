import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { LONG_ENTRY_MINUTES } from "@/lib/planner/config";
import { bugKey } from "@/lib/bugs/format";

// Shared timer core for TESTING and BUG_REPORTING entries.
// Rule: only ONE open TimeEntry app-wide; every change runs in a transaction
// holding pg_advisory_xact_lock(TIMER_LOCK_KEY).

const TIMER_LOCK_KEY = 5_150_001;
export const GENERIC_ERROR = "Something went wrong. Please try again.";

export type TimerConfirm =
  | { kind: "long"; target: "current" | "previous"; moduleName: string; minutes: number }
  | { kind: "notRun"; count: number };

export type TimerOptions = {
  /** Real duration for an entry that ran longer than LONG_ENTRY_MINUTES. */
  confirmedMinutes?: number;
  /** Finish even though Not run items remain. */
  confirmNotRun?: boolean;
};

export class Confirm extends Error {
  constructor(public confirm: TimerConfirm) {
    super("confirm");
  }
}
export class Fail extends Error {}

export type Tx = Prisma.TransactionClient;

export const openEntrySelect = {
  id: true,
  startedAt: true,
  moduleId: true,
  kind: true,
  bugReportId: true,
  module: { select: { name: true } },
  bugReport: { select: { number: true } },
} as const;

export type OpenEntry = Prisma.TimeEntryGetPayload<{ select: typeof openEntrySelect }>;

/** Human label: module name, or "bug report BUG-N". */
export function entryLabel(e: OpenEntry): string {
  return e.kind === "BUG_REPORTING" && e.bugReport ? `bug report ${bugKey(e.bugReport.number)}` : e.module.name;
}

/** Toast text after an automatic pause. */
export function pausedMessage(e: OpenEntry): string {
  return e.kind === "BUG_REPORTING" && e.bugReport
    ? `Paused bug report timer ${bugKey(e.bugReport.number)}`
    : `Paused timer for module ${e.module.name}`;
}

export async function lockTimers(tx: Tx) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(${TIMER_LOCK_KEY})`;
}

export const findOpenEntry = (tx: Tx, where: Prisma.TimeEntryWhereInput = {}) =>
  tx.timeEntry.findFirst({ where: { endedAt: null, ...where }, select: openEntrySelect });

/**
 * Closes an open entry. Entries longer than LONG_ENTRY_MINUTES need a
 * confirmed duration (1..elapsed minutes); otherwise endedAt = now.
 */
export async function closeEntry(
  tx: Tx,
  entry: OpenEntry,
  now: Date,
  target: "current" | "previous",
  confirmedMinutes: unknown,
) {
  const elapsedMinutes = (now.getTime() - entry.startedAt.getTime()) / 60_000;
  let endedAt = now;
  if (elapsedMinutes > LONG_ENTRY_MINUTES) {
    if (confirmedMinutes === undefined || confirmedMinutes === null)
      throw new Confirm({ kind: "long", target, moduleName: entryLabel(entry), minutes: Math.floor(elapsedMinutes) });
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

/** Runs `fn` inside a locked transaction; maps Confirm/Fail to results. */
export async function runLocked<T extends object>(
  name: string,
  fn: (tx: Tx, now: Date) => Promise<T>,
): Promise<({ ok: true } & T) | { ok: false; error: string } | { ok: false; confirm: TimerConfirm }> {
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockTimers(tx);
      return fn(tx, new Date());
    });
    return { ok: true, ...result };
  } catch (e) {
    if (e instanceof Confirm) return { ok: false, confirm: e.confirm };
    if (e instanceof Fail) return { ok: false, error: e.message };
    const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
    console.error(`[time] ${name} failed`, code, e instanceof Error ? e.message : "");
    return { ok: false, error: GENERIC_ERROR };
  }
}
