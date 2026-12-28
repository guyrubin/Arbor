/**
 * KS3 E1: one intro pattern. Every game opens on one poster in its world's colour
 * (the maker pattern): the whole poster is the start button, so the first
 * path needs no reading; the friend on it is one of the crew, never Bebe or
 * GobGob; EN and HE both render.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("./StudioPlayHero", () => ({ StudioPlayHero: () => <span data-test-hero="" /> }));
vi.mock("../../ui/ArborMascot", () => ({ ArborMascot: () => <span data-test-sprout="" /> }));

import { StudioGameOpening } from "./StudioGameOpening";
import { studioGameVoice } from "./studioGameVoice";
import { STUDIO_GAME_SELECTION, studioActivity } from "./studioCatalog";
import { STUDIO3_WORLD_PALS, studio3Poster } from "../../../lib/studio3Art";

const draw = (id: (typeof STUDIO_GAME_SELECTION)[number], lang: "en" | "he") => { h.lang = lang; return renderToStaticMarkup(
  <StudioGameOpening activityId={id} lang={lang} title={`Title ${id}`} voice={studioGameVoice(id, lang, studioActivity(id)?.worldId)} onStart={() => {}} />); };

describe("KS3 E1: the Game Cut opening for every game", () => {
  it("draws the whole poster as one start button, in its world's colour with its own toy, title and host line, in EN and HE", () => {
    for (const id of STUDIO_GAME_SELECTION) for (const lang of ["en", "he"] as const) {
      const html = draw(id, lang);
      expect(html.match(/data-studio-start=""/g), `${id} ${lang}`).toHaveLength(1);
      expect(html).toContain('class="play-opening__skip"');
      expect(html).toContain(`<h1 class="play-opening__title">Title ${id}</h1>`);
      expect(html).toContain(`data-world="${studio3Poster(id).world}"`);
      expect(html).toContain(studio3Poster(id).toy.src);
      expect(html).toContain(lang === "he" ? "נוגעים ומתחילים" : "Tap to begin");
      expect(html).toContain(studioGameVoice(id, lang, studioActivity(id)?.worldId).intro.replace(/'/g, "&#x27;"));
      // One big play button, a picture and not words: the words stay on the control's name.
      expect(html.match(/class="play-opening__go"/g), `${id} ${lang}: one play button`).toHaveLength(1);
      // KS3-I B2: each beat is a picture with its words, never numbered (no counter, no digit).
      const voice = studioGameVoice(id, lang, studioActivity(id)?.worldId);
      expect(voice.pictures, `${id} ${lang}: a picture is authored for every beat`).toHaveLength(voice.beats.length);
      if (voice.beats.length) {
        const steps = html.match(/<ol class="play-opening__steps"[\s\S]*?<\/ol>/)?.[0] ?? "";
        expect(steps.match(/<li[ >]/g) ?? [], `${id} ${lang}`).toHaveLength(voice.beats.length);
        expect([...steps.matchAll(/data-step-picture="(\w+)"/g)].map(m => m[1]), `${id} ${lang}: one picture per beat`).toEqual(voice.pictures);
        expect(new Set(voice.pictures).size, `${id}: the pictures tell the beats apart`).toBe(voice.pictures.length);
        expect(steps.replace(/<[^>]*>/g, ""), `${id} ${lang}`).not.toMatch(/[0-9]/);
      }
      expect(html).toContain(`aria-label="${lang === "he" ? "נוגעים ומתחילים" : "Tap to begin"}: Title ${id}"`);
      expect(html).not.toMatch(/bebe|gobgob/i);
    }
  });
  it("names no place: the kid bar's Back already says where the child came from", () => {
    expect(draw("memory", "en")).not.toContain("play-opening__place");
  });
  it("one friend stands on the poster: the crew member of the game's world, a kit cut-out", () => {
    for (const id of STUDIO_GAME_SELECTION) {
      const html = draw(id, "en"), pal = STUDIO3_WORLD_PALS[studio3Poster(id).world];
      const friends = [...html.matchAll(/<img[^>]*src="([^"]*\/makers\/kit-[^"]*)"/g)].map(m => m[1]);
      expect(friends, id).toHaveLength(1);
      expect([pal.src, pal.src480], id).toContain(friends[0]);
    }
  });
});
