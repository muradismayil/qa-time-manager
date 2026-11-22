import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { failedItemsWithoutReport, getBugList } from "@/lib/bugs/queries";
import BugList from "@/components/bugs/BugList";
import BatchGenerate from "@/components/bugs/BatchGenerate";
import { Breadcrumb, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Bug reports · QA Time Manager" };
// Server Actions on this page call the AI (Gemini, retry, Groq fallback:
// up to ~61 s with the timeouts in src/lib/ai/config.ts). Must be a literal.
export const maxDuration = 90;

export default function BugsPage({ params }: PageProps<"/projects/[id]/bugs">) {
  return (
    <section className="mx-auto max-w-6xl">
      <Suspense fallback={<p className="text-sm text-slate-400">Loading bug reports…</p>}>
        <BugsContent params={params} />
      </Suspense>
    </section>
  );
}

async function BugsContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const project = await prisma.project.findUnique({ where: { id }, select: { id: true, name: true, version: true } });
  if (!project) notFound();
  const [bugs, missing] = await Promise.all([getBugList(id), failedItemsWithoutReport(id)]);

  return (
    <>
      <PageHeader
        title="Bug reports"
        subtitle={`${bugs.length} ${bugs.length === 1 ? "report" : "reports"} · sorted by severity (Critical first)`}
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Projects", href: "/projects" },
              { label: `${project.name} v${project.version}`, href: `/projects/${project.id}` },
              { label: "Bug reports" },
            ]}
          />
        }
      />
      <BatchGenerate items={missing} />
      <BugList projectId={project.id} bugs={bugs} />
    </>
  );
}
