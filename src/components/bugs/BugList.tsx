"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { SEVERITIES, SEVERITY_LABELS, SEVERITY_TONE, type SeverityValue } from "@/lib/checklist/constants";
import { Bug, Download, SearchX } from "lucide-react";
import { Badge, Button, EmptyState, chipClass } from "@/components/ui";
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
  const chip = chipClass;
  const hasFilters = status.length > 0 || severity.length > 0 || !!moduleId;
  // The server applies the same filters again (never trusts client rows).
  const exportParams = new URLSearchParams();
  if (status.length) exportParams.set("status", status.join(","));
  if (severity.length) exportParams.set("severity", severity.join(","));
  if (moduleId) exportParams.set("module", moduleId);
  const exportHref = `/api/projects/${projectId}/export/bugs${exportParams.size ? `?${exportParams}` : ""}`;

  if (bugs.length === 0)
    return (
      <div className="mt-6">
        <EmptyState icon={Bug} title="No bug reports yet" text="Generate one from a failed checklist item." />
      </div>
    );

  return (
    <div className="mt-6 space-y-4">
      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-card">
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
        <select aria-label="Module filter" className="rounded-lg border border-slate-300 bg-white py-1 pr-7 pl-2 text-xs shadow-sm" value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
          <option value="">All modules</option>
          {modules.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <span className="ml-auto">
          <Button href={exportHref} download size="sm" icon={Download}>
            Export CSV ({visible.length} shown)
          </Button>
        </span>
        {hasFilters && (
          <button
            type="button"
            className="ml-2 text-xs font-medium text-accent-700 hover:text-accent-600"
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

      </div>

      {visible.length === 0 ? (
        <EmptyState icon={SearchX} title="No bug reports match the filters" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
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
                // Whole row opens the report (stretched link on the summary);
                // the Jira cell sits above the overlay so Copy stays clickable.
                <tr key={b.id} className="group relative cursor-pointer hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-medium whitespace-nowrap text-slate-900">{bugKey(b.number)}</td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/projects/${projectId}/bugs/${b.id}`}
                      className="stretched-link text-slate-900 group-hover:text-accent-700 after:absolute after:inset-0 after:content-['']"
                    >
                      {b.summary || <span className="text-slate-400 italic">No summary</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{b.moduleName}</td>
                  <td className="px-4 py-3">
                    <Badge tone={SEVERITY_TONE[b.severity]}>{SEVERITY_LABELS[b.severity]}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ring-black/5 ${BUG_STATUS_BADGE[b.status]}`}>{BUG_STATUS_LABELS[b.status]}</span>
                  </td>
                  <td className="relative z-10 px-4 py-3">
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
