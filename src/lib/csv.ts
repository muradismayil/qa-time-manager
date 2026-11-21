// CSV generation (RFC 4180) for server-side exports.

const BOM = "﻿";

/**
 * Guards against CSV/formula injection: cells starting with = + - @ TAB CR
 * are prefixed with an apostrophe so spreadsheet apps show them as text.
 */
function guard(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function csvCell(value: unknown): string {
  const s = guard(value === null || value === undefined ? "" : String(value));
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** UTF-8 BOM + header + rows, CRLF line endings (Excel-friendly). */
export function toCsv(header: string[], rows: unknown[][]): string {
  return BOM + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "project";

/** "<project>-v<version>-<kind>-<YYYY-MM-DD>.csv" */
export function csvFileName(project: { name: string; version: string }, kind: string, now = new Date()): string {
  return `${slug(project.name)}-v${project.version.replace(/[^0-9.]/g, "")}-${kind}-${now.toISOString().slice(0, 10)}.csv`;
}

export function csvResponse(body: string, fileName: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
