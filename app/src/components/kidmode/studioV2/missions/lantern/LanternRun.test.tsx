/** The Valley Lantern Run on screen (static render, EN and HE): each stage shows its line and a
 *  way back to the Toybox; the bench offers a road choice only where the age allows; the drive
 *  mounts the REAL racer component with the one-chapter visit (stubbed here; its own test drives
 *  it); the arrival lights the lantern and reads the journey back. The Toybox shows the lantern
 *  only with the missions switch on. Synthetic children only. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", visits: [] as { chapter: string; seed: number }[], voice: [] as unknown[], years: 6 }));
vi.mock("../../games/makers/windupRace/WindupRace", () => ({
  WindupRound: (props: { mission?: { chapter: string; seed: number } }) => { if (props.mission) h.visits.push({ chapter: props.mission.chapter, seed: props.mission.seed }); return <div data-stub-racer={props.mission?.chapter ?? "full"} />; },
}));
vi.mock("../../../game/useGameVoice", () => ({ useGameVoice: (o: { text: unknown }) => { h.voice.push(o.text); return { speaking: false }; } }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Synthetic", birthDate: new Date(Date.UTC(2026 - h.years, 0, 1)).toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));

import LanternRun from "./LanternRun";
import Studio3Room from "../../studio3/Studio3Room";
import { lanternCopy, lanternReadBack } from "./lanternCopy";
import type { LanternState } from "./lanternRules";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";

const NOW_YEAR = 2026;
const child = (years: number) => ({ id: "c", name: "Synthetic", birthDate: new Date(Date.UTC(NOW_YEAR - years, 0, 1)).toISOString().slice(0, 10) }) as never;
const noop = () => {};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const view = (years: number, lang: "en" | "he", initial?: Partial<LanternState>) => renderToStaticMarkup(<LanternRun child={child(years)} lang={lang} onLeave={noop} initial={initial} />);

// These synthetic birthdays are relative to 2026. Keep the age bands stable across New Year.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => { vi.useRealTimers(); });

beforeEach(() => { h.lang = "en"; h.visits = []; h.voice = []; h.years = 6; });

describe.each(["en", "he"] as const)("Lantern Run screens (%s)", (lang) => {
  const c = lanternCopy(lang);
  const dir = lang === "he" ? 'dir="rtl"' : 'dir="ltr"';
  it("invite: Pep's ask, Let's go and the way back; spoken once", () => {
    const html = view(6, lang);
    expect(html).toContain('data-lantern-stage="invite"'); expect(html).toContain(dir);
    expect(html).toContain(esc(c.invite)); expect(html).toContain("data-lantern-go"); expect(html).toContain("data-lantern-leave");
    expect(html).toContain(esc(c.leave)); expect(h.voice).toContain(c.invite);
    expect(html).not.toContain("data-lit");
  });
  it("bench: a six-year-old has the gentle road only (no choice shown); a seven-year-old picks between two", () => {
    const young = view(6, lang, { stage: "bench" });
    expect(young).toContain(esc(c.bench)); expect(young).not.toContain("data-lantern-routes"); expect(young).toContain("data-lantern-drive"); expect(young).toContain("data-lantern-leave");
    const older = view(7, lang, { stage: "bench" });
    expect(older).toContain('data-lantern-route-choice="gentle"'); expect(older).toContain('data-lantern-route-choice="wind-explorer"');
    expect(older).not.toContain("route-designer");
    expect(older).toMatch(/data-lantern-route-choice="gentle"[^>]*aria-pressed="true"/);
  });
  it("drive: the real racer on the road's chapter and pinned seed, the drive line and the way back", () => {
    const html = view(7, lang, { stage: "drive", route: "wind-explorer", round: 1 });
    expect(html).toContain('data-stub-racer="gustAlley"'); expect(h.visits).toEqual([{ chapter: "gustAlley", seed: 42 }]);
    expect(html).toContain("data-lantern-leave"); expect(html).not.toContain("data-lantern-wind-again");
    const gentle = view(5, lang, { stage: "drive", route: "gentle", round: 1 });
    expect(gentle).toContain('data-stub-racer="theStraight"'); expect(h.visits.at(-1)).toEqual({ chapter: "theStraight", seed: 7 });
  });
  it("retry: the racer stays, the retry line and Wind again, and the way back", () => {
    const html = view(6, lang, { stage: "retry", round: 1, stops: ["lightPool"] });
    expect(html).toContain('data-stub-racer="theStraight"'); expect(html).toContain(esc(c.retry));
    expect(html).toContain("data-lantern-wind-again"); expect(html).toContain("data-lantern-leave");
  });
  it("arrival: the lantern is lit, the journey is read back, again or back to the Toybox", () => {
    const html = view(7, lang, { stage: "arrival", route: "wind-explorer", stops: ["ramp"], round: 1 });
    expect(html).toContain(esc(c.arrival)); expect(html).toContain("data-lit");
    for (const line of lanternReadBack(lang, "wind-explorer", ["ramp"])) expect(html).toContain(esc(line));
    expect(html).toContain("data-lantern-again"); expect(html).toContain("data-lantern-leave");
    expect(html).not.toMatch(/data-stub-racer/);
    expect(h.voice).toContainEqual([c.arrival, ...lanternReadBack(lang, "wind-explorer", ["ramp"])]);
  });
  it("no screen shows a numeral, a score or a timer", () => {
    for (const initial of [{}, { stage: "bench" }, { stage: "arrival", stops: ["ramp"] }] as Partial<LanternState>[]) {
      const text = view(8, lang, initial).replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ");
      expect(text).not.toMatch(/\d/);
    }
  });
});

describe("The Toybox shows the lantern only with the missions switch on", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear(); resetMissionsFlagForTests();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); });
  const room = (id: "toybox" | "story") => renderToStaticMarkup(<Studio3Room room={id} onActivity={noop} onGarage={noop} onBooks={noop} />);
  it.each(["en", "he"] as const)("%s: on: the lantern stands on the Toybox shelf with its Play pin; not in other rooms", (lang) => {
    h.lang = lang;
    const html = room("toybox");
    expect(html).toMatch(/<button[^>]*data-lantern-entry=""[^>]*aria-label="[^"]+"/); expect(html).not.toContain('data-studio3-spot="lantern"');
    expect(html).toContain(`aria-label="${esc(lanternCopy(lang).title)}"`);
    expect(room("story")).not.toContain("data-lantern-entry");
  });
  it("off (?missions=0 stored): the Toybox is exactly its pre-missions room", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    expect(room("toybox")).not.toContain("data-lantern-entry");
  });
  it("a child the racer does not fit sees no lantern", () => {
    h.years = 2;
    expect(room("toybox")).not.toContain("data-lantern-entry");
  });
});
