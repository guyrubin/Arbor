/**
 * B-BOOK-31: render every legacy cover in each theme, with two synthetic
 * identities and no approved hero, plus every reviewed static Joseph plate.
 * This is a markup-level regression matrix, not a mounted browser switch,
 * pixel review, private-family likeness check or canonical-book approval.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HERO_STORIES } from "../../lib/heroJourneys";
import { KID_THEME_IDS, kidArt, storyCoverKey, storyCoverArt } from "../../lib/kidThemeManifest";
import { JOSEPH_STORY_ART, JOSEPH_STORY_ID, STORY_ART_BEATS } from "../../lib/storyPlateArt";
import { KidBookCover, KID_BOOK_PLATES, kidBookFallbackArt } from "../kidmode/KidBookCover";
import { StoryArtwork } from "./StoryArtwork";
import { LanguageProvider } from "../../context/LanguageContext";

const A = "data:image/svg+xml,synthetic-identity-A";
const B = "data:image/svg+xml,synthetic-identity-B";
const identities = [A, B, A, undefined] as const;
const langs = ["en", "he"] as const;
const layouts = ["row", "grid"] as const;

function expectOnlyOwn(markup: string, own: string | undefined, showsOwn: boolean) {
  for (const candidate of [A, B]) {
    if (showsOwn && candidate === own) expect(markup).toContain('src="' + candidate + '"');
    else expect(markup).not.toContain(candidate);
  }
}

describe("B-BOOK-31 shared legacy cover identity matrix (synthetic markup)", () => {
  const cases = HERO_STORIES.flatMap(story => KID_THEME_IDS.flatMap(theme =>
    langs.flatMap(lang => layouts.map(layout => ({ story, theme, lang, layout })))));
  it.each(cases)("$story.id / $theme / $lang / $layout", ({ story, theme, lang, layout }) => {
    const raw = kidArt(theme, storyCoverKey(story.id));
    const safe = storyCoverArt(theme, story.id);
    if (raw?.hasHero) expect(safe).toBeNull();
    if (safe) expect(safe.hasHero).toBe(false);
    for (const own of identities) {
      const markup = renderToStaticMarkup(<KidBookCover storyId={story.id}
        title={lang === "he" ? story.titleHe : story.title} pack={story.pack}
        theme={theme} readLabel={lang === "he" ? "נקרא" : "Read"}
        onOpen={() => {}} layout={layout}
        hero={own ? <img src={own} alt="" /> : undefined} />);
      if (raw?.hasHero) {
        expect(markup).not.toContain(raw.src);
        expect(markup).not.toContain(raw.src480);
      }
      const ownSlot = !safe || (theme === "film3d" && story.id === JOSEPH_STORY_ID);
      expectOnlyOwn(markup, own, ownSlot && !!own);
      if (safe) expect(markup).toContain(safe.src480);
      else expect(markup).toContain("data-kid-book-titlecard");
    }
  });
});

describe("B-BOOK-31 reviewed Joseph cover and every static page (synthetic markup)", () => {
  const plates = [JOSEPH_STORY_ART.cover, ...STORY_ART_BEATS.map(beat => JOSEPH_STORY_ART.pages[beat])];
  it.each(plates.flatMap(art => langs.map(lang => ({ art, lang }))))("$art.id / $lang", ({ art, lang }) => {
    expect(art.childFree).toBe(true);
    expect(art.hasHero).toBe(false);
    for (const own of identities) {
      const markup = renderToStaticMarkup(<LanguageProvider><StoryArtwork art={art} lang={lang}
        heroUrl={own} heroName="Synthetic" decision={art.id === "decision"} /></LanguageProvider>);
      expect(markup).toContain(art.src);
      expectOnlyOwn(markup, own, !!own);
      expect(markup).toContain('data-story-own-hero="' + (own ? "approved" : "mascot") + '"');
    }
  });
});

describe("B-BOOK-31 rotated shared title-card plates", () => {
  const cases = KID_THEME_IDS.flatMap(theme => KID_BOOK_PLATES.flatMap(plate =>
    langs.map(lang => ({ theme, plate, lang }))));
  it.each(cases)("$theme / $plate / $lang", ({ theme, plate, lang }) => {
    const story = HERO_STORIES.find(s => !storyCoverArt(theme, s.id));
    expect(story, "a real catalogue title requiring the fallback").toBeDefined();
    if (!story) throw new Error("No fallback catalogue title");
    const art = kidBookFallbackArt(theme, plate);
    expect(art?.hasHero).toBe(false);
    for (const own of identities) {
      const markup = renderToStaticMarkup(<KidBookCover storyId={story.id}
        title={lang === "he" ? story.titleHe : story.title} pack={story.pack}
        theme={theme} readLabel={lang === "he" ? "נקרא" : "Read"}
        onOpen={() => {}} layout="grid" plate={plate}
        hero={own ? <img src={own} alt="" /> : undefined} />);
      expect(markup).toContain('data-kid-book-plate="' + plate + '"');
      expect(markup).toContain(art!.src480);
      expectOnlyOwn(markup, own, !!own);
      const raw = kidArt(theme, storyCoverKey(story.id));
      if (raw?.hasHero) {
        expect(markup).not.toContain(raw.src);
        expect(markup).not.toContain(raw.src480);
      }
    }
  });
});
