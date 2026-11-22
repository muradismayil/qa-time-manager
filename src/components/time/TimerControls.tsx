"use client";

import { useState, useTransition } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import {
  finishModule,
  pauseTimer,
  startTimer,
  type TimerOptions,
  type TimerResult,
} from "@/app/projects/[id]/time-actions";
import type { TimerState } from "@/lib/checklist/queries";
import LongEntryDialog from "./LongEntryDialog";
import { CircleCheck, Pause, Play, Square } from "lucide-react";
import { Badge } from "@/components/ui";

type Action = "start" | "pause" | "finish";
type Pending =
  | { kind: "notRun"; action: Action; opts: TimerOptions; count: number }
  | { kind: "long"; action: Action; opts: TimerOptions; moduleName: string; minutes: number; previous: boolean };

const CALLS: Record<Action, (id: string, opts: TimerOptions) => Promise<TimerResult>> = {
  start: startTimer,
  pause: pauseTimer,
  finish: finishModule,
};

const btn =
  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-sm transition-colors disabled:opacity-50";

export default function TimerControls({
  moduleId,
  moduleName,
  state,
}: {
  moduleId: string;
  moduleName: string;
  state: TimerState;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, startTransition] = useTransition();
  const toast = useToast();

  function run(action: Action, opts: TimerOptions = {}) {
    setPending(null);
    startTransition(async () => {
      const res = await CALLS[action](moduleId, opts);
      if (res.ok) {
        if (res.pausedMessage) toast.success(res.pausedMessage);
        const done =
          action === "start"
            ? state === "finished"
              ? `Module '${moduleName}' reopened, timer started`
              : `Timer started for ${moduleName}`
            : action === "pause"
              ? `Timer paused for ${moduleName}`
              : `Module '${moduleName}' finished`;
        toast.success(done);
      } else if ("confirm" in res) {
        const c = res.confirm;
        if (c.kind === "notRun") setPending({ kind: "notRun", action, opts, count: c.count });
        else
          setPending({
            kind: "long",
            action,
            opts,
            moduleName: c.moduleName,
            minutes: c.minutes,
            previous: c.target === "previous",
          });
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {state === "finished" && (
        <Badge tone="emerald" icon={CircleCheck}>
          Finished
        </Badge>
      )}
      {state === "running" && (
        <span className="flex items-center gap-1.5 pr-1 text-xs font-medium text-emerald-700">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          Running
        </span>
      )}
      {state === "not-started" && (
        <button type="button" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`} disabled={busy} onClick={() => run("start")}>
          <Play aria-hidden className="h-3.5 w-3.5" /> Start
        </button>
      )}
      {(state === "paused" || state === "finished") && (
        <button type="button" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`} disabled={busy} onClick={() => run("start")}>
          <Play aria-hidden className="h-3.5 w-3.5" /> Resume
        </button>
      )}
      {state === "running" && (
        <button type="button" className={`${btn} border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100`} disabled={busy} onClick={() => run("pause")}>
          <Pause aria-hidden className="h-3.5 w-3.5" /> Pause
        </button>
      )}
      {(state === "running" || state === "paused") && (
        <button type="button" className={`${btn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`} disabled={busy} onClick={() => run("finish")}>
          <Square aria-hidden className="h-3 w-3" /> Finish
        </button>
      )}

      <ConfirmDialog
        open={pending?.kind === "notRun"}
        title="Finish module?"
        confirmLabel="Finish anyway"
        onConfirm={() => pending && run(pending.action, { ...pending.opts, confirmNotRun: true })}
        onCancel={() => setPending(null)}
      >
        <p>
          {pending?.kind === "notRun" ? pending.count : 0} items are not run yet. Finish anyway?
        </p>
      </ConfirmDialog>

      <LongEntryDialog
        open={pending?.kind === "long"}
        moduleName={pending?.kind === "long" ? pending.moduleName : ""}
        minutes={pending?.kind === "long" ? pending.minutes : 0}
        previous={pending?.kind === "long" ? pending.previous : false}
        onConfirm={(minutes) => pending && run(pending.action, { ...pending.opts, confirmedMinutes: minutes })}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
