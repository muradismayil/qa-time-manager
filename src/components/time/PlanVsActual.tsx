"use client";

import type { ModuleTime } from "@/lib/checklist/queries";
import { formatMinutes, progress } from "@/lib/planner/plan";
import { formatClock, useServerNow } from "./useServerNow";

const COLORS = {
  "not-planned": "bg-slate-100 text-slate-600",
  green: "bg-emerald-100 text-emerald-800",
  yellow: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
} as const;

/** Planned vs actual chip; ticks live while the module's timer runs. */
export default function PlanVsActual({ time, serverNow }: { time: ModuleTime; serverNow: string }) {
  const now = useServerNow(serverNow, 1000);
  const runningSeconds = time.runningStartedAt
    ? Math.max(0, (now - Date.parse(time.runningStartedAt)) / 1000)
    : 0;
  const spentSeconds = time.closedSeconds + runningSeconds;
  const actualMinutes = Math.floor(spentSeconds / 60);
  const p = progress(time.plannedMinutes, actualMinutes);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-slate-600">
        Spent{" "}
        <strong className="tabular-nums">
          {time.runningStartedAt ? formatClock(spentSeconds) : formatMinutes(actualMinutes)}
        </strong>
        {time.plannedMinutes !== null && (
          <>
            {" "}
            of <strong>{formatMinutes(time.plannedMinutes)}</strong>
          </>
        )}
      </span>
      <span className={`rounded-full px-2 py-0.5 font-medium ${COLORS[p.color]}`}>{p.label}</span>
    </div>
  );
}
