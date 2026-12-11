/** Chaos Garage → the big track on screen (static render, EN and HE): the garage's door shows for
 *  5–8 only; the drive mounts the REAL racer (stubbed here) on the age's chapter and pinned seed
 *  WITH the build's tune; the strip and the way back are always there; the arrival reads back what
 *  the parts did and offers one-part changes (two for 5–6, three for 7–8). Synthetic children only. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoverTune } from "../../games/makers/windupRace/windupRaceRules";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", visits: [] as { chapter: string; seed: number; tune?: RoverTune }[], scopes: [] as (string | undefined)[], voice: [] as unknown[], months: 72, focus: [] as [string, string | null, boolean][], sync: [] as boolean[] }));
vi.mock("../../games/makers/windupRace/WindupRace", () => ({
  WindupRound: (props: { mission?: { chapter: string; seed: number; tune?: RoverTune; focusScope?: string } }) => { if (props.mission) h.visits.push({ chapter: props.mission.chapter, seed: props.mission.seed, tune: props.mission.tune }); h.scopes.push(props.mission?.focusScope); return <div data-stub-racer={props.mission?.chapter ?? "full"} />; },
}));
vi.mock("../useStepFocus", () => ({ useReturnFocus: () => {}, useStepFocus: (_root: unknown, step: string, selector?: string | null, onMount?: boolean, sync?: boolean) => { h.focus.push([step, selector ?? null, !!onMount]); h.sync.push(!!sync); } }));
vi.mock("../../../game/useGameVoice", () => ({ useGameVoice: (o: { text: unknown; enabled: boolean }) => { if (o.enabled) h.voice.push(o.text); return { speaking: false }; } }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Synthetic", ageMonths: h.months, ageMonthsAsOf: new Date().toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }), parseSoundManifest: (x: unknown) => x }));

import GarageDrive from "./GarageDrive";
import ChaosGarage from "../../studio3/ChaosGarage";
import type { GarageBuild } from "../../studio3/garageRules";
import { studio3Copy } from "../../studio3/studio3Copy";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { garageDriveCopy } from "./garageDriveCopy";
import { garageTune, type GarageDriveState } from "./garageDriveRules";

const BUILD: GarageBuild = { wheels: "big", winds: 3, addon: "wing" };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const noop = () => {};
const view = (lang: "en" | "he", older: boolean, initial?: Partial<GarageDriveState>, build = BUILD) =>
  renderToStaticMarkup(<GarageDrive child={{ id: "c", name: "Synthetic" } as never} lang={lang} build={build} older={older} onBuild={noop} onLeave={noop} initial={initial} />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ");

beforeEach(() => { h.lang = "en"; h.visits = []; h.voice = []; h.months = 72; });

describe.each(["en", "he"] as const)("the big track (%s)", (lang) => {
  const c = garageDriveCopy(lang);
  const dir = lang === "he" ? 'dir="rtl"' : 'dir="ltr"';
  it("drive: the real racer on the age's chapter and pinned seed, with this build's tune; the build badge, the opening line and the way back", () => {
    const young = view(lang, false);
    expect(young).toContain('data-stub-racer="theStraight"'); expect(young).toContain(dir);
    expect(h.visits.at(-1)).toEqual({ chapter: "theStraight", seed: 7, tune: garageTune(BUILD) });
    expect(young).toContain("data-garage-drive-badge"); expect(young).toContain('data-studio3-rover="big:3:wing"');
    expect(young).toContain(esc(c.drive)); expect(young).toContain("data-garage-drive-leave"); expect(young).toContain(esc(c.backToGarage));
    const older = view(lang, true);
    expect(older).toContain('data-stub-racer="gustAlley"'); expect(h.visits.at(-1)).toMatchObject({ chapter: "gustAlley", seed: 42 });
    expect(h.voice).toEqual([]);
  });
  it("a changed part names itself in the opening line", () => {
    const html = view(lang, true, { changed: "wheels" });
    expect(html).toContain(esc(c.changed.replace("{0}", studio3Copy(lang).garage.wheelNames.big)));
  });
  it("rest: the racer stays, the rest line, Wind again and the way back", () => {
    const html = view(lang, false, { stage: "rest" });
    expect(html).toContain('data-stub-racer="theStraight"'); expect(html).toContain(esc(c.rest));
    expect(html).toContain("data-garage-drive-wind"); expect(html).toContain("data-garage-drive-leave");
  });
  it("arrival: Rover in the garage with the crew, what the parts did (spoken once), again, back, and one-part changes", () => {
    const young = view(lang, false, { stage: "arrival" });
    expect(young).toContain(esc(c.arrival)); expect(young).not.toMatch(/data-stub-racer/);
    expect(young).toContain(esc(c.effects.bigWheels)); expect(young).toContain(esc(c.effects.springTight));
    expect(young).not.toContain(esc(c.effects.wingFly)); // nothing flew on this render: not claimed
    expect(young).not.toContain("data-garage-drive-tradeoff");
    expect(young).toContain("data-garage-drive-again"); expect(young).toContain("data-garage-drive-leave");
    expect(young).toContain('data-count="2"'); expect(young).toContain('data-garage-drive-choice="wheels"'); expect(young).toContain('data-garage-drive-choice="spring"');
    expect(young).not.toContain('data-garage-drive-choice="addon"');
    expect(h.voice).toContainEqual([c.arrival, c.effects.bigWheels, c.effects.springTight]);
    const older = view(lang, true, { stage: "arrival" });
    expect(older).toContain('data-count="3"'); expect(older).toContain('data-garage-drive-choice="addon"');
  });
  it("a plain build says the plain line", () => {
    expect(view(lang, false, { stage: "arrival" }, { wheels: "small", winds: 2, addon: "wing" })).toContain(esc(c.plain));
  });
  it("no screen shows a numeral, a score or a timer", () => {
    for (const initial of [{}, { stage: "rest" }, { stage: "arrival" }] as Partial<GarageDriveState>[]) for (const older of [false, true]) {
      expect(text(view(lang, older, initial))).not.toMatch(/\d/);
    }
  });
});

describe("the garage's door to the big track", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear(); resetMissionsFlagForTests();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); });
  const garage = () => renderToStaticMarkup(<ChaosGarage onBack={noop} />);
  it.each([[60, true], [84, true], [107, true], [54, false], [108, false], [120, false]] as const)("%s months: %s", (months, open) => {
    h.months = months;
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = garage();
      if (open) { expect(html).toContain("data-garage-track"); expect(html).toContain(esc(garageDriveCopy(lang).door)); }
      else expect(html).not.toContain("data-garage-track");
      expect(html).toContain("data-studio3-test"); // the authored test drive stays
    }
  });
  it("the missions switch off closes the door; the garage is otherwise unchanged", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    h.months = 84;
    expect(garage()).not.toContain("data-garage-track");
  });
});

describe("wave 5: keyboard and screen reader", () => {
  it("each stage and each fresh drive hands focus to its own control (also on arrival from the garage bench)", () => {
    h.focus = []; view("en", false);
    expect(h.focus.at(-1)).toEqual(["drive:1", "[data-garage-drive-leave]", true]);
    h.focus = []; view("en", false, { stage: "rest" });
    expect(h.focus.at(-1)).toEqual(["rest:1", "[data-garage-drive-wind]", true]);
    h.focus = []; const html = view("en", true, { stage: "arrival", round: 3 });
    expect(h.focus.at(-1)).toEqual(["arrival:3", "[data-garage-drive-again]", true]);
    expect(html).toContain("data-garage-drive-again");
  });
});

describe("wave 8: the track's stages hand focus on in the same commit", () => {
  it("drive, rest and arrival move focus synchronously with the stage swap (never a paint on <body>)", () => {
    for (const initial of [undefined, { stage: "rest" as const }, { stage: "arrival" as const, round: 2 }]) {
      h.sync = []; view("en", false, initial);
      expect(h.sync.length).toBeGreaterThan(0);
      expect(h.sync.every(Boolean)).toBe(true);
    }
  });
});

describe("wave 6: the racer's phases and the track's bar share focus", () => {
  it("the racer is told the track is its focus scope, and the track carries that mark in every on-track stage", () => {
    for (const stage of ["drive", "rest"] as const) {
      h.scopes = []; const html = view("en", false, { stage });
      expect(h.scopes.at(-1)).toBe("[data-garage-drive-stage]");
      expect(html).toMatch(new RegExp(`<div[^>]*data-garage-drive-stage="${stage}"`));
    }
  });
});
