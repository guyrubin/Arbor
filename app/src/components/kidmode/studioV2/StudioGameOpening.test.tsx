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

const draw = (id: (typeof STUDIO_GAME_SELECTION)[number], lang: "en" | "he", room: string | null = "Mystery Trail") => renderToStaticMarkup(
  <StudioGameOpening activityId={id} lang={lang} title={`Title ${id}`} room={room} voice={studioGameVoice(id, lang, studioActivity(id)?.worldId)} picture={{ src: "/visuals/x.webp" }} onStart={() => {}} />);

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
      // One big play button, a picture and not words: the words stay on the control's name.
      expect(html.match(/class="play-opening__go"/g), `${id} ${lang}: one play button`).toHaveLength(1);
      // KS3-I B2: each beat is a felt picture with its words, never numbered (no counter, no digit).
      const voice = studioGameVoice(id, lang, studioActivity(id)?.worldId);
      expect(voice.pictures, `${id} ${lang}: a picture is authored for every beat`).toHaveLength(voice.beats.length);
      if (voice.beats.length) {
        const steps = html.match(/<ol class="play-opening__steps"[\s\S]*?<\/ol>/)?.[0] ?? "";
        expect(steps.match(/<li[ >]/g) ?? [], `${id} ${lang}`).toHaveLength(voice.beats.length);
        expect([...steps.matchAll(/data-felt-step="(\w+)"/g)].map(m => m[1]), `${id} ${lang}: one picture per beat`).toEqual(voice.pictures);
        expect(new Set(voice.pictures).size, `${id}: the pictures tell the beats apart`).toBe(voice.pictures.length);
        expect(steps.replace(/<[^>]*>/g, ""), `${id} ${lang}`).not.toMatch(/[0-9]/);
      }
      expect(html).toContain(`aria-label="${lang === "he" ? "נוגעים ומתחילים" : "Tap to begin"}: Title ${id}"`);
      expect(html).not.toMatch(/bebe|gobgob/i);
    }
  });
  it("names a place only when the child came from one: the All games list is not a place", () => {
    expect(draw("memory", "en")).toContain('class="play-opening__place"');
    const open = draw("memory", "en", null);
    expect(open).not.toContain("play-opening__place");
    expect(open).not.toContain("Mystery Trail");
  });
  it("Sprout appears only as the guide of Sprout's games; the crew wear the kit's heads", () => {
    expect(draw("feelings-forest", "en")).toContain('data-play-coach="sprout"');
    expect(draw("sneak", "en")).toContain('data-play-coach="aya"');
    expect(draw("sneak", "en")).toContain("kit-aya-");
  });
});
