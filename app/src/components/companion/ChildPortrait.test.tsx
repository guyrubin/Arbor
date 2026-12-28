import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DomainId } from "../../lib/domains/registry";
import type { Observation } from "../../lib/observations";
import type { WatchFocus } from "../../lib/screeningWatch";
import type { BehaviorLog, MemoryReviewItem, Milestone } from "../../types";

/* H15 / H16 / H25 (Arbor 2.0) RE-PIN — My child › Portrait (#/development):
   eight tiles and the open area or one leaf traced to the parent's
   words, and My child › Milestones (#/milestones): the milestone map. The old
   one-scroll page (guide, index tiles, area rows, portrait cards) is replaced
   by the boards (B-Portrait-D, AB-MyChild-Phone). Was v3 F-CHILD-1: My child,
   the Milestones pill: the header, the three portrait cards and "Milestones
   across areas", one scroll. Invented
   names, words and catalogue rows only; no child data. A tiny stateful SSR
   harness carries state from one render into the next (as the area-row test),
   so a tap, a write and a stopped watch are followed through the page.
   v3 F-CHILD-4 (MOB-02): `state.phone` drives the phone stack (the page's
   useChildPhoneLayout seam) and `state.compact` the sheet (below lg). */

type Answer = "yes" | "not_yet" | "not_sure";
const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  compact: false,
  phone: false,
  sheetClose: null as null | (() => void),
  query: "",
  profile: {} as Record<string, unknown>,
  milestones: [] as Milestone[],
  observations: [] as Observation[],
  sources: { behaviorLogs: [] } as Record<string, unknown[]>,
  screenings: [] as { id: string; answeredAt: string; recheckDueAt?: string }[],
  pending: [] as MemoryReviewItem[],
  watch: null as WatchFocus | null,
  celebrated: false,
  setActiveTab: vi.fn(), seedCoach: vi.fn(), openCaptureSheet: vi.fn(),
  deleteLog: vi.fn((_id: string): Promise<void> => Promise.resolve()), restoreLog: vi.fn((_log: unknown): Promise<void> => Promise.resolve()),
  fileMomentOnShelf: vi.fn((_id: string, _shelf: string, _m?: string, _log?: unknown): Promise<void> => Promise.resolve()),
  restoreMilestone: vi.fn((_m: unknown): Promise<void> => Promise.resolve()), clearAnswer: vi.fn((_m: unknown): Promise<void> => Promise.resolve()),
  logs: [] as BehaviorLog[],
  addCustomMilestone: vi.fn((_title: string, _domain: string): Promise<void> => Promise.resolve()),
  keepUpsert: vi.fn((_doc: unknown): Promise<void> => Promise.resolve()),
  keepRemove: vi.fn((_id: string): Promise<void> => Promise.resolve()),
  sheet: null as null | { milestoneId: string; onSave: (draft: { milestoneId: string; note: string; noticedOn: string }) => Promise<unknown>; onRemove: () => Promise<unknown> },
  noticeTarget: null as null | { target: { childId: string; milestoneId: string }; editEvidence?: boolean },
  setMilestoneObservation: vi.fn((_id: string, _status: Answer, _meta?: unknown, _options?: unknown): Promise<void> | undefined => Promise.resolve()),
  goToRoute: vi.fn(), celebrate: vi.fn(), markCelebrated: vi.fn(), clearWatchFocus: vi.fn(), writeWatchFocus: vi.fn(),
  keepState: false, cursor: 0, hooks: [] as unknown[],
  buttons: [] as { onClick?: () => void; "data-testid"?: string; "data-domain"?: string }[],
  segments: [] as { ariaLabel: string; onAnswer: (status: Answer) => void }[],
  inputs: [] as { onChange?: (e: { target: { value: string } }) => void; "data-testid"?: string }[],
  forms: [] as { onSubmit?: (e: { preventDefault: () => void }) => void; "data-testid"?: string }[],
}));
vi.mock("react", async original => {
  const actual = await original<typeof import("react")>();
  return { ...actual, useState: (initial: unknown) => {
    if (!state.keepState) return actual.useState(initial);
    const index = state.cursor++;
    if (!(index in state.hooks)) state.hooks[index] = typeof initial === "function" ? initial() : initial;
    return [state.hooks[index], (next: unknown) => { state.hooks[index] = typeof next === "function" ? next(state.hooks[index]) : next; }];
  } };
});
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: state.profile, milestones: state.milestones, behaviorLogs: state.logs, playLogs: [],
  setActiveTab: state.setActiveTab, seedCoach: state.seedCoach, openCaptureSheet: state.openCaptureSheet,
  deleteLog: state.deleteLog, restoreLog: state.restoreLog, fileMomentOnShelf: state.fileMomentOnShelf, restoreMilestone: state.restoreMilestone,
  setMilestoneObservation: state.setMilestoneObservation, addCustomMilestone: state.addCustomMilestone,
  pendingMemoryItems: state.pending,
}) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../hooks/useObservationRecord", () => ({ useObservationRecord: () => ({ observations: state.observations, sources: state.sources, reload: vi.fn() }) }));
vi.mock("../../hooks/useChildCollection", async original => ({
  ...(await original<typeof import("../../hooks/useChildCollection")>()),
  useChildCollection: (_childId: string, name: string) => (name === "keepsakes"
    ? { items: [], upsert: state.keepUpsert, remove: state.keepRemove }
    : { items: name === "screenings" ? state.screenings : [], upsert: vi.fn(), remove: vi.fn() }),
}));
// The shared hook's acknowledged write / Undo lifecycle has its own suite.
vi.mock("../../hooks/useNoticeActions", () => ({ useNoticeActions: () => ({
  scopeKey: `account-a:${state.profile.id}`, confirmed: true, isCurrent: () => true, clearAnswer: state.clearAnswer,
  keepsakes: { items: [], upsert: state.keepUpsert, remove: state.keepRemove },
  forMilestone: (milestone: Milestone) => ({ onAnswer: (status: Answer) => state.setMilestoneObservation(milestone.id, status, {}, { requireAcknowledgement: true }) }),
}) }));
vi.mock("../../hooks/useHashQuery", async original => ({
  ...(await original<typeof import("../../hooks/useHashQuery")>()),
  useHashQuery: () => new URLSearchParams(state.query),
  goToRoute: state.goToRoute,
}));
vi.mock("../../lib/screeningWatch", async original => ({
  ...(await original<typeof import("../../lib/screeningWatch")>()),
  readWatchFocus: () => state.watch,
  resolveWatchFocus: (_childId: string, milestones: Milestone[]) => (state.watch ? milestones.find(m => m.id === state.watch!.milestoneId && !m.checked) ?? null : null),
  clearWatchFocus: (...a: unknown[]) => { state.clearWatchFocus(...a); state.watch = null; },
  writeWatchFocus: (childId: string, focus: WatchFocus) => { state.writeWatchFocus(childId, focus); state.watch = focus; },
}));
vi.mock("../../lib/celebrate", async original => ({ ...(await original<typeof import("../../lib/celebrate")>()), celebrate: state.celebrate }));
vi.mock("../ui/CelebrationMoment", async original => ({
  ...(await original<typeof import("../ui/CelebrationMoment")>()),
  hasCelebrated: () => state.celebrated,
  markCelebrated: state.markCelebrated,
}));
type SurfaceProps = { open: boolean; title?: string; children?: React.ReactNode; onClose?: () => void };
// The stand-in carries no role: only ui/Modal and ui/Sheet own a dialog (ui/overlays.test.ts).
// It keeps the page's onClose: the real Sheet calls it on Escape, the backdrop and its close.
vi.mock("../ui/Sheet", async original => ({
  ...(await original<typeof import("../ui/Sheet")>()),
  Sheet: ({ open, title, children, onClose }: SurfaceProps) => {
    state.sheetClose = onClose ?? null;
    return open ? <div data-surface="sheet" data-title={title}>{children}</div> : null;
  },
  useCompactSurface: () => state.compact,
}));
// v10.1: the composition seam (desk ≥ 1024 px, else phone).
vi.mock("../../design/useComposition", () => ({ useComposition: () => (state.phone ? "phone" : "desk") }));
// v3 F-CHILD-4: the phone stack's width seam (a matchMedia read in the app).
vi.mock("./ChildDoors", async original => ({
  ...(await original<typeof import("./ChildDoors")>()),
  useChildPhoneLayout: () => state.phone,
}));
// The goal picker, the describe conversation and the keepsake sheet have their own tests.
vi.mock("../practice/GoalBuilderModal", () => ({ default: ({ childId }: { childId: string }) => <div data-testid="goal-builder" data-child={childId} /> }));
vi.mock("../describe/TellArborMore", () => ({ default: () => <div data-testid="tell-arbor" /> }));
vi.mock("../milestones/FirstKeepsakeSheet", () => ({ default: (props: NonNullable<typeof state.sheet>) => {
  state.sheet = props;
  return <div data-testid="keepsake-sheet" data-milestone={props.milestoneId} />;
} }));
// This page owns the shared source route. Detail/evidence writes are exercised
// without this boundary in NoticeObjectDetail.test.tsx.
vi.mock("./NoticeObjectDetail", () => ({ default: (props: NonNullable<typeof state.noticeTarget>) => {
  state.noticeTarget = props;
  return <div data-testid="notice-detail" data-child={props.target.childId} data-milestone={props.target.milestoneId} />;
} }));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (!props || typeof props !== "object") return;
  if ("onAnswer" in props && "ariaLabel" in props) state.segments.push(props as typeof state.segments[number]);
  if (type === "button") state.buttons.push(props as typeof state.buttons[number]);
  if (type === "input") state.inputs.push(props as typeof state.inputs[number]);
  if (type === "form") state.forms.push(props as typeof state.forms[number]);
});
vi.mock("react/jsx-runtime", async original => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async original => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});
import ChildPortrait from "./ChildPortrait";
import { DOMAIN_IDS, domainName } from "../../lib/domains/registry";
import { fmtDay, fmtDayMonth, fmtDayV10 } from "../../lib/formatDate";
import { translate } from "../../lib/i18n";
import { ALL_MILESTONES, bandForAgeMonths } from "../../lib/milestoneData";
import { noticedByDomain } from "../../lib/milestones/domainMap";
import { groupMilestonesByShelf } from "../../lib/milestones/shelfMap";
import { milestonesV10Copy } from "./milestonesV10Copy";
import { portraitDiscussionPrompt } from "./portraitModel";

const catalogue = (): Milestone[] => ALL_MILESTONES.map(m => ({ ...m }));
const WORDS = groupMilestonesByShelf(catalogue()).words;
const bandOf = (m: Milestone) => (typeof m.ageMonths === "number" ? bandForAgeMonths(m.ageMonths).months : -1);
const wordBands = [...new Set(WORDS.map(bandOf).filter(b => b >= 0))].sort((a, b) => a - b);
/** A Words band with at least two skills, an earlier band below it and a later band above it. */
const CURRENT = wordBands.find((b, i) => i > 0 && i < wordBands.length - 1 && WORDS.filter(m => bandOf(m) === b).length >= 2)!;
const NOW = WORDS.filter(m => bandOf(m) === CURRENT);
/** The first of the month `months` back, as a local calendar day (no UTC shift). */
const birthDateMonthsAgo = (months: number) => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};
const profile = (over: Record<string, unknown> = {}) => ({ id: "child-a", name: "Noa Example", birthDate: birthDateMonthsAgo(CURRENT + 1), strengths: ["Curiosity"], interests: [], ...over });

const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
// Visible words: icon ligatures (<span class="msr">diversity_3</span>) are glyphs, not text.
const words = (html: string) => html.replace(/<span class="msr[^"]*"[^>]*>[^<]*<\/span>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const render = (props: React.ComponentProps<typeof ChildPortrait> = {}) => {
  state.cursor = 0; state.buttons = []; state.segments = []; state.inputs = []; state.forms = [];
  return renderToStaticMarkup(<ChildPortrait {...props} />);
};
const button = (id: string) => state.buttons.find(b => b["data-testid"] === id);
const tile = (domain: DomainId) => state.buttons.find(b => b["data-testid"] === "dev-map-tile" && b["data-domain"] === domain);
/** v10.1: the territory a parent opened is pressed; its area fills section 3. */
const pressed = (html: string) => [...html.matchAll(/data-testid="dev-map-tile" data-domain="([a-z]+)" data-tone="[a-z]+" aria-pressed="true"/g)].map(m => m[1]);
const openArea = (html: string) => [...html.matchAll(/data-testid="ms-open-area" data-domain="([a-z]+)"/g)].map(m => m[1]);
const t = (lang: "en" | "he") => (key: string) => translate(lang, key);
/** The state host counts hooks by order. When one panel gives way to another React mounts the new one fresh, so keep only the page's own receipt. */
const remount = () => { const kept: unknown[] = []; state.hooks.forEach((h, i) => { if (h && typeof h === "object" && "seq" in h) kept[i] = h; }); state.hooks = kept; };

beforeEach(() => {
  vi.clearAllMocks();
  state.lang = "en"; state.compact = false; state.phone = false; state.sheetClose = null; state.query = ""; state.profile = profile(); state.milestones = catalogue();
  state.observations = []; state.sources = { behaviorLogs: [] }; state.screenings = []; state.pending = []; state.watch = null; state.celebrated = false; state.sheet = null;
  state.setMilestoneObservation.mockImplementation(() => Promise.resolve()); state.logs = [];
  state.keepState = false; state.cursor = 0; state.hooks = []; state.buttons = []; state.segments = []; state.inputs = []; state.forms = [];
});

import { toObservations } from "../../lib/observations";
import { portraitRingsCopy } from "./portrait/portraitRingsCopy";
import { routeHash } from "../../lib/routes";

/** Invented moments on the Words shelf (Talking), placed, in the last weeks. */
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const moment = (id: string, words: string, n: number, over: Partial<BehaviorLog> = {}): BehaviorLog => ({
  id, timestamp: daysAgo(n), behaviorType: "Moment", durationMinutes: 0, trigger: words, shelf: "words", context: "Transit", ...over,
});
const withRecord = (logs: BehaviorLog[], milestones: Milestone[] = state.milestones) => {
  state.logs = logs;
  state.sources = { behaviorLogs: logs };
  state.milestones = milestones;
  state.observations = toObservations({ behaviorLogs: logs, milestones }, state.profile as { id: string });
};
const copyOf = (lang: "en" | "he") => portraitRingsCopy(lang);

describe("H15 — the Portrait: eight tiles and the open area", () => {
  it.each(["en", "he"] as const)("eight equal areas in registry order, one h1, two modules on a desk, one primary move (%s)", lang => {
    state.lang = lang;
    withRecord([moment("l1", "Sang the whole bath song.", 3), moment("l2", "Asked where the bus goes.", 10)]);
    const html = render();
    expect(html).toContain('data-testid="child-portrait"');
    expect(html).toContain('data-lens="rings"');
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    // Painted home, 28 Dec 2026: the figure is eight flat tiles of paint (was: eight wedges of a ring).
    expect(html).toContain('data-testid="area-tiles"');
    expect([...html.matchAll(/data-testid="dev-map-tile" data-domain="([a-z]+)"/g)].map(m => m[1])).toEqual([...DOMAIN_IDS]);
    // Every tile is the same element in its own area's paint: none is sized or toned by its record.
    const painted = [...html.matchAll(/data-testid="dev-map-tile" data-domain="([a-z]+)"[^>]*style="([^"]*)"/g)];
    expect(painted).toHaveLength(8);
    for (const [, d, style] of painted) expect(style, d).toBe(`background:var(--arbor-tile-${d});color:var(--arbor-tile-${d}-on)`);
    expect([...html.matchAll(/data-module="([^"]+)"/g)].map(m => m[1])).toEqual(["child-portrait-rings", "child-portrait-area"]);
    expect(html.match(/data-primary-move=/g)).toHaveLength(1);
    const text = words(html);
    expect(text).not.toMatch(/%/);
    expect(text).not.toMatch(/\d+\s*\/\s*\d+/);
  });

  it("a recorded area carries its count of things recorded; an empty one says nothing yet in words", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 3), moment("l2", "Asked where the bus goes.", 10)]);
    const html = render();
    const c = copyOf("en");
    const label = (d: DomainId) => html.slice(html.indexOf(`data-testid="dev-map-tile" data-domain="${d}"`), html.indexOf("</button>", html.indexOf(`data-testid="dev-map-tile" data-domain="${d}"`)));
    expect(label("talking")).toContain('data-tone="recorded"');
    expect(words(label("talking")).replace(/\s+/g, " ")).toContain("Talking 2");
    for (const d of DOMAIN_IDS.filter(x => x !== "talking")) {
      expect(label(d), d).toContain('data-tone="quiet"');
      expect(words(label(d)), d).toContain(c.nothingYet);
    }
    // Two things kept, each a button to its own words.
    expect(html.match(/data-testid="area-item"/g)).toHaveLength(2);
    // Painted home, 28 Dec 2026: one line above the tiles says how many and since when (was: the ring's hub).
    expect(words(html).replace(/\s+/g, " ")).toMatch(/2 things you noticed since \d+ [A-Z][a-z]{2}/);
  });

  it("the first area with something recorded opens; ?area= opens another; a label opens its area", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 3)]);
    expect(openArea(render())).toEqual(["talking"]);
    state.query = "area=moving";
    const html = render();
    expect(openArea(html)).toEqual(["moving"]);
    expect(pressed(html)).toEqual(["moving"]);
    expect(words(html)).toContain(copyOf("en").noneTitle);
    // A label tap opens its area (the state host remembers the tap).
    state.query = ""; state.keepState = true;
    render();
    tile("feelings")!.onClick!();
    expect(openArea(render())).toEqual(["feelings"]);
  });

  it("the open area lists every item with its date and how it got here; each opens its leaf", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 3), moment("l2", "Asked where the bus goes.", 10)]);
    const html = render();
    expect(html.match(/data-testid="area-item"/g)).toHaveLength(2);
    // Painted home, 28 Dec 2026: newest first, the latest words large (was: oldest first, along the ring).
    expect(html.indexOf("Sang the whole bath song.")).toBeLessThan(html.indexOf("Asked where the bus goes."));
    state.buttons.find(b => b["data-testid"] === "area-item")!.onClick!();
    expect(state.goToRoute).toHaveBeenLastCalledWith("development", { area: "talking", leaf: "behaviorLogs:l1" });
  });

  it("the fixed Worried? line goes to Care, on the Portrait and on the map", () => {
    withRecord([]);
    for (const lens of ["rings", "map"] as const) {
      const html = render({ lens });
      expect(html.match(/data-testid="portrait-worried"/g), lens).toHaveLength(1);
      expect(html).toContain(`href="#${routeHash("consult")}" data-testid="portrait-worried-care"`);
    }
  });

  it("the Time, Places and People lenses are not on the page (Moments covers time)", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 3)]);
    const text = words(render());
    for (const lens of ["Time", "Places", "People"]) expect(text).not.toMatch(new RegExp(`\\b${lens}\\b`));
  });
});

describe("H16 — every leaf to the source", () => {
  it.each(["en", "he"] as const)("area › thing › the parent's own words, with when, where and how it got here (%s)", lang => {
    state.lang = lang;
    withRecord([moment("l1", "Sang the whole bath song.", 3), moment("l2", "Asked where the bus goes.", 10)]);
    state.query = "area=talking&leaf=behaviorLogs:l1";
    const html = render();
    const c = copyOf(lang);
    expect(html).toContain('data-testid="leaf-source" data-leaf="behaviorLogs:l1" data-kind="moment"');
    expect(html).toContain(esc(translate(lang, "elev.loop.ms.quoted", { text: "Sang the whole bath song." })));
    const text = words(html);
    expect(text).toContain(c.places.Transit);
    expect(text).toContain(c.how_typed);
    expect(text).toContain(c.inYourWords);
    // Its area's tile stays lit; the area panel gives way to the thing kept.
    expect(html).not.toContain('data-testid="ms-open-area"');
    expect(pressed(html)).toEqual(["talking"]);
  });

  it("Back returns to the rings with the area open; Older walks the area oldest first", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 3), moment("l2", "Asked where the bus goes.", 10)]);
    state.query = "area=talking&leaf=behaviorLogs:l1";
    render();
    button("leaf-back")!.onClick!();
    expect(state.goToRoute).toHaveBeenLastCalledWith("development", { area: "talking" });
    button("leaf-older")!.onClick!();
    expect(state.goToRoute).toHaveBeenLastCalledWith("development", { area: "talking", leaf: "behaviorLogs:l2" });
  });

  it("Edit the words opens the moment's own capture sheet", () => {
    const log = moment("l1", "Sang the whole bath song.", 3);
    withRecord([log]);
    state.query = "area=talking&leaf=behaviorLogs:l1";
    render();
    button("leaf-edit")!.onClick!();
    expect(state.openCaptureSheet).toHaveBeenCalledWith({ editLogId: "l1", editLog: log });
  });

  it("Remove deletes the moment, says so, and Undo puts it back as it was", async () => {
    const log = moment("l1", "Sang the whole bath song.", 3);
    withRecord([log]);
    state.query = "area=talking&leaf=behaviorLogs:l1";
    state.keepState = true;
    render();
    button("leaf-remove")!.onClick!();
    await tick(); await tick();
    expect(state.deleteLog).toHaveBeenCalledWith("l1");
    expect(state.goToRoute).toHaveBeenLastCalledWith("development", { area: "talking" });
    state.query = "area=talking";
    remount();
    const html = render();
    expect(html).toContain('data-testid="leaf-receipt"');
    expect(words(html)).toContain(copyOf("en").removed.replace("{name}", "Noa"));
    button("leaf-undo")!.onClick!();
    await tick(); await tick();
    expect(state.restoreLog).toHaveBeenCalledWith(log);
  });

  it("Move to another area files the moment on that area's shelf, with Undo", async () => {
    const log = moment("l1", "Sang the whole bath song.", 3);
    withRecord([log]);
    state.query = "area=talking&leaf=behaviorLogs:l1";
    state.keepState = true;
    render();
    button("leaf-move")!.onClick!();
    render();
    const to = state.buttons.find(b => (b as { className?: string }).className === "pr-move-area" && b["data-domain"] === "feelings");
    expect(to).toBeDefined();
    to!.onClick!();
    await tick(); await tick();
    expect(state.fileMomentOnShelf).toHaveBeenCalledWith("l1", "feelings", undefined, log);
  });

  it("a thing seen can be taken off (the Seen it answer cleared), with Undo restoring the row", async () => {
    const ms = catalogue();
    const seen = WORDS[0];
    const at = daysAgo(2);
    const marked = ms.map(m => (m.id === seen.id ? { ...m, checked: true, observationStatus: "yes" as const, observationUpdatedAt: at, observedAt: at } : m));
    withRecord([], marked);
    state.query = `area=talking&leaf=milestones:${seen.id}`;
    state.keepState = true;
    const html = render();
    expect(html).toContain('data-kind="seen"');
    expect(words(html)).toContain(copyOf("en").how_seen);
    button("leaf-remove")!.onClick!();
    await tick(); await tick();
    expect(state.clearAnswer).toHaveBeenCalledOnce();
    state.query = "area=talking";
    remount();
    render();
    button("leaf-undo")!.onClick!();
    await tick(); await tick();
    expect(state.restoreMilestone).toHaveBeenCalledWith(expect.objectContaining({ id: seen.id, observationStatus: "yes" }));
  });
});

describe("H15 — the Milestones tab: the map at the child's age", () => {
  it.each(["en", "he"] as const)("three age bands with a today line, the open area's rows in order that match the map, no score (%s)", lang => {
    state.lang = lang;
    withRecord([]);
    state.query = "area=talking";
    const html = render({ lens: "map" });
    expect(html).toContain('data-lens="map"');
    expect(html).toContain('data-testid="milestone-map"');
    expect(html).toContain('data-testid="map-today"');
    expect(html.match(/data-band="(context|now|next)"/g)?.length).toBeGreaterThanOrEqual(2);
    const rows = [...html.matchAll(/data-testid="map-row" data-n="(\d+)"/g)].map(m => Number(m[1]));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows).toEqual(rows.map((_, i) => i + 1));
    // Polish 2 Dec (B-Portrait-D): the map is a table of cells by age band, not
    // wedges with numbered leaves; the open area's cells keep their order (data-n).
    expect(html).toContain('data-band="next"');
    expect(html.match(/data-primary-move=/g)).toHaveLength(1);
    expect([...html.matchAll(/data-module="([^"]+)"/g)].map(m => m[1])).toEqual(["child-milestone-map"]);
    const text = words(html);
    expect(text).not.toMatch(/%/);
    expect(text).not.toMatch(/\d+\s*\/\s*\d+/);
    expect(text).toContain(copyOf(lang).mapSource);
  });

  it("a row is seen, next to notice or not noticed yet; an answer writes through the one seam", () => {
    withRecord([]);
    state.query = "area=talking";
    const html = render({ lens: "map" });
    expect(html).toMatch(/data-testid="map-row" data-n="1" data-state="(next|open|seen)"/);
    const seg = state.segments.at(-1)!;
    seg.onAnswer("not_sure");
    expect(state.setMilestoneObservation).toHaveBeenCalledWith(expect.any(String), "not_sure", {}, { requireAcknowledgement: true });
  });

  it("the Map / List switch: the map is #/milestones, the list #/milestones?view=list", () => {
    withRecord([]);
    const html = render({ lens: "map" });
    expect(html).toContain(`href="#${routeHash("milestones")}" aria-current="page" data-testid="ms-view-development"`);
    expect(html).toContain(`href="#${routeHash("milestones", { view: "list" })}" data-testid="ms-view-milestones"`);
  });
});

describe("H25 — My child on the phone: record, reading, one next step", () => {
  // AB-MyChild-Phone re-pin: the three phone screens are separate screens
  // (#/development?screen=week|pattern|next; Moments opens on week by week),
  // never stacked under the portrait. Each carries its own eyebrow.
  it.each(["en", "he"] as const)("week by week, newest first, an empty week said kindly (%s)", lang => {
    state.lang = lang; state.phone = true; state.query = "screen=week";
    withRecord([moment("l1", "Sang the whole bath song.", 1), moment("l2", "Asked where the bus goes.", 2)]);
    const html = render();
    const c = copyOf(lang);
    expect(html).toContain('data-testid="mychild-phone"');
    expect(html.match(/data-testid="phone-week"/g)).toHaveLength(6);
    expect(words(html)).toContain(c.weekNone);
    expect([...html.matchAll(/data-testid="phone-week" data-count="(\d+)"/g)].map(m => Number(m[1])).reduce((a, b) => a + b, 0)).toBe(2);
    expect(words(html)).not.toMatch(/%/);
  });

  it("a pattern shows what was recorded first, then Arbor's reading marked a guess with another explanation", () => {
    state.phone = true; state.query = "screen=pattern";
    withRecord([moment("l1", "Sang the whole bath song.", 1), moment("l2", "Asked where the bus goes.", 4), moment("l3", "Named the red car.", 8), moment("l4", "Said hello to the dog.", 9, { context: "Home" })]);
    const html = render();
    const c = copyOf("en");
    const recorded = html.indexOf('data-testid="pattern-recorded"');
    const reading = html.indexOf('data-testid="pattern-reading"');
    expect(recorded).toBeGreaterThan(-1);
    expect(reading).toBeGreaterThan(recorded);
    const text = words(html.slice(reading));
    expect(text).toContain(c.patternReading);
    expect(text).toContain(c.patternGuess.Transit.replace("{name}", "Noa"));
    expect(text).toContain(c.patternAlso);
    expect(html).toContain('data-testid="pattern-right"');
    expect(html).toContain('data-testid="pattern-not"');
  });

  it("with too little placed, no reading is made up", () => {
    state.phone = true; state.query = "screen=pattern";
    withRecord([moment("l1", "Sang the whole bath song.", 1)]);
    const html = render();
    expect(html).toContain('data-testid="pattern-none"');
    expect(html).not.toContain('data-testid="pattern-reading"');
  });

  it("the desk shows no phone record", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 1)]);
    expect(render()).not.toContain('data-testid="mychild-phone"');
  });
});

describe("Polish 2 Dec — B-Portrait-D and AB-MyChild-Phone details", () => {
  // Painted home, 28 Dec 2026: the area's tile and its dated list replace the ring glyph and the line of dots.
  it("the open area dates every item and carries a door to its area page", () => {
    withRecord([moment("l1", "Sang the whole bath song.", 1), moment("l2", "Asked where the bus goes.", 2)]);
    state.query = "area=talking";
    const html = render();
    const area = html.slice(html.indexOf('data-testid="ms-open-area"'));
    expect(area.match(/<time /g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('href="#/development?view=area&amp;area=talking" data-testid="portrait-area-page"');
  });

  // Painted home, 28 Dec 2026: one area at a time under plain age headings (was: a table of eight rows by three ages).
  it("the map is a list under age headings, the child's year marked in words", () => {
    withRecord([]);
    state.query = "area=talking";
    const html = render({ lens: "map" });
    expect(html).toContain('data-testid="milestone-map"');
    expect(html).toMatch(/<h3[^>]*>[^<]+<span data-testid="map-today">/);
    expect(html.match(/data-testid="map-area"/g)?.length).toBeGreaterThan(1);
    expect(html).toContain('href="#/development?view=area&amp;area=talking" data-testid="portrait-area-page"');
  });

  it("the phone's next step: a routine, a reminder and the answers; the week card names what to notice next", () => {
    state.phone = true;
    withRecord([moment("l1", "Sang the whole bath song.", 1)]);
    state.query = "screen=week";
    expect(render()).toContain('data-testid="phone-next-notice"');
    state.query = "screen=next";
    const html = render();
    expect(html).toContain('data-testid="next-routine"');
    expect(html).toContain('data-testid="next-remind"');
    // One filled button in the card.
    const card = html.slice(html.indexOf('data-testid="phone-next"'));
    expect(card.match(/pr-btn filled/g)).toHaveLength(1);
  });
});

describe("Explore stays a Talk door", () => {
  it("Ask about the area opens Talk with the area", () => {
    const onDiscuss = vi.fn();
    withRecord([moment("l1", "Sang the whole bath song.", 1)]);
    render({ onDiscuss });
    button("area-explore")!.onClick!();
    expect(onDiscuss).toHaveBeenCalledWith(portraitDiscussionPrompt(["talking"], area => domainName(area, t("en")), false), "child-a");
  });
});

describe("B-Portrait-D / AB-Phone — the look-back, the waiting queue and the phone portrait", () => {
  it.each(["en", "he"] as const)("desk: a two-up row between the rings hint and what is being learned now (%s)", lang => {
    state.lang = lang;
    withRecord([
      moment("l1", "Sang the whole bath song.", 0, { context: "Home" }),
      moment("l2", "Asked where the bus goes.", 0, { context: "Transit" }),
      // Unfiled, in the parent's words: it waits, with Arbor's area guess.
      moment("w1", "He counted the ducks: one, two, three!", 1, { shelf: undefined, context: undefined }),
    ]);
    const html = render();
    const hint = html.indexOf('data-testid="dev-map-note"');
    const two = html.indexOf('data-testid="portrait-two-up"');
    const learn = html.indexOf('class="pr-learn"');
    expect(hint).toBeGreaterThan(-1);
    expect(two).toBeGreaterThan(hint);
    if (learn > -1) expect(learn).toBeGreaterThan(two);
    const row = html.slice(two);
    expect(row).toContain('data-testid="portrait-lookback"');
    expect(row.match(/data-testid="lookback-chip"/g)?.length).toBeGreaterThanOrEqual(1);
    expect(row).toContain('data-testid="waiting-portrait"');
    expect(row).toContain('data-testid="waiting-keep"');
    expect(row).toContain('data-testid="waiting-skip"');
    const text = words(row);
    expect(text).not.toMatch(/%|\d+\s*\/\s*\d+/);
    if (lang === "en") {
      expect(text).toContain("Arbor’s look-back");
      expect(text).toContain("not a finding");
      expect(text).toContain("From your words · waiting");
    } else {
      expect(text).toContain("המבט לאחור של ארבור");
      expect(text).toContain("לא ממצא");
    }
  });

  it("phone: the rings, the newest words and what to notice next; the area opens only as a sheet, and no week-by-week stack", () => {
    state.phone = true; state.keepState = true;
    withRecord([moment("l1", "Sang the whole bath song.", 1), moment("l2", "Asked where the bus goes.", 2)]);
    const html = render();
    const rings = html.indexOf('data-testid="area-tiles"');
    const newest = html.indexOf('data-testid="portrait-newest"');
    expect(rings).toBeGreaterThan(-1);
    expect(newest).toBeGreaterThan(rings);
    expect(words(html.slice(newest))).toContain("Sang the whole bath song.");
    // S5C1-04: two moments make no place pattern, so the pattern door is not offered (nothing to read there).
    expect(html).not.toContain('data-testid="portrait-door-pattern"');
    expect(html).toContain('data-testid="portrait-door-next"');
    expect(html).not.toContain('data-testid="mychild-phone"');
    expect(html).not.toContain('data-module="child-portrait-area"');
    expect(html).not.toContain('data-testid="portrait-two-up"');
    // A tap on an area opens it as a sheet over the rings.
    tile("talking")!.onClick!();
    const opened = render();
    expect(opened).toContain('data-surface="sheet"');
    expect(opened).toContain('data-module="child-portrait-area"');
  });

  it("phone: the pattern door appears once three moments in one area share a place", () => {
    state.phone = true;
    withRecord([moment("p1", "Sang on the bus.", 1), moment("p2", "Named the stops.", 3), moment("p3", "Asked where the bus goes.", 5)]);
    expect(render()).toContain('data-testid="portrait-door-pattern"');
  });

  // Painted home, 28 Dec 2026: the start date moved from the eyebrow into the page's one line.
  it("S5C1-05: the line above the tiles counts from the record's first kept entry, filed or not", () => {
    state.phone = false; state.lang = "en";
    withRecord([moment("f1", "Sang the whole bath song.", 2), moment("u1", "A quiet afternoon together.", 9, { shelf: undefined, context: undefined })]);
    const first = new Date(Date.parse(daysAgo(9)));
    const html = render();
    expect(words(html)).toContain(`2 things you noticed since ${first.getDate()} `);
  });

  it.each([["pattern", "Where things happen"], ["next", "One thing for today"], ["week", "Noa, week by week"]] as const)("phone screen %s is its own screen under its own painted title (28 Dec 2026, was an eyebrow)", (screen, title) => {
    state.phone = true; state.query = `screen=${screen}`;
    withRecord([moment("l1", "Sang the whole bath song.", 1)]);
    const html = render();
    expect(html).toContain(`data-screen="${screen}"`);
    expect(html).toMatch(new RegExp(`<h1 class="display-title"[^>]*>${title}</h1>`));
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).not.toContain('data-testid="area-tiles"');
    expect(html).toContain('data-testid="phone-screen-back"');
  });
});
