"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import { buttonClass } from "@/components/ui";
import { applyPlan, calculatePlan } from "@/app/projects/[id]/time-actions";
import { formatMinutes, type OrderEntry, type PlanResult } from "@/lib/planner/plan";

type Props = {
  projectId: string;
  testingMinutes: number;
  plannedTotalMinutes: number;
  order: OrderEntry[];
};

export default function PlannerPanel({ projectId, testingMinutes, plannedTotalMinutes, order }: Props) {
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [busy, startTransition] = useTransition();
  const toast = useToast();

  function onCalculate() {
    startTransition(async () => {
      const res = await calculatePlan(projectId);
      if (res.ok) setPlan(res.plan);
      else toast.error(res.error ?? "Could not calculate the plan");
    });
  }

  function onApply() {
    startTransition(async () => {
      const res = await applyPlan(projectId);
      if (res.ok) {
        toast.success("Plan applied to all modules");
        setPlan(null);
      } else toast.error(res.error ?? "Could not apply the plan");
    });
  }

  const over = plannedTotalMinutes > testingMinutes;

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Time planner</h2>
          <p className={`text-sm ${over ? "font-medium text-amber-700" : "text-slate-600"}`}>
            Planned total {formatMinutes(plannedTotalMinutes)} of {formatMinutes(testingMinutes)} available
            {over && ` — ${formatMinutes(plannedTotalMinutes - testingMinutes)} more than the testing time`}
          </p>
        </div>
        <button type="button" className={buttonClass.secondary} onClick={onCalculate} disabled={busy}>
          {busy && !plan ? "Calculating…" : "Calculate plan"}
        </button>
      </div>

      {plan && <PlanPreview plan={plan} busy={busy} onApply={onApply} onCancel={() => setPlan(null)} />}

      <div className="mt-6">
        <h3 className="text-sm font-semibold text-slate-700">Suggested testing order</h3>
        {order.length === 0 ? (
          <p className="mt-1 text-sm text-slate-500">Add modules to get a suggested order.</p>
        ) : (
          <ol className="mt-2 space-y-1 text-sm">
            {order.map((o, i) => (
              <li key={o.id} className={o.finished ? "text-slate-400" : "text-slate-800"}>
                <span className="inline-block w-6 tabular-nums text-slate-500">{i + 1}.</span>
                <span className={`font-medium ${o.finished ? "line-through" : ""}`}>{o.name}</span>{" "}
                <span className="text-slate-500">({o.reason})</span>
                {o.finished && <span className="ml-1 text-emerald-600">✓ finished</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function PlanPreview({
  plan,
  busy,
  onApply,
  onCancel,
}: {
  plan: PlanResult;
  busy: boolean;
  onApply: () => void;
  onCancel: () => void;
}) {
  const replan = plan.mode === "replan";
  return (
    <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <strong>Proposed plan</strong>
        {replan && (
          <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-xs font-medium text-white">Re-plan</span>
        )}
        <span className="text-slate-600">
          {replan
            ? `${formatMinutes(plan.spentMinutes)} already spent · ${formatMinutes(Math.max(0, plan.splitMinutes))} remaining split by Not run items`
            : `${formatMinutes(plan.testingMinutes)} testing time split by severity weight`}
        </span>
      </div>

      {plan.usedUp ? (
        <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
          Testing time is used up — {formatMinutes(plan.usedUp.overBy)} over budget. Current plans are kept.
        </p>
      ) : (
        <>
          {plan.message && (
            <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{plan.message}</p>
          )}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3 font-medium">Module</th>
                  <th className="py-2 pr-3 font-medium">Items</th>
                  <th className="py-2 pr-3 font-medium">{replan ? "Not run weight" : "Weight"}</th>
                  <th className="py-2 pr-3 font-medium">Share</th>
                  {replan && <th className="py-2 pr-3 font-medium">Spent</th>}
                  <th className="py-2 font-medium">{replan ? "Planned (old → new)" : "Planned time"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {plan.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3">
                      <span className="font-medium">{r.name}</span>
                      {r.finished && <span className="ml-1 text-xs text-emerald-700">✓ finished</span>}
                      {r.warning && <span className="block text-xs text-amber-700">⚠ {r.warning}</span>}
                    </td>
                    <td className="py-2 pr-3 tabular-nums">{r.items}</td>
                    <td className="py-2 pr-3 tabular-nums">{r.weight}</td>
                    <td className="py-2 pr-3 tabular-nums">{r.sharePct.toFixed(1)}%</td>
                    {replan && <td className="py-2 pr-3 tabular-nums">{formatMinutes(r.spentMinutes)}</td>}
                    <td className="py-2 font-medium tabular-nums">
                      {replan && (
                        <span className="text-slate-500">
                          {r.oldPlanned === null ? "—" : formatMinutes(r.oldPlanned)} →{" "}
                        </span>
                      )}
                      {formatMinutes(r.newPlanned)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 font-semibold">
                  <td className="py-2 pr-3" colSpan={replan ? 5 : 4}>
                    Total
                  </td>
                  <td className="py-2 tabular-nums">
                    {formatMinutes(plan.totalPlanned)} of {formatMinutes(plan.testingMinutes)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Applying replaces the current planned time of every module.
          </p>
        </>
      )}

      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className={buttonClass.secondary} onClick={onCancel} disabled={busy}>
          {plan.usedUp ? "Close" : "Cancel"}
        </button>
        {!plan.usedUp && (
          <button type="button" className={buttonClass.primary} onClick={onApply} disabled={busy || !plan.canApply}>
            {busy ? "Applying…" : "Apply plan"}
          </button>
        )}
      </div>
    </div>
  );
}
