"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { SEVERITIES, SEVERITY_BADGE, SEVERITY_LABELS, type SeverityValue } from "@/lib/checklist/constants";
import { BUG_STATUSES, BUG_STATUS_BADGE, BUG_STATUS_LABELS, bugKey, type BugStatusValue } from "@/lib/bugs/format";
import type { BugListItem } from "@/lib/bugs/queries";
import CopyButtons from "./CopyButtons";

const sevRank = (s: SeverityValue) => SEVERITIES.indexOf(s);

export default function BugList({ projectId, bugs }: { projectId: string; bugs: BugListItem[] }) {
  const [status, setStatus] = useState<BugStatusValue[]>([]);
  const [severity, setSeverity] = useState<SeverityValue[]>([]);
  const [moduleId, setModuleId] = useState<string>("");

  const modules = useMemo(() => {
    const seen = new Map<string, string>();
    bugs.forEach((b) => seen.set(b.moduleId, b.moduleName));
    return [...seen.entries()];
  }, [bugs]);

  const visible = useMemo(
    () =>
      bugs
        .filter(
          (b) =>
            (status.length === 0 || status.includes(b.status)) &&
            (severity.length === 0 || severity.includes(b.severity)) &&
            (!moduleId || b.moduleId === moduleId),
        )
        .sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || a.number - b.number),
    [bugs, status, severity, moduleId],
  );

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chip = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-xs font-medium ${
      active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
    }`;
  const hasFilters = status.length > 0 || severity.length > 0 || !!moduleId;
  // The server applies the same filters again (never trusts client rows).
  const exportParams = new URLSearchParams();
  if (status.length) exportParams.set("status", status.join(","));
  if (severity.length) exportParams.set("severity", severity.join(","));
  if (moduleId) exportParams.set("module", moduleId);
  const exportHref = `/api/projects/${projectId}/export/bugs${exportParams.size ? `?${exportParams}` : ""}`;

  if (bugs.length === 0)
    return (
      <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        No bug reports yet. Generate one from a failed checklist item.
      </div>
    );

  return (
    <div className="mt-6 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-16 text-xs font-medium text-slate-500 uppercase">Status</span>
        {BUG_STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={status.includes(s)} className={chip(status.includes(s))} onClick={() => setStatus((l) => toggle(l, s))}>
            {BUG_STATUS_LABELS[s]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-16 text-xs font-medium text-slate-500 uppercase">Severity</span>
        {SEVERITIES.map((s) => (
          <button key={s} type="button" aria-pressed={severity.includes(s)} className={chip(severity.includes(s))} onClick={() => setSeverity((l) => toggle(l, s))}>
            {SEVERITY_LABELS[s]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-16 text-xs font-medium text-slate-500 uppercase">Module</span>
        <select aria-label="Module filter" className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs" value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
          <option value="">All modules</option>
          {modules.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <a
          href={exportHref}
          download
          className="ml-auto rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Export CSV ({visible.length} shown)
        </a>
        {hasFilters && (
          <button
            type="button"
            className="ml-2 text-xs font-medium text-slate-600 underline"
            onClick={() => {
              setStatus([]);
              setSeverity([]);
              setModuleId("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No bug reports match the filters.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Key</th>
                <th className="px-4 py-3 font-medium">Summary</th>
                <th className="px-4 py-3 font-medium">Module</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Jira</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                    <Link href={`/projects/${projectId}/bugs/${b.id}`} className="font-medium text-slate-900 hover:underline">
                      {bugKey(b.number)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/projects/${projectId}/bugs/${b.id}`} className="text-slate-900 hover:underline">
                      {b.summary || <span className="text-slate-400 italic">No summary</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{b.moduleName}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_BADGE[b.severity]}`}>{SEVERITY_LABELS[b.severity]}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${BUG_STATUS_BADGE[b.status]}`}>{BUG_STATUS_LABELS[b.status]}</span>
                  </td>
                  <td className="px-4 py-3">
                    <CopyButtons reportId={b.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
