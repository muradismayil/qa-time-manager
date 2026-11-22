// Module / checklist validation shared by client and server.
// The server re-validates everything (source of truth).

import {
  CATEGORIES,
  CHECKLIST_TYPES,
  SEVERITIES,
  STATUSES,
  type CategoryValue,
  type ChecklistTypeValue,
  type SeverityValue,
  type StatusValue,
} from "./constants";
import type { FieldErrors, ValidationResult } from "@/lib/projects/validation";

export const MODULE_NAME_MIN = 2;
export const MODULE_NAME_MAX = 60;
export const DESCRIPTION_MAX = 5000;
export const ITEM_TEXT_MIN = 5;
export const ITEM_TEXT_MAX = 300;
export const EXPECTED_MAX = 1000;
export const ACTUAL_MAX = 2000;
export const COMMENT_MAX = 200;
/** AI generation needs a saved description of at least this many characters. */
export const GENERATE_DESCRIPTION_MIN = 30;
export const GENERATE_MAX_ITEMS = 25;

/** A generated item shown in the preview (not saved yet). */
export type GeneratedItemView = {
  text: string;
  expectedResult: string;
  severity: SeverityValue;
  category: CategoryValue | null;
  /** Same text (case/punctuation/whitespace-insensitive) as an existing item. */
  duplicate: boolean;
};

/** Why generation is not possible for this saved description, or null. */
export function generateBlockReason(savedDescription: string): string | null {
  const len = savedDescription.trim().length;
  if (len === 0) return "Write and save a description first";
  if (len < GENERATE_DESCRIPTION_MIN)
    return `Description needs at least ${GENERATE_DESCRIPTION_MIN} characters (now ${len})`;
  if (len > DESCRIPTION_MAX) return `Description must be at most ${DESCRIPTION_MAX} characters`;
  return null;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

export const isChecklistType = (v: unknown): v is ChecklistTypeValue =>
  oneOf(CHECKLIST_TYPES, v);
export const isStatus = (v: unknown): v is StatusValue => oneOf(STATUSES, v);

export function moduleDuplicateMessage(name: string): string {
  return `Module '${name}' already exists in this project`;
}

export function validateModuleName(input: unknown): ValidationResult<string> {
  const name = str(input);
  let error: string | undefined;
  if (!name) error = "Module name is required";
  else if (name.length < MODULE_NAME_MIN)
    error = `Module name must be at least ${MODULE_NAME_MIN} characters`;
  else if (name.length > MODULE_NAME_MAX)
    error = `Module name must be at most ${MODULE_NAME_MAX} characters`;
  return error ? { ok: false, fieldErrors: { name: error } } : { ok: true, data: name };
}

export function validateDescription(input: unknown): ValidationResult<string | null> {
  const text = typeof input === "string" ? input.trim() : "";
  if (text.length > DESCRIPTION_MAX)
    return {
      ok: false,
      fieldErrors: { description: `Description must be at most ${DESCRIPTION_MAX} characters` },
    };
  return { ok: true, data: text || null };
}

export type ItemFormValues = {
  text: string;
  expectedResult: string;
  severity: SeverityValue | "";
  category: CategoryValue | "";
};

export type ItemData = {
  text: string;
  expectedResult: string | null;
  severity: SeverityValue;
  /** Functional: one of the 4 techniques. GUI: always null. */
  category: CategoryValue | null;
};

/**
 * Item add/edit validation. Category = test design technique: required for
 * Functional items, always null for GUI items. (Status changes never check it.)
 */
export function validateItemInput(input: unknown, checklistType: ChecklistTypeValue): ValidationResult<ItemData> {
  const v = (input ?? {}) as Record<string, unknown>;
  const errors: FieldErrors = {};

  const text = str(v.text);
  if (!text) errors.text = "Text is required";
  else if (text.length < ITEM_TEXT_MIN)
    errors.text = `Text must be at least ${ITEM_TEXT_MIN} characters`;
  else if (text.length > ITEM_TEXT_MAX)
    errors.text = `Text must be at most ${ITEM_TEXT_MAX} characters`;

  const expected = str(v.expectedResult);
  if (expected.length > EXPECTED_MAX)
    errors.expectedResult = `Expected result must be at most ${EXPECTED_MAX} characters`;

  if (!oneOf(SEVERITIES, v.severity)) errors.severity = "Choose a severity";
  const functional = checklistType === "FUNCTIONAL";
  if (functional && !oneOf(CATEGORIES, v.category)) errors.category = "Choose a category";

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    data: {
      text,
      expectedResult: expected || null,
      severity: v.severity as SeverityValue,
      category: functional ? (v.category as CategoryValue) : null,
    },
  };
}

export type StatusData = {
  status: StatusValue;
  actualResult: string | null;
  comment: string | null;
};

/**
 * Status rules. Fail needs an actual result; Blocked/Skipped need a comment.
 * The field that does not apply to the new status is cleared.
 */
export function validateStatusChange(
  status: unknown,
  fields: { actualResult?: unknown; comment?: unknown } = {},
): ValidationResult<StatusData> {
  if (!isStatus(status)) return { ok: false, fieldErrors: { status: "Invalid status" } };

  if (status === "FAIL") {
    const actual = str(fields.actualResult);
    if (!actual)
      return { ok: false, fieldErrors: { actualResult: "Actual result is required for Fail" } };
    if (actual.length > ACTUAL_MAX)
      return {
        ok: false,
        fieldErrors: { actualResult: `Actual result must be at most ${ACTUAL_MAX} characters` },
      };
    return { ok: true, data: { status, actualResult: actual, comment: null } };
  }

  if (status === "BLOCKED" || status === "SKIPPED") {
    const comment = str(fields.comment);
    if (!comment)
      return {
        ok: false,
        fieldErrors: {
          comment: `A comment is required for ${status === "BLOCKED" ? "Blocked" : "Skipped"}`,
        },
      };
    if (comment.length > COMMENT_MAX)
      return {
        ok: false,
        fieldErrors: { comment: `Comment must be at most ${COMMENT_MAX} characters` },
      };
    return { ok: true, data: { status, actualResult: null, comment } };
  }

  return { ok: true, data: { status, actualResult: null, comment: null } };
}
