import { kidSfx } from "../audio/kidAudio";

/** B-KID-73: a tap on any piece (a button) inside a kid game makes the soft
 *  tap sound — one shared seam, no per-world wiring. KS3-I B3: the valley's
 *  rooms and the garage use the same seam. A button with its own sound waits for activation so a
 *  cancelled touch or scroll cannot produce a second tap. */
export function onGamePiecePointerDown(e: { target: EventTarget | null }): void {
  const el = e.target as (Element & { closest?: (s: string) => Element | null }) | null;
  const button = el?.closest?.("button:not([disabled])");
  if (button && !button.hasAttribute?.("data-kid-material-sound")) kidSfx("tap");
}
