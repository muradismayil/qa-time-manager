"use client";

import Link from "next/link";
import type { RunningTimer } from "@/lib/planner/queries";
import { formatClock, useServerNow } from "./useServerNow";

/** Sidebar indicator of the single running timer. */
export default function RunningTimerBadge({ timer }: { timer: RunningTimer }) {
  const now = useServerNow(timer.serverNow, 1000);
  const elapsed = (now - Date.parse(timer.startedAt)) / 1000;
  return (
    <Link
      href={timer.href}
      title={`${timer.projectLabel} — open`}
      className="mx-3 mt-4 block rounded-md border border-emerald-700 bg-emerald-900/40 px-3 py-2 text-xs hover:bg-emerald-900/70"
    >
      <span className="flex items-center gap-1.5 font-medium text-emerald-300">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />{" "}
        {timer.kind === "BUG_REPORTING" ? "Bug reporting" : "Timer running"}
      </span>
      <span className="mt-1 block truncate font-medium text-white">{timer.label}</span>
      <span className="block truncate text-slate-400">{timer.projectLabel}</span>
      <span className="mt-1 block font-mono text-sm text-white tabular-nums">{formatClock(elapsed)}</span>
    </Link>
  );
}
