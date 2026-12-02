/**
 * H13 (Arbor 2.0) — the one seam into the Kids Studio sheet.
 *
 * Two doors open the SAME sheet: the Kids Studio button at the top right of
 * every adult screen (the desktop band and the phone header row) and Together ›
 * Play's "Start playing". Neither owns the sheet's state: they ask through one
 * window event, and Shell's KidsStudioSheetHost is its only listener — the same
 * seam as settingsBus (no store, no state). The listener re-checks the Kid Mode
 * gate, so a request that races the hand-over is dropped, never queued.
 */
import { isKidModeActive } from "./kidModeGate";

export const KIDS_STUDIO_OPEN_EVENT = "arbor:kids-studio-open";

/** Where the request came from: the desktop band, the phone header row, or Together's second door. */
export type KidsStudioSource = "topbar" | "strip" | "together";
export const KIDS_STUDIO_SOURCES: readonly KidsStudioSource[] = ["topbar", "strip", "together"];

export type KidsStudioRequest = { source: KidsStudioSource };

/** Ask the shell to open the Kids Studio sheet. A no-op while Kid Mode is open. */
export function requestKidsStudio(request: KidsStudioRequest): void {
  if (typeof window === "undefined" || isKidModeActive()) return;
  window.dispatchEvent(new CustomEvent<KidsStudioRequest>(KIDS_STUDIO_OPEN_EVENT, { detail: { source: request.source } }));
}
