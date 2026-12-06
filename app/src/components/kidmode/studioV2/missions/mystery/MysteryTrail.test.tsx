/** The Missing Sign in the Mystery Trail room: the entry marker appears only with the missions
 *  switch on, in the trail, for a child the pack lets through; each stage's card renders in EN and
 *  HE with a free exit; the ending reads the sign back; and a route asks the room's own door for
 *  the existing activity. Off, the room is its pre-missions markup. Synthetic child only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", flag: true, age: 7 as number | undefined }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: h.age, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, kidHush: () => undefined, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
vi.mock("../missionsFlag", () => ({ missionsFlagOn: () => h.flag }));

import Studio3Room from "../../studio3/Studio3Room";
import { mysteryTakeRoute } from "./MysteryTrail";
import { MYSTERY_COPY, MYSTERY_FORGET_MS, mysteryOffer, mysteryStart, type MysteryState } from "./mysteryMission";
import { mysteryRead, mysteryWrite, resetMysteryForTests } from "./mysteryStore";

const noop = () => {};
const room = (r: "trail" | "toybox" = "trail") => renderToStaticMarkup(<Studio3Room room={r} onActivity={noop} onGarage={noop} onBooks={noop} />);
const at = (stage: MysteryState["stage"], extra: Partial<MysteryState> = {}) => mysteryWrite({ ...mysteryStart("kid", Date.now()), stage, ...extra });

beforeEach(() => { h.lang = "en"; h.flag = true; h.age = 7; resetMysteryForTests(); });

describe("Missing Sign: the entry", () => {
  it("the trail shows the marker (EN and HE) when the switch is on and the child fits", () => {
    expect(room()).toContain("data-mystery-entry");
    expect(room()).toContain(MYSTERY_COPY.en.entry);
    h.lang = "he";
    expect(room()).toContain(MYSTERY_COPY.he.entry);
  });
  it("no marker or card: switch off, another room, age 5, age 9 (held), unknown age", () => {
    h.flag = false; expect(room()).not.toContain("data-mystery"); h.flag = true;
    expect(room("toybox")).not.toContain("data-mystery");
    for (const age of [5, 9, undefined]) { h.age = age; expect(room(), String(age)).not.toContain("data-mystery"); }
  });
  it("switch off with a trip already open: the room is its pre-missions markup", () => {
    h.flag = false;
    const before = room();
    at("choose");
    expect(room()).toBe(before);
  });
});

describe("Missing Sign: each stage, EN and HE", () => {
  it("invite: the pack's line, Look for clues, Not now and the close button", () => {
    at("invite");
    const html = room();
    expect(html).not.toContain("data-mystery-entry");
    expect(html).toContain('data-mystery-stage="invite"');
    expect(html).toContain(MYSTERY_COPY.en.invite);
    expect(html).toContain('data-mystery-go="look"');
    expect(html).toContain("data-mystery-leave");
    expect(html).toContain("data-mystery-close");
    h.lang = "he";
    expect(room()).toContain(MYSTERY_COPY.he.invite);
    expect(room()).toMatch(/<aside[^>]*dir="rtl"/);
  });
  it("look: lit clue spots over existing trail props, Skip until all are looked at, then Next", () => {
    at("look");
    let html = room();
    for (const c of ["crate", "path", "bush"]) expect(html).toContain(`data-mystery-clue="${c}"`);
    expect(html).toContain(MYSTERY_COPY.en.skip);
    at("look", { clues: ["crate", "path", "bush"] });
    html = room();
    expect(html).toContain("The wind blew the sign away!");
    expect(html).toContain(MYSTERY_COPY.en.next);
    expect(html).not.toContain(MYSTERY_COPY.en.skip);
  });
  it("look for a six-year-old: two clues", () => {
    h.age = 6;
    at("look");
    const html = room();
    expect(html).toContain('data-mystery-clue="crate"');
    expect(html).toContain('data-mystery-clue="path"');
    expect(html).not.toContain('data-mystery-clue="bush"');
  });
  it("choose: both routes named by their current games (seven–eight); one path for six", () => {
    at("choose");
    let html = room();
    expect(html).toContain('data-mystery-route="puzzle"');
    expect(html).toContain('data-mystery-route="delivery"');
    expect(html).toContain(MYSTERY_COPY.en.choose);
    h.age = 6; h.lang = "he";
    html = room();
    expect(html).toContain('data-mystery-route="puzzle"');
    expect(html).not.toContain('data-mystery-route="delivery"');
    expect(html).toContain(MYSTERY_COPY.he.chooseOne);
  });
  it("back from a route: hang the sign, or try the other route (seven–eight only)", () => {
    at("puzzle", { taken: ["puzzle"] });
    let html = room();
    expect(html).toContain(MYSTERY_COPY.en.back.puzzle);
    expect(html).toContain('data-mystery-go="finish"');
    expect(html).toContain('data-mystery-route="delivery"');
    h.age = 6;
    html = room();
    expect(html).not.toContain('data-mystery-route="delivery"');
    expect(html).toContain("data-mystery-close");
  });
  it("finish: the sign hung again and read back, Play again and All done", () => {
    at("finish");
    const html = room();
    expect(html).toContain("data-mystery-sign");
    expect(html).toContain(MYSTERY_COPY.en.sign);
    expect(html).toContain(MYSTERY_COPY.en.finish);
    expect(html).toContain('data-mystery-go="choose"');
    expect(html).toContain("data-mystery-hear");
    h.lang = "he";
    expect(room()).toContain(MYSTERY_COPY.he.sign);
  });
});

describe("Missing Sign: a route opens the existing activity through the room's door", () => {
  it("Puzzle asks onActivity('puzzle') and the trip waits on the puzzle stage; Back to the room shows its return card", () => {
    at("choose");
    const opened: string[] = [];
    const offer = mysteryOffer({ id: "kid", age: 7 }, "en")!;
    expect(mysteryTakeRoute(mysteryRead("kid")!, "puzzle", offer, (id) => { opened.push(id); })).toBe(true);
    expect(opened).toEqual(["puzzle"]);
    expect(mysteryRead("kid")?.stage).toBe("puzzle");
    expect(room()).toContain('data-mystery-stage="puzzle"');
    expect(mysteryTakeRoute(mysteryRead("kid")!, "delivery", offer, (id) => { opened.push(id); })).toBe(true);
    expect(opened).toEqual(["puzzle", "river-rescue"]);
  });
  it("a move the graph refuses opens nothing (six: no second route)", () => {
    h.age = 6;
    at("puzzle", { taken: ["puzzle"] });
    const opened: string[] = [];
    const offer = mysteryOffer({ id: "kid", age: 6 }, "en")!;
    expect(mysteryTakeRoute(mysteryRead("kid")!, "delivery", offer, (id) => { opened.push(id); })).toBe(false);
    expect(opened).toEqual([]);
  });
  it("a trip is per child and forgotten after a long break", () => {
    at("finish");
    expect(mysteryRead("other")).toBeNull();
    expect(mysteryRead("kid", Date.now() + MYSTERY_FORGET_MS + 1)).toBeNull();
  });
});
