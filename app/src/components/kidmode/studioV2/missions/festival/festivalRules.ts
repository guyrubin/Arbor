/** The Valley Festival (missions pack `festival-banner`, ROS proposal 2026-12-06 kids play depth §5).
 *  A creation made in one room becomes part of another room's show: the child's own Stitch Garden
 *  cloth, or a ready-made banner, hangs on the Story Stage for one short festival moment.
 *  Pure: no React, no storage. The stage graph is transcribed from valley-missions.research.json
 *  (design data, never imported at runtime), plus one replay edge (finish → stage).
 *  Data rule: no new persistence. The child's cloth is read only from the existing confirmed
 *  creation read (studioCreations useConfirmedStudioCreations: owner + child scope, acknowledged
 *  rows only), so a pending or failed save is never shown as kept. */
import type { AgedChild } from "../../../../../lib/age/forChild";
import { studioActivityFits, type StudioLanguage } from "../../studioCatalog";
import type { SavedStudioCreation } from "../../studioCreations";
import { validTextile, type TextileCreation } from "../../games/makers/stitchGarden/stitchGardenRules";

export const FESTIVAL_MISSION_ID = "festival-banner";
export type FestivalStageId = "invite" | "make" | "preview" | "default" | "stage" | "finish" | "leave";

/** Where each stage may go. Every stage but `leave` can leave at once (free exit, never penalised). */
export const FESTIVAL_NEXT: Readonly<Record<FestivalStageId, readonly FestivalStageId[]>> = {
  invite: ["make", "preview", "default", "leave"],
  make: ["preview", "default", "leave"],
  preview: ["stage", "make", "default", "leave"],
  default: ["stage", "leave"],
  stage: ["finish", "leave"],
  // The pack's finish offers make or leave; the release adds "watch again" (replay the show).
  finish: ["stage", "make", "leave"],
  leave: [],
};

export function festivalCanGo(from: FestivalStageId, to: FestivalStageId): boolean {
  return FESTIVAL_NEXT[from].includes(to);
}

/** The festival is offered where the Stitch Garden maker is: the catalogue's own age and language
 *  fit (the held 9–10 variants are outside the maker's bands, so they stay off). */
export function festivalFits(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): boolean {
  return studioActivityFits("stitch-garden", child, lang, now);
}

/** The child's own cloth, from rows the confirmed read already scoped. A clean copy, or null. */
export function festivalOwnCloth(confirmed: readonly SavedStudioCreation[]): TextileCreation | null {
  const row = confirmed.find((item) => item.creation?.kind === "textile");
  const cloth = row?.creation;
  if (!cloth || cloth.kind !== "textile" || !validTextile(cloth)) return null;
  return { kind: "textile", cloth: cloth.cloth, motifs: cloth.motifs.map(({ flower, cell, thread }) => ({ flower, cell, thread })) };
}

/** The approved neutral banner: an authored cloth drawn with Stitch Garden's own shipped drawing,
 *  never saved and never called the child's. A mirrored ring of garden flowers that fills the round
 *  hoop (no symbol, letter or holiday sign, so it suits any family's festival): tulips at the top,
 *  bluebells at the sides, poppies at the heart, sunflowers at the bottom. */
export const FESTIVAL_READY_BANNER: TextileCreation = {
  kind: "textile",
  cloth: "linen",
  motifs: [
    { flower: "tulip", cell: 1, thread: 2 },
    { flower: "tulip", cell: 2, thread: 2 },
    { flower: "bluebell", cell: 4, thread: 3 },
    { flower: "poppy", cell: 5, thread: 0 },
    { flower: "poppy", cell: 6, thread: 0 },
    { flower: "bluebell", cell: 7, thread: 3 },
    { flower: "sunflower", cell: 9, thread: 1 },
    { flower: "sunflower", cell: 10, thread: 1 },
  ],
};

/** What hangs on the stage: the child's confirmed cloth, or the ready-made banner. */
export type FestivalBanner = { source: "own"; cloth: TextileCreation } | { source: "ready"; cloth: TextileCreation };
export function festivalBanner(choice: "own" | "ready", own: TextileCreation | null): FestivalBanner {
  return choice === "own" && own ? { source: "own", cloth: own } : { source: "ready", cloth: FESTIVAL_READY_BANNER };
}

/** A one-shot, in-memory note that this child went from the festival to make a cloth, so the
 *  stage's flag can say "your cloth can hang here" on the way back. Nothing is stored; a reload,
 *  another child, or ten minutes forgets it. */
export const FESTIVAL_MADE_MS = 10 * 60 * 1000;
let made: { childId: string; at: number } | null = null;
export function markFestivalMaking(childId: string, now = Date.now()): void { made = { childId, at: now }; }
export function festivalWasMaking(childId: string, now = Date.now()): boolean {
  return !!made && made.childId === childId && now - made.at < FESTIVAL_MADE_MS;
}
export function clearFestivalMaking(): void { made = null; }
