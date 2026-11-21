import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getBugEditorData } from "@/lib/bugs/queries";
import { bugKey } from "@/lib/bugs/format";
import BugEditor from "@/components/bugs/BugEditor";

export const metadata: Metadata = { title: "Bug report · QA Time Manager" };

export default function BugReportPage({ params, searchParams }: PageProps<"/projects/[id]/bugs/[bugId]">) {
  return (
    <section className="max-w-6xl">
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
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
        <Link href="/projects" className="hover:underline">
          Projects
        </Link>
        <span>/</span>
        <Link href={`/projects/${data.project.id}`} className="hover:underline">
          {data.project.name} v{data.project.version}
        </Link>
        <span>/</span>
        <Link href={`/projects/${data.project.id}/bugs`} className="hover:underline">
          Bug reports
        </Link>
        <span>/</span>
        <span className="font-medium text-slate-900">{bugKey(data.number)}</span>
      </nav>
      <BugEditor key={`${data.id}-${generation}`} data={data} autoStartTimer={autoStartTimer} generation={generation} />
    </>
  );
}
