import "server-only";
import { prisma } from "@/lib/prisma";
import { findDuplicates, type DuplicateMatch } from "./similarity";
import type { BugStatusValue } from "./format";
import type { ChecklistTypeValue, SeverityValue } from "@/lib/checklist/constants";

export type BugListItem = {
  id: string;
  number: number;
  summary: string;
  severity: SeverityValue;
  status: BugStatusValue;
  moduleId: string;
  moduleName: string;
};

export async function getBugList(projectId: string): Promise<BugListItem[]> {
  const rows = await prisma.bugReport.findMany({
    where: { projectId },
    orderBy: { number: "asc" },
    select: {
      id: true,
      number: true,
      summary: true,
      severity: true,
      status: true,
      checklistItem: { select: { module: { select: { id: true, name: true } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    summary: r.summary,
    severity: r.severity,
    status: r.status,
    moduleId: r.checklistItem.module.id,
    moduleName: r.checklistItem.module.name,
  }));
}

export type FailedItemWithoutReport = { id: string; text: string; moduleName: string };

/** FAIL items with an actual result and no bug report yet. */
export async function failedItemsWithoutReport(projectId: string): Promise<FailedItemWithoutReport[]> {
  const items = await prisma.checklistItem.findMany({
    where: {
      status: "FAIL",
      actualResult: { not: null },
      bugReport: null,
      module: { projectId },
    },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { id: true, text: true, actualResult: true, module: { select: { name: true } } },
  });
  return items
    .filter((i) => (i.actualResult ?? "").trim().length > 0)
    .map((i) => ({ id: i.id, text: i.text, moduleName: i.module.name }));
}

/** Other reports in the project similar to the given summary + actual result. */
export async function duplicatesFor(
  projectId: string,
  excludeId: string | null,
  target: { summary: string; actual: string },
): Promise<DuplicateMatch[]> {
  const others = await prisma.bugReport.findMany({
    where: { projectId, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    select: { id: true, number: true, summary: true, actual: true },
  });
  return findDuplicates(target, others);
}

export type BugEditorData = {
  id: string;
  number: number;
  status: BugStatusValue;
  provider: string | null;
  manuallyEdited: boolean;
  fields: {
    environment: string;
    summary: string;
    preconditions: string;
    steps: string[];
    actual: string;
    expected: string;
    additionalInfo: string;
    severity: SeverityValue;
  };
  aiSuggestedSeverity: SeverityValue | null;
  aiSeverityReason: string | null;
  itemSeverity: SeverityValue;
  item: {
    id: string;
    text: string;
    status: string;
    checklistType: ChecklistTypeValue;
    moduleId: string;
    moduleName: string;
  };
  project: { id: string; name: string; version: string };
  projectType: "WEB" | "MOBILE";
  /** A BUG_REPORTING entry for this report is open (e.g. after a reload). */
  timerRunning: boolean;
  duplicates: DuplicateMatch[];
};

export async function getBugEditorData(projectId: string, bugId: string): Promise<BugEditorData | null> {
  const r = await prisma.bugReport.findUnique({
    where: { id: bugId },
    include: {
      project: { select: { id: true, name: true, version: true, type: true } },
      checklistItem: {
        select: {
          id: true,
          text: true,
          status: true,
          severity: true,
          checklistType: true,
          module: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!r || r.projectId !== projectId) return null;
  return {
    id: r.id,
    number: r.number,
    status: r.status,
    provider: r.provider,
    manuallyEdited: r.manuallyEdited,
    fields: {
      environment: r.environment,
      summary: r.summary,
      preconditions: r.preconditions ?? "",
      steps: r.steps,
      actual: r.actual,
      expected: r.expected,
      additionalInfo: r.additionalInfo ?? "",
      severity: r.severity,
    },
    aiSuggestedSeverity: r.aiSuggestedSeverity,
    aiSeverityReason: r.aiSeverityReason,
    itemSeverity: r.checklistItem.severity,
    item: {
      id: r.checklistItem.id,
      text: r.checklistItem.text,
      status: r.checklistItem.status,
      checklistType: r.checklistItem.checklistType,
      moduleId: r.checklistItem.module.id,
      moduleName: r.checklistItem.module.name,
    },
    project: r.project,
    projectType: r.project.type,
    timerRunning: !!(await prisma.timeEntry.findFirst({
      where: { bugReportId: r.id, kind: "BUG_REPORTING", endedAt: null },
      select: { id: true },
    })),
    duplicates: await duplicatesFor(projectId, r.id, { summary: r.summary, actual: r.actual }),
  };
}
