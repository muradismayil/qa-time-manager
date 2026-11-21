// Severity definitions — the company's official corporate Jira scale.
// Single source of truth: used by the AI checklist prompts (Phase 4) and
// must be reused by bug reports (Phase 6). Do not reword.

import { SEVERITIES, type SeverityValue } from "./constants";

export const SEVERITY_INTRO = "Severity means how serious the defect would be if this check fails.";

export const SEVERITY_DEFINITIONS: Record<SeverityValue, string> = {
  CRITICAL: "the defect completely blocks the application; it is impossible to continue testing.",
  MAJOR:
    "the defect partially blocks the application or one or more parts of the functionality; continuing testing is impossible or limited.",
  AVERAGE:
    "the defect disrupts the normal operation of one or more functions but does not prevent further testing; also a serious, obvious defect in the user interface.",
  MINOR:
    "a minor functional bug or GUI defect; the fix slightly improves behavior; testing continues by the scenario without changes.",
  ENHANCEMENT:
    "a recommendation that does not require changes; testing continues by the scenario without changes.",
};

/** Prompt-ready block: intro + one line per allowed value. */
export function severityDefinitionsText(intro: string = SEVERITY_INTRO): string {
  return [
    intro,
    "Severity (use exactly one of these values):",
    ...SEVERITIES.map((s) => `- ${s}: ${SEVERITY_DEFINITIONS[s]}`),
  ].join("\n");
}
