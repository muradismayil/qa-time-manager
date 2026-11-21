// Display helpers (safe on client and server).

export function formatBudget(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

/** Deadline is a date-only value stored as UTC midnight. */
export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  return d.toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function environmentSummary(p: {
  type: "WEB" | "MOBILE";
  os: string;
  browser: string | null;
  device: string | null;
}): string {
  return p.type === "WEB"
    ? `${p.os} · ${p.browser ?? "—"}`
    : `${p.device ?? "—"} · ${p.os}`;
}
