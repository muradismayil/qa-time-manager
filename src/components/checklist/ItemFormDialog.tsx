"use client";

import { useState, useTransition } from "react";
import Modal from "@/components/Modal";
import { useToast } from "@/components/ToastProvider";
import { Field, buttonClass, inputClass, selectClass } from "@/components/ui";
import { createItem, updateItem } from "@/app/projects/[id]/modules/actions";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  SEVERITIES,
  SEVERITY_LABELS,
  type ChecklistItemView,
  type ChecklistTypeValue,
} from "@/lib/checklist/constants";
import {
  EXPECTED_MAX,
  ITEM_TEXT_MAX,
  validateItemInput,
  type ItemFormValues,
} from "@/lib/checklist/validation";
import type { FieldErrors } from "@/lib/projects/validation";

type Props =
  | { mode: "create"; open: boolean; onClose: () => void; moduleId: string; type: ChecklistTypeValue }
  | { mode: "edit"; open: boolean; onClose: () => void; item: ChecklistItemView; type: ChecklistTypeValue };

const emptyItem: ItemFormValues = { text: "", expectedResult: "", severity: "AVERAGE", category: "" };

export default function ItemFormDialog(props: Props) {
  return (
    <Modal open={props.open} title={props.mode === "create" ? "Add checklist item" : "Edit checklist item"} onClose={props.onClose}>
      {/* Mounted only while open, so the form starts fresh every time. */}
      {props.open && <ItemForm {...props} />}
    </Modal>
  );
}

function ItemForm(props: Props) {
  const [values, setValues] = useState<ItemFormValues>(() =>
    props.mode === "edit"
      ? {
          text: props.item.text,
          expectedResult: props.item.expectedResult ?? "",
          severity: props.item.severity,
          category: props.item.category ?? "",
        }
      : emptyItem,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const set = (field: keyof ItemFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setValues((v) => ({ ...v, [field]: e.target.value }));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = validateItemInput(values, props.type);
    if (!v.ok) return setErrors(v.fieldErrors);
    setErrors({});
    startTransition(async () => {
      const res =
        props.mode === "create"
          ? await createItem(props.moduleId, props.type, values)
          : await updateItem(props.item.id, values);
      if (res.ok) {
        toast.success(props.mode === "create" ? "Item added" : "Item updated");
        props.onClose();
      } else {
        if (res.fieldErrors) setErrors(res.fieldErrors);
        toast.error(res.error ?? "Please fix the highlighted fields");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label="Check" htmlFor="item-text" error={errors.text}>
        <textarea
          id="item-text"
          rows={3}
          className={inputClass}
          value={values.text}
          onChange={set("text")}
          placeholder="e.g. Login with a valid email and password"
          aria-invalid={!!errors.text}
          autoFocus
        />
        <p className={`text-right text-xs ${values.text.trim().length > ITEM_TEXT_MAX ? "text-red-600" : "text-slate-400"}`}>
          {values.text.trim().length}/{ITEM_TEXT_MAX}
        </p>
      </Field>
      <Field label="Expected result (optional)" htmlFor="item-expected" error={errors.expectedResult}>
        <textarea
          id="item-expected"
          rows={2}
          className={inputClass}
          value={values.expectedResult}
          onChange={set("expectedResult")}
          maxLength={EXPECTED_MAX + 50}
          aria-invalid={!!errors.expectedResult}
        />
      </Field>
      <div className={`grid gap-4 ${props.type === "FUNCTIONAL" ? "grid-cols-2" : "grid-cols-1 max-w-xs"}`}>
        <Field label="Severity" htmlFor="item-severity" error={errors.severity}>
          <select id="item-severity" className={selectClass} value={values.severity} onChange={set("severity")} aria-invalid={!!errors.severity}>
            <option value="" disabled hidden>
              Choose…
            </option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {SEVERITY_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        {props.type === "FUNCTIONAL" && (
        <Field label="Category (test design technique)" htmlFor="item-category" error={errors.category}>
          <select id="item-category" className={selectClass} value={values.category} onChange={set("category")} aria-invalid={!!errors.category}>
            <option value="" disabled hidden>
              Choose…
            </option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
        )}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={buttonClass.secondary} onClick={props.onClose} disabled={pending}>
          Cancel
        </button>
        <button type="submit" className={buttonClass.primary} disabled={pending}>
          {pending ? "Saving…" : props.mode === "create" ? "Add item" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
