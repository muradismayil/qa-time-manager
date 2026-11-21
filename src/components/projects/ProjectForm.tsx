"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ToastProvider";
import { Field, buttonClass, inputClass } from "@/components/ui";
import { createProject, updateProject } from "@/app/projects/actions";
import {
  NAME_MAX,
  RESERVE_DEFAULT,
  RESERVE_MAX,
  localToday,
  validateProjectInput,
  type FieldErrors,
  type ProjectFormValues,
} from "@/lib/projects/validation";

export const emptyProjectForm: ProjectFormValues = {
  name: "",
  type: "",
  version: "1.0",
  os: "",
  browser: "",
  device: "",
  appUrl: "",
  deadline: "",
  budgetHours: "",
  budgetMinutes: "",
  bugReservePercent: String(RESERVE_DEFAULT),
};

type Props =
  | { mode: "create"; initial?: ProjectFormValues }
  | { mode: "edit"; projectId: string; initial: ProjectFormValues };

export default function ProjectForm(props: Props) {
  const [values, setValues] = useState<ProjectFormValues>(props.initial ?? emptyProjectForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const setField = (field: keyof ProjectFormValues, value: string) =>
    setValues((v) => ({ ...v, [field]: value }));

  const onText = (field: keyof ProjectFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) => setField(field, e.target.value);

  function onTypeChange(type: "WEB" | "MOBILE") {
    // Clear the environment fields that no longer apply.
    setValues((v) => ({
      ...v,
      type,
      browser: type === "WEB" ? v.browser : "",
      device: type === "MOBILE" ? v.device : "",
    }));
    setErrors((e) => ({ ...e, type: undefined, browser: undefined, device: undefined }));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = validateProjectInput(values, {
      minDeadline: props.mode === "create" ? localToday() : undefined,
    });
    if (!v.ok) {
      setErrors(v.fieldErrors);
      return;
    }
    setErrors({});

    startTransition(async () => {
      const res =
        props.mode === "create"
          ? await createProject(values)
          : await updateProject(props.projectId, values);
      if (res.ok) {
        toast.success(
          props.mode === "create"
            ? `Project '${v.data.name}' v${v.data.version} created`
            : "Project updated",
        );
        router.push(`/projects/${res.id}`);
      } else {
        if (res.fieldErrors) setErrors(res.fieldErrors);
        toast.error(res.error ?? "Please fix the highlighted fields");
      }
    });
  }

  const textInput = (field: keyof ProjectFormValues, placeholder?: string, extra?: object) => (
    <input
      id={field}
      name={field}
      className={inputClass}
      value={values[field]}
      onChange={onText(field)}
      placeholder={placeholder}
      aria-invalid={!!errors[field]}
      aria-describedby={errors[field] ? `${field}-error` : undefined}
      {...extra}
    />
  );

  const cancelHref = props.mode === "edit" ? `/projects/${props.projectId}` : "/projects";

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-2xl space-y-5 rounded-lg border border-slate-200 bg-white p-6">
      <Field label="Name" htmlFor="name" error={errors.name}>
        {textInput("name", "e.g. Online Shop", { maxLength: NAME_MAX + 20 })}
      </Field>

      <fieldset>
        <legend className="mb-1 block text-sm font-medium text-slate-700">Type</legend>
        <div className="flex gap-6">
          {(["WEB", "MOBILE"] as const).map((t) => (
            <label key={t} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="type"
                value={t}
                checked={values.type === t}
                onChange={() => onTypeChange(t)}
              />
              {t === "WEB" ? "Web" : "Mobile"}
            </label>
          ))}
        </div>
        {errors.type && <p className="mt-1 text-sm text-red-600">{errors.type}</p>}
      </fieldset>

      {values.type === "WEB" && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="OS" htmlFor="os" error={errors.os}>
            {textInput("os", "Windows 11")}
          </Field>
          <Field label="Browser" htmlFor="browser" error={errors.browser}>
            {textInput("browser", "Chrome 131")}
          </Field>
        </div>
      )}
      {values.type === "MOBILE" && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Device" htmlFor="device" error={errors.device}>
            {textInput("device", "iPhone 15")}
          </Field>
          <Field label="OS" htmlFor="os" error={errors.os}>
            {textInput("os", "iOS 18")}
          </Field>
        </div>
      )}

      {values.type && (
        <Field
          label={values.type === "WEB" ? "Application URL (optional)" : "App download / store link (optional)"}
          htmlFor="appUrl"
          error={errors.appUrl}
          hint="Used as step 1 of generated bug reports"
        >
          {textInput("appUrl", values.type === "WEB" ? "https://shop.example.com" : "https://apps.apple.com/…", { type: "url" })}
        </Field>
      )}

      <div className="grid grid-cols-2 gap-4">
        <Field label="Version" htmlFor="version" error={errors.version} hint="Digits separated by dots, e.g. 1.0 or 2.1.3">
          {textInput("version", "1.0")}
        </Field>
        <Field
          label="Deadline"
          htmlFor="deadline"
          error={errors.deadline}
          hint={props.mode === "create" ? "Cannot be in the past" : undefined}
        >
          {textInput("deadline", undefined, { type: "date" })}
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700">Time budget</span>
          <div className="flex items-center gap-2">
            <input
              id="budgetHours"
              aria-label="Hours"
              className={inputClass}
              inputMode="numeric"
              value={values.budgetHours}
              onChange={onText("budgetHours")}
              placeholder="0"
              aria-invalid={!!errors.budget}
            />
            <span className="text-sm text-slate-500">h</span>
            <input
              id="budgetMinutes"
              aria-label="Minutes"
              className={inputClass}
              inputMode="numeric"
              value={values.budgetMinutes}
              onChange={onText("budgetMinutes")}
              placeholder="0"
              aria-invalid={!!errors.budget}
            />
            <span className="text-sm text-slate-500">min</span>
          </div>
          {errors.budget && <p className="mt-1 text-sm text-red-600">{errors.budget}</p>}
        </div>
        <Field
          label="Bug reporting reserve (%)"
          htmlFor="bugReservePercent"
          error={errors.bugReservePercent}
          hint={`Share of the budget reserved for bug reports, 0–${RESERVE_MAX}`}
        >
          {textInput("bugReservePercent", String(RESERVE_DEFAULT), { inputMode: "numeric" })}
        </Field>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-5">
        <Link href={cancelHref} className={buttonClass.secondary}>
          Cancel
        </Link>
        <button type="submit" className={buttonClass.primary} disabled={pending}>
          {pending ? "Saving…" : props.mode === "create" ? "Create project" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
