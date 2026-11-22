"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { checkAiRateLimit } from "@/lib/rate-limit";
import { AiUnavailableError, generateBugReportContent } from "@/lib/ai/generate";
import { AI_UNAVAILABLE_MESSAGE } from "@/lib/ai/config";
import { environmentSummary } from "@/lib/projects/format";
import { environmentSnapshot } from "@/lib/bugs/format";
import { failingRules, validateDraft } from "@/lib/bugs/validation";
import { bugDescriptionText, bugSummaryText } from "@/lib/bugs/export";
import { duplicatesFor } from "@/lib/bugs/queries";
import { touchProject } from "@/lib/projects/touch";
import type { DuplicateMatch } from "@/lib/bugs/similarity";
import {
  Fail,
  GENERIC_ERROR,
  closeEntry,
  findOpenEntry,
  pausedMessage,
  runLocked,
  type TimerConfirm,
  type TimerOptions,
} from "@/lib/timers/core";

const REPORT_NOT_FOUND = "Bug report not found";
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const refreshAll = () => revalidatePath("/", "layout");

function logError(action: string, e: unknown) {
  const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
  console.error(`[bugs] ${action} failed`, code, e instanceof Error ? e.message : "");
}

// ---------- Generation ----------

export type GenerateBugResult =
  | { ok: true; id: string; number: number; provider: string; duplicates: DuplicateMatch[]; regenerated: boolean }
  | { ok: false; error: string; retryAfterSeconds?: number };

/**
 * Generates (or regenerates) the bug report of a failed item with AI.
 * One report per item: regenerating updates the existing report (number kept,
 * status back to Draft, manual-edit flag reset).
 */
export async function generateBugReport(itemId: unknown): Promise<GenerateBugResult> {
  if (!isId(itemId)) return { ok: false, error: "Checklist item not found" };

  const limit = checkAiRateLimit(await headers());
  if (!limit.ok) return { ok: false, error: limit.error, retryAfterSeconds: limit.retryAfterSeconds };

  try {
    const item = await prisma.checklistItem.findUnique({
      where: { id: itemId },
      select: {
        text: true,
        expectedResult: true,
        actualResult: true,
        status: true,
        severity: true,
        checklistType: true,
        module: {
          select: {
            name: true,
            functionalDescription: true,
            guiDescription: true,
            project: {
              select: { id: true, name: true, version: true, type: true, appUrl: true, os: true, browser: true, device: true },
            },
          },
        },
      },
    });
    if (!item) return { ok: false, error: "Checklist item not found" };
    if (item.status !== "FAIL") return { ok: false, error: "Only failed items can have a bug report" };
    const actual = (item.actualResult ?? "").trim();
    if (!actual) return { ok: false, error: "Add the actual result before generating a bug report" };

    const project = item.module.project;
    const ctx = {
      projectName: project.name,
      version: project.version,
      projectType: project.type,
      appUrl: project.appUrl,
      environment: environmentSummary(project),
      moduleName: item.module.name,
      checklistType: item.checklistType,
      moduleDescription:
        (item.checklistType === "FUNCTIONAL" ? item.module.functionalDescription : item.module.guiDescription) ?? "",
      itemText: item.text,
      expectedResult: item.expectedResult,
      actualResult: actual,
      itemSeverity: item.severity,
    };
    const { provider, report } = await generateBugReportContent(ctx);

    const suggestion =
      report.suggestedSeverity !== item.severity
        ? { aiSuggestedSeverity: report.suggestedSeverity, aiSeverityReason: report.severityReason || null }
        : { aiSuggestedSeverity: null, aiSeverityReason: null };
    const content = {
      environment: environmentSnapshot(project),
      summary: report.summary,
      preconditions: report.preconditions,
      steps: report.steps,
      actual: report.actual,
      expected: report.expected,
      additionalInfo: report.additionalInfo,
      severity: item.severity,
      status: "DRAFT" as const,
      provider,
      manuallyEdited: false,
      ...suggestion,
    };

    const saved = await prisma.$transaction(async (tx) => {
      // Serialize numbering per project.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${project.id}))`;
      const existing = await tx.bugReport.findUnique({ where: { checklistItemId: itemId }, select: { id: true } });
      if (existing) {
        const r = await tx.bugReport.update({ where: { id: existing.id }, data: content, select: { id: true, number: true } });
        return { ...r, regenerated: true };
      }
      const last = await tx.bugReport.aggregate({ where: { projectId: project.id }, _max: { number: true } });
      const r = await tx.bugReport.create({
        data: { ...content, checklistItemId: itemId, projectId: project.id, number: (last._max.number ?? 0) + 1 },
        select: { id: true, number: true },
      });
      return { ...r, regenerated: false };
    });

    const duplicates = await duplicatesFor(project.id, saved.id, { summary: report.summary, actual: report.actual });
    await touchProject({ projectId: project.id });
    refreshAll();
    return { ok: true, ...saved, provider, duplicates };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
    logError("generateBugReport", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

// ---------- Save + status ----------

export type SaveBugResult =
  | { ok: true; status: "DRAFT" | "READY" | "REPORTED"; duplicates: DuplicateMatch[] }
  | { ok: false; error: string; rules?: string[]; readyRulesFailed?: boolean };

/**
 * Saves edits (Draft may be incomplete). Ready requires all Ready rules;
 * Reported requires Ready. A Ready/Reported report must keep passing the
 * Ready rules when edited (status is kept).
 */
export async function saveBugReport(
  reportId: unknown,
  input: unknown,
  targetStatus?: unknown,
): Promise<SaveBugResult> {
  if (!isId(reportId)) return { ok: false, error: REPORT_NOT_FOUND };
  if (targetStatus !== undefined && targetStatus !== "DRAFT" && targetStatus !== "READY" && targetStatus !== "REPORTED")
    return { ok: false, error: "Invalid status" };

  const v = validateDraft(input);
  if (!v.ok) return { ok: false, error: v.errors[0], rules: v.errors };

  try {
    const current = await prisma.bugReport.findUnique({
      where: { id: reportId },
      select: { status: true, projectId: true },
    });
    if (!current) return { ok: false, error: REPORT_NOT_FOUND };

    const next = (targetStatus as "DRAFT" | "READY" | "REPORTED" | undefined) ?? current.status;
    if (next === "REPORTED" && current.status !== "READY" && current.status !== "REPORTED")
      return { ok: false, error: "Mark the report as Ready before reporting it to Jira" };
    if (next !== "DRAFT") {
      const failing = failingRules(v.data);
      if (failing.length)
        return {
          ok: false,
          error: `Cannot mark as ${next === "READY" ? "Ready" : "Reported to Jira"} — ${failing.length} ${failing.length === 1 ? "rule fails" : "rules fail"}`,
          rules: failing,
          readyRulesFailed: true,
        };
    }

    await prisma.bugReport.update({
      where: { id: reportId },
      data: { ...v.data, status: next, manuallyEdited: true },
    });
    const duplicates = await duplicatesFor(current.projectId, reportId, {
      summary: v.data.summary,
      actual: v.data.actual,
    });
    await touchProject({ projectId: current.projectId });
    refreshAll();
    return { ok: true, status: next, duplicates };
  } catch (e) {
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2025") return { ok: false, error: REPORT_NOT_FOUND };
    logError("saveBugReport", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Accept → report severity = AI suggestion. Both choices clear the suggestion. */
export async function resolveSeveritySuggestion(
  reportId: unknown,
  accept: unknown,
): Promise<{ ok: true; severity: string } | { ok: false; error: string }> {
  if (!isId(reportId)) return { ok: false, error: REPORT_NOT_FOUND };
  try {
    const r = await prisma.bugReport.findUnique({
      where: { id: reportId },
      select: { severity: true, aiSuggestedSeverity: true },
    });
    if (!r) return { ok: false, error: REPORT_NOT_FOUND };
    const severity = accept === true && r.aiSuggestedSeverity ? r.aiSuggestedSeverity : r.severity;
    await prisma.bugReport.update({
      where: { id: reportId },
      data: { severity, aiSuggestedSeverity: null, aiSeverityReason: null },
    });
    await touchProject({ reportId });
    refreshAll();
    return { ok: true, severity };
  } catch (e) {
    logError("resolveSeveritySuggestion", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

// ---------- Bug reporting timer ----------

export type BugTimerResult =
  | { ok: true; pausedMessage?: string; pausedTesting?: { moduleId: string; moduleName: string } }
  | { ok: false; error: string }
  | { ok: false; confirm: TimerConfirm };

/**
 * Starts the BUG_REPORTING entry of a report (one timer app-wide: any other
 * open entry is paused first). Called on Generate/Regenerate and on the first
 * edit in the editor — never just for opening the report.
 */
export async function startBugTimer(reportId: unknown, opts: TimerOptions = {}): Promise<BugTimerResult> {
  if (!isId(reportId)) return { ok: false, error: REPORT_NOT_FOUND };
  const result = await runLocked("startBugTimer", async (tx, now) => {
    const report = await tx.bugReport.findUnique({
      where: { id: reportId },
      select: { id: true, checklistItem: { select: { moduleId: true } } },
    });
    if (!report) throw new Fail(REPORT_NOT_FOUND);

    const open = await findOpenEntry(tx);
    if (open?.kind === "BUG_REPORTING" && open.bugReportId === reportId) return {}; // already running

    let paused: string | undefined;
    let pausedTesting: { moduleId: string; moduleName: string } | undefined;
    if (open) {
      await closeEntry(tx, open, now, "previous", opts?.confirmedMinutes);
      paused = pausedMessage(open);
      if (open.kind === "TESTING") pausedTesting = { moduleId: open.moduleId, moduleName: open.module.name };
    }
    await tx.timeEntry.create({
      data: { moduleId: report.checklistItem.moduleId, kind: "BUG_REPORTING", bugReportId: reportId, startedAt: now },
    });
    return { pausedMessage: paused, pausedTesting };
  });
  if (result.ok) {
    await touchProject({ reportId });
    refreshAll();
  }
  return result;
}

/** Stops the open BUG_REPORTING entry of a report (no-op if none). */
export async function stopBugTimer(reportId: unknown, opts: TimerOptions = {}): Promise<BugTimerResult> {
  if (!isId(reportId)) return { ok: false, error: REPORT_NOT_FOUND };
  const result = await runLocked("stopBugTimer", async (tx, now) => {
    const open = await findOpenEntry(tx, { kind: "BUG_REPORTING", bugReportId: reportId });
    if (open) await closeEntry(tx, open, now, "current", opts?.confirmedMinutes);
    return {};
  });
  if (result.ok) {
    await touchProject({ reportId });
    refreshAll();
  }
  return result;
}

// ---------- Jira export (Phase 7) ----------

export type BugCopyResult =
  | { ok: true; summary: string; description: string; status: "DRAFT" | "READY" | "REPORTED"; number: number }
  | { ok: false; error: string };

/** Copy text built from the SAVED report (never from client data). */
export async function getBugCopyText(reportId: unknown): Promise<BugCopyResult> {
  if (!isId(reportId)) return { ok: false, error: REPORT_NOT_FOUND };
  try {
    const r = await prisma.bugReport.findUnique({
      where: { id: reportId },
      select: {
        number: true,
        status: true,
        environment: true,
        summary: true,
        preconditions: true,
        steps: true,
        actual: true,
        expected: true,
        additionalInfo: true,
        severity: true,
      },
    });
    if (!r) return { ok: false, error: REPORT_NOT_FOUND };
    return {
      ok: true,
      summary: bugSummaryText(r),
      description: bugDescriptionText(r),
      status: r.status,
      number: r.number,
    };
  } catch (e) {
    logError("getBugCopyText", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Ready → Reported to Jira, using the stored data and the existing rules. */
export async function markBugReported(reportId: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isId(reportId)) return { ok: false, error: REPORT_NOT_FOUND };
  try {
    const r = await prisma.bugReport.findUnique({
      where: { id: reportId },
      select: { status: true, summary: true, steps: true, actual: true, expected: true },
    });
    if (!r) return { ok: false, error: REPORT_NOT_FOUND };
    if (r.status === "REPORTED") return { ok: true };
    if (r.status !== "READY") return { ok: false, error: "Mark the report as Ready before reporting it to Jira" };
    const failing = failingRules(r);
    if (failing.length) return { ok: false, error: `Not ready yet — these rules fail: ${failing.join("; ")}` };
    await prisma.bugReport.update({ where: { id: reportId }, data: { status: "REPORTED" } });
    await touchProject({ reportId });
    refreshAll();
    return { ok: true };
  } catch (e) {
    logError("markBugReported", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}
