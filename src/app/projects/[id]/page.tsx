import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import DeleteProjectDialog from "@/components/projects/DeleteProjectDialog";
import NewVersionDialog from "@/components/projects/NewVersionDialog";
import { TypeBadge, buttonClass } from "@/components/ui";
import { getProjectDetail } from "@/lib/projects/queries";
import { getProjectTime } from "@/lib/planner/queries";
import ModuleList from "@/components/modules/ModuleList";
import TimeOverview from "@/components/time/TimeOverview";
import PlannerPanel from "@/components/time/PlannerPanel";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatBudget, formatDate } from "@/lib/projects/format";
import { suggestNextVersion } from "@/lib/projects/version";

export const metadata: Metadata = { title: "Project · QA Time Manager" };

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <section className="max-w-5xl">
      <Link href="/projects" className="text-sm text-slate-500 hover:underline">
        ← Projects
      </Link>
      <Suspense fallback={<p className="mt-4 text-sm text-slate-400">Loading project…</p>}>
        <ProjectDetailView params={params} />
      </Suspense>
    </section>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

async function ProjectDetailView({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const p = await getProjectDetail(id);
  if (!p) notFound();
  const time = await getProjectTime(p.id);
  if (!time) notFound();
  const modules = time.modules;
  const bugCount = await prisma.bugReport.count({ where: { projectId: p.id } });

  const bugReserveMinutes = time.overview.bugReserveMinutes;

  return (
    <>
      <header className="mt-2 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold">
                {p.name} — v{p.version}
              </h1>
              <TypeBadge type={p.type} />
            </div>
            {p.previousVersion && (
              <p className="mt-1 text-sm text-slate-500">
                Created from{" "}
                <Link href={`/projects/${p.previousVersion.id}`} className="underline">
                  v{p.previousVersion.version}
                </Link>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/projects/${p.id}/bugs`} className={buttonClass.secondary}>
              Bug reports ({bugCount})
            </Link>
            <a href={`/api/projects/${p.id}/export/results`} download className={buttonClass.secondary}>
              Export test results CSV
            </a>
            <Link href={`/projects/${p.id}/edit`} className={buttonClass.secondary}>
              Edit
            </Link>
            <NewVersionDialog
              source={p}
              suggestedVersion={suggestNextVersion(p.version, p.allVersions)}
              existingVersions={p.allVersions}
            />
            <DeleteProjectDialog
              id={p.id}
              name={p.name}
              version={p.version}
              copiedVersions={p.nextVersions.map((v) => v.version)}
            />
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          {p.type === "WEB" ? (
            <>
              <Info label="OS">{p.os}</Info>
              <Info label="Browser">{p.browser}</Info>
            </>
          ) : (
            <>
              <Info label="Device">{p.device}</Info>
              <Info label="OS">{p.os}</Info>
            </>
          )}
          {p.appUrl && (
            <Info label={p.type === "WEB" ? "Application URL" : "App link"}>
              <a href={p.appUrl} target="_blank" rel="noopener noreferrer" className="break-all underline">
                {p.appUrl}
              </a>
            </Info>
          )}
          <Info label="Deadline">{formatDate(p.deadline)}</Info>
          <Info label="Time budget">{formatBudget(p.timeBudgetMinutes)}</Info>
          <Info label="Bug reporting reserve">
            {p.bugReservePercent}% ({formatBudget(bugReserveMinutes)})
          </Info>
          {p.nextVersions.length > 0 && (
            <Info label="Newer versions from this one">
              {p.nextVersions.map((v, i) => (
                <span key={v.id}>
                  {i > 0 && ", "}
                  <Link href={`/projects/${v.id}`} className="underline">
                    v{v.version}
                  </Link>
                </span>
              ))}
            </Info>
          )}
        </dl>
      </header>

      <TimeOverview overview={time.overview} />
      <PlannerPanel
        projectId={p.id}
        testingMinutes={time.overview.testingMinutes}
        plannedTotalMinutes={time.overview.plannedTotalMinutes}
        order={time.order}
      />

      <section className="mt-6">
        <h2 className="text-lg font-semibold">Modules</h2>
        <ModuleList projectId={p.id} modules={modules} serverNow={time.serverNow} />
      </section>
    </>
  );
}
