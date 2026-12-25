import React from "react";
import { clock24 } from "./dayArcModel";
import type { NowV10Copy } from "./nowV10Copy";

/** Inside the parent's own quiet hours, a window that may wrap midnight (21 to 8). */
export function inQuietHours(hour: number, quietStart: number, quietEnd: number): boolean {
  if (quietStart === quietEnd) return false;
  return quietStart > quietEnd ? hour >= quietStart || hour < quietEnd : hour >= quietStart && hour < quietEnd;
}

/**
 * The words under Now's greeting, on the scene whose sun is the time of day: the clock now, the
 * quiet hours the parent set in Gentle reminders, and the soonest date when nothing below draws it.
 * It says what the day arc drew, so the screen keeps one sun. Real things only; no invented times.
 * The phone's picture is short, so its scene carries the clock alone (`part="clock"`) and the rest
 * reads under the focus card (`part="rest"`), where what comes next belongs.
 */
export default function NowDayLine({ now, quietStart, quietEnd, next, copy, part = "all" }: {
  now: Date;
  quietStart: number;
  quietEnd: number;
  next: string | null;
  copy: NowV10Copy;
  part?: "all" | "clock" | "rest";
}) {
  const quiet = inQuietHours(now.getHours(), quietStart, quietEnd);
  return <div className={part === "rest" ? "nw-day rest" : "nw-day"} data-testid={part === "rest" ? "now-day-rest" : "now-day-line"}>
    {part !== "rest" && <p><b>{copy.nowAt(clock24(now.getHours() * 60 + now.getMinutes()))}</b></p>}
    {part !== "clock" && next && <p data-testid="now-next-up" dir="auto">{next}</p>}
    {part !== "clock" && <p data-testid="now-quiet-hours">{quiet ? copy.quietUntil(clock24(quietEnd * 60)) : copy.quietFrom(clock24(quietStart * 60))}</p>}
  </div>;
}
