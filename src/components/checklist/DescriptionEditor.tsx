"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import { buttonClass, inputClass } from "@/components/ui";
import { updateModuleDescription } from "@/app/projects/[id]/modules/actions";
import { DESCRIPTION_MAX, validateDescription } from "@/lib/checklist/validation";
import type { ChecklistTypeValue } from "@/lib/checklist/constants";

type Props = { moduleId: string; type: ChecklistTypeValue; saved: string };

export default function DescriptionEditor({ moduleId, type, saved }: Props) {
  const [value, setValue] = useState(saved);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const dirty = value.trim() !== saved.trim();
  const label = type === "FUNCTIONAL" ? "Requirements" : "Page description";
  const placeholder =
    type === "FUNCTIONAL"
      ? "Paste the requirements / user story for this module…"
      : "Describe the page: layout, elements, states, design notes…";

  function onSave() {
    const v = validateDescription(value);
    if (!v.ok) return setError(v.fieldErrors.description);
    setError(undefined);
    startTransition(async () => {
      const res = await updateModuleDescription(moduleId, type, value);
      if (res.ok) toast.success(`${label} saved`);
      else {
        setError(res.fieldErrors?.description);
        toast.error(res.error ?? res.fieldErrors?.description ?? "Could not save");
      }
    });
  }

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
      <label htmlFor="description" className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <textarea
        id="description"
        rows={5}
        className={`${inputClass} mt-1 resize-y`}
        value={value}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={!!error}
      />
      <div className="mt-1 flex justify-between text-xs">
        <span className="text-red-600">{error}</span>
        <span className={value.length > DESCRIPTION_MAX ? "text-red-600" : "text-slate-400"}>
          {value.length}/{DESCRIPTION_MAX}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={buttonClass.primary} disabled={!dirty || pending} onClick={onSave}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" className={buttonClass.secondary} disabled title="Available in the next phase">
          Generate checklist
        </button>
        <span className="text-xs text-slate-500">Available in the next phase</span>
      </div>
    </section>
  );
}
