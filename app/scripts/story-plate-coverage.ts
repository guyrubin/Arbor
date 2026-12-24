/**
 * H23 / B-BOOK-83. The 16 Nov review had 13 covers and 51 kept pages.
 * Review source: B-BOOK-83 art/manifest.jsonl, 16 November 2026.
 * Print the EN/HE inventory from app/:
 * node --import tsx --input-type=module -e "import {plateCoverage} from './scripts/story-plate-coverage.ts'; console.log(JSON.stringify(plateCoverage(), null, 2))"
 * For each B-BOOK-83 title subtract the unique kept beat names from the
 * authored sequence, ignoring covers and rejected takes. Historical review
 * alone cannot establish that the bytes are present or eligible today.
 * This inventory stays outside the app and never unlocks a held title.
 */
import { getStorySpec, KID_SHELF_STORY_IDS, KID_SHELF_STORIES } from "../src/lib/heroJourneys";
import { STORY_ART_BEATS, storyPageArt, shelfPaintStatus } from "../src/lib/storyPlateArt";
import type { HeroBeatId } from "../src/types";

export const gapsAtReview = {
  "moses-and-pharaoh": ["fear", "consequence"],
  "noahs-ark": ["consequence", "victory"],
  "joseph-and-his-brothers": ["growth"],
  "jonah-and-the-great-fish": ["fear"],
  "jacob-wrestling-the-angel": ["consequence"],
  "the-dragon-of-responsibility": ["challenge", "fear", "reflection"],
  "the-lantern-path": ["call", "fear", "decision", "consequence", "growth", "victory", "reflection"],
  "the-broken-music-box": ["call", "challenge", "decision", "consequence", "growth", "victory", "reflection"],
  "the-two-paths-through-the-meadow": ["call", "challenge", "fear", "decision", "consequence", "growth", "victory", "reflection"],
  "the-garden-of-forgotten-seeds": ["call", "challenge", "fear"],
  "the-lion-who-was-afraid": ["growth", "victory"],
  "the-cloud-orchestra": ["call", "challenge", "fear", "decision", "consequence", "growth", "victory", "reflection"],
  "the-little-bridge-builders": ["call", "challenge", "fear", "decision", "consequence", "growth", "victory", "reflection"],
} satisfies Record<string, HeroBeatId[]>;

export function plateCoverage() {
  const gaps = Object.entries(gapsAtReview).flatMap(([id, beats]) => {
    const story = getStorySpec(id);
    if (!story) throw new Error(`Unknown reviewed title: ${id}`);
    return beats.map(beat => {
      const page = story.beats.find(b => b.id === beat);
      if (!page) throw new Error(`Unknown reviewed page: ${id}/${beat}`);
      const eligible = KID_SHELF_STORY_IDS.has(id);
      const art = eligible ? storyPageArt("film3d", id, beat) : null;
      return {
        id, beat, title: page.title, titleHe: page.titleHe,
        status: !eligible ? "held" : art ? "registered" : "awaiting",
        src: art?.src ?? null,
      };
    });
  });
  // The current shelf also includes David, outside the historical 13.
  const shelf = shelfPaintStatus(KID_SHELF_STORIES.map(s => s.id));
  return {
    historical: {
      total: Object.keys(gapsAtReview).length * STORY_ART_BEATS.length,
      gaps: gaps.length,
      registered: gaps.filter(g => g.status === "registered").length,
      awaiting: gaps.filter(g => g.status === "awaiting").length,
      held: gaps.filter(g => g.status === "held").length,
    },
    shelf: { ...shelf, pages: KID_SHELF_STORIES.reduce((sum, story) => sum + story.beats.length, 0) },
    gaps,
  };
}
