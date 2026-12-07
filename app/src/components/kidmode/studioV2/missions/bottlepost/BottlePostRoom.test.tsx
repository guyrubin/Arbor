/** The Bottle Post's door in the Mystery Trail room: drawn only with the missions switch on, only
 *  in the trail room, only for a six-to-eight child Bottle Lab fits; it steps aside while the
 *  Missing Sign's card is up; off, the room is exactly as before. Synthetic children only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", on: true, months: 84 as number | null }));
vi.mock("../missionsFlag", () => ({ missionsFlagOn: () => h.on }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: h.months === null ? { id: "kid", name: "Noa", languages: ["English"] } : { id: "kid", name: "Noa", ageMonths: h.months, ageMonthsAsOf: new Date().toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));

import Studio3Room from "../../studio3/Studio3Room";
import { bottlePostCopy } from "./bottlePostCopy";
import { mysteryStart } from "../mystery/mysteryMission";
import { mysteryWrite } from "../mystery/mysteryStore";
import { launchValleyMission, resetValleyForTests } from "../discover/valleyMissions";

const noop = () => {};
const room = (r: "story" | "trail" | "cozy" | "toybox" = "trail") => renderToStaticMarkup(<Studio3Room room={r} onActivity={noop} onGarage={noop} onBooks={noop} />);
const esc = (s: string) => s.replace(/'/g, "&#x27;");

beforeEach(() => { h.lang = "en"; h.on = true; h.months = 84; mysteryWrite(null); resetValleyForTests(); });
afterEach(() => { mysteryWrite(null); resetValleyForTests(); });

describe("Bottle Post door", () => {
  it("the trail shows the bottle on the bank with its name (EN and HE); the canal keeps its own game", () => {
    const html = room();
    expect(html).toContain("data-bottle-post-door");
    expect(html).toContain(`aria-label="${esc(bottlePostCopy("en").entry)}"`);
    expect(html).toContain('data-studio3-spot="canal"');
    expect(html).not.toContain("data-bottle-post=");
    h.lang = "he";
    expect(room()).toContain(`aria-label="${esc(bottlePostCopy("he").entry)}"`);
  });
  it("ages six to eight only: 72–107 months yes; 60, 108, 120 and no age never", () => {
    for (const m of [72, 96, 107]) { h.months = m; expect(room(), String(m)).toContain("data-bottle-post-door"); }
    for (const m of [60, 108, 120, null]) { h.months = m; expect(room(), String(m)).not.toContain("data-bottle-post-door"); }
  });
  it("switch off, or another room: no door", () => {
    h.on = false;
    expect(room()).not.toContain("data-bottle-post-door");
    h.on = true;
    for (const r of ["story", "cozy", "toybox"] as const) expect(room(r)).not.toContain("data-bottle-post-door");
  });
  it("one mission card at a time: while a Missing Sign trip is up, the door steps aside", () => {
    mysteryWrite(mysteryStart("kid", Date.now()));
    expect(room()).not.toContain("data-bottle-post-door");
  });
  it("arriving from the valley's ask opens the room on the mission (the guide steps back)", () => {
    launchValleyMission("bottle-post", "kid", noop);
    const html = room();
    expect(html).toContain("data-studio3-stepped-back");
  });
});
