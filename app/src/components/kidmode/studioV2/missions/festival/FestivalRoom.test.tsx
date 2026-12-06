/** The Valley Festival's door in the Story room: drawn only with the missions switch on, only in
 *  the Story room, only for a child Stitch Garden fits; off, the room is exactly as before.
 *  Synthetic children only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", on: true, age: 6 }));
vi.mock("../missionsFlag", () => ({ missionsFlagOn: () => h.on }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: h.age, birthDate: `${2026 - h.age}-01-01`, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));

import Studio3Room from "../../studio3/Studio3Room";
import { festivalCopy } from "./festivalCopy";
import { readFileSync } from "node:fs";
import path from "node:path";

const noop = () => {};
const room = (r: "story" | "trail" | "cozy" = "story") => renderToStaticMarkup(<Studio3Room room={r} onActivity={noop} onGarage={noop} onBooks={noop} />);

beforeEach(() => { h.lang = "en"; h.on = true; h.age = 6; });

describe("Valley Festival door", () => {
  it("the Story room shows the flag with its name (EN and HE); the stage keeps its own activity", () => {
    const html = room();
    expect(html).toContain("data-festival-flag");
    expect(html).toContain(`aria-label="${festivalCopy("en").entry}"`);
    expect(html).toContain('data-studio3-spot="stage"');
    expect(html).not.toContain("data-festival=");
    h.lang = "he";
    expect(room()).toContain(`aria-label="${festivalCopy("he").entry}"`);
  });
  it("switch off, another room, or a child Stitch Garden does not fit: no flag", () => {
    h.on = false;
    expect(room()).not.toContain("data-festival-flag");
    h.on = true;
    expect(room("trail")).not.toContain("data-festival-flag");
    expect(room("cozy")).not.toContain("data-festival-flag");
    h.age = 10;
    expect(room()).not.toContain("data-festival-flag");
  });
  it("in the room the panel starts below the floating kid bar, so its title and close are never under the bar (W2 QA)", () => {
    const css = readFileSync(path.join(__dirname, "festival.css"), "utf8");
    expect(css).toMatch(/\.s3-room \.fest\{padding-block-start:calc\(84px \+ env\(safe-area-inset-top,0px\)\)\}/);
    expect(css).toMatch(/@media\(max-width:440px\)\{\.s3-room \.fest\{padding-block-start:calc\(96px/);
  });
});
