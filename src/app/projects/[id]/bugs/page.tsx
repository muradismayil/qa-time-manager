import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { failedItemsWithoutReport, getBugList } from "@/lib/bugs/queries";
import BugList from "@/components/bugs/BugList";
import BatchGenerate from "@/components/bugs/BatchGenerate";

export const metadata: Metadata = { title: "Bug reports · QA Time Manager" };

export default function BugsPage({ params }: PageProps<"/projects/[id]/bugs">) {
  return (
    <section className="max-w-5xl">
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
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
        <Link href="/projects" className="hover:underline">
          Projects
        </Link>
        <span>/</span>
        <Link href={`/projects/${project.id}`} className="hover:underline">
          {project.name} v{project.version}
        </Link>
        <span>/</span>
        <span className="font-medium text-slate-900">Bug reports</span>
      </nav>
      <h1 className="mt-2 text-2xl font-semibold">Bug reports</h1>
      <p className="mt-1 text-sm text-slate-500">
        {bugs.length} {bugs.length === 1 ? "report" : "reports"} · sorted by severity (Critical first)
      </p>
      <BatchGenerate items={missing} />
      <BugList projectId={project.id} bugs={bugs} />
    </>
  );
}
