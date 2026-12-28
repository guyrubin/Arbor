import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* F-INT-1 — Moments (#/timeline) shows the journal door exactly once, in
   every view and every record state.

   v4: My child's phone doors are gone; this suite keeps the one-door rule.
   History: on a phone, Moments closed with My child's doors (F-CHILD-4), the journal
   door left out because Moments carries its own. That own door used to sit
   only under the months over time with a non-empty record, so in places, in
   areas, or with an empty record a phone parent had no journal door at all.
   It now closes every view and every state, so the page holds one control
   that opens #/journal: Moments' own, before the three remaining doors. On a
   wide screen there is no doors grid and the same one door.

   The count is behavioural: every button the page builds is pressed and the
   presses that open #/journal are counted. Invented records only. */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  phone: true,
  query: "",
  record: { observations: [] as Observation[], loading: false, error: false, more: false, confirmed: true },
  setActiveTab: vi.fn(),
  buttons: [] as { onClick?: () => void; "data-testid"?: string }[],
}));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  activeTab: "timeline", conversations: [], childProfile: { id: "child-invented", name: "Noa Example" }, milestones: [],
  setActiveTab: state.setActiveTab, seedCoach: () => undefined, openCaptureSheet: () => undefined, requestJournalFocus: () => undefined,
  pendingMemoryItems: [],
}) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "account-invented" } }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../hooks/useObservationRecord", () => ({
  useObservationRecord: () => ({ ...state.record, sources: {}, loadMore: () => undefined, reload: () => undefined }),
}));
vi.mock("../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(state.query), goToRoute: () => undefined }));
vi.mock("../../hooks/useSheetHistory", () => ({ useSheetHistory: () => (after?: () => void) => after?.() }));
vi.mock("../ui/Sheet", () => ({ Sheet: () => null, useCompactSurface: () => state.phone }));
vi.mock("../ui/Modal", () => ({ Modal: () => null }));
// v10: the composition follows the width seam; Shelf by shelf reads no records here.
vi.mock("../../design/useComposition", () => ({ useComposition: () => (state.phone ? "phone" : "desk") }));
vi.mock("../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../layout/Breadcrumb", () => ({ SheetBreadcrumb: () => null }));
vi.mock("./JournalTab", () => ({ default: () => null }));
// The real doors; only the width seam is set by the test.
vi.mock("../companion/ChildDoors", async original => ({
  ...(await original<typeof import("../companion/ChildDoors")>()),
  useChildPhoneLayout: () => state.phone,
}));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") state.buttons.push(props as typeof state.buttons[number]);
});
vi.mock("react/jsx-runtime", async original => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async original => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});
import TimelineTab from "./TimelineTab";
import { translate } from "../../lib/i18n";
import type { DomainId } from "../../lib/domains/registry";
import type { Observation } from "../../lib/observations";

let serial = 0;
/** An invented kept moment, `minutesAgo` before now, so it always falls inside the default three months. */
const kept = (minutesAgo: number, domains: DomainId[], context?: string): Observation => {
  serial += 1;
  return {
    id: `behaviorLogs:invented-${serial}`,
    childId: "child-invented",
    at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    domains,
    kind: "moment",
    value: { type: "moment", behaviorType: "Moment", ...(context ? { context } : {}) },
    source: "parent_typed",
    origin: "behaviorLogs",
    ageAtObservationMonths: null,
    pretermCorrected: false,
  };
};

const RECORDS = {
  kept: () => ({ observations: [kept(5, ["talking"], "Home"), kept(90, ["moving"], "Public"), kept(240, [])], loading: false, error: false, more: true, confirmed: true }),
  empty: () => ({ observations: [], loading: false, error: false, more: false, confirmed: true }),
  loading: () => ({ observations: [], loading: true, error: false, more: false, confirmed: false }),
  failed: () => ({ observations: [], loading: false, error: true, more: false, confirmed: false }),
} as const;
type RecordState = keyof typeof RECORDS;
// AB-Child-D re-pin: Moments is one dated journal; the three views are gone.
// Its filters (every moment, one area, the hard moments) take their place here.
type View = "all" | "area=talking" | "kind=hard";
const VIEWS: View[] = ["all", "area=talking", "kind=hard"];
const CASES: [View, RecordState][] = VIEWS.flatMap(view => (Object.keys(RECORDS) as RecordState[]).map((record): [View, RecordState] => [view, record]));

const render = (view: View, record: RecordState) => {
  state.query = view === "all" ? "" : view;
  state.record = RECORDS[record]();
  state.buttons = [];
  return renderToStaticMarkup(<TimelineTab />);
};
const count = (html: string, needle: string) => html.split(needle).length - 1;
/** How many controls on the page open #/journal: press every button the render built. */
const journalPresses = () => {
  state.setActiveTab.mockClear();
  for (const button of state.buttons) button.onClick?.();
  return state.setActiveTab.mock.calls.filter(([tab]) => tab === "journal").length;
};
const DOOR = 'data-testid="moments-journal-door"';
const doorHtml = (html: string) => {
  const start = html.indexOf(DOOR);
  return html.slice(start, html.indexOf("</button>", start));
};
// Visible words: icon ligatures are glyphs, not text.
const words = (html: string) => html.replace(/<span class="msr[^"]*"[^>]*>[^<]*<\/span>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

beforeEach(() => { vi.clearAllMocks(); state.lang = "en"; state.phone = true; state.query = ""; state.buttons = []; });

describe("F-INT-1 — Moments on a phone shows the journal door exactly once", () => {
  // v4 re-pin: My child's phone doors are gone (each has a visible home), so
  // Moments' own journal door is the page's one way to #/journal on a phone too.
  it.each(CASES)("view %s, %s record: one journal door, Moments' own, and no doors grid", (view, record) => {
    const html = render(view, record);
    expect(html).toContain('data-testid="moments-body"');
    expect(count(html, DOOR)).toBe(1);
    expect(html).not.toContain("child-door");
    expect(journalPresses()).toBe(1);
    expect(state.setActiveTab).toHaveBeenCalledWith("journal");
    // The door closes the view, inside its module.
    expect(html.indexOf(DOOR)).toBeGreaterThan(html.indexOf('data-module="moments-view"'));
    // Navigation adds no block and no move: v10's five modules (toolbar · view ·
    // By kind · The newest moment · Shelf by shelf), one primary move.
    expect(count(html, "data-module=")).toBe(5);
    expect(count(html, "data-primary-move=")).toBe(1);
  });

  it.each(CASES)("wide screen, view %s, %s record: the same one door and no doors grid", (view, record) => {
    state.phone = false;
    const html = render(view, record);
    expect(html).toContain('data-composition="desk"');
    expect(count(html, DOOR)).toBe(1);
    expect(html).not.toContain('data-testid="child-doors"');
    expect(journalPresses()).toBe(1);
  });

  it("Load more closes the journal once the record has more; never on an empty record", () => {
    const more = translate("en", "companion.moments.loadMore");
    for (const view of VIEWS) expect(count(words(render(view, "kept")), more), view).toBeLessThanOrEqual(1);
    expect(count(words(render("all", "kept")), more)).toBe(1);
    expect(words(render("all", "empty"))).not.toContain(more);
  });

  it.each(["en", "he"] as const)("the door says the journal's name and nothing else (%s)", lang => {
    state.lang = lang;
    for (const view of VIEWS) {
      const html = render(view, "empty");
      const door = doorHtml(html);
      expect(words(door.slice(door.indexOf(">") + 1)), view).toBe(translate(lang, "companion.moments.journal"));
      // painted home, 28 Dec 2026: a plain row in the list of doors, the name alone; still no arrow to mirror.
      expect(door, view).not.toMatch(/>arrow_(?:back|forward)</);
      expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    }
    if (lang === "he") expect(translate("he", "companion.moments.journal")).not.toMatch(/[A-Za-z]/);
  });
});
