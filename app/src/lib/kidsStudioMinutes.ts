/** KS-Studio §1 / TOGETHER-05: the sitting length the parent last chose in the sheet (10, 15 or 20
 *  minutes; 15 until they choose). Device-local UI preference, no child data: the sheet opens on
 *  it, and Together's Kids Studio button names it ("Start Kids Studio · 20 min"). */
export const KIDS_STUDIO_MINUTES_KEY = "arbor.kidsStudio.minutes";
export const KIDS_STUDIO_MINUTE_CHOICES = [10, 15, 20] as const;
export type KidsStudioMinutes = (typeof KIDS_STUDIO_MINUTE_CHOICES)[number];
export const KIDS_STUDIO_DEFAULT_MINUTES: KidsStudioMinutes = 15;
function prefs(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}
export function lastKidsStudioMinutes(): KidsStudioMinutes {
  try {
    const n = Number(prefs()?.getItem(KIDS_STUDIO_MINUTES_KEY));
    return (KIDS_STUDIO_MINUTE_CHOICES as readonly number[]).includes(n) ? (n as KidsStudioMinutes) : KIDS_STUDIO_DEFAULT_MINUTES;
  } catch { return KIDS_STUDIO_DEFAULT_MINUTES; }
}
export function rememberKidsStudioMinutes(minutes: number): void {
  if (!(KIDS_STUDIO_MINUTE_CHOICES as readonly number[]).includes(minutes)) return;
  try { prefs()?.setItem(KIDS_STUDIO_MINUTES_KEY, String(minutes)); } catch { /* storage unavailable: the default stands */ }
}
