// Project validation shared by client (instant feedback) and server
// (source of truth). Input is treated as untrusted.

import { VERSION_PATTERN } from "./version";

export type ProjectTypeValue = "WEB" | "MOBILE";

/** Raw form values (all strings, as typed by the user). */
export type ProjectFormValues = {
  name: string;
  type: ProjectTypeValue | "";
  version: string;
  os: string;
  browser: string;
  device: string;
  appUrl: string;
  deadline: string; // YYYY-MM-DD
  budgetHours: string;
  budgetMinutes: string;
  bugReservePercent: string;
};

export type NewVersionFormValues = {
  version: string;
  os: string;
  browser: string;
  device: string;
  appUrl: string;
  deadline: string;
  budgetHours: string;
  budgetMinutes: string;
};

/** Normalized data ready for the database. */
export type ProjectData = {
  name: string;
  type: ProjectTypeValue;
  version: string;
  os: string;
  browser: string | null;
  device: string | null;
  appUrl: string | null;
  deadline: string; // YYYY-MM-DD
  timeBudgetMinutes: number;
  bugReservePercent: number;
};

export type NewVersionData = {
  version: string;
  os: string;
  browser: string | null;
  device: string | null;
  appUrl: string | null;
  deadline: string; // YYYY-MM-DD
  timeBudgetMinutes: number;
};

export type FieldErrors = Partial<Record<string, string>>;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; fieldErrors: FieldErrors };

export const NAME_MIN = 2;
export const NAME_MAX = 80;
export const ENV_MAX = 60;
export const RESERVE_MIN = 0;
export const RESERVE_MAX = 50;
export const RESERVE_DEFAULT = 20;
export const HOURS_MAX = 9999;

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export function duplicateMessage(name: string, version: string): string {
  return `Project '${name}' version ${version} already exists`;
}

/** Today's date in the browser's local time zone, YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Earliest deadline the server accepts on create. One day of tolerance
 * because the user's local "today" can be behind UTC.
 */
export function serverMinDeadline(): string {
  const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function validateVersion(version: string, errors: FieldErrors) {
  if (!version) errors.version = "Version is required";
  else if (version.length > 20) errors.version = "Version is too long";
  else if (!VERSION_PATTERN.test(version))
    errors.version = "Use digits separated by dots, e.g. 1.0 or 2.1.3";
}

function validateEnvironment(
  type: ProjectTypeValue | "",
  os: string,
  browser: string,
  device: string,
  errors: FieldErrors,
) {
  const check = (field: string, label: string, value: string) => {
    if (!value) errors[field] = `${label} is required`;
    else if (value.length > ENV_MAX)
      errors[field] = `${label} must be at most ${ENV_MAX} characters`;
  };
  if (type === "WEB") {
    check("os", "OS", os);
    check("browser", "Browser", browser);
  } else if (type === "MOBILE") {
    check("device", "Device", device);
    check("os", "OS", os);
  }
}

function parseIntField(raw: string, emptyValue: number | null): number | null {
  if (raw === "") return emptyValue;
  if (!/^\d+$/.test(raw)) return null;
  return Number.parseInt(raw, 10);
}

export const APP_URL_MAX = 500;

/** Optional http(s) URL of the app under test (Web URL or store link). */
function validateAppUrl(raw: string, errors: FieldErrors): string | null {
  if (!raw) return null;
  if (raw.length > APP_URL_MAX) {
    errors.appUrl = `URL must be at most ${APP_URL_MAX} characters`;
    return null;
  }
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
  } catch {
    errors.appUrl = "Enter a valid http(s) URL, e.g. https://example.com";
    return null;
  }
  return raw;
}

/** Shared deadline rule (project form + new-version dialog). */
function validateDeadline(
  deadline: string,
  minDeadline: string | undefined,
  errors: FieldErrors,
): string {
  if (!deadline) errors.deadline = "Deadline is required";
  else if (!isValidDate(deadline)) errors.deadline = "Enter a valid date";
  else if (minDeadline && deadline < minDeadline)
    errors.deadline = "Deadline cannot be in the past";
  return deadline;
}

/** Shared time budget rule: hours + minutes, total > 0. Returns minutes. */
function validateBudget(v: Record<string, unknown>, errors: FieldErrors): number {
  const hours = parseIntField(str(v.budgetHours), 0);
  const minutes = parseIntField(str(v.budgetMinutes), 0);
  if (hours === null || hours > HOURS_MAX)
    errors.budget = `Hours must be a whole number from 0 to ${HOURS_MAX}`;
  else if (minutes === null || minutes > 59)
    errors.budget = "Minutes must be a whole number from 0 to 59";
  else if (hours * 60 + minutes <= 0)
    errors.budget = "Time budget must be greater than 0";
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function validateProjectInput(
  input: unknown,
  options: { minDeadline?: string } = {},
): ValidationResult<ProjectData> {
  const v = (input ?? {}) as Record<string, unknown>;
  const errors: FieldErrors = {};

  const name = str(v.name);
  if (!name) errors.name = "Name is required";
  else if (name.length < NAME_MIN)
    errors.name = `Name must be at least ${NAME_MIN} characters`;
  else if (name.length > NAME_MAX)
    errors.name = `Name must be at most ${NAME_MAX} characters`;

  const rawType = str(v.type);
  const type: ProjectTypeValue | "" =
    rawType === "WEB" || rawType === "MOBILE" ? rawType : "";
  if (!type) errors.type = "Choose Web or Mobile";

  const version = str(v.version);
  validateVersion(version, errors);

  const os = str(v.os);
  const browser = str(v.browser);
  const device = str(v.device);
  validateEnvironment(type, os, browser, device, errors);
  const appUrl = validateAppUrl(str(v.appUrl), errors);

  const deadline = validateDeadline(str(v.deadline), options.minDeadline, errors);
  const timeBudgetMinutes = validateBudget(v, errors);

  const reserve = parseIntField(str(v.bugReservePercent), null);
  if (reserve === null || reserve < RESERVE_MIN || reserve > RESERVE_MAX)
    errors.bugReservePercent = `Enter a whole number from ${RESERVE_MIN} to ${RESERVE_MAX}`;

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };

  return {
    ok: true,
    data: {
      name,
      type: type as ProjectTypeValue,
      version,
      os,
      // Fields that do not apply to the type are cleared.
      browser: type === "WEB" ? browser : null,
      device: type === "MOBILE" ? device : null,
      appUrl,
      deadline,
      timeBudgetMinutes,
      bugReservePercent: reserve as number,
    },
  };
}

/** Validates the "Create new version" dialog for a source of the given type. */
export function validateNewVersionInput(
  input: unknown,
  type: ProjectTypeValue,
  options: { minDeadline?: string } = {},
): ValidationResult<NewVersionData> {
  const v = (input ?? {}) as Record<string, unknown>;
  const errors: FieldErrors = {};
  const version = str(v.version);
  validateVersion(version, errors);
  const os = str(v.os);
  const browser = str(v.browser);
  const device = str(v.device);
  validateEnvironment(type, os, browser, device, errors);
  const appUrl = validateAppUrl(str(v.appUrl), errors);
  const deadline = validateDeadline(str(v.deadline), options.minDeadline, errors);
  const timeBudgetMinutes = validateBudget(v, errors);
  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    data: {
      version,
      os,
      browser: type === "WEB" ? browser : null,
      device: type === "MOBILE" ? device : null,
      appUrl,
      deadline,
      timeBudgetMinutes,
    },
  };
}
