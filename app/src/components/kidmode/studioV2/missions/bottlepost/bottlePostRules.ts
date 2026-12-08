/** The Bottle Post (Connected Valley, "make → use → return"; ROS proposal 2026-12-06 kids play
 *  depth §3 P1). The second cross-room link after the Valley Festival: a bottle made in Bottle Lab
 *  (the Toybox glass shelf) is USED on the Mystery Trail's canal, where it does a job: it carries a picture
 *  message down the water from Chock at the bridge to Bebe, and Bebe answers the message. Then
 *  the child may send another, or go back to the bottle in Bottle Lab and make it better.
 *
 *  Pure: no React, no storage. Data rule: no new persistence, no new schema. The child's bottle is
 *  read only from the existing confirmed creation read (studioCreations useConfirmedStudioCreations:
 *  owner + child scope, acknowledged rows only; Bottle Lab already keeps one `bottle` row and the
 *  valley's Continue reopens it), so a pending or failed save is never shown as kept. With no kept
 *  bottle the mission offers an authored ready-made bottle, never called the child's.
 *
 *  Age: six to eight only. The trail room is not opened under six (KS-01, not widened), nine and
 *  over is held, and an unknown age is never guessed. The catalogue's own fit for Bottle Lab must
 *  also hold (age band, language). Nothing is scored, counted, timed or recorded. */
import { knownAgeMonthsOf, type AgedChild } from "../../../../../lib/age/forChild";
import { studioActivityFits, type StudioLanguage } from "../../studioCatalog";
import type { SavedStudioCreation } from "../../studioCreations";
import { BOTTLE_STICKERS, validBottle, type BottleCreation, type BottleSticker } from "../../games/makers/bottleLab/bottleLabRules";
import { missionsFlagOn } from "../missionsFlag";

export const BOTTLE_POST_ID = "bottle-post";
/** The maker whose kept creation this mission uses (and where "make it better" returns). */
export const BOTTLE_POST_MAKER = "bottle-lab" as const;

export type BottlePostStageId = "invite" | "preview" | "ready" | "pick" | "float" | "finish" | "leave";

/** Where each stage may go. Every stage but `leave` can leave at once (free exit, never penalised).
 *  `make` is not a stage: it leaves the mission for Bottle Lab (the room's own activity door). */
export const BOTTLE_POST_NEXT: Readonly<Record<BottlePostStageId, readonly (BottlePostStageId | "make")[]>> = {
  invite: ["preview", "ready", "make", "leave"],
  preview: ["pick", "ready", "make", "leave"],
  ready: ["pick", "leave"],
  pick: ["float", "leave"],
  float: ["finish", "leave"],
  // Replay ("send another") goes back to the picture; "make it better" returns to Bottle Lab.
  finish: ["pick", "make", "leave"],
  leave: [],
};

export function bottlePostCanGo(from: BottlePostStageId, to: BottlePostStageId | "make"): boolean {
  return BOTTLE_POST_NEXT[from].includes(to);
}

/** The age profile: `picture` (six: three pictures to choose from) or `more` (seven–eight: all six
 *  pictures). Null: not offered (under six, nine and over, or no known age). */
export type BottlePostProfile = "picture" | "more";
export function bottlePostProfile(child: AgedChild | null | undefined, now?: Date): BottlePostProfile | null {
  const months = knownAgeMonthsOf(child, now);
  if (typeof months !== "number") return null;
  const years = Math.floor(months / 12);
  if (years === 6) return "picture";
  if (years === 7 || years === 8) return "more";
  return null;
}

/** Is the Bottle Post offered to this child (switch on, six–eight, Bottle Lab's catalogue fit)?
 *  The room is checked by the caller: the trail room's own gate (kidSession openRooms). */
export function bottlePostFits(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): boolean {
  return missionsFlagOn() && bottlePostProfile(child, now) !== null && studioActivityFits(BOTTLE_POST_MAKER, child, lang, now);
}

/** The child's own bottle, from rows the confirmed read already scoped. A clean copy, or null. */
export function bottlePostOwnBottle(confirmed: readonly SavedStudioCreation[]): BottleCreation | null {
  const bottle = confirmed.find((row) => row.creation?.kind === "bottle")?.creation;
  if (!bottle || bottle.kind !== "bottle" || !validBottle(bottle)) return null;
  return { kind: "bottle", shape: bottle.shape, tint: bottle.tint, finish: bottle.finish, stickers: bottle.stickers.map(({ art, slot }) => ({ art, slot })) };
}

/** The approved neutral bottle: drawn with Bottle Lab's own shipped drawing, never saved and never
 *  called the child's. A sea-glass bottle with three of the kit's own stickers that carry no face
 *  (a leaf, the petal sun, the knit flower). */
export const BOTTLE_POST_READY: BottleCreation = {
  kind: "bottle", shape: "tall", tint: "sea", finish: "gloss",
  stickers: [{ art: "leaf", slot: 0 }, { art: "sun", slot: 5 }, { art: "heart", slot: 8 }],
};

export type BottlePostBottle = { source: "own"; bottle: BottleCreation } | { source: "ready"; bottle: BottleCreation };
export function bottlePostBottle(choice: "own" | "ready", own: BottleCreation | null): BottlePostBottle {
  return choice === "own" && own ? { source: "own", bottle: own } : { source: "ready", bottle: BOTTLE_POST_READY };
}

/** The picture messages: Bottle Lab's own six sticker pictures, each with what it says and what
 *  Bebe does when the bottle brings it (bottlePostCopy). `comes`: Bebe crosses to the bridge. */
export type BottlePostNote = BottleSticker;
export const BOTTLE_POST_NOTES: Readonly<Record<BottlePostNote, { comes: boolean }>> = {
  sun: { comes: true }, heart: { comes: false }, leaf: { comes: true },
  star: { comes: false }, wave: { comes: true }, moon: { comes: false },
};
/** Six: the three pictures with no face (one row, no reading needed). Seven–eight: all six. */
const PICTURE_NOTES: readonly BottlePostNote[] = ["sun", "heart", "leaf"];
export function bottlePostNotes(profile: BottlePostProfile): readonly BottlePostNote[] {
  return profile === "picture" ? PICTURE_NOTES : BOTTLE_STICKERS;
}

/** A one-shot, in-memory note that this child went from the canal to Bottle Lab, so the entry can
 *  say "your bottle can carry it" on the way back. Nothing is stored; a reload, another child, or
 *  ten minutes forgets it. */
export const BOTTLE_POST_MADE_MS = 10 * 60 * 1000;
let made: { childId: string; at: number; back: boolean } | null = null;
export function markBottlePostMaking(childId: string, now = Date.now()): void { made = { childId, at: now, back: true }; }
/** The RETURN end of make → use → return: the first time the canal's door is back on screen for
 *  this child after a trip to Bottle Lab (inside the same window), the Bottle Post opens again on
 *  its invite, so the bottle just made has its job waiting (no dead end in the room). One shot:
 *  later visits to the room open it only on a tap. Memory only, like the note above. */
export function takeBottlePostReturn(childId: string, now = Date.now()): boolean {
  if (!made || !made.back || made.childId !== childId || now - made.at >= BOTTLE_POST_MADE_MS) return false;
  made = { ...made, back: false };
  return true;
}
export function bottlePostWasMaking(childId: string, now = Date.now()): boolean {
  return !!made && made.childId === childId && now - made.at < BOTTLE_POST_MADE_MS;
}
export function clearBottlePostMaking(): void { made = null; }
