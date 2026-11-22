import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  Bug,
  CalendarDays,
  Clock,
  Cpu,
  Download,
  GitBranch,
  Globe,
  Layers,
  Link as LinkIcon,
  Monitor,
  Pencil,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import DeleteProjectDialog from "@/components/projects/DeleteProjectDialog";
import NewVersionDialog from "@/components/projects/NewVersionDialog";
import { Breadcrumb, Button, Card, TypeBadge } from "@/components/ui";
import { getProjectDetail } from "@/lib/projects/queries";
import { getProjectTime } from "@/lib/planner/queries";
import ModuleList from "@/components/modules/ModuleList";
import TimeOverview from "@/components/time/TimeOverview";
import PlannerPanel from "@/components/time/PlannerPanel";
import { prisma } from "@/lib/prisma";
import { formatBudget, formatDate } from "@/lib/projects/format";
import { suggestNextVersion } from "@/lib/projects/version";

export const metadata: Metadata = { title: "Project · QA Time Manager" };

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <section className="mx-auto max-w-6xl">
      <Suspense fallback={<p className="mt-4 text-sm text-slate-400">Loading project…</p>}>
        <ProjectDetailView params={params} />
      </Suspense>
    </section>
  );
}

function Info({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
        <Icon aria-hidden className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{label}</dt>
        <dd className="mt-0.5 text-sm font-medium break-words text-slate-900">{children}</dd>
      </div>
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
      <div className="mb-3">
        <Breadcrumb items={[{ label: "Projects", href: "/projects" }, { label: `${p.name} v${p.version}` }]} />
      </div>

      <Card as="header" className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {p.name} <span className="font-normal text-slate-400">—</span> v{p.version}
              </h1>
              <TypeBadge type={p.type} />
            </div>
            {p.previousVersion && (
              <p className="mt-1.5 flex items-center gap-1 text-sm text-slate-500">
                <GitBranch aria-hidden className="h-3.5 w-3.5" />
                Created from{" "}
                <Link href={`/projects/${p.previousVersion.id}`} className="font-medium text-accent-700 hover:text-accent-600">
                  v{p.previousVersion.version}
                </Link>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button href={`/projects/${p.id}/bugs`} icon={Bug}>
              Bug reports
              <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{bugCount}</span>
            </Button>
            <Button href={`/api/projects/${p.id}/export/results`} download icon={Download}>
              Export test results CSV
            </Button>
            <Button href={`/projects/${p.id}/edit`} icon={Pencil}>
              Edit
            </Button>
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

        <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {p.type === "WEB" ? (
            <>
              <Info icon={Monitor} label="OS">{p.os}</Info>
              <Info icon={Globe} label="Browser">{p.browser}</Info>
            </>
          ) : (
            <>
              <Info icon={Smartphone} label="Device">{p.device}</Info>
              <Info icon={Cpu} label="OS">{p.os}</Info>
            </>
          )}
          {p.appUrl && (
            <Info icon={LinkIcon} label={p.type === "WEB" ? "Application URL" : "App link"}>
              <a href={p.appUrl} target="_blank" rel="noopener noreferrer" className="break-all text-accent-700 hover:text-accent-600">
                {p.appUrl}
              </a>
            </Info>
          )}
          <Info icon={CalendarDays} label="Deadline">{formatDate(p.deadline)}</Info>
          <Info icon={Clock} label="Time budget">{formatBudget(p.timeBudgetMinutes)}</Info>
          <Info icon={ShieldAlert} label="Bug reporting reserve">
            {p.bugReservePercent}% ({formatBudget(bugReserveMinutes)})
          </Info>
          {p.nextVersions.length > 0 && (
            <Info icon={GitBranch} label="Newer versions from this one">
              {p.nextVersions.map((v, i) => (
                <span key={v.id}>
                  {i > 0 && ", "}
                  <Link href={`/projects/${v.id}`} className="text-accent-700 hover:text-accent-600">
                    v{v.version}
                  </Link>
                </span>
              ))}
            </Info>
          )}
        </dl>
      </Card>

      <TimeOverview overview={time.overview} />
      <PlannerPanel
        projectId={p.id}
        testingMinutes={time.overview.testingMinutes}
        plannedTotalMinutes={time.overview.plannedTotalMinutes}
        order={time.order}
      />

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">
          <Layers aria-hidden className="h-5 w-5 text-accent-600" />
          Modules
        </h2>
        <ModuleList projectId={p.id} modules={modules} serverNow={time.serverNow} />
      </section>
    </>
  );
}
