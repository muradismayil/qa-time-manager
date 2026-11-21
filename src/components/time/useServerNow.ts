"use client";

import { useEffect, useState } from "react";

/**
 * Live "now" in epoch ms, aligned with the server clock.
 * The first render returns `serverNow` exactly (identical on server and
 * client → no hydration mismatch); afterwards it ticks every `intervalMs`
 * using the client clock corrected by the measured offset.
 */
export function useServerNow(serverNow: string, intervalMs = 1000): number {
  const serverMs = Date.parse(serverNow);
  const [now, setNow] = useState(serverMs);
  useEffect(() => {
    const offset = serverMs - Date.now();
    const id = setInterval(() => setNow(Date.now() + offset), intervalMs);
    return () => clearInterval(id);
  }, [serverMs, intervalMs]);
  return Math.max(now, serverMs);
}

/** 3725 s → "1:02:05", 65 s → "1:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
