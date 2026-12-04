/**
 * KS3 E1: one intro pattern. Every game opens on the Game Cut kit's opening
 * shot (the maker pattern): the picture is the start button, so the first
 * path needs no reading; the host is a crew head or Sprout, never Bebe or
 * GobGob; EN and HE both render.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./StudioPlayHero", () => ({ StudioPlayHero: () => <span data-test-hero="" /> }));
vi.mock("../../ui/ArborMascot", () => ({ ArborMascot: () => <span data-test-sprout="" /> }));

import { StudioGameOpening } from "./StudioGameOpening";
import { studioGameVoice } from "./studioGameVoice";
import { STUDIO_GAME_SELECTION, studioActivity } from "./studioCatalog";

const draw = (id: (typeof STUDIO_GAME_SELECTION)[number], lang: "en" | "he") => renderToStaticMarkup(
  <StudioGameOpening activityId={id} lang={lang} title={`Title ${id}`} place="Mystery Trail" voice={studioGameVoice(id, lang, studioActivity(id)?.worldId)} picture={{ src: "/visuals/x.webp" }} onStart={() => {}} />);

describe("KS3 E1: the Game Cut opening for every game", () => {
  it("draws the whole picture as one start button, with the place, title and host line, in EN and HE", () => {
    for (const id of STUDIO_GAME_SELECTION) for (const lang of ["en", "he"] as const) {
      const html = draw(id, lang);
      expect(html.match(/data-studio-start=""/g), `${id} ${lang}`).toHaveLength(1);
      expect(html).toContain('class="play-opening__skip"');
      expect(html).toContain(`<h1 class="play-opening__title">Title ${id}</h1>`);
      expect(html).toContain("Mystery Trail");
      expect(html).toContain(lang === "he" ? "נוגעים ומתחילים" : "Tap to begin");
      expect(html).toContain(studioGameVoice(id, lang, studioActivity(id)?.worldId).intro.replace(/'/g, "&#x27;"));
      // KS3-I B2: the beats are three icon-and-word chips, never numbered (no counter, no digit).
      const voice = studioGameVoice(id, lang, studioActivity(id)?.worldId);
      if (voice.beats.length) {
        const chips = html.match(/<ol class="studio-game-beats studio-opening__beats"[\s\S]*?<\/ol>/)?.[0] ?? "";
        expect(chips.match(/<li /g) ?? [], `${id} ${lang}`).toHaveLength(voice.beats.length);
        expect(chips.match(/<svg/g) ?? [], `${id} ${lang}: one picture per beat`).toHaveLength(voice.beats.length);
        expect(chips.replace(/<[^>]*>/g, ""), `${id} ${lang}`).not.toMatch(/[0-9]/);
      }
      expect(html).toContain(`aria-label="${lang === "he" ? "נוגעים ומתחילים" : "Tap to begin"}: Title ${id}"`);
      expect(html).not.toMatch(/bebe|gobgob/i);
    }
  });
  it("Sprout appears only as the guide of Sprout's games; the crew wear the kit's heads", () => {
    expect(draw("feelings-forest", "en")).toContain('data-play-coach="sprout"');
    expect(draw("sneak", "en")).toContain('data-play-coach="aya"');
    expect(draw("sneak", "en")).toContain("kit-aya-");
  });
});
