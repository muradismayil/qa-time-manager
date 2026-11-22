import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, ChevronRight, Clock, FolderKanban, Monitor, Plus } from "lucide-react";
import { Button, EmptyState, PageHeader, TypeBadge } from "@/components/ui";
import { listProjectGroups } from "@/lib/projects/queries";
import { environmentSummary, formatBudget, formatDate } from "@/lib/projects/format";

export const metadata: Metadata = { title: "Projects · QA Time Manager" };

export default function ProjectsPage() {
  return (
    <section className="mx-auto max-w-5xl">
      <PageHeader
        title="Projects"
        subtitle="Versions of the same project are grouped together, newest first."
        actions={
          <Button href="/projects/new" variant="primary" icon={Plus}>
            Create project
          </Button>
        }
      />
      <Suspense fallback={<p className="text-sm text-slate-400">Loading projects…</p>}>
        <ProjectList />
      </Suspense>
    </section>
  );
}

async function ProjectList() {
  const groups = await listProjectGroups();

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="No projects yet"
        text="Create your first project to start planning your testing time."
        action={
          <Button href="/projects/new" variant="primary" icon={Plus}>
            Create project
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group[0].name} aria-label={group[0].name}>
          <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
            {group[0].name}
            <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-600">
              {group.length} {group.length === 1 ? "version" : "versions"}
            </span>
          </h2>
          <ul className="space-y-2">
            {group.map((p) => (
              // Whole row is clickable: the name link stretches over the card
              // (keyboard: Tab to the link, Enter opens it).
              <li
                key={p.id}
                className="group relative flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-card transition-all hover:border-accent-200 hover:shadow-pop"
              >
                <div className="min-w-48 flex-1">
                  <Link
                    href={`/projects/${p.id}`}
                    className="stretched-link font-semibold text-slate-900 after:absolute after:inset-0 after:rounded-xl group-hover:text-accent-700 focus-visible:outline-none"
                  >
                    {p.name} <span className="font-normal text-slate-400">—</span> v{p.version}
                  </Link>
                </div>
                <TypeBadge type={p.type} />
                <span className="flex w-52 items-center gap-1.5 text-sm text-slate-600">
                  <Monitor aria-hidden className="h-4 w-4 text-slate-400" />
                  <span className="truncate">{environmentSummary(p)}</span>
                </span>
                <span className="flex w-32 items-center gap-1.5 text-sm text-slate-600">
                  <CalendarDays aria-hidden className="h-4 w-4 text-slate-400" />
                  {formatDate(p.deadline)}
                </span>
                <span className="flex w-20 items-center gap-1.5 text-sm text-slate-600">
                  <Clock aria-hidden className="h-4 w-4 text-slate-400" />
                  {formatBudget(p.timeBudgetMinutes)}
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-500" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
