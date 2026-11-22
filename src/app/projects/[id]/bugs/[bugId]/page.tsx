import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getBugEditorData } from "@/lib/bugs/queries";
import { bugKey } from "@/lib/bugs/format";
import BugEditor, { type BugBackLink } from "@/components/bugs/BugEditor";
import { TYPE_LABELS, TYPE_SLUGS } from "@/lib/checklist/constants";
import { Breadcrumb } from "@/components/ui";

export const metadata: Metadata = { title: "Bug report · QA Time Manager" };
// Server Actions on this page call the AI (Gemini, retry, Groq fallback:
// up to ~61 s with the timeouts in src/lib/ai/config.ts). Must be a literal.
export const maxDuration = 90;

export default function BugReportPage({ params, searchParams }: PageProps<"/projects/[id]/bugs/[bugId]">) {
  return (
    <section className="mx-auto max-w-6xl">
      <Suspense fallback={<p className="text-sm text-slate-400">Loading bug report…</p>}>
        <BugReportContent params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function BugReportContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; bugId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [{ id, bugId }, query] = await Promise.all([params, searchParams]);
  const data = await getBugEditorData(id, bugId);
  if (!data) notFound();
  const autoStartTimer = query.startTimer === "1";
  // `g` changes on Regenerate → the editor remounts with the new content.
  const generation = typeof query.g === "string" ? query.g : "0";

  // Origin: ?from=checklist → back to the checklist; otherwise (bug list,
  // direct link, timer badge, duplicate link) → back to the bug list.
  const projectHref = `/projects/${data.project.id}`;
  const projectLabel = `${data.project.name} v${data.project.version}`;
  const typeLabel = TYPE_LABELS[data.item.checklistType];
  const checklistHref = `${projectHref}/modules/${data.item.moduleId}/${TYPE_SLUGS[data.item.checklistType]}`;
  const fromChecklist = query.from === "checklist";
  const back: BugBackLink = fromChecklist
    ? { from: "checklist", href: `${checklistHref}?item=${data.item.id}`, label: `Back to ${data.item.moduleName} · ${typeLabel} checklist` }
    : { from: "bugs", href: `${projectHref}/bugs`, label: "Back to bug reports" };
  const crumbs = fromChecklist
    ? [
        { label: "Projects", href: "/projects" },
        { label: projectLabel, href: projectHref },
        { label: data.item.moduleName, href: projectHref },
        { label: typeLabel, href: checklistHref },
        { label: bugKey(data.number) },
      ]
    : [
        { label: "Projects", href: "/projects" },
        { label: projectLabel, href: projectHref },
        { label: "Bug reports", href: `${projectHref}/bugs` },
        { label: bugKey(data.number) },
      ];

  return (
    <>
      <div className="mb-3">
        <Breadcrumb items={crumbs} />
      </div>
      <BugEditor key={`${data.id}-${generation}`} data={data} autoStartTimer={autoStartTimer} generation={generation} back={back} />
    </>
  );
}
