import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button, EmptyState } from "@/components/ui";
import { Bug, CircleCheck, LayoutDashboard, Lightbulb, ListChecks, PlayCircle, Plus, ShieldAlert, Timer, type LucideIcon } from "lucide-react";
import ProjectSelect from "@/components/dashboard/ProjectSelect";
import { BarChart, GroupedBarChart, StackedBarChart } from "@/components/dashboard/charts";
import { getDashboard, listDashboardProjects, type DashboardData } from "@/lib/dashboard/queries";
import {
  ACTUAL_COLOR,
  BUG_STATUS_COLORS,
  OVER_PLAN_COLOR,
  PLANNED_COLOR,
  SEVERITY_COLORS,
  STATUS_COLORS,
} from "@/lib/dashboard/colors";
import { SEVERITIES, SEVERITY_LABELS, STATUS_LABELS } from "@/lib/checklist/constants";
import { BUG_STATUSES, BUG_STATUS_LABELS } from "@/lib/bugs/format";
import { formatMinutes, progress } from "@/lib/planner/plan";

export const metadata: Metadata = { title: "Dashboard · QA Time Manager" };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <section className="mx-auto max-w-6xl">
      <Suspense fallback={<p className="text-sm text-slate-400">Loading dashboard…</p>}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

async function DashboardContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [query, options] = await Promise.all([searchParams, listDashboardProjects()]);

  if (options.length === 0)
    return (
      <>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <div className="mt-6">
          <EmptyState
            icon={LayoutDashboard}
            title="No projects yet"
            text="Create a project to see testing statistics here."
            action={
              <Button href="/projects/new" variant="primary" icon={Plus}>
                Create project
              </Button>
            }
          />
        </div>
      </>
    );

  const requested = typeof query.project === "string" ? query.project : null;
  // Default: most recently updated project (first option).
  const selected = options.find((o) => o.id === requested) ?? options[0];
  const data = await getDashboard(selected.id);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">All numbers are calculated on the server from the saved data.</p>
        </div>
        <ProjectSelect options={options} value={selected.id} />
      </div>
      {data ? <DashboardBody data={data} /> : <p className="mt-6 text-sm text-slate-500">Project not found.</p>}
    </>
  );
}

function Kpi({ label, value, sub, tone, icon: Icon }: { label: string; value: string; sub?: string; tone?: string; icon: LucideIcon }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-card">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-accent-50 text-accent-600">
          <Icon aria-hidden className="h-3.5 w-3.5" />
        </span>
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${tone ?? "text-slate-500"}`}>{sub}</p>}
    </div>
  );
}

const TONE = { "not-planned": "text-slate-500", green: "text-emerald-700", yellow: "text-amber-700", red: "font-medium text-red-700" } as const;

function DashboardBody({ data }: { data: DashboardData }) {
  const { kpi, insights } = data;
  const testing = progress(kpi.testingMinutes, kpi.testingSpentMinutes);
  const bug = progress(kpi.bugReserveMinutes, kpi.bugSpentMinutes);

  return (
    <div className="mt-6 space-y-6">
      <p className="text-sm text-slate-600">
        <Link href={`/projects/${data.project.id}`} className="inline-flex items-center gap-1 font-medium text-accent-700 hover:text-accent-600">
          {data.project.name} — v{data.project.version}
        </Link>
      </p>

      {/* KPI tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Kpi icon={ListChecks} label="Checklist items" value={String(kpi.items)} />
        <Kpi icon={PlayCircle} label="Executed" value={pct(kpi.executedPct)} sub={`${kpi.executed} of ${kpi.items} items`} />
        <Kpi icon={CircleCheck} label="Pass rate" value={pct(kpi.passRate)} sub={`${kpi.pass} pass of ${kpi.executed} executed`} />
        <Kpi icon={Bug} label="Bug reports" value={String(kpi.bugs)} />
        <Kpi
          icon={Timer}
          label="Testing time"
          value={formatMinutes(kpi.testingSpentMinutes)}
          sub={`of ${formatMinutes(kpi.testingMinutes)} · ${testing.label}`}
          tone={TONE[testing.color]}
        />
        <Kpi
          icon={ShieldAlert}
          label="Bug reporting time"
          value={formatMinutes(kpi.bugSpentMinutes)}
          sub={`of ${formatMinutes(kpi.bugReserveMinutes)} reserve · ${bug.label}`}
          tone={TONE[bug.color]}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-4 xl:grid-cols-2">
        <BarChart
          title="Bugs by severity"
          subtitle="Critical → Enhancement"
          xLabel="Severity"
          yLabel="Bug reports"
          emptyText="No bug reports yet"
          bars={SEVERITIES.map((s) => ({ label: SEVERITY_LABELS[s], value: data.bugsBySeverity[s], color: SEVERITY_COLORS[s] }))}
        />
        <BarChart
          title="Checklist item status"
          subtitle="All Functional and GUI items"
          xLabel="Status"
          yLabel="Items"
          emptyText="No checklist items yet"
          bars={(["PASS", "FAIL", "BLOCKED", "SKIPPED", "NOT_RUN"] as const).map((s) => ({
            label: STATUS_LABELS[s],
            value: data.itemStatus[s],
            color: STATUS_COLORS[s],
          }))}
        />
        <GroupedBarChart
          title="Planned vs actual time per module"
          subtitle="Over-plan modules are highlighted"
          xLabel="Module"
          yLabel="Time"
          emptyText="No planned or tracked time yet"
          groups={data.modules.map((m) => ({ label: m.name, planned: m.plannedMinutes, actual: m.spentMinutes, over: m.over }))}
          colors={{ planned: PLANNED_COLOR, actual: ACTUAL_COLOR, over: OVER_PLAN_COLOR }}
          format={formatMinutes}
        />
        <BarChart
          title="Bug report status"
          subtitle="Draft → Ready → Reported to Jira"
          xLabel="Status"
          yLabel="Bug reports"
          emptyText="No bug reports yet"
          bars={BUG_STATUSES.map((s) => ({ label: BUG_STATUS_LABELS[s], value: data.bugStatus[s], color: BUG_STATUS_COLORS[s] }))}
        />
      </div>

      {/* Insights */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Lightbulb aria-hidden className="h-4 w-4 text-amber-500" />
          Insights
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-700">
          <li>
            <span className="font-medium">Average time per bug report: </span>
            {insights.avgBugReportMinutes === null
              ? "No tracked bug reporting time yet"
              : `${formatMinutes(insights.avgBugReportMinutes)} (${insights.trackedReports} ${insights.trackedReports === 1 ? "report" : "reports"} with tracked time)`}
          </li>
          <li>
            <span className="font-medium">Module with the most bugs: </span>
            {insights.mostBugs
              ? `${insights.mostBugs.names.join(", ")} (${insights.mostBugs.count} ${insights.mostBugs.count === 1 ? "bug" : "bugs"})`
              : "No bug reports yet"}
          </li>
          <li>
            <span className="font-medium">Modules over plan: </span>
            {insights.overPlan.length
              ? insights.overPlan.map((m) => `${m.name} (+${formatMinutes(m.overBy)})`).join(", ")
              : "None"}
          </li>
        </ul>
      </section>

      {/* Version comparison */}
      {data.versions.length > 1 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Version comparison — {data.project.name}</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2 font-medium">Version</th>
                  {SEVERITIES.map((s) => (
                    <th key={s} className="px-3 py-2 font-medium">
                      {SEVERITY_LABELS[s]}
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium">Total bugs</th>
                  <th className="px-3 py-2 font-medium">Pass rate</th>
                  <th className="px-3 py-2 font-medium">Testing spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {data.versions.map((v) => (
                  <tr key={v.id} className={v.current ? "bg-sky-50/60 font-medium" : ""}>
                    <td className="px-4 py-2">
                      <Link href={`/dashboard?project=${v.id}`} className="font-medium text-accent-700 hover:text-accent-600">
                        v{v.version}
                      </Link>
                      {v.current && <span className="ml-1 text-xs text-sky-700">(current)</span>}
                    </td>
                    {SEVERITIES.map((s) => (
                      <td key={s} className="px-3 py-2">
                        {v.bugsBySeverity[s]}
                      </td>
                    ))}
                    <td className="px-3 py-2">{v.totalBugs}</td>
                    <td className="px-3 py-2">{pct(v.passRate)}</td>
                    <td className="px-3 py-2">{formatMinutes(v.testingSpentMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StackedBarChart
            title="Bugs by severity per version"
            subtitle="Versions sorted numerically"
            xLabel="Version"
            yLabel="Bug reports"
            emptyText="No bug reports in any version yet"
            stacks={data.versions.map((v) => ({ label: `v${v.version}`, values: v.bugsBySeverity }))}
            series={SEVERITIES.map((s) => ({ key: s, label: SEVERITY_LABELS[s], color: SEVERITY_COLORS[s] }))}
          />
        </section>
      )}
    </div>
  );
}
