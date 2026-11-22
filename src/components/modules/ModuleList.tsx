"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ClipboardList, Layers, LayoutTemplate, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { Badge, Button, EmptyState, IconButton, inputClass } from "@/components/ui";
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
          {addError && <p className="mt-1.5 text-sm text-red-600">{addError}</p>}
        </div>
        <Button type="submit" variant="primary" icon={Plus} disabled={adding}>
          {adding ? "Adding…" : "Add module"}
        </Button>
      </form>

      {modules.length === 0 ? (
        <EmptyState icon={Layers} title="No modules yet" text="Add the first module (e.g. a page or feature) above." />
      ) : (
        <ul className="space-y-3">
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

/** Checklist link styled as a button, with its progress inside. */
function ChecklistButton({
  href,
  label,
  icon: Icon,
  executed,
  total,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  executed: number;
  total: number;
}) {
  const pct = total ? Math.round((executed / total) * 100) : 0;
  return (
    <Link
      href={href}
      className="group flex min-w-44 flex-1 flex-col gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 transition-colors hover:border-accent-300 hover:bg-accent-50/50 sm:flex-none"
      aria-label={`${label} checklist — ${executed} of ${total} executed`}
    >
      <span className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-1.5 font-medium text-slate-800 group-hover:text-accent-700">
          <Icon aria-hidden className="h-4 w-4 text-slate-400 group-hover:text-accent-600" />
          {label}
        </span>
        <span className="text-xs text-slate-500 tabular-nums">
          {executed}/{total}
        </span>
      </span>
      <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <span className="block h-full rounded-full bg-accent-500 transition-all" style={{ width: `${pct}%` }} />
      </span>
    </Link>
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
      <Button variant="ghost" size="sm" icon={Pencil} onClick={openEditor}>
        {planned === null ? "Set planned time" : "Edit plan"}
      </Button>
    );

  const small = "w-14 rounded-md border border-slate-300 px-2 py-1 text-xs";
  return (
    <form
      noValidate
      className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600"
      onSubmit={(e) => {
        e.preventDefault();
        save({ hours, minutes });
      }}
    >
      <input aria-label="Planned hours" inputMode="numeric" className={small} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" autoFocus />
      h
      <input aria-label="Planned minutes" inputMode="numeric" className={small} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="0" />
      m
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        Save
      </Button>
      {planned !== null && (
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => save(null)}>
          Clear
        </Button>
      )}
      <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
      </Button>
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

  return (
    <li className="rounded-xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <div className="flex flex-col">
          <IconButton label={`Move ${m.name} up`} icon={ChevronUp} disabled={isFirst || pending} onClick={() => onMove("up")} className="h-6 w-7" />
          <IconButton label={`Move ${m.name} down`} icon={ChevronDown} disabled={isLast || pending} onClick={() => onMove("down")} className="h-6 w-7" />
        </div>

        <div className="min-w-40 flex-1">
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
              <Button type="submit" variant="primary" disabled={pending}>
                Save
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setName(m.name);
                  setError(undefined);
                }}
              >
                Cancel
              </Button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">{m.name}</h3>
              {m.failed > 0 && (
                <Badge tone="red" icon={TriangleAlert}>
                  {m.failed} failed
                </Badge>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <ChecklistButton href={`${base}/functional`} label="Functional" icon={ClipboardList} {...m.functional} />
          <ChecklistButton href={`${base}/gui`} label="GUI" icon={LayoutTemplate} {...m.gui} />
        </div>

        {!editing && (
          <div className="flex items-center">
            <IconButton label="Rename module" icon={Pencil} onClick={() => setEditing(true)} />
            <IconButton label="Delete module" icon={Trash2} tone="danger" onClick={() => setConfirmDelete(true)} />
          </div>
        )}
      </div>

      {/* Time tracking */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-b-xl border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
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
