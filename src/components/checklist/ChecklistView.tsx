"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import { ArrowUpDown, Filter, ListChecks, Plus, SearchX, Tag, X } from "lucide-react";
import { Button, EmptyState, chipClass, selectClass } from "@/components/ui";
import { setItemStatus } from "@/app/projects/[id]/modules/actions";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  NO_CATEGORY_LABEL,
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
type CategoryFilter = CategoryValue | "NONE";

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
  // Category = test design technique → filter/sort only on Functional pages.
  const functional = type === "FUNCTIONAL";
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter[]>([]);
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
        (!functional || categoryFilter.length === 0 || categoryFilter.includes(i.category ?? "NONE")),
    );
    return sortItems(filtered, !functional && sort === "category" ? "severity" : sort);
  }, [optimisticItems, statusFilter, categoryFilter, sort, functional]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const hasFilters = statusFilter.length > 0 || (functional && categoryFilter.length > 0);

  const chip = chipClass;
  const sortKeys = (Object.keys(SORT_LABELS) as SortKey[]).filter((k) => functional || k !== "category");

  return (
    <section className="mt-6">
      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
        <SummaryTile label="Total" value={total} />
        {STATUSES.map((s) => (
          <SummaryTile key={s} label={STATUS_LABELS[s]} value={counts[s]} dot={STATUS_DOT[s]} />
        ))}
        <div className="col-span-3 flex flex-col justify-center rounded-xl border border-slate-200/80 bg-white px-3 py-2 shadow-card sm:col-span-1">
          <span className="text-xs text-slate-500">Executed</span>
          <span className="text-lg font-semibold text-slate-900 tabular-nums">{executedPct}%</span>
          <span aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <span className="block h-full rounded-full bg-accent-500" style={{ width: `${executedPct}%` }} />
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="mt-4 space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm whitespace-nowrap text-slate-600">
            <ArrowUpDown aria-hidden className="h-4 w-4 text-slate-400" />
            Sort by
            <select className={`${selectClass} w-auto`} value={!functional && sort === "category" ? "severity" : sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {sortKeys.map((k) => (
                <option key={k} value={k}>
                  {SORT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
            Add item
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex w-20 items-center gap-1 text-xs font-medium text-slate-500">
            <Filter aria-hidden className="h-3.5 w-3.5" /> Status
          </span>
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
        {functional && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex w-20 items-center gap-1 text-xs font-medium text-slate-500">
              <Tag aria-hidden className="h-3.5 w-3.5" /> Category
            </span>
            {([...CATEGORIES, "NONE"] as CategoryFilter[]).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={categoryFilter.includes(c)}
                className={chip(categoryFilter.includes(c))}
                onClick={() => setCategoryFilter((l) => toggle(l, c))}
              >
                {c === "NONE" ? NO_CATEGORY_LABEL : CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
        )}
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            icon={X}
            onClick={() => {
              setStatusFilter([]);
              setCategoryFilter([]);
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {/* Items */}
      {total === 0 ? (
        <div className="mt-4">
          <EmptyState icon={ListChecks} title="No checklist items yet" text="Use “Add item” or generate a checklist from the description." />
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-4">
          <EmptyState icon={SearchX} title="No items match the filters" />
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {visible.map((item) => (
            <ItemRow key={item.id} projectId={projectId} checklistType={type} item={item} onChangeStatus={changeStatus} />
          ))}
        </ul>
      )}

      <ItemFormDialog mode="create" open={adding} onClose={() => setAdding(false)} moduleId={moduleId} type={type} />
    </section>
  );
}

const STATUS_DOT: Record<StatusValue, string> = {
  NOT_RUN: "bg-slate-300",
  PASS: "bg-emerald-500",
  FAIL: "bg-red-500",
  BLOCKED: "bg-amber-500",
  SKIPPED: "bg-slate-400",
};

function SummaryTile({ label, value, dot }: { label: string; value: number; dot?: string }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 shadow-card">
      <span className="flex items-center gap-1.5 text-xs text-slate-500">
        {dot && <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />}
        {label}
      </span>
      <span className="text-lg font-semibold text-slate-900 tabular-nums">{value}</span>
    </div>
  );
}
