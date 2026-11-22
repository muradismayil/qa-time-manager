"use client";

import Link from "next/link";
import { Bug, Timer } from "lucide-react";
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
      className="mx-3 mt-6 block rounded-xl bg-white/5 px-3.5 py-3 text-xs ring-1 ring-white/10 transition-colors hover:bg-white/10"
    >
      <span className="flex items-center gap-1.5 font-medium text-emerald-300">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        {timer.kind === "BUG_REPORTING" ? <Bug aria-hidden className="h-3.5 w-3.5" /> : <Timer aria-hidden className="h-3.5 w-3.5" />}
        {timer.kind === "BUG_REPORTING" ? "Bug reporting" : "Timer running"}
      </span>
      <span className="mt-1 block truncate font-medium text-white">{timer.label}</span>
      <span className="block truncate text-slate-400">{timer.projectLabel}</span>
      <span className="mt-1.5 block font-mono text-lg leading-none font-semibold text-white tabular-nums">{formatClock(elapsed)}</span>
    </Link>
  );
}
