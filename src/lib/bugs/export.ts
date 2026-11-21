// Jira copy text (pure, client-safe). Field order = corporate order.

import { SEVERITY_LABELS, type SeverityValue } from "@/lib/checklist/constants";

export type BugExportSource = {
  environment: string;
  summary: string;
  preconditions: string | null;
  steps: string[];
  actual: string;
  expected: string;
  additionalInfo: string | null;
  severity: SeverityValue;
};

/** Jira "Summary" field: the summary only. */
export function bugSummaryText(r: Pick<BugExportSource, "summary">): string {
  return r.summary.trim();
}

/** "1. …\n2. …" (empty steps skipped). */
export function numberedSteps(steps: string[]): string {
  return steps
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => `${i + 1}. ${s}`)
    .join("\n");
}

/**
 * Jira "Description" field: plain text without the summary. Section titles
 * are fixed; empty optional sections (Preconditions, Additional Information)
 * are omitted.
 */
export function bugDescriptionText(r: BugExportSource): string {
  const lines: string[] = [];
  lines.push("Environment:");
  r.environment
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l) => lines.push(l));
  const pre = r.preconditions?.trim();
  if (pre) lines.push(`Preconditions: ${pre}`);
  lines.push("Steps to Reproduce:");
  const steps = numberedSteps(r.steps);
  if (steps) lines.push(steps);
  lines.push(`Actual Result: ${r.actual.trim()}`);
  lines.push(`Expected Result: ${r.expected.trim()}`);
  const info = r.additionalInfo?.trim();
  if (info) lines.push(`Additional Information: ${info}`);
  lines.push(`Severity: ${SEVERITY_LABELS[r.severity]}`);
  return lines.join("\n");
}
