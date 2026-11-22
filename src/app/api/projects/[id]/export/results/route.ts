import { prisma } from "@/lib/prisma";
import {
  CATEGORY_LABELS,
  NO_CATEGORY_LABEL,
  SEVERITY_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
} from "@/lib/checklist/constants";
import { bugKey } from "@/lib/bugs/format";
import { csvFileName, csvResponse, toCsv } from "@/lib/csv";

const HEADER = [
  "Module",
  "Checklist type",
  "Text",
  "Expected result",
  "Severity",
  "Category",
  "Status",
  "Comment",
  "Actual result",
  "Bug key",
];

// GET /api/projects/[id]/export/results — every checklist item of the project.
export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[id]/export/results">) {
  const { id } = await ctx.params;
  const project = await prisma.project.findUnique({ where: { id }, select: { name: true, version: true } });
  if (!project) return new Response("Project not found", { status: 404 });

  const modules = await prisma.module.findMany({
    where: { projectId: id },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      name: true,
      checklistItems: {
        // Functional before GUI (enum order), then item position.
        orderBy: [{ checklistType: "asc" }, { position: "asc" }, { createdAt: "asc" }],
        select: {
          checklistType: true,
          text: true,
          expectedResult: true,
          severity: true,
          category: true,
          status: true,
          comment: true,
          actualResult: true,
          bugReport: { select: { number: true } },
        },
      },
    },
  });

  const rows = modules.flatMap((m) =>
    m.checklistItems.map((i) => [
      m.name,
      TYPE_LABELS[i.checklistType],
      i.text,
      i.expectedResult ?? "",
      SEVERITY_LABELS[i.severity],
      // Category = test design technique, Functional only.
      i.checklistType === "GUI" ? "" : i.category ? CATEGORY_LABELS[i.category] : NO_CATEGORY_LABEL,
      STATUS_LABELS[i.status],
      i.comment ?? "",
      i.actualResult ?? "",
      i.bugReport ? bugKey(i.bugReport.number) : "",
    ]),
  );

  return csvResponse(toCsv(HEADER, rows), csvFileName(project, "test-results"));
}
