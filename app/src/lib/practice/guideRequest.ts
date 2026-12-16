import { dayKey } from "../../practice/signals";

// The pin selects a practice. Only an explicit, recent navigation also opens it.
// Consume even a mismatched request so it cannot surface on a later child switch.
let request: { childId: string; practiceId: string; day: string; at: number } | undefined;

export function requestPracticeGuide(childId: string, practiceId: string, now: Date): void {
  request = { childId, practiceId, day: dayKey(now), at: now.getTime() };
}

export function takePracticeGuideRequest(childId: string, practiceId: string, now: Date): boolean {
  const pending = request;
  request = undefined;
  if (!pending || pending.childId !== childId || pending.practiceId !== practiceId || pending.day !== dayKey(now)) return false;
  const age = now.getTime() - pending.at;
  return age >= 0 && age < 60_000;
}
