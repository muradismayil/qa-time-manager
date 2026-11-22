import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ProjectForm from "@/components/projects/ProjectForm";
import { Breadcrumb, PageHeader } from "@/components/ui";
import type { ProjectFormValues } from "@/lib/projects/validation";
import { getProjectDetail } from "@/lib/projects/queries";

export const metadata: Metadata = { title: "Edit project · QA Time Manager" };

export default function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  return (
    <section className="mx-auto max-w-5xl">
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

  const initial: ProjectFormValues = {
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
  };

  return (
    <>
      <PageHeader
        title="Edit project"
        subtitle={`${p.name} — v${p.version}`}
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Projects", href: "/projects" },
              { label: `${p.name} v${p.version}`, href: `/projects/${p.id}` },
              { label: "Edit" },
            ]}
          />
        }
      />
      {/* key = saved values → a fresh form after every save */}
      <ProjectForm key={JSON.stringify(initial)} mode="edit" projectId={p.id} initial={initial} />
    </>
  );
}
