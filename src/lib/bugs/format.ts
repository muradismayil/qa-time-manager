// Bug report display helpers (client-safe).

export const BUG_STATUSES = ["DRAFT", "READY", "REPORTED"] as const;
export type BugStatusValue = (typeof BUG_STATUSES)[number];

export const BUG_STATUS_LABELS: Record<BugStatusValue, string> = {
  DRAFT: "Draft",
  READY: "Ready",
  REPORTED: "Reported to Jira",
};

export const BUG_STATUS_BADGE: Record<BugStatusValue, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  READY: "bg-sky-100 text-sky-800",
  REPORTED: "bg-emerald-100 text-emerald-800",
};

/** 7 → "BUG-7" */
export const bugKey = (n: number) => `BUG-${n}`;

/** Environment block snapshot (first field of every report). */
export function environmentSnapshot(p: {
  type: "WEB" | "MOBILE";
  os: string;
  browser: string | null;
  device: string | null;
  version: string;
  appUrl: string | null;
}): string {
  const lines =
    p.type === "WEB"
      ? [`OS: ${p.os}`, `Browser: ${p.browser ?? "—"}`]
      : [`Device: ${p.device ?? "—"}`, `OS: ${p.os}`];
  lines.push(`Version: ${p.version}`);
  if (p.appUrl) lines.push(`${p.type === "WEB" ? "URL" : "App link"}: ${p.appUrl}`);
  return lines.join("\n");
}
