"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/ui";
import { Sparkles, Square } from "lucide-react";
import { generateBugReport } from "@/app/projects/[id]/bugs/actions";
import { bugKey } from "@/lib/bugs/format";
import type { FailedItemWithoutReport } from "@/lib/bugs/queries";

/**
 * Generates bug reports for all failed items without one, one at a time.
 * Waits and retries when the shared AI rate limit is hit. Does NOT start
 * the bug reporting timer (nobody is reporting a specific bug).
 */
export default function BatchGenerate({ items }: { items: FailedItemWithoutReport[] }) {
  const [running, setRunning] = useState(false);
  const [line, setLine] = useState<string>();
  const [summary, setSummary] = useState<string>();
  const stopRef = useRef(false);
  const toast = useToast();

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function run() {
    stopRef.current = false;
    setRunning(true);
    setSummary(undefined);
    let created = 0;
    let failed = 0;
    for (let i = 0; i < items.length; i++) {
      if (stopRef.current) break;
      const item = items[i];
      let done = false;
      while (!done && !stopRef.current) {
        setLine(`${i + 1} of ${items.length} — generating for “${item.text.slice(0, 60)}”…`);
        const res = await generateBugReport(item.id);
        if (res.ok) {
          created++;
          setLine(`${i + 1} of ${items.length} — ${bugKey(res.number)} created`);
          done = true;
        } else if (res.retryAfterSeconds) {
          for (let s = res.retryAfterSeconds; s > 0 && !stopRef.current; s--) {
            setLine(`${i + 1} of ${items.length} — waiting ${s} s (rate limit)…`);
            await sleep(1000);
          }
        } else {
          failed++;
          toast.error(`“${item.text.slice(0, 40)}”: ${res.error}`);
          done = true;
        }
      }
    }
    const stopped = stopRef.current;
    setRunning(false);
    setLine(undefined);
    const text = `${stopped ? "Stopped. " : ""}${created} bug ${created === 1 ? "report" : "reports"} created${failed ? `, ${failed} failed` : ""}.`;
    setSummary(text);
    if (created) toast.success(text);
  }

  if (items.length === 0 && !summary) return null;

  return (
    <div className="mt-4 rounded-xl border border-accent-200 bg-accent-50/50 p-4 text-sm shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        {!running ? (
          <Button variant="primary" icon={Sparkles} onClick={run} disabled={items.length === 0}>
            Generate for all failed items without a report ({items.length})
          </Button>
        ) : (
          <Button icon={Square} onClick={() => (stopRef.current = true)}>
            Stop
          </Button>
        )}
        <span className="text-xs text-slate-500">AI limit: 5 generations per minute — the batch waits automatically.</span>
      </div>
      {line && (
        <p className="mt-2 flex items-center gap-2 text-slate-700" aria-live="polite">
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
          {line}
        </p>
      )}
      {summary && <p className="mt-2 font-medium text-slate-800">{summary}</p>}
    </div>
  );
}
