"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { Field, buttonClass, inputClass } from "@/components/ui";
import LongEntryDialog from "@/components/time/LongEntryDialog";
import {
  generateBugReport,
  resolveSeveritySuggestion,
  saveBugReport,
  startBugTimer,
  stopBugTimer,
  type BugTimerResult,
} from "@/app/projects/[id]/bugs/actions";
import { startTimer } from "@/app/projects/[id]/time-actions";
import { SEVERITIES, SEVERITY_LABELS, TYPE_SLUGS, type SeverityValue } from "@/lib/checklist/constants";
import { BUG_STATUS_BADGE, BUG_STATUS_LABELS, bugKey, type BugStatusValue } from "@/lib/bugs/format";
import { SUMMARY_MAX, TEXT_MAX, readyRuleResults } from "@/lib/bugs/validation";
import type { BugEditorData } from "@/lib/bugs/queries";
import type { DuplicateMatch } from "@/lib/bugs/similarity";
import { DuplicateWarning, ReadyChecklist, SeveritySuggestion, StepsEditor } from "./parts";
import CopyButtons from "./CopyButtons";

type Fields = BugEditorData["fields"];
type LongPending = { minutes: number; label: string; previous: boolean; retry: (confirmedMinutes: number) => void };

export default function BugEditor({
  data,
  autoStartTimer,
  generation,
}: {
  data: BugEditorData;
  autoStartTimer: boolean;
  /** Changes on Regenerate (part of the component key); kept in the URL. */
  generation: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [fields, setFields] = useState<Fields>(data.fields);
  const [status, setStatus] = useState<BugStatusValue>(data.status);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>(data.duplicates);
  const [suggestion, setSuggestion] = useState(
    data.aiSuggestedSeverity ? { severity: data.aiSuggestedSeverity, reason: data.aiSeverityReason } : null,
  );
  const [dirty, setDirty] = useState(false);
  const [edited, setEdited] = useState(data.manuallyEdited);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, startBusy] = useTransition();
  const [timerOn, setTimerOn] = useState(data.timerRunning);
  const [pausedTesting, setPausedTesting] = useState<{ moduleId: string; moduleName: string } | null>(null);
  const [longPending, setLongPending] = useState<LongPending | null>(null);
  const [confirm, setConfirm] = useState<"regenerate" | "discard" | null>(null);

  // Timer state lives in a ref too, so callbacks/cleanup see the latest value.
  const timerRef = useRef(data.timerRunning);
  const startingRef = useRef(false);
  const projectId = data.project.id;
  const checklistHref = `/projects/${projectId}/modules/${data.item.moduleId}/${TYPE_SLUGS[data.item.checklistType]}`;

  // ---------- bug reporting timer ----------

  function handleTimerResult(
    res: BugTimerResult,
    retry: (confirmedMinutes: number) => void,
    onOk: (r: Extract<BugTimerResult, { ok: true }>) => void,
  ) {
    if (res.ok) return onOk(res);
    if ("confirm" in res && res.confirm.kind === "long") {
      setLongPending({ minutes: res.confirm.minutes, label: res.confirm.moduleName, previous: res.confirm.target === "previous", retry });
      return;
    }
    toast.error("error" in res ? res.error : "Timer error");
  }

  function startReportingTimer(confirmedMinutes?: number) {
    if (timerRef.current || startingRef.current) return;
    startingRef.current = true;
    void startBugTimer(data.id, confirmedMinutes ? { confirmedMinutes } : {}).then((res) => {
      startingRef.current = false;
      handleTimerResult(res, (m) => startReportingTimer(m), (r) => {
        timerRef.current = true;
        setTimerOn(true);
        if (r.pausedMessage) toast.success(r.pausedMessage);
        if (r.pausedTesting) setPausedTesting(r.pausedTesting);
      });
    });
  }

  function stopReportingTimer(then?: () => void, confirmedMinutes?: number) {
    if (!timerRef.current) return then?.();
    void stopBugTimer(data.id, confirmedMinutes ? { confirmedMinutes } : {}).then((res) =>
      handleTimerResult(res, (m) => stopReportingTimer(then, m), () => {
        timerRef.current = false;
        setTimerOn(false);
        then?.();
      }),
    );
  }

  // Start only when coming from Generate/Regenerate (?startTimer=1) — never
  // just for viewing. Drop the query parameter afterwards.
  const onAutoStart = useEffectEvent(() => {
    startReportingTimer();
    // Keep `g` so the key (and this instance) stays the same.
    const keep = generation !== "0" ? `?g=${generation}` : "";
    router.replace(`/projects/${projectId}/bugs/${data.id}${keep}`, { scroll: false });
  });
  useEffect(() => {
    if (autoStartTimer) onAutoStart();
  }, [autoStartTimer]);

  // Stop on unmount and when the tab is closed (beacon).
  useEffect(() => {
    const onHide = () => {
      if (timerRef.current) navigator.sendBeacon("/api/bug-timer/stop", JSON.stringify({ reportId: data.id }));
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      if (timerRef.current) {
        timerRef.current = false;
        void stopBugTimer(data.id);
      }
    };
  }, [data.id]);

  // ---------- editing ----------

  function update<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((f) => ({ ...f, [key]: value }));
    setDirty(true);
    startReportingTimer(); // first edit (and first edit after each save) starts the timer
  }

  function save(target?: BugStatusValue, after?: () => void) {
    startBusy(async () => {
      const res = await saveBugReport(data.id, fields, target);
      if (res.ok) {
        setStatus(res.status);
        setDuplicates(res.duplicates);
        setDirty(false);
        setEdited(true);
        setErrors([]);
        toast.success(
          target === "READY"
            ? `${bugKey(data.number)} is Ready`
            : target === "REPORTED"
              ? `${bugKey(data.number)} marked as Reported to Jira`
              : target === "DRAFT"
                ? `${bugKey(data.number)} moved back to Draft`
                : `${bugKey(data.number)} saved`,
        );
        stopReportingTimer(after);
      } else {
        setErrors(res.rules ?? [res.error]);
        toast.error(res.error);
      }
    });
  }

  function onResolveSuggestion(accept: boolean) {
    startBusy(async () => {
      const res = await resolveSeveritySuggestion(data.id, accept);
      if (res.ok) {
        setFields((f) => ({ ...f, severity: res.severity as SeverityValue }));
        setSuggestion(null);
        toast.success(accept ? `Severity changed to ${SEVERITY_LABELS[res.severity as SeverityValue]}` : "Severity kept");
      } else toast.error(res.error);
    });
  }

  function onRegenerate() {
    setConfirm(null);
    startBusy(async () => {
      const res = await generateBugReport(data.item.id);
      if (res.ok) {
        toast.success(`${bugKey(res.number)} regenerated by ${res.provider}`);
        // Remount with fresh data; the new editor starts the bug timer.
        router.replace(`/projects/${projectId}/bugs/${data.id}?startTimer=1&g=${Date.now()}`, { scroll: false });
      } else toast.error(res.error);
    });
  }

  function close() {
    stopReportingTimer(() => router.push(`/projects/${projectId}/bugs`));
  }

  function resumeTesting() {
    if (!pausedTesting) return;
    const target = pausedTesting;
    startBusy(async () => {
      const res = await startTimer(target.moduleId);
      if (res.ok) {
        timerRef.current = false;
        setTimerOn(false);
        setPausedTesting(null);
        toast.success(`Testing resumed for ${target.moduleName}`);
        router.push(`/projects/${projectId}`);
      } else toast.error("error" in res ? res.error : "Could not resume testing");
    });
  }

  const rules = readyRuleResults(fields);
  const area = (key: "preconditions" | "actual" | "expected" | "additionalInfo" | "environment", rows: number, placeholder?: string) => (
    <textarea
      id={key}
      rows={rows}
      className={inputClass}
      value={fields[key]}
      maxLength={TEXT_MAX + 100}
      placeholder={placeholder}
      onChange={(e) => update(key, e.target.value)}
    />
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold">{bugKey(data.number)}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${BUG_STATUS_BADGE[status]}`}>{BUG_STATUS_LABELS[status]}</span>
            {data.provider && (
              <span className="rounded bg-white px-1.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">Generated by {data.provider}</span>
            )}
            {timerOn && (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Bug reporting time running
              </span>
            )}
          </div>
          <div className="mt-2">
            <CopyButtons reportId={data.id} dirty={dirty} onReported={() => setStatus("REPORTED")} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {data.item.moduleName} · Failed check:{" "}
            <Link href={checklistHref} className="underline">
              {data.item.text}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {pausedTesting && !timerOn && (
            <button type="button" className={buttonClass.secondary} onClick={resumeTesting} disabled={busy}>
              ▶ Resume testing {pausedTesting.moduleName}
            </button>
          )}
          <button type="button" className={buttonClass.secondary} onClick={() => setConfirm("regenerate")} disabled={busy}>
            Regenerate
          </button>
          <button type="button" className={buttonClass.secondary} onClick={() => (dirty ? setConfirm("discard") : close())} disabled={busy}>
            Close
          </button>
        </div>
      </div>

      {status === "REPORTED" && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
          Already reported to Jira — edits are allowed and keep the status.
        </p>
      )}
      <DuplicateWarning projectId={projectId} duplicates={duplicates} />
      {suggestion && suggestion.severity !== fields.severity && (
        <SeveritySuggestion suggested={suggestion.severity} reason={suggestion.reason} current={fields.severity} busy={busy} onResolve={onResolveSuggestion} />
      )}
      {errors.length > 0 && (
        <div role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-medium">Not saved:</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        {/* Fields in the corporate order */}
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
          <Field label="Environment" htmlFor="environment">
            {area("environment", 3)}
          </Field>
          <Field label="Summary" htmlFor="summary" hint="<Page/Area>: <Sub-area>: <what is wrong> <when>">
            <input id="summary" className={inputClass} value={fields.summary} maxLength={SUMMARY_MAX + 50} onChange={(e) => update("summary", e.target.value)} />
            <p className={`text-right text-xs ${fields.summary.trim().length > SUMMARY_MAX ? "text-red-600" : "text-slate-400"}`}>
              {fields.summary.trim().length}/{SUMMARY_MAX}
            </p>
          </Field>
          <Field label="Preconditions (optional)" htmlFor="preconditions">
            {area("preconditions", 2)}
          </Field>
          <div>
            <span className="mb-1 block text-sm font-medium text-slate-700">Steps to Reproduce</span>
            <StepsEditor steps={fields.steps} onChange={(steps) => update("steps", steps)} />
          </div>
          <Field label="Actual Result" htmlFor="actual">
            {area("actual", 3)}
          </Field>
          <Field label="Expected Result" htmlFor="expected">
            {area("expected", 3)}
          </Field>
          <Field label="Additional Information (optional)" htmlFor="additionalInfo">
            {area("additionalInfo", 2)}
          </Field>
          <Field label="Severity" htmlFor="severity">
            <select id="severity" className={`${inputClass} w-auto`} value={fields.severity} onChange={(e) => update("severity", e.target.value as SeverityValue)}>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {SEVERITY_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {/* Status panel */}
        <aside className="space-y-3">
          <ReadyChecklist rules={rules} />
          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
            <button type="button" className={`${buttonClass.primary} w-full`} onClick={() => save()} disabled={busy}>
              {busy ? "Saving…" : dirty ? "Save" : "Save (no changes)"}
            </button>
            {status === "DRAFT" && (
              <button type="button" className={`${buttonClass.secondary} w-full`} onClick={() => save("READY")} disabled={busy}>
                Mark as Ready
              </button>
            )}
            {status === "READY" && (
              <button type="button" className={`${buttonClass.secondary} w-full`} onClick={() => save("REPORTED")} disabled={busy}>
                Mark as Reported to Jira
              </button>
            )}
            {status !== "DRAFT" && (
              <button type="button" className="w-full text-sm text-slate-600 underline" onClick={() => save("DRAFT")} disabled={busy}>
                Back to Draft
              </button>
            )}
            <p className="text-xs text-slate-500">Draft → Ready → Reported to Jira. Drafts may be incomplete.</p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirm === "regenerate"}
        title={`Regenerate ${bugKey(data.number)}?`}
        confirmLabel="Regenerate"
        danger={edited}
        onConfirm={onRegenerate}
        onCancel={() => setConfirm(null)}
      >
        <p>The AI will write the report again from the failed checklist item.</p>
        {(edited || dirty) && <p className="font-medium text-red-700">Your manual edits will be lost.</p>}
        {status !== "DRAFT" && <p>The status returns to Draft.</p>}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === "discard"}
        title="Discard unsaved changes?"
        confirmLabel="Discard and close"
        danger
        onConfirm={() => {
          setConfirm(null);
          close();
        }}
        onCancel={() => setConfirm(null)}
      >
        <p>You have unsaved changes in this bug report.</p>
      </ConfirmDialog>

      <LongEntryDialog
        open={longPending !== null}
        moduleName={longPending?.label ?? ""}
        minutes={longPending?.minutes ?? 0}
        previous={longPending?.previous ?? false}
        onConfirm={(m) => {
          const p = longPending;
          setLongPending(null);
          p?.retry(m);
        }}
        onCancel={() => setLongPending(null)}
      />
    </div>
  );
}
