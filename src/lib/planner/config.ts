// Time planner settings (client-safe constants).

import type { SeverityValue } from "@/lib/checklist/constants";

/** Weight of one checklist item by severity, used to split testing time. */
export const SEVERITY_WEIGHTS: Record<SeverityValue, number> = {
  CRITICAL: 5,
  MAJOR: 4,
  AVERAGE: 3,
  MINOR: 2,
  ENHANCEMENT: 1,
};

/** Planned times are rounded to this step (minutes). */
export const PLAN_STEP_MINUTES = 5;

/** Entries longer than this ask "Did you really work …?" on pause/finish. */
export const LONG_ENTRY_MINUTES = 180;

/** Planned-vs-actual color thresholds (share of the plan). */
export const PROGRESS_WARN = 0.8;

/** Max manual planned time per module. */
export const MAX_PLANNED_HOURS = 9999;
