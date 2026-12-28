import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { StudioWorld } from "../practice/studioWorlds";
import type { ActionPlan } from "../../types";
const state = vi.hoisted(() => ({
  childProfile: { id: "child-a", name: "Noa", age: 4, interests: [], activeGoals: [] },
  previewWorld: null as StudioWorld | null, previewIdea: null as string | null, lang: "en" as "en" | "he", loaded: true, failed: false, pin: null as string | null,
  saveMoment: vi.fn(async (..._args: unknown[]) => true), setActiveTab: vi.fn(), requestKidMode: vi.fn(), buttons: [] as Record<string, any>[],
  events: [] as Record<string, unknown>[], actionPlans: [] as ActionPlan[], startRoutinePlan: vi.fn(), togetherDid: vi.fn(),
  topic: null as null | { id: string; title: string }, openSheet: vi.fn(), openSettings: vi.fn(),
  compact: false, surfaces: [] as { kind: "modal" | "sheet"; props: Record<string, any> }[],
  composition: "phone" as "phone" | "desk", scrolled: [] as string[],
}));
// The server snapshot is the phone; a test may ask for the desk composition.
vi.mock("../../design/useComposition", () => ({ useComposition: () => state.composition }));
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  // Play's preview state ({ childId, value }) starts on the world or idea a test names.
  const preview = () => (state.previewWorld ? { kind: "world", world: state.previewWorld } : state.previewIdea ? { kind: "offscreen", id: state.previewIdea } : null);
  return { ...real, useState: (initial: any) => real.useState(preview() && initial && typeof initial === "object" && "value" in initial ? { ...initial, value: preview() } : initial) };
});
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ ...state, activeFamilyTopic: state.topic }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ firebaseEnabled: false, loading: false, user: null }) }));
vi.mock("./familyTopicEvents", () => ({ openFamilyTopicSheet: (...args: unknown[]) => state.openSheet(...args) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: state.loaded, error: state.failed }) }));
vi.mock("../../practice/usePracticeData", () => ({ usePracticeData: () => {
  const collection = { items: [], loaded: state.loaded, error: state.failed };
  return { speech: collection, mimic: collection, adventures: collection, events: { ...collection, items: state.events }, missions: collection };
} }));
vi.mock("../../lib/kidExitRecap", () => ({ SINCE_LAST_PLAY_FALLBACK_MS: 7 * 86400000 }));
vi.mock("../../lib/kidModeGate", () => ({ lastKidSessionStartedAt: () => null }));
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: state.requestKidMode, step: null }) }));
vi.mock("../kidmode/parentGate", () => ({ readParentPin: () => state.pin }));
vi.mock("../layout/settingsBus", async (original) => ({ ...(await original<typeof import("../layout/settingsBus")>()), requestOpenSettings: (...args: unknown[]) => state.openSettings(...args) }));
vi.mock("../../lib/kpiEvents", () => ({ trackCompanionPlaceOpen: vi.fn(), trackPracticeStudioOpen: vi.fn(), trackKidsStudioOpen: vi.fn(), trackPracticeTogetherDid: (...args: unknown[]) => state.togetherDid(...args) }));
// H13: Together's Start playing is the second door to the ONE Kids Studio sheet.
const kidsStudio = vi.hoisted(() => ({ requests: [] as unknown[] }));
vi.mock("../../lib/kidsStudioBus", () => ({ requestKidsStudio: (r: unknown) => { kidsStudio.requests.push(r); } }));
// v3 F-TOG-3: the preview picks `useCompactSurface() ? Sheet : Modal`; both record what they were handed.
vi.mock("../ui/Modal", () => ({ Modal: (props: Record<string, any>) => { state.surfaces.push({ kind: "modal", props }); return null; } }));
vi.mock("../ui/Sheet", () => ({ useCompactSurface: () => state.compact, Sheet: (props: Record<string, any>) => { state.surfaces.push({ kind: "sheet", props }); return null; } }));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => { if (type === "button") state.buttons.push(props as Record<string, any>); });
vi.mock("react/jsx-runtime", async (original) => {
  const real = await original<typeof import("react/jsx-runtime")>();
  return { ...real,
    jsx: (...args: Parameters<typeof real.jsx>) => { capture(args[0], args[1]); return real.jsx(...args); },
    jsxs: (...args: Parameters<typeof real.jsxs>) => { capture(args[0], args[1]); return real.jsxs(...args); },
  };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const real = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...real, jsxDEV: (...args: Parameters<typeof real.jsxDEV>) => { capture(args[0], args[1]); return real.jsxDEV(...args); } };
});
import TogetherView, { togetherFilterRoute } from "./TogetherView";
import { PlayGames, PlayHandOver, PlayPreview, PlayTogetherIdeas, usePlayStudio } from "../together/PlayStudio";
import { TOGETHER_COPY } from "../together/togetherCopy";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import { companionEn, companionHe } from "../../lib/i18nCompanion";
import { translate } from "../../lib/i18n";
import { routeHash } from "../../lib/routes";
import { routineById } from "../../lib/routines";
import { routineDayKey, routineToPlan, toggleRoutineStep } from "../../lib/routineTemplates";
import { STUDIO_WORLDS, studioCountKey, studioCountsSince, studioWorldsForChild } from "../practice/studioWorlds";
import type { Composition } from "../../design/useComposition";

/* v10.1 re-pin. #/practice (TogetherView) is now only Together › Routines:
   the guide, the chain strip, (1) the day map and (2) the doors with the
   "Done together this week" line. The v3 hero ("choose-together"), v4's
   in-page filter (Routines · Play · Stories, now the shell's pills), the
   story sheets and the togetherNavigation memory (selected filter and return
   door) were removed on purpose, so their assertions are gone.
   The games, the previews, the away-from-the-screen ideas and the gate card
   moved to Together › Play (#/daily-play): their behaviour is pinned below
   against PlayStudio.tsx, composed the way DailyPlayTab composes it. */

beforeEach(() => {
  vi.clearAllMocks(); state.childProfile = { id: "child-a", name: "Noa", age: 4, interests: [], activeGoals: [] };
  state.previewWorld = null; state.previewIdea = null; state.lang = "en"; state.loaded = true; state.failed = false; state.pin = null; state.buttons = []; state.topic = null; state.compact = false; state.surfaces = [];
  state.events = []; state.actionPlans = []; state.composition = "phone"; state.scrolled = [];
  const data = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
});
afterEach(() => { vi.unstubAllGlobals(); });
const render = () => renderToStaticMarkup(<TogetherView />);
const esc = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const button = (testId: string) => state.buttons.find((b) => b["data-testid"] === testId);
const label = (b: Record<string, any> | undefined) => React.Children.toArray(b?.children).filter((c) => typeof c === "string");
const tiles = (html: string) => (html.match(/data-routine-tile="/g) ?? []).length;

/** Together › Play's Kids Studio side, composed as DailyPlayTab composes it. */
function Play({ composition = "phone" }: { composition?: Composition }) {
  const studio = usePlayStudio();
  return <>
    {studio.kidAvailable && <PlayGames studio={studio} composition={composition} />}
    <PlayHandOver studio={studio} composition={composition} />
    <PlayTogetherIdeas studio={studio} onMoreIdeas={() => undefined} />
    <PlayPreview studio={studio} />
  </>;
}
const play = (composition?: Composition) => renderToStaticMarkup(<Play composition={composition} />);
/** The hand-over card (the gate), up to its own closing tag. */
function gate(html: string) {
  const start = html.indexOf('data-testid="together-gate"');
  expect(start, "the gate card renders").toBeGreaterThan(-1);
  return html.slice(start, html.indexOf(html.lastIndexOf("<section", start) > html.lastIndexOf("<div", start) ? "</section>" : "</div>", start));
}

/* H19 fix (Arbor 2.0 R2, AB-Together-D): Routines is the Together frame and,
   under it, ONE disclosure — "Start a ready-made routine", the catalog by time
   of day. The v10.1 guide, hero (#times: kicker, figure, index, chain), "How to
   read this page", the Done-together line and the doors are gone on purpose
   (the frame carries the week; Play and Stories are the shell's pills). */
describe("Together › Routines, the page (H19: the frame, then the catalog)", () => {
  const calmPlan = (lang: "en" | "he") => routineToPlan(routineById("calm"), lang, "Noa", Date.now() - 86_400_000);
  const catalogTag = (html: string) => html.match(/<details[^>]*data-module="together-routines"[^>]*>/)?.[0] ?? "";

  it.each(["en", "he"] as const)("nothing started: the frame says its cards are ready-made, the catalog is folded below (TOGETHER-09); two modules, the move only on the catalog (%s)", (lang) => {
    state.lang = lang; const html = render();
    const frame = TOGETHER_FRAME_COPY[lang];
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    expect(html).toContain('data-testid="together-routines-screen"');
    // One h1 for the page (the display title on the scene), then the frame, then the catalog.
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain(`<h1 class="display-title">${esc(frame.dispLead)} <i>${esc(frame.dispTail.routines)}</i></h1>`);
    expect(html.indexOf('data-testid="together-frame"')).toBeLessThan(html.indexOf('data-testid="together-catalog"'));
    // The lede never claims "you started" over template cards; each card says it is not started.
    expect(html).toContain(esc(frame.ledeRoutinesNone));
    expect(html).not.toContain(esc(frame.lede.routines));
    const cards = html.slice(html.indexOf('data-testid="together-cards"'), html.indexOf('class="tgf-ai"'));
    expect(cards.match(/class="tgf-count"/g)).toHaveLength(3);
    // painted home, 28 Dec 2026: the lead says the whole line; the two rows say "Not started".
    expect(cards.match(new RegExp(esc(frame.card.notStartedYet), "g"))).toHaveLength(1);
    expect(cards.match(new RegExp(`>${esc(frame.card.notStarted)}<`, "g"))).toHaveLength(2);
    expect(cards).not.toContain(`>${esc(frame.card.readyMade)}<`);
    // TOGETHER-09 re-pin: the catalog is folded (the page reads band, cards, banner, rail),
    // titled, holding the day map once (painted home, 28 Dec 2026: its own summary is the one door).
    expect(catalogTag(html)).not.toMatch(/ open/);
    expect(html).toContain('data-testid="together-more-routines"');
    expect(html).toContain(esc(frame.catalog));
    expect(html.match(/data-module=/g)).toHaveLength(2);
    expect(html).toContain('data-module="together-tonight"');
    expect(html.match(/data-testid="together-routines"/g)).toHaveLength(1);
    expect(tiles(html)).toBeGreaterThan(0);
    expect(html.match(/data-primary-move="start-routine"/g)).toHaveLength(tiles(html));
    expect(html.match(/data-primary-move=/g)).toHaveLength(tiles(html));
    // REMOVED on purpose: the guide, the hero band, How to read, the done line and the doors (no duplicate list).
    const copy = TOGETHER_COPY[lang];
    for (const gone of ['class="guide', 'id="times"', "together-index-", "together-chain", "together-done-week", "together-doors", "together-door-", 'class="rsec"', "together-stage", "together-invitation", "together-gate", "together-start-playing"]) expect(html, gone).not.toContain(gone);
    for (const gone of [copy.howToRead, copy.routinesKicker, copy.byTimeOfDay, copy.doorsTitle]) expect(html, gone).not.toContain(`>${esc(gone)}<`);
  });

  it.each(["en", "he"] as const)("once a routine is a plan: its card counts the ticked days, the lede is the started one, the catalog is folded (%s)", (lang) => {
    state.lang = lang; state.actionPlans = [toggleRoutineStep(calmPlan(lang), routineDayKey(new Date()), 0)];
    const html = render();
    const frame = TOGETHER_FRAME_COPY[lang];
    expect(html).toContain(esc(frame.lede.routines));
    expect(html).not.toContain(esc(frame.ledeRoutinesNone));
    expect(html).toContain(esc(frame.card.daysThisWeek(1)));
    expect(html).not.toContain(esc(frame.card.notStartedYet));
    expect(catalogTag(html)).not.toMatch(/ open/);
    // Folded, the catalog still holds the day map (one move per tile) and one module.
    expect(html.match(/data-module=/g)).toHaveLength(2);
    expect(html.match(/data-primary-move="start-routine"/g)).toHaveLength(tiles(html));
  });

  it("an address that asks for a routine opens the catalog even after one is started", () => {
    state.actionPlans = [calmPlan("en")];
    const location = { hash: "#/practice?routine=calm", replace: vi.fn() };
    vi.stubGlobal("window", { location, addEventListener: vi.fn(), removeEventListener: vi.fn(), history: { state: null, replaceState: vi.fn() } });
    expect(catalogTag(render())).toMatch(/ open=""/);
  });

  it("a ready-made card's See the steps scrolls to its band in the catalog and writes nothing", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 12, 19, 0));
    try {
      render();
      const card = state.buttons.find((b) => b["data-testid"] === "together-card-routine")!;
      // painted home, 28 Dec 2026: a row is one button; its words are in its accessible name.
      expect([card["aria-label"], label(card)].join(" ")).toContain(TOGETHER_FRAME_COPY.en.card.seeRoutine);
      vi.stubGlobal("document", { getElementById: (id: string) => ({ scrollIntoView: () => state.scrolled.push(id) }) });
      vi.stubGlobal("window", { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) });
      card.onClick(); vi.runAllTimers();
      expect(state.scrolled).toEqual(["band-evening"]);
      expect(state.setActiveTab).not.toHaveBeenCalled(); expect(state.startRoutinePlan).not.toHaveBeenCalled(); expect(state.saveMoment).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it("old filter addresses land on Play or Stories; Routines (or no filter) stays", () => {
    expect(togetherFilterRoute("games")).toBe("daily-play");
    expect(togetherFilterRoute("offscreen")).toBe("daily-play");
    expect(togetherFilterRoute("stories")).toBe("stories");
    expect(togetherFilterRoute("routines")).toBeNull();
    expect(togetherFilterRoute(null)).toBeNull();
    const location = { hash: "", replace: vi.fn() };
    vi.stubGlobal("window", { location, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    for (const f of ["games", "offscreen", "stories"]) {
      location.hash = `#/practice?f=${f}`;
      expect(render(), f).toBe("");
    }
    for (const hash of ["#/practice?f=routines", "#/practice"]) {
      location.hash = hash;
      expect(render(), hash).toContain('data-testid="together-routines-screen"');
    }
    // The hop replaces the history entry, so Back skips it (the effect runs in the browser only).
    const source = readFileSync(new URL("./TogetherView.tsx", import.meta.url), "utf8");
    expect(source).toContain("if (moved && typeof window !== \"undefined\") window.location.replace(`#${routeHash(moved)}`);");
    expect(`#${routeHash("daily-play")}`).toBe("#/daily-play");
  });

  it("opening the page writes nothing and starts nothing", () => {
    render();
    expect(state.saveMoment).not.toHaveBeenCalled(); expect(state.requestKidMode).not.toHaveBeenCalled();
    expect(state.setActiveTab).not.toHaveBeenCalled(); expect(state.startRoutinePlan).not.toHaveBeenCalled();
  });

});

describe("FEAT-05 — the question line on Together opens the question sheet", () => {
  const QUESTION = { id: "topic-a", title: "What helps bedtime feel calmer?" };
  const chipMarkup = (html: string) => html.match(/<button[^>]*data-testid="together-topic-chip"[\s\S]*?<\/button>/)?.[0] ?? "";

  it.each(["en", "he"] as const)("is one button carrying the lead-in and the question, outside the module budget (%s)", (lang) => {
    state.lang = lang; state.topic = QUESTION;
    const html = render();
    const chip = state.buttons.find((b) => b["data-testid"] === "together-topic-chip");
    expect(chip).toBeDefined();
    expect(chip!.type).toBe("button");
    expect(chip!["aria-haspopup"]).toBe("dialog");
    // Text only: the bookmark glyph, the lead-in and the question — never a count, dot or state.
    expect(chipMarkup(html).replace(/<[^>]+>/g, "")).toBe(`bookmark${translate(lang, "companion.together-view.your-question-stays-with-you")}${QUESTION.title}`);
    // The "enough to enjoy" caption stays a sentence beside the button, not inside it.
    const caption = translate(lang, "companion.together-view.here-it-is-also-enough-just-to-enjoy");
    expect(chipMarkup(html)).not.toContain(caption);
    expect(html).toContain(caption);
    expect(html.match(/data-primary-move=/g)).toHaveLength(tiles(html)); expect(html.match(/data-module=/g)).toHaveLength(2); // H19: the Together frame and the catalog
    chip!.onClick();
    expect(state.openSheet).toHaveBeenCalledOnce();
    expect(state.openSheet).toHaveBeenCalledWith();
    expect(state.saveMoment).not.toHaveBeenCalled(); expect(state.setActiveTab).not.toHaveBeenCalled();
  });

  it("renders no chip and no empty pill without an active question", () => {
    const html = render();
    expect(html).not.toContain("companion-topic-context");
    expect(html).not.toContain("companion-topic-chip");
    expect(state.buttons.some((b) => b["data-testid"] === "together-topic-chip")).toBe(false);
  });

  it("draws the line with logical properties on the shared 44px chip", () => {
    expect(readFileSync(new URL("./TogetherView.tsx", import.meta.url), "utf8")).toContain('import "./companionWorkspace.css";');
    const workspace = readFileSync(new URL("./companionWorkspace.css", import.meta.url), "utf8");
    expect(/\.companion-topic-chip \{([^}]*)\}/.exec(workspace)?.[1] ?? "").toMatch(/min-block-size: 44px/);
    const experience = readFileSync(new URL("./companionExperience.css", import.meta.url), "utf8");
    const rules = experience.split("\n").filter((line) => line.includes(".companion-topic-context")).join("\n");
    expect(rules).not.toBe("");
    expect(rules).not.toMatch(/\b(?:left|right|margin-left|margin-right|padding-left|padding-right)\s*:/);
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});

/* v3 F-TOG-3 re-pin, then H19: the phone and the desk are the same page — the
   frame (which reflows by its own width) and the one catalog disclosure. */
describe("H19 — Together › Routines by composition", () => {
  it.each(["phone", "desk"] as const)("%s: the frame, then the catalog with the day map for that composition", (composition) => {
    state.composition = composition;
    const html = render();
    expect(html).toContain(`class="ds ds-${composition} ds-mychild together-v10"`);
    expect(html).toContain(composition === "phone" ? 'class="tgf m"' : 'class="tgf"');
    const catalog = html.slice(html.indexOf('data-testid="together-catalog"'));
    expect(catalog).toContain(composition === "phone" ? 'class="tg-stack dm-pm"' : '<div class="tg-stack" style="gap:14px" data-testid="together-routines"');
    for (const gone of ['class="rowa"', 'class="rlc"', 'class="mch', 'class="mci', "together-stage", 'class="chn']) expect(html, gone).not.toContain(gone);
  });

  it("the disclosure is a real summary with a 44px target, a focus ring and no motion under reduced motion", () => {
    const css = readFileSync(new URL("../together/togetherFrame.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.ds \.tg-catalog-sum\{[^}]*min-height:56px/);
    expect(css).toMatch(/\.ds \.tg-catalog-sum:focus-visible\{outline:3px solid/);
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\.ds \.tg-catalog-chev\{transition:none/);
    const together = readFileSync(new URL("../together/together.css", import.meta.url), "utf8");
    expect(together).toMatch(/\.ds \.dm-pm \.tgg\{grid-template-columns:minmax\(0,1fr\)/);
  });
});

/* ── Together › Play: the Kids Studio side (moved from #/practice) ──────── */

describe("Together › Play keeps the games, the previews, the ideas and the gate (PlayStudio)", () => {
  // TOGETHER-01 re-pin (AB-Together-D): the frame is the page. The games and the ideas open in the
  // "More games and courses" sheet; the second hand-over and its gate left (the rail's Kids Studio card
  // and the button top right are the two doors to the one Kids Studio sheet).
  it("DailyPlayTab renders them in its sheet: the games only when Kids Studio is open at this age, the ideas and the preview; no second hand-over", () => {
    const tab = readFileSync(new URL("../tabs/DailyPlayTab.tsx", import.meta.url), "utf8");
    expect(tab).toContain("const studio = usePlayStudio();");
    expect(tab).toMatch(/\{studio\.kidAvailable && <div id="games"><PlayGames studio=\{studio\}/);
    expect(tab).not.toContain("<PlayHandOver");
    expect(tab).toContain("<PlayTogetherIdeas studio={studio}");
    expect(tab).toContain("<PlayPreview studio={studio} />");
    const more = tab.slice(tab.indexOf("const moreSheet"), tab.indexOf("return (", tab.indexOf("const moreSheet")));
    expect(more).toContain("<PlayGames studio={studio}");
    expect(more).toContain("<PlayTogetherIdeas studio={studio}");
  });

  // v3 F-TOG-3 re-pin kept: the PIN ask reads "Set a PIN"; it still opens Settings at the PIN.
  it.each(["en", "he"] as const)("one gate card: the PIN line, Set a PIN and Start playing (%s)", (lang) => {
    state.lang = lang; const card = gate(play());
    expect(card).toContain(">lock</span>"); expect(card).toContain(">play_arrow</span>");
    expect(card).toContain(esc(TOGETHER_COPY[lang].handOver));
    expect(card).toContain(esc(translate(lang, "companion.together-view.play-opens-in-the-child-area-set-a-pin-to")));
    expect(card).toMatch(new RegExp(`<button type="button" class="pl-btn ghost" data-testid="together-gate-pin">.*${esc(translate(lang, "companion.together-view.set-a-pin"))}</button>`));
    expect(card).toContain(`data-testid="together-start-playing"`); expect(card).toContain(esc(translate(lang, "companion.together-view.start-playing")));
    // The Kid Mode promises, the practice note and the PIN nudge now live in Settings › PIN.
    for (const key of ["elev.practice.door.gated", "elev.practice.door.private", "elev.practice.door.stars", "practice.studio.note", "elev.gate.set.title"]) expect(card).not.toContain(esc(translate(lang, key)));
    state.pin = "0000"; const locked = gate(play());
    expect(locked).toContain(esc(translate(lang, "companion.together-view.you-choose-when-to-enter-play-your-pin-pro")));
    expect(locked).not.toContain('data-testid="together-gate-pin"'); expect(locked).toContain('data-testid="together-start-playing"');
  });

  it("the PIN ask is a 44 px button that opens Settings at the PIN; Start playing opens the Kids Studio sheet (H13); nothing is written", () => {
    play();
    expect(state.saveMoment).not.toHaveBeenCalled(); expect(state.requestKidMode).not.toHaveBeenCalled(); expect(state.setActiveTab).not.toHaveBeenCalled();
    const pin = button("together-gate-pin")!;
    expect(pin.type).toBe("button");
    expect(String(pin.className).split(" ")).toContain("pl-btn");
    const css = readFileSync(new URL("../together/together.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.ds \.pl-btn\{[^}]*min-height:44px/);
    pin.onClick(); expect(state.openSettings).toHaveBeenCalledWith({ focus: "pin" });
    // H13 (re-pinned): Start playing opens the Kids Studio sheet (which holds the hand-over), never Kid Mode directly.
    kidsStudio.requests.length = 0;
    button("together-start-playing")!.onClick(); expect(kidsStudio.requests).toEqual([{ source: "together" }]); expect(state.requestKidMode).not.toHaveBeenCalled();
    expect(state.saveMoment).not.toHaveBeenCalled();
  });

  it.each(["en", "he"] as const)("the PIN ask reads in both languages, Hebrew without Latin (%s)", (lang) => {
    const en = (companionEn as Record<string, string>)["companion.together-view.set-a-pin"], he = (companionHe as Record<string, string>)["companion.together-view.set-a-pin"];
    expect(en).toBe("Set a PIN"); expect(he).toBeTruthy(); expect(he).not.toMatch(/[A-Za-z]/); expect(he).toMatch(/[֐-׿]/);
    state.lang = lang; play();
    expect(label(button("together-gate-pin"))).toEqual([translate(lang, "companion.together-view.set-a-pin")]);
  });

  it.each(["en", "he"] as const)("below lg a game preview is a bottom sheet with the same title; the wide answer stays the Modal (%s)", (lang) => {
    const world = STUDIO_WORLDS.find((w) => w.id === "word-world")!;
    state.lang = lang; state.childProfile.age = 6; state.previewWorld = world;
    state.compact = true; play();
    expect(state.surfaces.map((s) => s.kind)).toEqual(["sheet"]);
    expect(state.surfaces[0].props.open).toBe(true);
    expect(state.surfaces[0].props.title).toBe(translate(lang, world.kidNameKey));
    state.surfaces = []; state.compact = false; play();
    expect(state.surfaces.map((s) => s.kind)).toEqual(["modal"]);
    expect(state.surfaces[0].props.open).toBe(true);
    expect(state.surfaces[0].props.title).toBe(translate(lang, world.kidNameKey));
  });

  it("a closed preview is a closed sheet", () => {
    state.compact = true; play();
    expect(state.surfaces.map((s) => [s.kind, s.props.open])).toEqual([["sheet", false]]);
  });

  // (The way back to the chosen card after a parent tool was togetherNavigation's
  // return door, removed with it; opening the tool is what stays.)
  it.each([["en", "word-world", "language"], ["he", "speech", "speech"]] as const)("a %s %s preview opens its parent tool directly", (lang, id, tab) => {
    state.lang = lang; state.childProfile.age = 6; state.previewWorld = STUDIO_WORLDS.find((world) => world.id === id)!;
    const html = play();
    expect(html).toContain(`data-world="${id}"`);
    const open = state.buttons.find((b) => b.className === "companion-primary" && label(b).includes(translate(lang, "companion.together-view.open")));
    expect(open).toBeDefined(); open!.onClick();
    expect(state.setActiveTab).toHaveBeenCalledWith(tab); expect(state.requestKidMode).not.toHaveBeenCalled();
  });

  it("per-world counts show on each game's own card, in its own unit, once the reads are in (B-PLAY-02)", () => {
    state.childProfile.age = 6;
    const now = Date.now();
    state.events = [{ kind: "lang-strategy", timestamp: new Date(now - 3_600_000).toISOString() }, { kind: "lang-strategy", timestamp: new Date(now - 7_200_000).toISOString() }];
    const { worlds } = studioWorldsForChild("en", state.childProfile as never);
    const { byWorld } = studioCountsSince({ speech: { items: [] }, mimic: { items: [] }, adventures: { items: [] }, events: { items: state.events as never[] } }, now - 7 * 86400000);
    const counted = worlds.filter((w) => (byWorld[w.id] ?? 0) > 0);
    expect(counted.map((w) => w.id)).toEqual(["word-world"]);
    const html = play();
    expect(html.match(/data-testid="together-world-count"/g)).toHaveLength(1);
    const card = html.slice(html.indexOf('data-world="word-world"'), html.indexOf("</button>", html.indexOf('data-world="word-world"')));
    expect(card).toContain(`data-testid="together-world-count">${esc(translate("en", studioCountKey(counted[0].unit, 2), { n: 2 }))}</span>`);
    // Still reading: no count is shown, never a zero.
    state.loaded = false;
    expect(play()).not.toContain('data-testid="together-world-count"');
  });

  it("keeping an away idea saves ONE moment through the seam, which stays quiet: the preview owns the failure", async () => {
    state.previewIdea = "build"; play();
    const keep = state.buttons.find((b) => b.className === "companion-text-button")!;
    expect(label(keep)).toEqual([translate("en", "companion.together-view.we-already-tried-it-keep-the-moment")]);
    keep.onClick(); keep.onClick();
    await Promise.resolve(); await Promise.resolve();
    expect(state.saveMoment).toHaveBeenCalledTimes(1);
    expect(state.saveMoment).toHaveBeenCalledWith(
      translate("en", "companion.together-view.we-tried-together", { value0: translate("en", "companion.offscreen.build.title") }),
      { callerShowsFailure: true, requireAcknowledgement: true, retryKey: "together-offscreen:build", isCurrent: expect.any(Function) },
    );
    expect(state.togetherDid).toHaveBeenCalledWith("build");
    // A save that did not land counts nothing.
    state.saveMoment.mockResolvedValueOnce(false); state.togetherDid.mockClear(); state.buttons = [];
    play();
    state.buttons.find((b) => b.className === "companion-text-button")!.onClick();
    await Promise.resolve(); await Promise.resolve();
    expect(state.saveMoment).toHaveBeenCalledTimes(2);
    expect(state.togetherDid).not.toHaveBeenCalled();
  });

  it("under three Play holds only the together cards and the from-three line, with no game, button or lock", () => {
    state.childProfile.age = 2; const html = play();
    expect(html).not.toContain('data-testid="together-start-playing"'); expect(html).not.toContain('data-module="play-games"');
    const card = gate(html);
    expect(card).not.toContain("<button"); expect(card).not.toContain(">lock</span>");
    expect(card).toContain(esc(translate("en", "elev.ages.practice.fromThree", { name: "Noa" })));
    expect(html).toContain(esc(translate("en", "elev.ages.together.copy-faces.title")));
    expect(html).not.toContain(esc(translate("en", "companion.offscreen.build.title")));
  });
});
