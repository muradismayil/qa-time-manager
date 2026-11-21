"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { buttonClass, inputClass } from "@/components/ui";
import {
  createModule,
  deleteModule,
  moveModule,
  renameModule,
} from "@/app/projects/[id]/modules/actions";
import { MODULE_NAME_MAX, validateModuleName } from "@/lib/checklist/validation";
import type { ModuleWithStats } from "@/lib/checklist/queries";
import { setPlannedMinutes } from "@/app/projects/[id]/time-actions";
import { formatMinutes } from "@/lib/planner/plan";
import TimerControls from "@/components/time/TimerControls";
import PlanVsActual from "@/components/time/PlanVsActual";

type Props = { projectId: string; modules: ModuleWithStats[]; serverNow: string };

export default function ModuleList({ projectId, modules, serverNow }: Props) {
  const toast = useToast();
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string>();
  const [adding, startAdding] = useTransition();

  function onAdd(e: React.FormEvent) {
    e.preventDefault();
    const v = validateModuleName(newName);
    if (!v.ok) return setAddError(v.fieldErrors.name);
    setAddError(undefined);
    startAdding(async () => {
      const res = await createModule(projectId, newName);
      if (res.ok) {
        toast.success(`Module '${res.name}' added`);
        setNewName("");
      } else {
        setAddError(res.fieldErrors?.name);
        toast.error(res.error ?? res.fieldErrors?.name ?? "Could not add the module");
      }
    });
  }

  return (
    <div className="mt-3 space-y-3">
      <form onSubmit={onAdd} noValidate className="flex items-start gap-2">
        <div className="max-w-sm flex-1">
          <input
            aria-label="New module name"
            className={inputClass}
            placeholder="New module name, e.g. Login"
            value={newName}
            maxLength={MODULE_NAME_MAX + 20}
            onChange={(e) => setNewName(e.target.value)}
            aria-invalid={!!addError}
          />
          {addError && <p className="mt-1 text-sm text-red-600">{addError}</p>}
        </div>
        <button type="submit" className={buttonClass.primary} disabled={adding}>
          {adding ? "Adding…" : "Add module"}
        </button>
      </form>

      {modules.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No modules yet. Add the first module (e.g. a page or feature) above.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {modules.map((m, i) => (
            <ModuleRow
              key={m.id}
              projectId={projectId}
              module={m}
              isFirst={i === 0}
              isLast={i === modules.length - 1}
              serverNow={serverNow}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ProgressCell({ label, executed, total }: { label: string; executed: number; total: number }) {
  const pct = total ? Math.round((executed / total) * 100) : 0;
  return (
    <div className="w-32">
      <div className="flex justify-between text-xs text-slate-600">
        <span>{label}</span>
        <span className="tabular-nums">
          {executed}/{total}
        </span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-slate-100">
        <div className="h-1.5 rounded-full bg-slate-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Inline editor for a module's planned time (h + m). */
function PlannedEditor({ moduleId, planned }: { moduleId: string; planned: number | null }) {
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const toast = useToast();

  function openEditor() {
    setHours(planned === null ? "" : String(Math.floor(planned / 60)));
    setMinutes(planned === null ? "" : String(planned % 60));
    setError(undefined);
    setOpen(true);
  }

  function save(value: { hours: string; minutes: string } | null) {
    startTransition(async () => {
      const res = await setPlannedMinutes(moduleId, value);
      if (res.ok) {
        toast.success(res.plannedMinutes === null ? "Planned time cleared" : `Planned time set to ${formatMinutes(res.plannedMinutes)}`);
        setOpen(false);
      } else {
        setError(res.error);
        toast.error(res.error ?? "Could not save the planned time");
      }
    });
  }

  if (!open)
    return (
      <button type="button" className="text-xs text-slate-500 underline hover:text-slate-900" onClick={openEditor}>
        {planned === null ? "Set planned time" : "Edit planned time"}
      </button>
    );

  const small = "w-14 rounded-md border border-slate-300 px-2 py-1 text-xs";
  return (
    <form
      noValidate
      className="flex flex-wrap items-center gap-1.5 text-xs"
      onSubmit={(e) => {
        e.preventDefault();
        save({ hours, minutes });
      }}
    >
      <input aria-label="Planned hours" inputMode="numeric" className={small} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" autoFocus />
      h
      <input aria-label="Planned minutes" inputMode="numeric" className={small} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="0" />
      m
      <button type="submit" className="rounded-md bg-slate-900 px-2 py-1 font-medium text-white disabled:opacity-50" disabled={busy}>
        Save
      </button>
      {planned !== null && (
        <button type="button" className="underline" disabled={busy} onClick={() => save(null)}>
          Clear
        </button>
      )}
      <button type="button" className="underline" onClick={() => setOpen(false)}>
        Cancel
      </button>
      {error && <span className="w-full text-red-600">{error}</span>}
    </form>
  );
}

function ModuleRow({
  projectId,
  module: m,
  isFirst,
  isLast,
  serverNow,
}: {
  projectId: string;
  module: ModuleWithStats;
  isFirst: boolean;
  isLast: boolean;
  serverNow: string;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(m.name);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function onRename(e: React.FormEvent) {
    e.preventDefault();
    const v = validateModuleName(name);
    if (!v.ok) return setError(v.fieldErrors.name);
    startTransition(async () => {
      const res = await renameModule(m.id, name);
      if (res.ok) {
        toast.success(`Module renamed to '${res.name}'`);
        setEditing(false);
        setError(undefined);
      } else {
        setError(res.fieldErrors?.name);
        toast.error(res.error ?? res.fieldErrors?.name ?? "Could not rename the module");
      }
    });
  }

  function onMove(direction: "up" | "down") {
    startTransition(async () => {
      const res = await moveModule(m.id, direction);
      if (!res.ok) toast.error(res.error ?? "Could not move the module");
    });
  }

  function onDelete() {
    startTransition(async () => {
      const res = await deleteModule(m.id);
      if (res.ok) {
        toast.success(`Module '${res.name}' deleted (${res.itemCount} checklist items)`);
        setConfirmDelete(false);
      } else {
        toast.error(res.error ?? "Could not delete the module");
      }
    });
  }

  const base = `/projects/${projectId}/modules/${m.id}`;
  const iconBtn =
    "rounded border border-slate-200 px-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-30";

  return (
    <li className="flex flex-wrap items-center gap-4 px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <button type="button" className={iconBtn} disabled={isFirst || pending} onClick={() => onMove("up")} aria-label={`Move ${m.name} up`}>
          ▲
        </button>
        <button type="button" className={iconBtn} disabled={isLast || pending} onClick={() => onMove("down")} aria-label={`Move ${m.name} down`}>
          ▼
        </button>
      </div>

      <div className="min-w-48 flex-1">
        {editing ? (
          <form onSubmit={onRename} noValidate className="flex items-start gap-2">
            <div className="flex-1">
              <input
                aria-label="Module name"
                className={inputClass}
                value={name}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!!error}
              />
              {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
            </div>
            <button type="submit" className={buttonClass.primary} disabled={pending}>
              Save
            </button>
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => {
                setEditing(false);
                setName(m.name);
                setError(undefined);
              }}
            >
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-900">{m.name}</span>
            {m.failed > 0 && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                {m.failed} failed
              </span>
            )}
          </div>
        )}
      </div>

      <ProgressCell label="Functional" {...m.functional} />
      <ProgressCell label="GUI" {...m.gui} />

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link href={`${base}/functional`} className="font-medium text-slate-900 underline">
          Functional checklist
        </Link>
        <Link href={`${base}/gui`} className="font-medium text-slate-900 underline">
          GUI checklist
        </Link>
        {!editing && (
          <button type="button" className="text-slate-500 hover:text-slate-900" onClick={() => setEditing(true)}>
            Rename
          </button>
        )}
        <button type="button" className="text-red-600 hover:text-red-800" onClick={() => setConfirmDelete(true)}>
          Delete
        </button>
      </div>

      {/* Time tracking line */}
      <div className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 border-t border-dashed border-slate-100 pt-2 pl-9">
        <TimerControls moduleId={m.id} moduleName={m.name} state={m.time.state} />
        <PlanVsActual time={m.time} serverNow={serverNow} />
        <PlannedEditor moduleId={m.id} planned={m.time.plannedMinutes} />
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete module '${m.name}'?`}
        confirmLabel="Delete module"
        danger
        pending={pending}
        onConfirm={onDelete}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>
          <strong>
            {m.totalItems} checklist {m.totalItems === 1 ? "item" : "items"}
          </strong>{" "}
          ({m.functional.total} Functional, {m.gui.total} GUI) and their bug reports and time
          data will be permanently deleted.
        </p>
        <p>This cannot be undone.</p>
      </ConfirmDialog>
    </li>
  );
}
