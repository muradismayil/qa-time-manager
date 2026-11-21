"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import { buttonClass, inputClass } from "@/components/ui";
import { setItemStatus } from "@/app/projects/[id]/modules/actions";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  SORT_LABELS,
  STATUSES,
  STATUS_LABELS,
  sortItems,
  type CategoryValue,
  type ChecklistItemView,
  type ChecklistTypeValue,
  type SortKey,
  type StatusValue,
} from "@/lib/checklist/constants";
import type { StatusData } from "@/lib/checklist/validation";
import ItemFormDialog from "./ItemFormDialog";
import ItemRow from "./ItemRow";

type Props = { projectId: string; moduleId: string; type: ChecklistTypeValue; items: ChecklistItemView[] };

type StatusUpdate = StatusData & { id: string; deleteReport?: boolean };

export default function ChecklistView({ projectId, moduleId, type, items }: Props) {
  const toast = useToast();
  const [, startTransition] = useTransition();

  // Optimistic status: applied instantly, dropped automatically when the
  // transition ends. On success the revalidated `items` prop holds the
  // saved value; on failure the old value comes back (rollback).
  const [optimisticItems, applyOptimistic] = useOptimistic(
    items,
    (state: ChecklistItemView[], upd: StatusUpdate) =>
      state.map((i) =>
        i.id === upd.id
          ? { ...i, status: upd.status, actualResult: upd.actualResult, comment: upd.comment, bugReport: upd.deleteReport ? null : i.bugReport }
          : i,
      ),
  );

  const [sort, setSort] = useState<SortKey>("severity");
  const [statusFilter, setStatusFilter] = useState<StatusValue[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<CategoryValue[]>([]);
  const [adding, setAdding] = useState(false);

  function changeStatus(id: string, data: StatusData, opts: { deleteReport?: boolean } = {}) {
    startTransition(async () => {
      applyOptimistic({ id, ...data, deleteReport: opts.deleteReport });
      const res = await setItemStatus(id, data.status, {
        actualResult: data.actualResult,
        comment: data.comment,
        confirmDeleteReport: opts.deleteReport === true,
      });
      if (res.ok)
        toast.success(
          opts.deleteReport
            ? `Status set to ${STATUS_LABELS[data.status]} — bug report deleted`
            : `Status set to ${STATUS_LABELS[data.status]}`,
        );
      else toast.error(`Status not saved: ${res.error ?? "server rejected the change"}`);
    });
  }

  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<StatusValue, number>;
    for (const i of optimisticItems) c[i.status]++;
    return c;
  }, [optimisticItems]);

  const total = optimisticItems.length;
  const executedPct = total ? Math.round(((total - counts.NOT_RUN) / total) * 100) : 0;

  const visible = useMemo(() => {
    const filtered = optimisticItems.filter(
      (i) =>
        (statusFilter.length === 0 || statusFilter.includes(i.status)) &&
        (categoryFilter.length === 0 || categoryFilter.includes(i.category)),
    );
    return sortItems(filtered, sort);
  }, [optimisticItems, statusFilter, categoryFilter, sort]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const hasFilters = statusFilter.length > 0 || categoryFilter.length > 0;

  const chip = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-xs font-medium ${
      active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
    }`;

  return (
    <section className="mt-6">
      {/* Summary bar */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm">
        <span>
          <span className="text-slate-500">Total</span> <strong className="tabular-nums">{total}</strong>
        </span>
        {STATUSES.map((s) => (
          <span key={s}>
            <span className="text-slate-500">{STATUS_LABELS[s]}</span>{" "}
            <strong className="tabular-nums">{counts[s]}</strong>
          </span>
        ))}
        <span className="ml-auto flex items-center gap-2">
          <span className="h-2 w-24 rounded-full bg-slate-100">
            <span className="block h-2 rounded-full bg-slate-700" style={{ width: `${executedPct}%` }} />
          </span>
          <strong className="tabular-nums">{executedPct}%</strong>
          <span className="text-slate-500">executed</span>
        </span>
      </div>

      {/* Toolbar */}
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm whitespace-nowrap text-slate-600">
            Sort by
            <select className={`${inputClass} w-auto`} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={buttonClass.primary} onClick={() => setAdding(true)}>
            Add item
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs font-medium text-slate-500 uppercase">Status</span>
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={statusFilter.includes(s)}
              className={chip(statusFilter.includes(s))}
              onClick={() => setStatusFilter((l) => toggle(l, s))}
            >
              {STATUS_LABELS[s]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs font-medium text-slate-500 uppercase">Category</span>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={categoryFilter.includes(c)}
              className={chip(categoryFilter.includes(c))}
              onClick={() => setCategoryFilter((l) => toggle(l, c))}
            >
              {CATEGORY_LABELS[c]}
            </button>
          ))}
          {hasFilters && (
            <button
              type="button"
              className="ml-2 text-xs font-medium text-slate-600 underline"
              onClick={() => {
                setStatusFilter([]);
                setCategoryFilter([]);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Items */}
      {total === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No checklist items yet. Use “Add item” to create the first check.
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No items match the filters.
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {visible.map((item) => (
            <ItemRow key={item.id} projectId={projectId} item={item} onChangeStatus={changeStatus} />
          ))}
        </ul>
      )}

      <ItemFormDialog mode="create" open={adding} onClose={() => setAdding(false)} moduleId={moduleId} type={type} />
    </section>
  );
}
