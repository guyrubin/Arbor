/** The Valley Festival, improve (ROS proposal 2026-12-06 kids play depth §5: "voluntary
 *  modification"; pack `festival-banner` profiles: five–six "one picture choice", seven–eight
 *  "choose motifs and placement"; nine–ten held — the festival itself only opens where the Stitch
 *  Garden maker does). After the show the child may change ONE thing and watch it on the stage:
 *
 *   · where the banner hangs: one of the puppet stage's own places (the curtain, the roof, the
 *     front ledge), drawn by FestivalStage;
 *   · which cloth hangs: another of the child's CONFIRMED cloths, or the ready-made banner (the
 *     approved neutral one, always there), read through the existing confirmed read only.
 *
 *  Read-only on creations: nothing here writes, marks or keeps anything; a swap lasts for this
 *  festival only, and a pending or failed save is never offered (festivalOwnCloths reads the rows
 *  the confirmed read already scoped). No score, no record. */
import { ageYearsOf, knownAgeMonthsOf, type AgedChild } from "../../../../../lib/age/forChild";
import type { SavedStudioCreation } from "../../studioCreations";
import { validTextile, type TextileCreation } from "../../games/makers/stitchGarden/stitchGardenRules";
import { FESTIVAL_READY_BANNER, type FestivalBanner } from "./festivalRules";

/** The stage's places a banner can hang (FestivalStage draws each; `curtain` is the first show's). */
export const FESTIVAL_SPOTS = ["curtain", "roof", "ledge"] as const;
export type FestivalSpot = (typeof FESTIVAL_SPOTS)[number];

/** How many of the child's confirmed cloths the swap offers at most (beside the ready banner). */
export const FESTIVAL_MAX_OWN = 3;

/** Every confirmed cloth, in the confirmed read's order (a clean copy of each), at most a few. */
export function festivalOwnCloths(confirmed: readonly SavedStudioCreation[]): TextileCreation[] {
  const out: TextileCreation[] = [];
  for (const row of confirmed) {
    const cloth = row.creation;
    if (!cloth || cloth.kind !== "textile" || !validTextile(cloth)) continue;
    out.push({ kind: "textile", cloth: cloth.cloth, motifs: cloth.motifs.map(({ flower, cell, thread }) => ({ flower, cell, thread })) });
    if (out.length >= FESTIVAL_MAX_OWN) break;
  }
  return out;
}

/** The banners a swap can choose from: each confirmed cloth, then the ready-made banner. */
export function festivalBannerOptions(own: readonly TextileCreation[]): FestivalBanner[] {
  return [...own.map((cloth): FestivalBanner => ({ source: "own", cloth })), { source: "ready", cloth: FESTIVAL_READY_BANNER }];
}

const sameCloth = (a: TextileCreation, b: TextileCreation) => JSON.stringify(a) === JSON.stringify(b);
export function festivalSameBanner(a: FestivalBanner | null, b: FestivalBanner | null): boolean {
  return !!a && !!b && a.source === b.source && sameCloth(a.cloth, b.cloth);
}

/** The age profile: `picture` (five–six, and an unknown age: one row of pictures) or `design`
 *  (seven–eight: place and cloth). The festival never opens for nine–ten (catalogue gate). */
export type FestivalImproveProfile = "picture" | "design";
export function festivalImproveProfile(child: AgedChild | null | undefined, now?: Date): FestivalImproveProfile {
  if (knownAgeMonthsOf(child, now) === null) return "picture";
  return ageYearsOf(child, now) >= 7 ? "design" : "picture";
}

export type FestivalChange = { kind: "spot"; spot: FestivalSpot } | { kind: "cloth"; banner: FestivalBanner };

/** The rows of choices the finish offers. Five–six: ONE row — the cloths when there is more than
 *  one to choose from, else the places. Seven–eight: places, then cloths (when more than one). The
 *  current place / cloth is left out (a choice always changes something). */
export function festivalImproveRows(profile: FestivalImproveProfile, spot: FestivalSpot, banner: FestivalBanner | null, own: readonly TextileCreation[]): { spots: FestivalSpot[]; cloths: FestivalBanner[] } {
  const spots = FESTIVAL_SPOTS.filter((s) => s !== spot);
  const options = festivalBannerOptions(own);
  const cloths = options.length > 1 ? options.filter((b) => !festivalSameBanner(b, banner)) : [];
  if (profile === "picture") return cloths.length ? { spots: [], cloths } : { spots, cloths: [] };
  return { spots, cloths };
}

// ── Copy (EN / HE). Hebrew gender-free toward the child (plural / infinitive). ───────────────
type Lang = "en" | "he";
export interface FestivalImproveCopy {
  heading: string;
  spot: Record<FestivalSpot, { button: string; line: string; where: string }>;
  cloth: { own: string; ownLine: string; ready: string; readyLine: string };
}

const COPY: Record<Lang, FestivalImproveCopy> = {
  en: {
    heading: "Change one thing?",
    spot: {
      curtain: { button: "On the curtain", line: "The decoration hangs on the curtain again.", where: "on the curtain" },
      roof: { button: "On the roof", line: "Up it goes! Now the decoration is on the roof.", where: "on the roof" },
      ledge: { button: "On the front", line: "Now the decoration stands on the front of the stage.", where: "on the front of the stage" },
    },
    cloth: { own: "Your cloth", ownLine: "Now your cloth is part of the show.", ready: "Ready-made banner", readyLine: "Now the ready-made banner is part of the show." },
  },
  he: {
    heading: "משנים דבר אחד?",
    spot: {
      curtain: { button: "על הווילון", line: "הקישוט שוב תלוי על הווילון.", where: "על הווילון" },
      roof: { button: "על הגג", line: "למעלה! עכשיו הקישוט על הגג.", where: "על הגג" },
      ledge: { button: "בחזית", line: "עכשיו הקישוט עומד בחזית הבמה.", where: "בחזית הבמה" },
    },
    cloth: { own: "הבד שלנו", ownLine: "עכשיו הבד שלנו הוא חלק מהמופע.", ready: "קישוט מוכן", readyLine: "עכשיו הקישוט המוכן הוא חלק מהמופע." },
  },
};

export function festivalImproveCopy(lang: Lang): FestivalImproveCopy { return COPY[lang]; }

/** The one line the stage says after a change. */
export function festivalChangeLine(lang: Lang, change: FestivalChange): string {
  const c = COPY[lang];
  if (change.kind === "spot") return c.spot[change.spot].line;
  return change.banner.source === "own" ? c.cloth.ownLine : c.cloth.readyLine;
}
