/** The RETURN end of the valley loop (missions/discover): a room opened from the valley's ask
 *  arrives on its mission; a mission's real ending offers ONE different, eligible mission next,
 *  beside its own replay and free exit; nothing shows before the ending, and without the overlay's
 *  valley door (or the switch off) nothing is offered. Synthetic children; React's own prerender
 *  waits for the lazy mission chunks. */
import { prerenderToNodeStream } from "react-dom/static";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", months: 84, buttons: [] as Record<string, unknown>[] }));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => { if (type === "button" && props && typeof props === "object") h.buttons.push(props as Record<string, unknown>); });
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});
const today = new Date().toISOString().slice(0, 10);
vi.mock("../../games/makers/windupRace/WindupRace", () => ({ WindupRound: () => <div data-stub-racer="" /> }));
vi.mock("../../../game/useGameVoice", () => ({ useGameVoice: () => ({ speaking: false }) }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Synthetic", ageMonths: h.months, ageMonthsAsOf: today, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
vi.mock("../../useStudioHero", () => ({ useStudioHero: () => ({ name: null, sheet: null, url: null }) }));
vi.mock("../../../KidStageFallback", () => ({ KidStageFallback: () => <i data-stub-fallback="" /> }));
vi.mock("../festival/FestivalEntry", () => ({
  FestivalFlag: () => <i data-stub-flag="" />,
  FestivalOverlay: ({ next }: { next?: ReactNode }) => <div data-stub-festival="">{next}</div>,
}));

import Studio3Room from "../../studio3/Studio3Room";
import LanternRun from "../lantern/LanternRun";
import { MysteryTrailPanel } from "../mystery/MysteryTrail";
import { mysteryStart } from "../mystery/mysteryMission";
import { mysteryWrite } from "../mystery/mysteryStore";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { ValleyNext } from "./ValleyNext";
import { launchValleyMission, markValleyFinished, resetValleyForTests, valleyLaunchFor } from "./valleyMissions";
import { valleyCopy } from "./valleyCopy";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";

const noop = () => {};
const store = new Map<string, string>();
const ALL: Studio3RoomId[] = ["toybox", "story", "sound", "trail", "cozy"];
const kid = () => ({ id: "kid", ageMonths: h.months, ageMonthsAsOf: today }) as never;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
async function prerender(node: ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(node);
  let html = "";
  for await (const chunk of prelude) html += chunk.toString();
  return html;
}
const room = (id: Studio3RoomId, valley?: { rooms: Studio3RoomId[]; openRoom: (r: Studio3RoomId) => void }) => prerender(<Studio3Room room={id} onActivity={noop} onGarage={noop} onBooks={noop} valley={valley} />);

beforeEach(() => {
  h.lang = "en"; h.months = 84; store.clear(); resetMissionsFlagForTests(); resetValleyForTests(); mysteryWrite(null);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); resetValleyForTests(); mysteryWrite(null); });

describe("arriving from the valley's ask", () => {
  it("the Toybox opens straight on the Lantern Run's invite (with its own way back)", async () => {
    launchValleyMission("lantern-run", "kid", noop);
    const html = await room("toybox", { rooms: ALL, openRoom: noop });
    expect(html).toContain('data-lantern-stage="invite"'); expect(html).toContain("data-lantern-leave");
    expect(html).not.toContain("data-studio3-room=");
  });
  it("the Story room opens with the festival over it", async () => {
    launchValleyMission("valley-festival", "kid", noop);
    expect(await room("story", { rooms: ALL, openRoom: noop })).toContain("data-stub-festival");
  });
  it("without a launch (or for another room) the room is just the room", async () => {
    expect(await room("toybox")).toContain('data-studio3-room="toybox"');
    launchValleyMission("valley-festival", "kid", noop);
    expect(valleyLaunchFor("toybox")).toBeNull();
    expect(await room("toybox")).toContain('data-studio3-room="toybox"');
  });
});

describe.each(["en", "he"] as const)("endings offer the next mission (%s)", (lang) => {
  const c = valleyCopy(lang);
  it("Lantern Run: only on the arrival, beside Carry it again and the way back", () => {
    h.lang = lang;
    const next = <ValleyNext current="lantern-run" child={kid()} lang={lang} rooms={ALL} onOpenRoom={noop} />;
    const end = renderToStaticMarkup(<LanternRun child={kid()} lang={lang} onLeave={noop} initial={{ stage: "arrival" }} next={next} />);
    expect(end).toContain('data-valley-next="valley-festival"'); expect(end).toContain(esc(c.next["valley-festival"])); expect(end).toContain(esc(c.nextGo));
    expect(end).toContain("data-lantern-again"); expect(end).toContain("data-lantern-leave");
    expect(end).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
    for (const stage of ["invite", "bench"] as const) expect(renderToStaticMarkup(<LanternRun child={kid()} lang={lang} onLeave={noop} initial={{ stage }} next={next} />)).not.toContain("data-valley-next");
  });
  it("Missing Sign: only on the finish, beside Again and Done", () => {
    h.lang = lang;
    const next = <ValleyNext current="missing-sign" child={kid()} lang={lang} rooms={ALL} onOpenRoom={noop} />;
    mysteryWrite({ ...mysteryStart("kid", Date.now()), stage: "finish", taken: ["puzzle"] });
    const end = renderToStaticMarkup(<MysteryTrailPanel child={kid()} lang={lang} onActivity={noop} next={next} />);
    // The Bottle Post (missions/bottlepost) follows the Missing Sign in the valley's order.
    expect(end).toContain('data-valley-next="bottle-post"'); expect(end).toContain("data-mystery-leave"); expect(end).toContain('data-mystery-go="choose"');
    mysteryWrite({ ...mysteryStart("kid", Date.now()), stage: "choose" });
    expect(renderToStaticMarkup(<MysteryTrailPanel child={kid()} lang={lang} onActivity={noop} next={next} />)).not.toContain("data-valley-next");
  });
});

describe("the ask itself", () => {
  it("its button opens the other mission's room and arrives on it", () => {
    const opened: string[] = [];
    h.buttons = [];
    renderToStaticMarkup(<ValleyNext current="lantern-run" child={kid()} lang="en" rooms={ALL} onOpenRoom={(r) => opened.push(r)} />);
    (h.buttons.find((b) => b["data-valley-next-go"]) as { onClick: () => void }).onClick();
    expect(opened).toEqual(["story"]); expect(valleyLaunchFor("story")).toBe("valley-festival");
  });
  it("a five-year-old's lantern ending never points at the trail; with nothing else eligible it is absent", () => {
    h.months = 60;
    const young = ["toybox", "story", "cozy"] as Studio3RoomId[];
    expect(renderToStaticMarkup(<ValleyNext current="lantern-run" child={kid()} lang="en" rooms={young} onOpenRoom={noop} />)).toContain('data-valley-next="valley-festival"');
    expect(renderToStaticMarkup(<ValleyNext current="lantern-run" child={kid()} lang="en" rooms={["toybox"]} onOpenRoom={noop} />)).toBe("");
  });
  it("prefers a mission not finished this session", () => {
    markValleyFinished("kid", "valley-festival");
    expect(renderToStaticMarkup(<ValleyNext current="lantern-run" child={kid()} lang="en" rooms={ALL} onOpenRoom={noop} />)).toContain('data-valley-next="missing-sign"');
  });
  it("the switch off: no ask at any ending", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    for (const current of ["lantern-run", "valley-festival", "missing-sign", "bottle-post"] as const) expect(renderToStaticMarkup(<ValleyNext current={current} child={kid()} lang="en" rooms={ALL} onOpenRoom={noop} />)).toBe("");
  });
  it("no numeral, count or score in the ending's ask", () => {
    for (const lang of ["en", "he"] as const) {
      const text = renderToStaticMarkup(<ValleyNext current="valley-festival" child={kid()} lang={lang} rooms={ALL} onOpenRoom={noop} />).replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ");
      expect(text).not.toMatch(/\d|score|of 3/i);
    }
  });
});
