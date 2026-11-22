"use client";

import Link from "next/link";
import { Button, IconButton, inputClass } from "@/components/ui";
import { ChevronDown, ChevronUp, CircleCheck, CircleX, Copy, ListChecks, Plus, Sparkles, Trash2 } from "lucide-react";
import { SEVERITY_LABELS, type SeverityValue } from "@/lib/checklist/constants";
import { STEP_MAX, STEPS_MAX, type ReadyRule } from "@/lib/bugs/validation";
import { bugKey } from "@/lib/bugs/format";
import type { DuplicateMatch } from "@/lib/bugs/similarity";

/** Ordered steps: edit, add, remove, reorder. */
export function StepsEditor({ steps, onChange }: { steps: string[]; onChange: (steps: string[]) => void }) {
  const set = (i: number, value: string) => onChange(steps.map((s, k) => (k === i ? value : s)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...steps];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      {steps.map((s, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-2 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 tabular-nums">{i + 1}</span>
          <input
            aria-label={`Step ${i + 1}`}
            className={inputClass}
            value={s}
            maxLength={STEP_MAX + 50}
            onChange={(e) => set(i, e.target.value)}
            placeholder={i === 0 ? "Open the … website: https://…" : "Click …"}
          />
          <div className="flex items-center">
            <IconButton label={`Move step ${i + 1} up`} icon={ChevronUp} disabled={i === 0} onClick={() => move(i, -1)} />
            <IconButton label={`Move step ${i + 1} down`} icon={ChevronDown} disabled={i === steps.length - 1} onClick={() => move(i, 1)} />
            <IconButton label={`Remove step ${i + 1}`} icon={Trash2} tone="danger" onClick={() => onChange(steps.filter((_, k) => k !== i))} />
          </div>
        </div>
      ))}
      <div className="pl-8">
        <Button size="sm" icon={Plus} disabled={steps.length >= STEPS_MAX} onClick={() => onChange([...steps, ""])}>
          Add step
        </Button>
      </div>
    </div>
  );
}

/**
 * Live ✓/✗ list of the Ready rules — shown only while a rule fails;
 * when all pass, just a small "Ready to submit" indicator.
 */
export function ReadyChecklist({ rules }: { rules: ReadyRule[] }) {
  if (rules.every((r) => r.ok))
    return (
      <p role="status" className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm font-medium text-emerald-800">
        <CircleCheck aria-hidden className="h-4 w-4 text-emerald-600" />
        Ready to submit
      </p>
    );
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 text-sm shadow-card">
      <p className="flex items-center gap-1.5 font-semibold text-slate-800">
        <ListChecks aria-hidden className="h-4 w-4 text-slate-400" />
        Before marking as Ready
      </p>
      <ul className="mt-2.5 space-y-1.5">
        {rules.map((r) => (
          <li key={r.rule} className={`flex items-start gap-2 ${r.ok ? "text-emerald-800" : "text-red-700"}`}>
            {r.ok ? (
              <CircleCheck aria-label="passed" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <CircleX aria-label="failed" className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            )}
            {r.rule}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DuplicateWarning({ projectId, duplicates }: { projectId: string; duplicates: DuplicateMatch[] }) {
  if (duplicates.length === 0) return null;
  return (
    <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {duplicates.slice(0, 3).map((d) => (
        <p key={d.id}>
          <Copy aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" />
          Possible duplicate of{" "}
          <Link href={`/projects/${projectId}/bugs/${d.id}`} className="font-semibold text-amber-950 hover:text-amber-700">
            {bugKey(d.number)}
          </Link>
          : {d.summary} <span className="text-amber-700">({Math.round(d.score * 100)}% similar)</span>
        </p>
      ))}
      <p className="mt-1 text-xs text-amber-700">This is a warning only — you can still save the report.</p>
    </div>
  );
}

export function SeveritySuggestion({
  suggested,
  reason,
  current,
  busy,
  onResolve,
}: {
  suggested: SeverityValue;
  reason: string | null;
  current: SeverityValue;
  busy: boolean;
  onResolve: (accept: boolean) => void;
}) {
  return (
    <div className="rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-sm text-accent-700">
      <p>
        <Sparkles aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" />
        <strong>AI suggests {SEVERITY_LABELS[suggested].toUpperCase()}</strong>
        {reason ? `: ${reason}` : ""}
      </p>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="primary" disabled={busy} onClick={() => onResolve(true)}>
          Accept
        </Button>
        <Button size="sm" disabled={busy} onClick={() => onResolve(false)}>
          Keep {SEVERITY_LABELS[current].toUpperCase()}
        </Button>
      </div>
    </div>
  );
}
