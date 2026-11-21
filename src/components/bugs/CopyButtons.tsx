"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import { getBugCopyText, markBugReported, type BugCopyResult } from "@/app/projects/[id]/bugs/actions";
import { bugKey } from "@/lib/bugs/format";

type Ok = Extract<BugCopyResult, { ok: true }>;

/**
 * Writes text that is fetched asynchronously to the clipboard.
 * ClipboardItem with a promise keeps the user activation in Safari;
 * other browsers fall back to writeText after the await.
 */
async function copyAsync(load: () => Promise<string>): Promise<void> {
  let pending: Promise<string> | null = null;
  const once = () => (pending ??= load());
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      const blob = once().then((t) => new Blob([t], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      return;
    } catch {
      // fall through to writeText
    }
  }
  const text = await once();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Last resort for embedded/locked-down browsers.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (!ok) throw new Error("clipboard blocked");
  }
}

const small =
  "rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export default function CopyButtons({
  reportId,
  dirty = false,
  onReported,
}: {
  reportId: string;
  /** Editor has unsaved changes → copied text is the last saved version. */
  dirty?: boolean;
  onReported?: () => void;
}) {
  const toast = useToast();
  const [askReport, setAskReport] = useState<number | null>(null);
  const [busy, startBusy] = useTransition();

  function copy(kind: "summary" | "description") {
    let result: Ok | null = null;
    const load = async () => {
      const res = await getBugCopyText(reportId);
      if (!res.ok) throw new Error(res.error);
      result = res;
      return kind === "summary" ? res.summary : res.description;
    };
    startBusy(async () => {
      try {
        await copyAsync(load);
        const r = result as Ok | null;
        const what = kind === "summary" ? "Summary" : "Description";
        toast.success(
          dirty
            ? `${what} copied (last saved version — save to include your edits)`
            : `${what} of ${r ? bugKey(r.number) : "the report"} copied`,
        );
        if (r?.status === "READY") setAskReport(r.number);
      } catch (e) {
        const serverError = e instanceof Error && e.message && !/clipboard|permission|document/i.test(e.message);
        toast.error(serverError ? `Copy failed: ${e.message}` : "Copy failed — the browser blocked clipboard access. Allow it and try again.");
      }
    });
  }

  function markReported() {
    startBusy(async () => {
      const res = await markBugReported(reportId);
      if (res.ok) {
        toast.success(`${askReport ? bugKey(askReport) : "Report"} marked as Reported to Jira`);
        setAskReport(null);
        onReported?.();
      } else toast.error(res.error);
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button type="button" className={small} disabled={busy} onClick={() => copy("summary")}>
        Copy summary
      </button>
      <button type="button" className={small} disabled={busy} onClick={() => copy("description")}>
        Copy description
      </button>
      {askReport !== null && (
        <span role="status" className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-900 ring-1 ring-emerald-200">
          Mark as Reported to Jira?
          <button type="button" className="rounded bg-emerald-600 px-2 py-0.5 font-medium text-white disabled:opacity-50" disabled={busy} onClick={markReported}>
            Yes
          </button>
          <button type="button" className="underline" onClick={() => setAskReport(null)}>
            Not now
          </button>
        </span>
      )}
    </span>
  );
}
