import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ProjectForm from "@/components/projects/ProjectForm";
import { getProjectDetail } from "@/lib/projects/queries";

export const metadata: Metadata = { title: "Edit project · QA Time Manager" };

export default function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  return (
    <section>
      <Suspense fallback={<p className="text-sm text-slate-400">Loading project…</p>}>
        <EditProject params={params} />
      </Suspense>
    </section>
  );
}

async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getProjectDetail(id);
  if (!p) notFound();

  return (
    <>
      <Link href={`/projects/${p.id}`} className="text-sm text-slate-500 hover:underline">
        ← {p.name} — v{p.version}
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-semibold">Edit project</h1>
      <ProjectForm
        mode="edit"
        projectId={p.id}
        initial={{
          name: p.name,
          type: p.type,
          version: p.version,
          os: p.os,
          browser: p.browser ?? "",
          device: p.device ?? "",
          appUrl: p.appUrl ?? "",
          deadline: p.deadline,
          budgetHours: String(Math.floor(p.timeBudgetMinutes / 60)),
          budgetMinutes: String(p.timeBudgetMinutes % 60),
          bugReservePercent: String(p.bugReservePercent),
        }}
      />
    </>
  );
}
