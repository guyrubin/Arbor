import { kidSfx } from "./audio/kidAudio";

/** B-KID-73 / KS3-I A10: a tap on any piece (an enabled button) inside a kid screen makes the soft
 *  tap sound: one shared seam, bound once on a screen's root with onPointerDownCapture, so no
 *  button wires its own kidSfx("tap"). Dependency-free, so a home can bind it without pulling a
 *  game shell into its chunk. GameShell's onGamePiecePointerDown does the same. */
export function onKidPiecePointerDown(e: { target: EventTarget | null }): void {
  const el = e.target as (Element & { closest?: (s: string) => Element | null }) | null;
  if (el?.closest?.("button:not([disabled])")) kidSfx("tap");
}
