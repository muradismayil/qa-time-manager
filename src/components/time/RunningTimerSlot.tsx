import { connection } from "next/server";
import { getRunningTimer, type RunningTimer } from "@/lib/planner/queries";
import RunningTimerBadge from "./RunningTimerBadge";

/** Server part of the sidebar indicator (rendered inside <Suspense>). */
export default async function RunningTimerSlot() {
  await connection();
  let timer: RunningTimer | null = null;
  try {
    timer = await getRunningTimer();
  } catch (e) {
    // The sidebar widget must never break a page.
    const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
    console.error("[time] running timer lookup failed", code, e instanceof Error ? e.message.split("\n").pop() : "");
  }
  return timer ? <RunningTimerBadge timer={timer} /> : null;
}
