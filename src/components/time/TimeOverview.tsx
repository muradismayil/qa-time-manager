import { CircleAlert, Hourglass } from "lucide-react";
import { CardHeader } from "@/components/ui";
import type { TimeOverview as Overview } from "@/lib/planner/queries";
import { formatMinutes, progress } from "@/lib/planner/plan";
import { formatDate } from "@/lib/projects/format";

function Stat({ label, value, sub, tone, subTone }: { label: string; value: string; sub?: string; tone?: "red" | "amber"; subTone?: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`mt-1 text-lg font-semibold tabular-nums ${tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-slate-900"}`}>
        {value}
      </dd>
      {sub && <dd className={`text-xs ${subTone ?? "text-slate-500"}`}>{sub}</dd>}
    </div>
  );
}

/** Time overview card (server component; all numbers computed on the server). */
export default function TimeOverview({ overview: o }: { overview: Overview }) {
  const remaining = o.testingRemainingMinutes;
  const bug = progress(o.bugReserveMinutes, o.bugSpentMinutes);
  const bugTone = { "not-planned": "text-slate-500", green: "text-emerald-700", yellow: "text-amber-700", red: "font-medium text-red-700" }[bug.color];
  const days = o.daysUntilDeadline;
  const deadlineText =
    days > 1 ? `${days} days` : days === 1 ? "1 day" : days === 0 ? "Due today" : `${-days} days ago`;

  return (
    <section className="mt-6 rounded-xl border border-slate-200/80 bg-white p-6 shadow-card">
      <CardHeader title="Time overview" icon={Hourglass} subtitle="Budget, spent time and deadline for this project" />
      {days < 0 && (
        <p role="alert" className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
          <CircleAlert aria-hidden className="h-4 w-4" />
          Deadline passed {-days === 1 ? "1 day" : `${-days} days`} ago ({formatDate(o.deadline)}).
        </p>
      )}
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Total budget" value={formatMinutes(o.budgetMinutes)} />
        <Stat label="Testing time" value={formatMinutes(o.testingMinutes)} sub="budget − bug reserve" />
        <Stat
          label="Bug reserve"
          value={formatMinutes(o.bugReserveMinutes)}
          sub={`${formatMinutes(o.bugSpentMinutes)} spent · ${bug.label}`}
          subTone={bugTone}
        />
        <Stat label="Testing spent" value={formatMinutes(o.testingSpentMinutes)} />
        <Stat
          label="Testing remaining"
          value={remaining >= 0 ? formatMinutes(remaining) : `−${formatMinutes(-remaining)}`}
          sub={remaining < 0 ? "over the testing time" : undefined}
          tone={remaining < 0 ? "red" : undefined}
        />
        <Stat
          label="Until deadline"
          value={deadlineText}
          sub={formatDate(o.deadline)}
          tone={days < 0 ? "red" : days <= 1 ? "amber" : undefined}
        />
      </dl>
    </section>
  );
}
