// Bug report validation shared by client and server (server = source of truth).

import { SEVERITIES, type SeverityValue } from "@/lib/checklist/constants";

export const SUMMARY_MIN = 15;
export const SUMMARY_MAX = 150;
export const STEP_MAX = 300;
export const STEPS_MAX = 20;
export const TEXT_MAX = 2000;
export const ENVIRONMENT_MAX = 1000;

/** Editable fields, in the corporate field order. */
export type BugReportFields = {
  environment: string;
  summary: string;
  preconditions: string;
  steps: string[];
  actual: string;
  expected: string;
  additionalInfo: string;
  severity: SeverityValue;
};

export type BugReportData = Omit<BugReportFields, "preconditions" | "additionalInfo"> & {
  preconditions: string | null;
  additionalInfo: string | null;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * Draft validation: types and length limits only (a Draft may be incomplete).
 * Empty steps are dropped.
 */
export function validateDraft(
  input: unknown,
): { ok: true; data: BugReportData } | { ok: false; errors: string[] } {
  const v = (input ?? {}) as Record<string, unknown>;
  const errors: string[] = [];
  const environment = str(v.environment);
  const summary = str(v.summary).replace(/\s*\n\s*/g, " ");
  const preconditions = str(v.preconditions);
  const actual = str(v.actual);
  const expected = str(v.expected);
  const additionalInfo = str(v.additionalInfo);
  const steps = (Array.isArray(v.steps) ? v.steps : []).map(str).filter(Boolean);

  if (environment.length > ENVIRONMENT_MAX) errors.push(`Environment must be at most ${ENVIRONMENT_MAX} characters`);
  if (summary.length > SUMMARY_MAX) errors.push(`Summary must be at most ${SUMMARY_MAX} characters`);
  if (steps.length > STEPS_MAX) errors.push(`At most ${STEPS_MAX} steps`);
  steps.forEach((s, i) => {
    if (s.length > STEP_MAX) errors.push(`Step ${i + 1} must be at most ${STEP_MAX} characters`);
  });
  for (const [label, value] of [
    ["Preconditions", preconditions],
    ["Actual result", actual],
    ["Expected result", expected],
    ["Additional information", additionalInfo],
  ] as const) {
    if (value.length > TEXT_MAX) errors.push(`${label} must be at most ${TEXT_MAX} characters`);
  }
  if (!(SEVERITIES as readonly string[]).includes(v.severity as string)) errors.push("Choose a severity");

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      environment,
      summary,
      preconditions: preconditions || null,
      steps,
      actual,
      expected,
      additionalInfo: additionalInfo || null,
      severity: v.severity as SeverityValue,
    },
  };
}

export type ReadyRule = { rule: string; ok: boolean };

/** The rules a report must pass to become Ready (shown one by one in the UI). */
export function readyRuleResults(r: {
  summary: string;
  steps: string[];
  actual: string;
  expected: string;
}): ReadyRule[] {
  const summary = r.summary.trim();
  const steps = r.steps.map((s) => s.trim()).filter(Boolean);
  return [
    // QA wording, no character counts (limits stay internal).
    { rule: "Summary follows the 'Where: What: When' format", ok: summary.includes(": ") },
    { rule: "Summary is not too short or too long", ok: summary.length >= SUMMARY_MIN && summary.length <= SUMMARY_MAX },
    { rule: "At least 2 steps to reproduce", ok: steps.length >= 2 },
    { rule: "First step opens the application", ok: (steps[0] ?? "").startsWith("Open") },
    { rule: "Actual result is filled in", ok: r.actual.trim().length > 0 },
    { rule: "Expected result is filled in", ok: r.expected.trim().length > 0 },
  ];
}

export const failingRules = (r: Parameters<typeof readyRuleResults>[0]) =>
  readyRuleResults(r).filter((x) => !x.ok).map((x) => x.rule);
