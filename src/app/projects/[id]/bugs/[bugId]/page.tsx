import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getBugEditorData } from "@/lib/bugs/queries";
import { bugKey } from "@/lib/bugs/format";
import BugEditor from "@/components/bugs/BugEditor";
import { Breadcrumb } from "@/components/ui";

export const metadata: Metadata = { title: "Bug report · QA Time Manager" };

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

  return (
    <>
      <div className="mb-3">
        <Breadcrumb
          items={[
            { label: "Projects", href: "/projects" },
            { label: `${data.project.name} v${data.project.version}`, href: `/projects/${data.project.id}` },
            { label: "Bug reports", href: `/projects/${data.project.id}/bugs` },
            { label: bugKey(data.number) },
          ]}
        />
      </div>
      <BugEditor key={`${data.id}-${generation}`} data={data} autoStartTimer={autoStartTimer} generation={generation} />
    </>
  );
}
