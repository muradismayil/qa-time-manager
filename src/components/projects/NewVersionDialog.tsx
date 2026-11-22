"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { useToast } from "@/components/ToastProvider";
import { CopyPlus } from "lucide-react";
import { Button, Field, buttonClass, inputClass } from "@/components/ui";
import { createNewVersion } from "@/app/projects/actions";
import {
  duplicateMessage,
  localToday,
  validateNewVersionInput,
  type FieldErrors,
  type NewVersionFormValues,
} from "@/lib/projects/validation";

type Props = {
  source: {
    id: string;
    name: string;
    version: string;
    type: "WEB" | "MOBILE";
    os: string;
    browser: string | null;
    device: string | null;
    appUrl: string | null;
    deadline: string;
    timeBudgetMinutes: number;
  };
  suggestedVersion: string;
  existingVersions: string[];
};

export default function NewVersionDialog({ source, suggestedVersion, existingVersions }: Props) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<NewVersionFormValues>(() => initial());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function initial(): NewVersionFormValues {
    return {
      version: suggestedVersion,
      os: source.os,
      browser: source.browser ?? "",
      device: source.device ?? "",
      appUrl: source.appUrl ?? "",
      deadline: source.deadline,
      budgetHours: String(Math.floor(source.timeBudgetMinutes / 60)),
      budgetMinutes: String(source.timeBudgetMinutes % 60),
    };
  }

  function openDialog() {
    setValues(initial());
    setErrors({});
    setOpen(true);
  }

  const set = (field: keyof NewVersionFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [field]: e.target.value }));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = validateNewVersionInput(values, source.type, { minDeadline: localToday() });
    if (!v.ok) return setErrors(v.fieldErrors);
    if (existingVersions.includes(v.data.version))
      return setErrors({ version: duplicateMessage(source.name, v.data.version) });
    setErrors({});

    startTransition(async () => {
      const res = await createNewVersion(source.id, values);
      if (res.ok) {
        toast.success(`Version ${res.version} of '${source.name}' created`);
        setOpen(false);
        router.push(`/projects/${res.id}`);
      } else {
        if (res.fieldErrors) setErrors(res.fieldErrors);
        toast.error(res.error ?? "Please fix the highlighted fields");
      }
    });
  }

  const input = (
    field: keyof NewVersionFormValues,
    id: string,
    placeholder?: string,
    extra?: object,
  ) => (
    <input
      id={id}
      className={inputClass}
      value={values[field]}
      onChange={set(field)}
      placeholder={placeholder}
      aria-invalid={!!errors[field]}
      aria-describedby={errors[field] ? `${id}-error` : undefined}
      {...extra}
    />
  );

  return (
    <>
      <Button icon={CopyPlus} onClick={openDialog}>
        Create new version
      </Button>
      <Modal
        open={open}
        title={`New version of '${source.name}'`}
        onClose={() => !pending && setOpen(false)}
      >
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <p className="text-sm text-slate-600">
            Copies all modules and checklist items from v{source.version}. Statuses,
            comments, actual results, bug reports and time data are <strong>not</strong>{" "}
            copied.
          </p>
          <Field label="New version" htmlFor="nv-version" error={errors.version} hint="e.g. 2.0 or 2.1.3">
            {input("version", "nv-version")}
          </Field>
          {source.type === "WEB" ? (
            <div className="grid grid-cols-2 gap-4">
              <Field label="OS" htmlFor="nv-os" error={errors.os}>
                {input("os", "nv-os", "Windows 11")}
              </Field>
              <Field label="Browser" htmlFor="nv-browser" error={errors.browser}>
                {input("browser", "nv-browser", "Chrome 131")}
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Device" htmlFor="nv-device" error={errors.device}>
                {input("device", "nv-device", "iPhone 15")}
              </Field>
              <Field label="OS" htmlFor="nv-os" error={errors.os}>
                {input("os", "nv-os", "iOS 18")}
              </Field>
            </div>
          )}
          <Field
            label={source.type === "WEB" ? "Application URL (optional)" : "App download / store link (optional)"}
            htmlFor="nv-appUrl"
            error={errors.appUrl}
          >
            {input("appUrl", "nv-appUrl", "https://…", { type: "url" })}
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Deadline" htmlFor="nv-deadline" error={errors.deadline} hint="Cannot be in the past">
              {input("deadline", "nv-deadline", undefined, { type: "date" })}
            </Field>
            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700">Time budget</span>
              <div className="flex items-center gap-2">
                {input("budgetHours", "nv-hours", "0", { inputMode: "numeric", "aria-label": "Hours", "aria-invalid": !!errors.budget })}
                <span className="text-sm text-slate-500">h</span>
                {input("budgetMinutes", "nv-minutes", "0", { inputMode: "numeric", "aria-label": "Minutes", "aria-invalid": !!errors.budget })}
                <span className="text-sm text-slate-500">min</span>
              </div>
              {errors.budget && <p className="mt-1 text-sm text-red-600">{errors.budget}</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </button>
            <button type="submit" className={buttonClass.primary} disabled={pending}>
              {pending ? "Creating…" : "Create version"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
