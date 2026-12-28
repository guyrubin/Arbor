/** The valley guide's ONE bubble carries an age-eligible mission's ask (missions/discover): its
 *  button opens that room straight on the mission; the switch off, or a child no mission fits,
 *  leaves the home exactly as it was (one stage, one bubble). Static render; synthetic child. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", months: 84 as number | null, buttons: [] as Record<string, unknown>[] }));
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
vi.mock("../../../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "local-sandbox" } }) }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: h.months === null ? { id: "kid", name: "Noa", languages: ["English"] } : { id: "kid", name: "Noa", ageMonths: h.months, ageMonthsAsOf: today, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, remote: false, isCurrent: () => true, upsert: async () => {} }) }));
vi.mock("../../StudioActivityArt", () => ({ StudioActivityArt: ({ id }: { id: string }) => <i data-activity-art={id} /> }));
vi.mock("../../../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../../../../../lib/timeOfDay", () => ({ bedtimeDoorOpen: () => false }));
vi.mock("../../../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => [] }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: vi.fn(), kidSay: vi.fn(), kidHush: vi.fn() }));
vi.mock("../../../kidPrefetch", () => ({ prefetchKidSurfaces: () => undefined }));
vi.mock("../../../HoldExitButton", () => ({ HoldExitButton: () => null }));
vi.mock("../../../hero/HeroFigure", () => ({ HeroFigure: () => null }));
vi.mock("../../../../ui/ArborMascot", () => ({ ArborMascot: () => <i data-mascot="" /> }));
vi.mock("../../useStudioHero", () => ({ useStudioHero: () => ({ name: "Noa", sheet: null, url: "/portrait.png" }) }));
vi.mock("../../StudioPortrait", () => ({ StudioPortrait: () => <i data-portrait="" /> }));

import Studio3Home from "../../studio3/Studio3Home";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { resetValleyForTests, valleyLaunchFor, markValleyFinished } from "./valleyMissions";
import { valleyCopy } from "./valleyCopy";
import { mysteryRead } from "../mystery/mysteryStore";
import { mysteryWrite } from "../mystery/mysteryStore";

const noop = () => {};
const store = new Map<string, string>();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const home = (onRoom: (r: string) => void = noop) => renderToStaticMarkup(<Studio3Home onRoom={onRoom as never} onGarage={noop} onWorld={noop} onCollection={noop} onBooks={noop} onExit={noop} onQuest={noop} />);
/** With no creation to continue, Let's play goes where the guide suggests (no "Take me" repeating it). */
const takeMe = () => h.buttons.filter((b) => b["data-studio3-play"] !== undefined).at(-1) as { onClick: () => void; "data-studio3-play": string } | undefined;

beforeEach(() => {
  h.lang = "en"; h.months = 84; h.buttons = []; store.clear(); resetMissionsFlagForTests(); resetValleyForTests(); mysteryWrite(null);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); resetValleyForTests(); mysteryWrite(null); });

describe.each(["en", "he"] as const)("the open sheet's invitation (%s)", (lang) => {
  const c = valleyCopy(lang);
  it("one ask; Play takes it (no Take me repeating it); the mission's own sheet is the open one", () => {
    h.lang = lang;
    const html = home();
    expect(html.match(/data-s3-hint=/g)).toHaveLength(1);
    expect(html).toContain('data-s3-hint="valley:lantern-run"');
    expect(html).toContain(esc(c.invite["lantern-run"]));
    expect(html).toContain('data-studio3-play="valley:lantern-run"');
    expect(html).not.toContain("data-studio3-take-me");
    expect(html).toMatch(/data-studio3-portal="toybox"[^>]*data-suggested="true"/);
    expect(html).toMatch(/class="s3-band" data-world="toybox" data-open="true"/);
  });
  it("Let's play opens the Toybox straight on the Lantern Run", () => {
    h.lang = lang;
    const opened: string[] = [];
    home((r) => opened.push(r));
    takeMe()!.onClick();
    expect(opened).toEqual(["toybox"]);
    expect(valleyLaunchFor("toybox")).toBe("lantern-run");
  });
});

describe("rotation and eligibility on the home", () => {
  it("the next visit after a launch asks for the next mission; a finished one steps aside", () => {
    home((r) => void r); takeMe()!.onClick();
    expect(home()).toContain('data-s3-hint="valley:valley-festival"');
    markValleyFinished("kid", "valley-festival");
    expect(home()).toContain('data-s3-hint="valley:missing-sign"');
  });
  it("the trail mission starts its trip and opens the trail", () => {
    markValleyFinished("kid", "lantern-run"); markValleyFinished("kid", "valley-festival");
    const opened: string[] = [];
    home((r) => opened.push(r)); takeMe()!.onClick();
    expect(opened).toEqual(["trail"]); expect(mysteryRead("kid")?.stage).toBe("invite");
  });
  it("a five-year-old (60 m) is never asked to the trail", () => {
    h.months = 60;
    markValleyFinished("kid", "lantern-run"); markValleyFinished("kid", "valley-festival");
    const html = home();
    expect(html).not.toContain("valley:missing-sign");
    expect(html).toMatch(/data-s3-hint="valley:(lantern-run|valley-festival)"/);
  });
  it("108 months or an unknown age: no mission fits, the bubble is the room suggestion it was", () => {
    for (const m of [108, null]) {
      h.months = m;
      const html = home();
      expect(html).not.toContain("valley:"); expect(html).toContain('data-s3-hint="toybox"');
    }
  });
  it("the switch off: the home is exactly its pre-missions home", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    const html = home();
    expect(html).not.toContain("valley:"); expect(html).not.toContain(esc(valleyCopy("en").go));
  });
});
