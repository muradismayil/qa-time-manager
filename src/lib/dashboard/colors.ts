// Dashboard chart colors. Hues follow the app's badges; steps were checked
// with the dataviz validator (light surface): severity palette passes all
// checks (orange has contrast < 3:1 → every bar carries a visible value
// label and each chart has a data table). Neutral states are gray on purpose.

import type { SeverityValue, StatusValue } from "@/lib/checklist/constants";
import type { BugStatusValue } from "@/lib/bugs/format";

export const SEVERITY_COLORS: Record<SeverityValue, string> = {
  CRITICAL: "#b91c1c", // red-700
  MAJOR: "#f97316", // orange-500
  AVERAGE: "#a16207", // yellow-700 (amber family, separable from orange)
  MINOR: "#0284c7", // sky-600
  ENHANCEMENT: "#059669", // emerald-600
};

export const STATUS_COLORS: Record<StatusValue, string> = {
  PASS: "#059669",
  FAIL: "#b91c1c",
  BLOCKED: "#d97706",
  SKIPPED: "#64748b", // neutral
  NOT_RUN: "#cbd5e1", // neutral, lighter
};

export const BUG_STATUS_COLORS: Record<BugStatusValue, string> = {
  DRAFT: "#94a3b8",
  READY: "#0284c7",
  REPORTED: "#059669",
};

export const PLANNED_COLOR = "#94a3b8"; // the plan is the reference → neutral
export const ACTUAL_COLOR = "#0284c7";
export const OVER_PLAN_COLOR = "#b91c1c";

export const AXIS_COLOR = "#e2e8f0"; // hairline grid/axis, one step off surface
export const TEXT_MUTED = "#64748b";
export const TEXT_PRIMARY = "#0f172a";
