/**
 * KS3-I A8: Kid Mode's one offline warm-up lives in useKidOfflineWarmup (moved out of the retired
 * kid dashboard). Behavioural: the ACTUAL overlay is executed (deterministic hook slots, as in
 * KidModeOverlay.lock-lifecycle.test.tsx) with the 3.0 switch on and off; on the home view it
 * mounts the warm-up exactly once, and running that warm-up sends precacheKidArt exactly once.
 * Off the home view nothing warms up. Not a DOM renderer and not a service-worker claim.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";

type Effect = () => void | (() => void);
type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({
  studio3: true, view: "home" as string, cursor: 0, slots: [] as Slot[],
  layout: [] as (() => void)[], passive: [] as (() => void)[],
  precache: (() => {}) as (urls: string[]) => void,
}));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const register = (phase: "layout" | "passive", effect: Effect, deps?: readonly unknown[]) => {
    const index = h.cursor++, old = h.slots[index];
    if (deps && old?.deps && deps.length === old.deps.length && deps.every((value, i) => Object.is(value, old.deps![i]))) return;
    const slot: Slot = h.slots[index] = { deps, cleanup: old?.cleanup };
    h[phase].push(() => { slot.cleanup?.(); slot.cleanup = effect() || undefined; });
  };
  return { ...actual,
    useState(initial: unknown) {
      const index = h.cursor++, slot = h.slots[index] ??= { value: typeof initial === "function" ? (initial as () => unknown)() : initial };
      return [slot.value, (next: unknown) => { slot.value = typeof next === "function" ? (next as (value: unknown) => unknown)(slot.value) : next; }];
    },
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useMemo: (make: () => unknown) => make(),
    useCallback: (fn: unknown) => fn,
    useLayoutEffect: (effect: Effect, deps?: readonly unknown[]) => register("layout", effect, deps),
    useEffect: (effect: Effect, deps?: readonly unknown[]) => register("passive", effect, deps),
  };
});
vi.mock("motion/react", () => ({ motion: { div: "div" }, AnimatePresence: "fragment" }));
vi.mock("lucide-react", () => ({ ChevronLeft: () => null }));
vi.mock("./KidModeContext", () => ({ useKidMode: () => ({ isKidModeOpen: true, closeKidMode: vi.fn() }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "synthetic-owner" } }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "synthetic-child", name: "Synthetic", age: 4 } }) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ t: (key: string) => key, uiLang: "en", aiLang: "en" }) }));
vi.mock("../../lib/kidModeGate", () => ({ readKidModeState: () => ({ open: true, view: h.view, worldId: h.view === "home" ? undefined : "stories" }), writeKidModeState: vi.fn() }));
vi.mock("./studioV2/studio3/studio3Flag", () => ({ studio3FlagOn: () => h.studio3 }));
vi.mock("./kidSurfaceTitle", () => ({ useKidSurfaceTitle: () => null }));
vi.mock("./HoldExitButton", () => ({ HoldExitButton: () => null }));
vi.mock("./KidErrorBoundary", () => ({ KidErrorBoundary: () => null }));
vi.mock("./KidStageFallback", () => ({ KidStageFallback: () => null }));
vi.mock("../ui/ArborMascot", () => ({ ArborMascot: () => null }));
vi.mock("./kidReadAloud", () => ({ KidSoundToggle: () => null }));
vi.mock("./audio/kidAudio", () => ({ closeKidAudio: vi.fn(), kidAudioVisibility: vi.fn(), kidHush: vi.fn(), setKidAudioChild: vi.fn() }));
vi.mock("../../lib/heroRenderStore", () => ({ hydrateHeroRenders: vi.fn() }));
vi.mock("./kidChrome", () => ({ setKidHome: vi.fn(), useKidStage: () => null, useKidSurfaceBack: () => null }));
vi.mock("./KidStage", () => ({ KidStage: () => null }));
vi.mock("./kidStageArt", () => ({ kidStageFor: () => "synthetic-stage" }));
vi.mock("./kidWorlds", async (importOriginal) => ({ ...await importOriginal<typeof import("./kidWorlds")>(), SNEAK_FREEZE_WORLD: { worldId: "sneak-freeze" }, flaggedWorldNameKey: () => null, sneakFreezeFlagOn: () => false }));
// The warm-up's own reads: synthetic, no store.
vi.mock("../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, remote: false, isCurrent: () => true, upsert: vi.fn() }) }));
vi.mock("./useChildLibraryBooks", () => ({ useChildLibraryBooks: () => [] }));
vi.mock("./tonightsStory", () => ({ chooseTonightsStory: () => "synthetic-story" }));
vi.mock("../../lib/becoming", () => ({ aimVirtues: () => [], loadCharter: () => null }));
vi.mock("../../lib/ageFilter", () => ({ loadShowAllAges: () => false }));
vi.mock("../../lib/kidOfflineArt", () => ({
  kidOfflineArtUrls: () => ["/synthetic/cover.webp", "/synthetic/tile.webp"],
  libraryBookArtUrls: () => [], libraryBookNarrationUrls: () => [],
  offlineLibraryBooks: () => [], recentlyOpenedStoryIds: () => [],
  precacheKidArt: (urls: string[]) => h.precache(urls),
}));

import KidModeOverlay from "./KidModeOverlay";

type Props = { children?: unknown };
/** Every element in the overlay's returned tree whose component is named `name`. */
const findAll = (node: unknown, name: string, out: ReactElement[] = []): ReactElement[] => {
  if (Array.isArray(node)) { for (const n of node) findAll(n, name, out); return out; }
  if (!isValidElement<Props>(node)) return out;
  if (typeof node.type === "function" && node.type.name === name) out.push(node);
  findAll(node.props.children, name, out);
  return out;
};
const flush = (phase: "layout" | "passive") => { for (const work of h[phase].splice(0)) work(); };
const precache = vi.fn();

beforeEach(() => {
  h.cursor = 0; h.slots = []; h.layout = []; h.passive = []; h.view = "home"; h.studio3 = true;
  precache.mockReset(); h.precache = precache;
  vi.stubGlobal("document", { activeElement: {}, visibilityState: "visible", addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("MutationObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("window", { requestAnimationFrame: vi.fn(() => 1), cancelAnimationFrame: vi.fn() });
});
afterEach(() => { for (const slot of h.slots) slot?.cleanup?.(); vi.unstubAllGlobals(); });

/** Run the overlay once, then the warm-up elements it returned, through both effect phases. */
function runOverlay() {
  const tree = KidModeOverlay();
  const warmups = findAll(tree, "KidOfflineWarmup");
  h.layout = []; h.passive = []; // the overlay's own effects are not under test here
  h.cursor = 10_000; // the warm-up's hook slots, apart from the overlay's
  for (const el of warmups) (el.type as () => unknown)();
  flush("layout"); flush("passive");
  return warmups.length;
}

describe("useKidOfflineWarmup: one warm-up for both homes (behavioural)", () => {
  for (const studio3 of [true, false]) {
    it(`home view, studio3=${studio3 ? 1 : 0}: the overlay mounts it once and precacheKidArt runs once`, () => {
      h.studio3 = studio3;
      expect(runOverlay()).toBe(1);
      expect(precache).toHaveBeenCalledTimes(1);
      expect(precache).toHaveBeenCalledWith(["/synthetic/cover.webp", "/synthetic/tile.webp"]);
    });
  }
  it("off the home view (a world page) nothing warms up, on either home", () => {
    for (const studio3 of [true, false]) {
      h.studio3 = studio3; h.view = "studio-collection"; h.cursor = 0; h.slots = [];
      expect(runOverlay()).toBe(0);
    }
    expect(precache).not.toHaveBeenCalled();
  });
});
