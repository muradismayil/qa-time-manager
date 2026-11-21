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
  "rounded-md border px-2.5 py-1 text-xs font-medium disabled:opacity-50";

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
        if (res.pausedModule) toast.success(`Paused timer for module ${res.pausedModule}`);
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
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
          Finished ✓
        </span>
      )}
      {state === "running" && (
        <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Running
        </span>
      )}
      {state === "not-started" && (
        <button type="button" className={`${btn} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`} disabled={busy} onClick={() => run("start")}>
          ▶ Start
        </button>
      )}
      {(state === "paused" || state === "finished") && (
        <button type="button" className={`${btn} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`} disabled={busy} onClick={() => run("start")}>
          ▶ Resume
        </button>
      )}
      {state === "running" && (
        <button type="button" className={`${btn} border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100`} disabled={busy} onClick={() => run("pause")}>
          ❚❚ Pause
        </button>
      )}
      {(state === "running" || state === "paused") && (
        <button type="button" className={`${btn} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`} disabled={busy} onClick={() => run("finish")}>
          ■ Finish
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
