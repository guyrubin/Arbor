/** The Missing Sign's replay (mysteryReplay.ts): a second trip is genuinely different and
 *  deterministic — clue props in another order (six: another pair) and the other path suggested
 *  first; six gets a picture prompt, seven–eight one extra clue variable (where the sign ended up)
 *  that explains which path is suggested; trip 0 is the first-proof layout; nine–ten stays held;
 *  the trip number lives in memory only. Synthetic children only. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", age: 7 as number | undefined }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: h.age, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, kidHush: () => undefined, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
vi.mock("../missionsFlag", () => ({ missionsFlagOn: () => true }));

import Studio3Room from "../../studio3/Studio3Room";
import { STUDIO3_ROOM_PLATES } from "../../../../../lib/studio3Art";
import { MYSTERY_COPY, mysteryCluesDone, mysteryGo, mysteryOffer, mysteryStart, type MysteryOffer, type MysteryState } from "./mysteryMission";
import { mysteryWrite, resetMysteryForTests } from "./mysteryStore";
import { MYSTERY_CLUE_ORDERS, MYSTERY_FIRST_ORDER, MYSTERY_REPLAY_COPY, mysteryClueCrop, mysteryLandingRoute, mysteryLookIn, mysteryNewTrip, mysteryNextClue, mysteryReplayOffer, mysteryRouteOrder, mysteryTripNumber, mysteryVariant, resetMysteryTripsForTests } from "./mysteryReplay";
import { mysteryLine } from "./MysteryTrail";

const noop = () => {};
const offerFor = (age: number) => mysteryOffer({ id: "kid", age }, "en") as MysteryOffer;
const room = () => renderToStaticMarkup(<Studio3Room room="trail" onActivity={noop} onGarage={noop} onBooks={noop} />);
const at = (stage: MysteryState["stage"], extra: Partial<MysteryState> = {}) => mysteryWrite({ ...mysteryStart("kid", Date.now()), stage, ...extra });

beforeEach(() => { h.lang = "en"; h.age = 7; resetMysteryForTests(); resetMysteryTripsForTests(); });

describe("Missing Sign replay: deterministic variation", () => {
  it("the same trip number always gives the same variant; trip 0 is the first-proof layout", () => {
    for (const age of [6, 7, 8]) for (let trip = 0; trip < 8; trip++) expect(mysteryVariant(trip, offerFor(age))).toEqual(mysteryVariant(trip, offerFor(age)));
    const first = mysteryVariant(0, offerFor(7));
    expect(first.clues).toEqual([...MYSTERY_FIRST_ORDER]);
    expect(first.routes).toEqual(["puzzle", "delivery"]);
    expect(mysteryVariant(0, offerFor(6)).clues).toEqual(["crate", "path"]);
  });
  it("consecutive trips differ: another clue order (six: another pair) and the other path first", () => {
    for (const age of [6, 7]) for (let trip = 0; trip < 12; trip++) {
      const a = mysteryVariant(trip, offerFor(age)), b = mysteryVariant(trip + 1, offerFor(age));
      expect(b.clues, `${age}:${trip}`).not.toEqual(a.clues);
      expect(b.routes[0], `${age}:${trip}`).not.toBe(a.routes[0]);
    }
  });
  it("only the trail's existing clue props, every order reachable, never a route outside the offer", () => {
    const seen = new Set<string>();
    for (let trip = 0; trip < 6; trip++) seen.add(mysteryVariant(trip, offerFor(7)).clues.join());
    expect(seen.size).toBe(MYSTERY_CLUE_ORDERS.length);
    const fallback: MysteryOffer = { profile: offerFor(7).profile, routes: ["delivery"] };
    for (let trip = 0; trip < 4; trip++) expect(mysteryVariant(trip, fallback).routes).toEqual(["delivery"]);
  });
  it("odd/even inputs are sanitised (negative, fractional, NaN → a valid trip)", () => {
    expect(mysteryVariant(-3, offerFor(7)).trip).toBe(0);
    expect(mysteryVariant(Number.NaN, offerFor(7)).trip).toBe(0);
    expect(mysteryVariant(2.7, offerFor(7)).trip).toBe(2);
  });
});

describe("Missing Sign replay: age variants", () => {
  it("six: two clues, a picture prompt, one suggested path, no extra variable", () => {
    for (let trip = 0; trip < 4; trip++) {
      const v = mysteryVariant(trip, offerFor(6));
      expect(v.clues).toHaveLength(2); expect(v.picture).toBe(true); expect(v.landing).toBeNull();
    }
    // The one-step path follows the suggestion: trip 1 offers the delivery path as its one path.
    const v1 = mysteryVariant(1, offerFor(6));
    expect(mysteryReplayOffer(offerFor(6), v1, null).routes[0]).toBe("delivery");
  });
  it("seven–eight: three clues, no picture, the landing names the suggested path", () => {
    for (const age of [7, 8]) for (let trip = 0; trip < 4; trip++) {
      const v = mysteryVariant(trip, offerFor(age));
      expect(v.clues).toHaveLength(3); expect(v.picture).toBe(false);
      expect(v.landing).not.toBeNull();
      expect(mysteryLandingRoute(v.landing!)).toBe(v.routes[0]);
    }
  });
  it("five and nine–ten: no offer, so no variant (nine–ten held)", () => {
    expect(mysteryOffer({ id: "kid", age: 5 }, "en")).toBeNull();
    expect(mysteryOffer({ id: "kid", age: 9 }, "en")).toBeNull();
    expect(mysteryOffer({ id: "kid", age: 10 }, "en")).toBeNull();
  });
});

describe("Missing Sign replay: the trip", () => {
  it("trip numbers are per child, in memory, counting up from 0", () => {
    expect(mysteryTripNumber("kid")).toBe(0);
    expect(mysteryNewTrip("kid")).toBe(0);
    expect(mysteryNewTrip("kid")).toBe(1);
    expect(mysteryNewTrip("other")).toBe(0);
    expect(mysteryTripNumber("kid")).toBe(1);
    resetMysteryTripsForTests();
    expect(mysteryTripNumber("kid")).toBe(0);
  });
  it("clues: this trip's only, once each, look stage only", () => {
    const v = mysteryVariant(1, offerFor(6)); // bush, path
    let s: MysteryState = { ...mysteryStart("kid", 1), stage: "look" };
    expect(mysteryLookIn(s, "crate", v, 2).clues).toEqual([]);
    s = mysteryLookIn(s, "bush", v, 2);
    expect(mysteryLookIn(s, "bush", v, 3).clues).toEqual(["bush"]);
    expect(mysteryNextClue(s, v)).toBe("path");
    s = mysteryLookIn(s, "path", v, 4);
    expect(mysteryNextClue(s, v)).toBeNull();
    expect(mysteryCluesDone(s, offerFor(6))).toBe(true);
  });
  it("Play again suggests the path not taken; with both taken, the one not taken last", () => {
    const v = mysteryVariant(0, offerFor(7));
    expect(mysteryRouteOrder(v, { taken: ["puzzle"] })).toEqual(["delivery", "puzzle"]);
    expect(mysteryRouteOrder(v, { taken: ["puzzle", "delivery"] })).toEqual(["puzzle", "delivery"]);
    expect(mysteryRouteOrder(v, { taken: ["delivery", "puzzle"] })).toEqual(["delivery", "puzzle"]);
    // A six-year-old's second play takes the other path (still one path at a time).
    const six = offerFor(6), v6 = mysteryVariant(0, six);
    let s: MysteryState = { ...mysteryStart("kid", 1), stage: "finish", taken: ["puzzle"] };
    s = mysteryGo(s, "choose", mysteryReplayOffer(six, v6, s), 2)!;
    const again = mysteryReplayOffer(six, v6, s);
    expect(mysteryGo(s, "delivery", again, 3)?.stage).toBe("delivery");
    expect(mysteryGo(s, "puzzle", again, 3)?.stage).toBe("choose");
  });
  it("the picture crop stays inside the plate for every clue", () => {
    for (const clue of MYSTERY_FIRST_ORDER) {
      const c = mysteryClueCrop(clue, STUDIO3_ROOM_PLATES.trail.aspect)!;
      expect(c.x0).toBeGreaterThanOrEqual(0); expect(c.y0).toBeGreaterThanOrEqual(0);
      expect(c.x0 + c.w).toBeLessThanOrEqual(100); expect(c.y0 + c.h).toBeLessThanOrEqual(100.0001);
    }
  });
});

describe.each(["en", "he"] as const)("Missing Sign replay on screen (%s)", (lang) => {
  const copy = MYSTERY_REPLAY_COPY[lang], base = MYSTERY_COPY[lang];
  beforeEach(() => { h.lang = lang; });
  it("a second trip for six: another pair of clues, the next one pictured and ringed", () => {
    h.age = 6;
    mysteryNewTrip("kid"); mysteryNewTrip("kid"); // trip 1: bush, path
    at("look");
    const html = room();
    expect(html).toContain('data-mystery-clue="bush"'); expect(html).toContain('data-mystery-clue="path"');
    expect(html).not.toContain('data-mystery-clue="crate"');
    expect(html).toContain('data-mystery-picture="bush"');
    expect(html).toMatch(/data-mystery-clue="bush"[^>]*data-mystery-next=""/);
    expect(html).toContain(copy.findThis);
    expect(html).toContain("data-mystery-close");
  });
  it("seven–eight: the last clue tells where the sign went, and the choose line says why", () => {
    mysteryNewTrip("kid"); mysteryNewTrip("kid"); // trip 1: delivery first, the canal
    at("look", { clues: ["bush", "path", "crate"] });
    expect(room()).toContain(copy.landing.water);
    at("choose", { clues: ["bush", "path", "crate"] });
    const html = room();
    expect(html).toContain(copy.chooseFor.water);
    expect(html.indexOf('data-mystery-route="delivery"')).toBeLessThan(html.indexOf('data-mystery-route="puzzle"'));
    expect(html).toMatch(/data-primary=""[^>]*data-mystery-route="delivery"/);
  });
  it("Play again: the other path is suggested, with its line", () => {
    at("choose", { taken: ["puzzle"] });
    const html = room();
    expect(html).toContain(copy.again.replace(/'/g, "&#x27;"));
    expect(html).toMatch(/data-primary=""[^>]*data-mystery-route="delivery"/);
  });
  it("trip 0 reads exactly as the first proof", () => {
    const offer = offerFor(7), v = mysteryVariant(0, offer);
    const s: MysteryState = { ...mysteryStart("kid", 1), stage: "choose" };
    expect(mysteryLine(s, mysteryReplayOffer(offer, v, s), lang, v)).toEqual([base.choose]);
  });
});

describe("Missing Sign replay: copy", () => {
  it("EN and HE carry the same keys, no digits and no score words", () => {
    const flat = (o: unknown): string[] => typeof o === "string" ? [o] : Object.values(o as object).flatMap(flat);
    const keys = (o: unknown): string[] => typeof o === "object" && o ? Object.entries(o).flatMap(([k, v]) => [k, ...keys(v).map((s) => `${k}.${s}`)]) : [];
    expect(keys(MYSTERY_REPLAY_COPY.he).sort()).toEqual(keys(MYSTERY_REPLAY_COPY.en).sort());
    for (const lang of ["en", "he"] as const) for (const line of flat(MYSTERY_REPLAY_COPY[lang])) {
      expect(line, line).not.toMatch(/\d/);
      expect(line, line).not.toMatch(/\b(score|points?|level|stars?|streak|wrong|fail|hurry|time'?s up|best)\b/i);
    }
  });
});
