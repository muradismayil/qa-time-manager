import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { touchProject } from "@/lib/projects/touch";
import { LONG_ENTRY_MINUTES } from "@/lib/planner/config";
import { findOpenEntry, runLocked } from "@/lib/timers/core";

// POST /api/bug-timer/stop — used by navigator.sendBeacon when the bug report
// editor tab is closed. Stops the report's BUG_REPORTING entry only if it ran
// ≤ 3 h; longer entries stay open so the "Did you really work …?" question
// is asked the next time a timer is touched.
export async function POST(request: Request) {
  let reportId: unknown;
  try {
    reportId = (JSON.parse(await request.text()) as { reportId?: unknown }).reportId;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof reportId !== "string" || !reportId) return NextResponse.json({ ok: false }, { status: 400 });

  const result = await runLocked("beaconStopBugTimer", async (tx, now) => {
    const open = await findOpenEntry(tx, { kind: "BUG_REPORTING", bugReportId: reportId });
    if (!open) return { stopped: false, long: false };
    if ((now.getTime() - open.startedAt.getTime()) / 60_000 > LONG_ENTRY_MINUTES) return { stopped: false, long: true };
    await tx.timeEntry.update({ where: { id: open.id }, data: { endedAt: now } });
    return { stopped: true, long: false };
  });
  if (result.ok && result.stopped) {
    await touchProject({ reportId });
    revalidatePath("/", "layout");
  }
  return NextResponse.json(result.ok ? { ok: true, stopped: result.stopped, long: result.long } : { ok: false }, {
    status: result.ok ? 200 : 500,
  });
}
