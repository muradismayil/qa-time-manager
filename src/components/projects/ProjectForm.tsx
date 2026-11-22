"use client";

import { useLayoutEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Globe, Smartphone } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { useUnsavedChangesGuard } from "@/components/UnsavedChangesGuard";
import { Button, Card, Field, inputClass } from "@/components/ui";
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
  version: "",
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

const sameValues = (a: ProjectFormValues, b: ProjectFormValues) =>
  (Object.keys(a) as (keyof ProjectFormValues)[]).every((k) => a[k] === b[k]);

export default function ProjectForm(props: Props) {
  const initial = props.initial ?? emptyProjectForm;
  const [values, setValues] = useState<ProjectFormValues>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const dirty = !sameValues(values, initial);
  const reset = () => {
    setValues(initial);
    setErrors({});
  };
  const guard = useUnsavedChangesGuard(dirty && !pending, reset);

  // Next keeps hidden pages alive (<Activity>): reset when this page is
  // hidden, so "Create project" always opens with an empty form.
  useLayoutEffect(() => {
    return () => {
      setValues(initial);
      setErrors({});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        reset(); // keep the form fresh (Activity preserves state)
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
    <Card className="max-w-2xl">
      <form onSubmit={onSubmit} noValidate className="space-y-5 p-6">
        <Field label="Name" htmlFor="name" error={errors.name}>
          {textInput("name", "e.g. Online Shop", { maxLength: NAME_MAX + 20 })}
        </Field>

        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium text-slate-700">Type</legend>
          <div className="grid max-w-sm grid-cols-2 gap-2">
            {(["WEB", "MOBILE"] as const).map((t) => {
              const Icon = t === "WEB" ? Globe : Smartphone;
              const checked = values.type === t;
              return (
                <label
                  key={t}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500 ${
                    checked ? "border-accent-500 bg-accent-50 text-accent-700" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                  }`}
                >
                  <input
                    type="radio"
                    name="type"
                    value={t}
                    checked={checked}
                    onChange={() => onTypeChange(t)}
                    className="sr-only"
                  />
                  <Icon aria-hidden className="h-4 w-4" />
                  {t === "WEB" ? "Web" : "Mobile"}
                </label>
              );
            })}
          </div>
          {errors.type && <p className="mt-1.5 text-sm text-red-600">{errors.type}</p>}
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
          <Field label="Version" htmlFor="version" error={errors.version}>
            {textInput("version", "e.g. 1.0")}
          </Field>
          <Field label="Deadline" htmlFor="deadline" error={errors.deadline}>
            {textInput("deadline", undefined, { type: "date" })}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Time budget</span>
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
            {errors.budget && <p className="mt-1.5 text-sm text-red-600">{errors.budget}</p>}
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
          <Button variant="secondary" onClick={() => guard.confirmLeave(cancelHref)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Saving…" : props.mode === "create" ? "Create project" : "Save changes"}
          </Button>
        </div>
      </form>
      {guard.dialog}
    </Card>
  );
}
