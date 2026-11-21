import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TypeBadge, buttonClass } from "@/components/ui";
import { listProjectGroups } from "@/lib/projects/queries";
import { environmentSummary, formatBudget, formatDate } from "@/lib/projects/format";

export const metadata: Metadata = { title: "Projects · QA Time Manager" };

export default function ProjectsPage() {
  return (
    <section className="max-w-5xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">
            Versions of the same project are grouped together, newest first.
          </p>
        </div>
        <Link href="/projects/new" className={buttonClass.primary}>
          Create project
        </Link>
      </div>
      <Suspense fallback={<p className="mt-8 text-sm text-slate-400">Loading projects…</p>}>
        <ProjectList />
      </Suspense>
    </section>
  );
}

async function ProjectList() {
  const groups = await listProjectGroups();

  if (groups.length === 0) {
    return (
      <div className="mt-8 rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center">
        <p className="font-medium text-slate-700">No projects yet</p>
        <p className="mt-1 text-sm text-slate-500">
          Create your first project to start planning your testing time.
        </p>
        <Link href="/projects/new" className={`${buttonClass.primary} mt-5`}>
          Create project
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6 overflow-hidden rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-4 py-3 font-medium">Project</th>
            <th className="px-4 py-3 font-medium">Type</th>
            <th className="px-4 py-3 font-medium">Environment</th>
            <th className="px-4 py-3 font-medium">Deadline</th>
            <th className="px-4 py-3 font-medium">Time budget</th>
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group[0].name} className="border-t-2 border-slate-200">
            {group.map((p, i) => (
              <tr key={p.id} className={`hover:bg-slate-50 ${i > 0 ? "border-t border-slate-100" : ""}`}>
                <td className="px-4 py-3">
                  <Link href={`/projects/${p.id}`} className="font-medium text-slate-900 hover:underline">
                    {p.name} — v{p.version}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <TypeBadge type={p.type} />
                </td>
                <td className="px-4 py-3 text-slate-600">{environmentSummary(p)}</td>
                <td className="px-4 py-3 text-slate-600">{formatDate(p.deadline)}</td>
                <td className="px-4 py-3 text-slate-600">{formatBudget(p.timeBudgetMinutes)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
