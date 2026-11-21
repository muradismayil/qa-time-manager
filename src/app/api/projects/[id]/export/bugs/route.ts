import { prisma } from "@/lib/prisma";
import { SEVERITIES, SEVERITY_LABELS, TYPE_LABELS, type SeverityValue } from "@/lib/checklist/constants";
import { BUG_STATUSES, BUG_STATUS_LABELS, bugKey, type BugStatusValue } from "@/lib/bugs/format";
import { numberedSteps } from "@/lib/bugs/export";
import { csvFileName, csvResponse, toCsv } from "@/lib/csv";

const HEADER = [
  "Key",
  "Summary",
  "Severity",
  "Status",
  "Module",
  "Checklist type",
  "Environment",
  "Preconditions",
  "Steps",
  "Actual Result",
  "Expected Result",
  "Additional Information",
  "Created",
];

/** Comma-separated query values, kept only if they are allowed. */
function pick<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return [];
  return raw.split(",").filter((v): v is T => (allowed as readonly string[]).includes(v));
}

// GET /api/projects/[id]/export/bugs?status=READY,DRAFT&severity=MAJOR&module=<id>
// CSV of the bug reports shown in the list (same filters, re-applied here).
export async function GET(request: Request, ctx: RouteContext<"/api/projects/[id]/export/bugs">) {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const statuses = pick<BugStatusValue>(url.searchParams.get("status"), BUG_STATUSES);
  const severities = pick<SeverityValue>(url.searchParams.get("severity"), SEVERITIES);
  const moduleId = url.searchParams.get("module") || null;

  const project = await prisma.project.findUnique({ where: { id }, select: { name: true, version: true } });
  if (!project) return new Response("Project not found", { status: 404 });

  const reports = await prisma.bugReport.findMany({
    where: {
      projectId: id,
      ...(statuses.length ? { status: { in: statuses } } : {}),
      ...(severities.length ? { severity: { in: severities } } : {}),
      // The module filter only matches modules of this project.
      ...(moduleId ? { checklistItem: { module: { id: moduleId, projectId: id } } } : {}),
    },
    select: {
      number: true,
      summary: true,
      severity: true,
      status: true,
      environment: true,
      preconditions: true,
      steps: true,
      actual: true,
      expected: true,
      additionalInfo: true,
      createdAt: true,
      checklistItem: { select: { checklistType: true, module: { select: { name: true } } } },
    },
  });

  // Same order as the bug list: severity (Critical first), then number.
  reports.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || a.number - b.number);

  const rows = reports.map((r) => [
    bugKey(r.number),
    r.summary,
    SEVERITY_LABELS[r.severity],
    BUG_STATUS_LABELS[r.status],
    r.checklistItem.module.name,
    TYPE_LABELS[r.checklistItem.checklistType],
    r.environment,
    r.preconditions ?? "",
    numberedSteps(r.steps),
    r.actual,
    r.expected,
    r.additionalInfo ?? "",
    r.createdAt.toISOString().slice(0, 10),
  ]);

  return csvResponse(toCsv(HEADER, rows), csvFileName(project, "bugs"));
}
