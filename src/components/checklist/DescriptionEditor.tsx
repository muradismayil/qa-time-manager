"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import { Button, btn, inputClass } from "@/components/ui";
import { FileText, Save, Sparkles } from "lucide-react";
import { generateChecklist, updateModuleDescription } from "@/app/projects/[id]/modules/actions";
import {
  DESCRIPTION_MAX,
  generateBlockReason,
  validateDescription,
  type GeneratedItemView,
} from "@/lib/checklist/validation";
import type { ChecklistTypeValue } from "@/lib/checklist/constants";
import GeneratedPreview from "./GeneratedPreview";

type Props = { moduleId: string; type: ChecklistTypeValue; saved: string };

type Preview = { provider: "Gemini" | "Groq"; items: GeneratedItemView[]; key: number };

export default function DescriptionEditor({ moduleId, type, saved }: Props) {
  const [value, setValue] = useState(saved);
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const [generating, startGenerating] = useTransition();
  const [genError, setGenError] = useState<string>();
  const [preview, setPreview] = useState<Preview | null>(null);
  const toast = useToast();

  const dirty = value.trim() !== saved.trim();
  const label = type === "FUNCTIONAL" ? "Requirements" : "Page description";
  const placeholder =
    type === "FUNCTIONAL"
      ? "Paste the requirements / user story for this module…"
      : "Describe the page: layout, elements, states, design notes…";

  // Generation uses the SAVED description (the server reads it from the DB).
  const blockReason = dirty ? "Save the description first" : generateBlockReason(saved);

  function onSave() {
    const v = validateDescription(value);
    if (!v.ok) return setError(v.fieldErrors.description);
    setError(undefined);
    startSaving(async () => {
      const res = await updateModuleDescription(moduleId, type, value);
      if (res.ok) toast.success(`${label} saved`);
      else {
        setError(res.fieldErrors?.description);
        toast.error(res.error ?? res.fieldErrors?.description ?? "Could not save");
      }
    });
  }

  function onGenerate() {
    if (blockReason || generating) return;
    setGenError(undefined);
    startGenerating(async () => {
      const res = await generateChecklist(moduleId, type);
      if (res.ok) {
        setPreview({ provider: res.provider, items: res.items, key: Date.now() });
        toast.success(`${res.items.length} items generated — review them below`);
      } else {
        const msg = res.error ?? "AI is unavailable right now, try again in a minute";
        setGenError(msg);
        toast.error(msg);
      }
    });
  }

  return (
    <>
      <section className="mt-6 rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <label htmlFor="description" className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <FileText aria-hidden className="h-4 w-4 text-accent-600" />
          {label}
        </label>
        <textarea
          id="description"
          rows={5}
          className={`${inputClass} mt-2 resize-y`}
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
          <Button variant="secondary" icon={Save} disabled={!dirty || saving} onClick={onSave}>
            {saving ? "Saving…" : "Save"}
          </Button>
          <button
            type="button"
            className={btn("primary")}
            disabled={!!blockReason || generating}
            onClick={onGenerate}
            aria-describedby="generate-hint"
          >
            {!generating && <Sparkles aria-hidden className="h-4 w-4" />}
            {generating && (
              <span
                aria-hidden
                className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
            )}
            {generating ? "Generating…" : "Generate checklist"}
          </button>
          <span id="generate-hint" className="text-xs text-slate-500" aria-live="polite">
            {generating
              ? "Asking the AI — this usually takes a few seconds…"
              : blockReason ?? "Generates a draft from the saved description. You review it before saving."}
          </span>
        </div>
        {genError && !generating && (
          <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {genError}
          </p>
        )}
      </section>

      {preview && (
        <GeneratedPreview
          key={preview.key}
          moduleId={moduleId}
          type={type}
          provider={preview.provider}
          items={preview.items}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  );
}
