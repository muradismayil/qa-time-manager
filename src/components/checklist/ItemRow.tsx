"use client";

import { useState, useTransition } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { buttonClass, inputClass } from "@/components/ui";
import { deleteItem } from "@/app/projects/[id]/modules/actions";
import {
  CATEGORY_LABELS,
  SEVERITY_BADGE,
  SEVERITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  STATUS_STYLE,
  type ChecklistItemView,
  type StatusValue,
} from "@/lib/checklist/constants";
import {
  ACTUAL_MAX,
  COMMENT_MAX,
  validateStatusChange,
  type StatusData,
} from "@/lib/checklist/validation";
import ItemFormDialog from "./ItemFormDialog";

type Props = {
  item: ChecklistItemView;
  onChangeStatus: (id: string, data: StatusData) => void;
};

type FieldStatus = "FAIL" | "BLOCKED" | "SKIPPED";
type Draft = { status: FieldStatus; text: string; error?: string };

const needsField = (s: StatusValue): s is FieldStatus =>
  s === "FAIL" || s === "BLOCKED" || s === "SKIPPED";
const usesComment = (s: StatusValue) => s === "BLOCKED" || s === "SKIPPED";

/** The non-empty field the current status carries, if any. */
function currentField(item: ChecklistItemView): "actualResult" | "comment" | null {
  if (item.status === "FAIL" && item.actualResult) return "actualResult";
  if (usesComment(item.status) && item.comment) return "comment";
  return null;
}

/** Would switching to `next` clear the current field? */
function willClear(item: ChecklistItemView, next: StatusValue): boolean {
  const field = currentField(item);
  if (!field) return false;
  if (field === "comment") return !usesComment(next);
  return next !== "FAIL";
}

export default function ItemRow({ item, onChangeStatus }: Props) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<StatusValue | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();

  function proceed(next: StatusValue) {
    if (needsField(next)) {
      // Pre-fill the comment when moving between Blocked and Skipped.
      const text = next === "FAIL" ? "" : usesComment(item.status) ? (item.comment ?? "") : "";
      setDraft({ status: next, text });
    } else {
      setDraft(null);
      onChangeStatus(item.id, { status: next, actualResult: null, comment: null });
    }
  }

  function onSelect(next: StatusValue) {
    if (next === item.status && !draft) return;
    if (next === item.status && draft) return setDraft(null);
    if (willClear(item, next)) setConfirmStatus(next);
    else proceed(next);
  }

  function saveDraft() {
    if (!draft) return;
    const v = validateStatusChange(
      draft.status,
      draft.status === "FAIL" ? { actualResult: draft.text } : { comment: draft.text },
    );
    if (!v.ok) {
      setDraft({ ...draft, error: Object.values(v.fieldErrors)[0] });
      return;
    }
    setDraft(null);
    onChangeStatus(item.id, v.data);
  }

  function onDelete() {
    startDelete(async () => {
      const res = await deleteItem(item.id);
      if (res.ok) {
        toast.success("Item deleted");
        setConfirmDelete(false);
      } else toast.error(res.error ?? "Could not delete the item");
    });
  }

  const shownStatus = draft?.status ?? item.status;
  const clearedField = currentField(item) === "actualResult" ? "actual result" : "comment";

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-60 flex-1">
          <p className="text-sm text-slate-900">{item.text}</p>
          {item.expectedResult && (
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-medium">Expected:</span> {item.expectedResult}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_BADGE[item.severity]}`}>
              {SEVERITY_LABELS[item.severity]}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
              {CATEGORY_LABELS[item.category]}
            </span>
            <button type="button" className="text-xs text-slate-500 hover:text-slate-900" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button type="button" className="text-xs text-red-600 hover:text-red-800" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          </div>
        </div>

        <select
          aria-label="Status"
          className={`rounded-md border px-2 py-1.5 text-sm font-medium ${STATUS_STYLE[shownStatus]}`}
          value={shownStatus}
          onChange={(e) => onSelect(e.target.value as StatusValue)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {/* Saved field */}
      {!draft && item.status === "FAIL" && item.actualResult && (
        <SavedField label="Actual result" text={item.actualResult} tone="red" onEdit={() => setDraft({ status: "FAIL", text: item.actualResult ?? "" })} />
      )}
      {!draft && usesComment(item.status) && item.comment && (
        <SavedField
          label="Comment"
          text={item.comment}
          tone="amber"
          onEdit={() => setDraft({ status: item.status as FieldStatus, text: item.comment ?? "" })}
        />
      )}

      {/* Required field for Fail / Blocked / Skipped */}
      {draft && (
        <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <label htmlFor={`draft-${item.id}`} className="block text-xs font-medium text-slate-700">
            {draft.status === "FAIL" ? "Actual result (required)" : "Comment (required)"}
          </label>
          {draft.status === "FAIL" ? (
            <textarea
              id={`draft-${item.id}`}
              rows={3}
              autoFocus
              className={`${inputClass} mt-1`}
              value={draft.text}
              placeholder="What actually happened?"
              onChange={(e) => setDraft({ ...draft, text: e.target.value, error: undefined })}
              aria-invalid={!!draft.error}
            />
          ) : (
            <input
              id={`draft-${item.id}`}
              autoFocus
              className={`${inputClass} mt-1`}
              value={draft.text}
              placeholder={draft.status === "BLOCKED" ? "Why is it blocked?" : "Why is it skipped?"}
              onChange={(e) => setDraft({ ...draft, text: e.target.value, error: undefined })}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), saveDraft())}
              aria-invalid={!!draft.error}
            />
          )}
          <div className="mt-1 flex justify-between text-xs">
            <span className="text-red-600">{draft.error}</span>
            {draft.status === "FAIL" ? (
              <span className={draft.text.trim().length > ACTUAL_MAX ? "text-red-600" : "text-slate-400"}>
                {draft.text.trim().length}/{ACTUAL_MAX}
              </span>
            ) : (
              <span className={draft.text.trim().length > COMMENT_MAX ? "text-red-600" : "text-slate-400"}>
                {draft.text.trim().length}/{COMMENT_MAX}
              </span>
            )}
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" className={buttonClass.primary} onClick={saveDraft}>
              Save {STATUS_LABELS[draft.status]}
            </button>
            <button type="button" className={buttonClass.secondary} onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmStatus !== null}
        title={`Change status to ${confirmStatus ? STATUS_LABELS[confirmStatus] : ""}?`}
        confirmLabel="Continue"
        onConfirm={() => {
          const next = confirmStatus;
          setConfirmStatus(null);
          if (next) proceed(next);
        }}
        onCancel={() => setConfirmStatus(null)}
      >
        <p>
          The {clearedField} of this item will be cleared when the new status is saved.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete checklist item?"
        confirmLabel="Delete item"
        danger
        pending={deleting}
        onConfirm={onDelete}
        onCancel={() => setConfirmDelete(false)}
      >
        <p className="rounded-md bg-slate-50 px-3 py-2">{item.text}</p>
        <p>This item (and its bug report, if any) will be permanently deleted.</p>
      </ConfirmDialog>

      <ItemFormDialog mode="edit" open={editing} onClose={() => setEditing(false)} item={item} />
    </li>
  );
}

function SavedField({
  label,
  text,
  tone,
  onEdit,
}: {
  label: string;
  text: string;
  tone: "red" | "amber";
  onEdit: () => void;
}) {
  return (
    <div
      className={`mt-2 rounded-md px-3 py-2 text-xs ${
        tone === "red" ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-900"
      }`}
    >
      <span className="font-medium">{label}:</span> <span className="whitespace-pre-wrap">{text}</span>{" "}
      <button type="button" className="ml-1 underline" onClick={onEdit}>
        Edit
      </button>
    </div>
  );
}
