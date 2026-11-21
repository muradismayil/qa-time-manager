"use client";

import Link from "next/link";
import { inputClass } from "@/components/ui";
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
  const iconBtn = "rounded border border-slate-200 px-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-30";
  return (
    <div className="space-y-2">
      {steps.map((s, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-2 w-6 text-right text-sm text-slate-500 tabular-nums">{i + 1}.</span>
          <input
            aria-label={`Step ${i + 1}`}
            className={inputClass}
            value={s}
            maxLength={STEP_MAX + 50}
            onChange={(e) => set(i, e.target.value)}
            placeholder={i === 0 ? "Open the … website: https://…" : "Click …"}
          />
          <div className="flex flex-col gap-0.5">
            <button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move step ${i + 1} up`}>
              ▲
            </button>
            <button type="button" className={iconBtn} disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={`Move step ${i + 1} down`}>
              ▼
            </button>
          </div>
          <button type="button" className="mt-2 text-xs text-red-600 hover:text-red-800" onClick={() => onChange(steps.filter((_, k) => k !== i))} aria-label={`Remove step ${i + 1}`}>
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="ml-8 text-sm font-medium text-slate-700 underline disabled:opacity-40"
        disabled={steps.length >= STEPS_MAX}
        onClick={() => onChange([...steps, ""])}
      >
        + Add step
      </button>
    </div>
  );
}

/** Live ✓/✗ list of the Ready rules. */
export function ReadyChecklist({ rules }: { rules: ReadyRule[] }) {
  const allOk = rules.every((r) => r.ok);
  return (
    <div className={`rounded-lg border p-4 text-sm ${allOk ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-white"}`}>
      <p className="font-semibold text-slate-800">{allOk ? "Ready rules: all passed" : "Ready rules"}</p>
      <ul className="mt-2 space-y-1">
        {rules.map((r) => (
          <li key={r.rule} className={r.ok ? "text-emerald-700" : "text-red-700"}>
            <span aria-hidden className="inline-block w-5">{r.ok ? "✓" : "✗"}</span>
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
    <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {duplicates.slice(0, 3).map((d) => (
        <p key={d.id}>
          ⚠ Possible duplicate of{" "}
          <Link href={`/projects/${projectId}/bugs/${d.id}`} className="font-semibold underline">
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
    <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
      <p>
        <strong>AI suggests {SEVERITY_LABELS[suggested].toUpperCase()}</strong>
        {reason ? `: ${reason}` : ""}
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50" disabled={busy} onClick={() => onResolve(true)}>
          Accept
        </button>
        <button type="button" className="rounded-md border border-indigo-300 bg-white px-3 py-1 text-xs font-medium text-indigo-800 disabled:opacity-50" disabled={busy} onClick={() => onResolve(false)}>
          Keep {SEVERITY_LABELS[current].toUpperCase()}
        </button>
      </div>
    </div>
  );
}
