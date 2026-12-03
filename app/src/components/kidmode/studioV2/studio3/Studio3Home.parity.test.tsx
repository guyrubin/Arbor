/**
 * Stream A (home parity hotfix): the Kids Studio 3.0 valley carries what the
 * legacy home's bottom rail did. A running Everyday Plan shows its title,
 * tonight's step in the child's words, Open my book and "I tried!"; in the
 * evening the plan line; no plan shows the cozy-corner quest entry; a child
 * with no hero sees the mascot and the "no hero" line.
 *
 * Single owner: both homes use useStudioPlanRail, so "I tried!" writes the
 * same sparse document from either home, exactly once per tap.
 * FIREWALL: no grown-up word, no count, no streak, no "missed".
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlanBookDoc } from "../../../../lib/library/plans/planBookDoc";
import { getPattern } from "../../../../lib/library/plans/planBooks";
import { recordTry } from "../../../../lib/plans/planWeek";

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  rows: [] as unknown[],
  quest: [] as unknown[],
  made: [] as unknown[],
  madeState: { confirmed: true, error: false, current: true },
  age: 4,
  band: false,
  books: [] as { book: { id: string; kind?: string; title: { en: string; he: string } }; doc: { sheetId: string } }[],
  evening: false,
  loaded: { books: true, studioQuestProgress: true } as Record<string, boolean>,
  hero: { name: "Noa", sheet: null as unknown, url: null as string | null },
  upsert: vi.fn(async (_doc: unknown, _options?: { merge?: boolean }) => {}),
  sfx: vi.fn(),
  buttons: [] as Record<string, unknown>[],
}));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") h.buttons.push(props as Record<string, unknown>);
});
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return {
    ...runtime,
    jsx: (...args: Parameters<typeof runtime.jsx>) => { capture(args[0], args[1]); return runtime.jsx(...args); },
    jsxs: (...args: Parameters<typeof runtime.jsxs>) => { capture(args[0], args[1]); return runtime.jsxs(...args); },
  };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...args: Parameters<typeof runtime.jsxDEV>) => { capture(args[0], args[1]); return runtime.jsxDEV(...args); } };
});
vi.mock("../../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "local-sandbox" } }) }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: h.age, languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../../hooks/useChildCollection", () => ({ useChildCollection: (_id: string, name: string) => {
  const made = name === "studioCreations";
  return { items: name === "books" ? h.rows : name === "studioQuestProgress" ? h.quest : made ? h.made : [], loaded: h.loaded[name] ?? true, confirmed: made ? h.madeState.confirmed : true, error: made ? h.madeState.error : false, remote: false, isCurrent: () => (made ? h.madeState.current : true), upsert: h.upsert };
} }));
vi.mock("../heroBandFlag", () => ({ heroBandFlagOn: () => h.band }));
vi.mock("../StudioActivityArt", () => ({ StudioActivityArt: ({ id }: { id: string }) => <i data-activity-art={id} /> }));
vi.mock("../../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../../../../lib/timeOfDay", () => ({ bedtimeDoorOpen: () => h.evening }));
vi.mock("../../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => h.books }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: (n: string) => h.sfx(n), kidSay: vi.fn() }));
vi.mock("../../kidPrefetch", () => ({ prefetchKidSurfaces: () => undefined }));
vi.mock("../../HoldExitButton", () => ({ HoldExitButton: () => null }));
vi.mock("../../hero/HeroFigure", () => ({ HeroFigure: () => null }));
vi.mock("../../../ui/ArborMascot", () => ({ ArborMascot: () => <i data-mascot="" /> }));
vi.mock("../useStudioHero", () => ({ useStudioHero: () => h.hero }));
vi.mock("../StudioPortrait", () => ({ StudioPortrait: () => <i data-portrait="" /> }));
vi.mock("../StudioSprout", () => ({ StudioSprout: () => null }));

import Studio3Home from "./Studio3Home";
import { takeStudio3Resume } from "./studio3Continue";
import StudioHome from "../StudioHome";
import { QUEST_CHOICES, QUEST_STEPS, STUDIO_QUEST_ID } from "../studioProgress";

const def = getPattern("plan-poo-sit")!;
const plan: PlanBookDoc = {
  id: "plan-poo-sit.kid", bookId: "plan-poo-sit.kid", kind: "plan", pattern: "plan-poo-sit", lang: "en",
  stepMenuIds: ["sit-after-meal", "the-box", "just-try"], minutes: 5, time: "evening", boxItemIds: ["song"], durationDays: 14,
  approvedAt: new Date(Date.now() - 2 * 86400000).toISOString(), approvedBy: "p", createdAt: "t", updatedAt: "t", status: "active",
};
const entry = { book: { id: "plan-poo-sit.kid", kind: "plan", title: def.title }, doc: { sheetId: "s" } };
const strip = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ");
const GROWN_UP = /\bparent|\bscore|\bstreak|\bmissed\b|\d+\s?%|\bnight \d|\btries\b|won't sit|wet patches|hard poo/i;
const noop = () => {};
const valley = (over: Partial<React.ComponentProps<typeof Studio3Home>> = {}) => renderToStaticMarkup(<Studio3Home onRoom={noop} onGarage={noop} onWorld={noop} onCollection={noop} onBooks={noop} onExit={noop} onQuest={noop} {...over} />);
const legacyHome = () => renderToStaticMarkup(<StudioHome onWorld={noop} onCollection={noop} onQuest={noop} onExit={noop} />);
const button = (attr: string) => h.buttons.find((b) => b[attr] !== undefined) as { onClick: () => void } | undefined;
const childFacing = (html: string) => [strip(html), ...[...html.matchAll(/\s(?:aria-label|title|alt|aria-valuetext)="([^"]*)"/g)].map((m) => m[1])].join(" ");
const flush = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };

beforeEach(() => {
  h.rows = []; h.quest = []; h.made = []; h.madeState = { confirmed: true, error: false, current: true }; h.age = 4; h.band = false; h.books = []; h.evening = false; h.lang = "en"; h.buttons = []; h.loaded = { books: true, studioQuestProgress: true };
  h.hero = { name: "Noa", sheet: null, url: "/portrait.png" };
  h.upsert.mockReset(); h.upsert.mockImplementation(async () => {}); h.sfx.mockClear();
});
afterEach(() => { vi.useRealTimers(); });

describe("3.0 valley: Everyday Plan rail (checklist #5, #6, #7)", () => {
  it("no plan: no plan rail and no plan bubble", () => {
    const html = valley();
    expect(html).not.toContain("data-kid-plan-rail");
    expect(html).not.toContain("data-kid-plan-bubble");
    expect(html).toContain('data-s3-rail="quest"');
  });

  it("a running plan shows title, tonight's step in the child's words, Open my book and I tried!", () => {
    h.rows = [plan]; h.books = [entry];
    const html = valley();
    expect(html).toContain('data-kid-plan-rail="plan-poo-sit"');
    expect(html).toContain('data-s3-rail="plan"');
    expect(html).toContain(def.title.en);
    expect(strip(html)).toContain("Tonight: every evening, we sit calmly on the toilet for about five minutes.");
    expect(html).toContain('data-kid-plan-open=""');
    // A2: the visible label is short so it never wraps on a phone; its full name stays its accessible name.
    expect(html).toContain('aria-label="Open my book"');
    expect(strip(html)).toContain("My book");
    expect(html).toContain('data-kid-plan-tried=""');
    expect(strip(html)).toContain("I tried!");
    expect(html).not.toContain("data-studio-open-quest"); // the plan takes the rail, as on the legacy home
    expect(strip(html)).not.toContain(def.parentWords.en);
    expect(childFacing(html)).not.toMatch(GROWN_UP);
  });

  it("evening: the plan line shows (bubble) and Open my book opens the plan book in one tap", () => {
    h.rows = [plan]; h.books = [entry]; h.evening = true;
    const onOpenBook = vi.fn(), onWorld = vi.fn();
    const html = valley({ onOpenBook, onWorld });
    expect(html).toContain('data-kid-plan-bubble="plan-poo-sit"');
    expect(strip(html)).toContain("Want to read our plan?");
    button("data-kid-plan-open")!.onClick();
    expect(onOpenBook).toHaveBeenCalledWith("plan-poo-sit.kid");
    expect(onWorld).not.toHaveBeenCalled();
  });

  it("without a printed sheet, Open my book opens Hero Stories instead", () => {
    h.rows = [plan];
    const onOpenBook = vi.fn(), onWorld = vi.fn();
    valley({ onOpenBook, onWorld });
    button("data-kid-plan-open")!.onClick();
    expect(onWorld).toHaveBeenCalledWith("stories");
    expect(onOpenBook).not.toHaveBeenCalled();
  });

  it("I tried! writes one sparse day key, once, and reads done after", async () => {
    h.rows = [plan]; h.books = [entry];
    valley();
    const onClick = button("data-kid-plan-tried")!.onClick;
    onClick(); onClick();
    await flush();
    expect(h.upsert).toHaveBeenCalledTimes(1);
    const written = h.upsert.mock.calls[0][0] as PlanBookDoc;
    expect(h.upsert.mock.calls[0][1]).toEqual({ merge: true, requireAcknowledgement: true });
    expect(Object.keys(written).sort()).toEqual(["id", "tries", "updatedAt"]);
    expect(written.tries).toHaveLength(1);
    expect(h.sfx).toHaveBeenCalledWith("tap");
    h.rows = [recordTry(plan, new Date())]; h.buttons = [];
    const done = valley();
    expect(done).toContain('data-kid-plan-tried="tonight"');
    expect(strip(done)).toContain("I tried tonight!");
    button("data-kid-plan-tried")!.onClick();
    expect(h.upsert).toHaveBeenCalledTimes(1);
  });

  it("same write shape as the legacy home (single owner: one shared hook)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 2, 19, 30));
    h.rows = [plan]; h.books = [entry];
    legacyHome();
    button("data-kid-plan-tried")!.onClick();
    await flush();
    h.buttons = [];
    valley();
    button("data-kid-plan-tried")!.onClick();
    await flush();
    expect(h.upsert).toHaveBeenCalledTimes(2);
    expect(h.upsert.mock.calls[1]).toEqual(h.upsert.mock.calls[0]);
  });

  it("Hebrew: the rail is Hebrew, in the girl's form, with no English and no numeral", () => {
    h.lang = "he"; h.rows = [plan]; h.books = [entry]; h.evening = true;
    const html = valley();
    expect(html).toContain('dir="rtl"');
    expect(html).toContain(def.title.he);
    expect(strip(html)).toContain("רוצה לקרוא את התוכנית שלנו?");
    expect(html).toContain('aria-label="לפתוח את הספר שלי"');
    expect(strip(html)).toContain("הספר שלי");
    expect(strip(html)).toContain("ניסיתי!");
    expect(strip(html)).not.toMatch(/Tonight|I tried|MY PLAN|Open my book/);
    expect(childFacing(html)).not.toMatch(/\d/);
  });
});

describe("3.0 valley: the rail waits for the plan (A2: nothing jumps when the plan arrives)", () => {
  it("before the plan rows load: no rail at all (its slot is reserved in CSS), then the plan rail", () => {
    h.rows = [plan]; h.books = [entry]; h.loaded.books = false;
    const pending = valley();
    expect(pending).toContain('data-s3-rail="pending"');
    expect(pending).not.toContain("s3-rail ");
    expect(pending).not.toContain("data-studio-open-quest");
    expect(pending).not.toContain("data-kid-plan-rail");
    h.loaded.books = true;
    expect(valley()).toContain('data-kid-plan-rail="plan-poo-sit"');
  });
});

describe("3.0 valley: quest entry (checklist #8)", () => {
  const steps = (n: number) => QUEST_STEPS.slice(0, n).map((step) => ({ id: `${STUDIO_QUEST_ID}:${step}`, questId: STUDIO_QUEST_ID, step, choice: QUEST_CHOICES[step][0] }));
  it("a child who has not started the quest can start it from the valley", () => {
    const onQuest = vi.fn();
    const html = valley({ onQuest });
    expect(html).toContain('data-studio-open-quest=""');
    expect(strip(html)).toContain("A cozy corner");
    expect(strip(html)).toContain("Keep going");
    button("data-studio-open-quest")!.onClick();
    expect(onQuest).toHaveBeenCalledTimes(1);
  });
  it("while the quest loads, the rail says so (the legacy questLoading line), EN and HE", () => {
    h.loaded.studioQuestProgress = false;
    const html = valley();
    expect(html).toContain('data-s3-quest-line="loading"');
    expect(strip(html)).toContain("Opening your corner…");
    expect(html).toContain('aria-busy="true"');
    h.lang = "he";
    expect(strip(valley())).toContain("פותחים את הפינה…");
  });
  it("the rail names the quest once (no kicker repeating the title) and shows the next step", () => {
    h.quest = steps(2);
    const text = strip(valley());
    expect(text).not.toContain("MY COZY CORNER");
    expect(text.match(/A cozy corner/gi)).toHaveLength(1);
    expect(text).toContain("Choose a light");
  });
  it("a finished quest reads 'Visit my corner'; no numeral at any stage (EN and HE)", () => {
    for (const lang of ["en", "he"] as const) {
      for (const n of [0, 2, 4]) {
        h.lang = lang; h.quest = steps(n);
        const html = valley();
        expect(childFacing(html)).not.toMatch(/\d/);
        expect((html.match(/data-done="true"/g) ?? []).length).toBe(n === 4 ? 0 : n); // done: the dots give way to the words
      }
    }
    h.lang = "en"; h.quest = steps(4);
    expect(strip(valley())).toContain("Visit my corner");
  });
});

describe("3.0 valley: hero fallback (checklist #2)", () => {
  it("no hero: the mascot and the 'no hero' line, EN and HE", () => {
    h.hero = { name: "Noa", sheet: null, url: null };
    const html = valley();
    expect(html).toContain('data-avatar-source="mascot"');
    expect(html).toContain("data-mascot");
    expect(strip(html)).toContain("A place for your hero");
    h.lang = "he";
    expect(strip(valley())).toContain("מקום לגיבור שלך");
  });
  it("a portrait hero shows the portrait, not the mascot", () => {
    const html = valley();
    expect(html).toContain('data-avatar-source="current-portrait"');
    expect(html).toContain("data-portrait");
    expect(html).not.toContain("data-mascot");
  });
});

/** Stream G (valley home finish): one "today" card holds plan / continue / quest by priority;
 *  Sprout's one hint carries what it displaced, with "Take me"; the dock is labelled. */
const row = (creation: Record<string, unknown>) => ({ id: String(creation.kind), ownerId: "local-sandbox", childId: "kid", creation });
const CLOTH = row({ kind: "textile", cloth: "linen", motifs: [{ flower: "daisy", cell: 0, thread: 0 }] });
const CORNER = row({ kind: "corner", layout: ["cushion", null, null, null, null, null], light: "day", scene: "garden" });
const TUNE = row({ kind: "melody", notes: [0, 1, 2], tempo: 760 });
const DANCE = row({ kind: "dance", moves: [0, null, 1, null, 2, null, 3, null], tempo: 500 });
const BOWL = row({ kind: "bowl", glaze: "celadon", pattern: 0, seams: [0, 1, 2, 3] });
describe("3.0 valley: Continue my creation (BP H6) in the one today card", () => {
  it("no creation: no Continue card; the quest holds the card", () => {
    const html = valley();
    expect(html).not.toContain("data-studio3-continue");
    expect(html).toContain("data-studio-open-quest");
  });
  it("a confirmed creation takes the card (EN and HE), never says saved, and opens its maker", () => {
    h.made = [CLOTH];
    const onActivity = vi.fn(), onCollection = vi.fn();
    const html = valley({ onActivity, onCollection });
    expect(html).toContain('data-studio3-continue="textile"');
    expect(html).not.toContain("data-studio-open-quest");
    expect(strip(html)).toContain("Continue my creation");
    expect(strip(html)).toContain("My cloth is waiting.");
    expect(html).toContain('data-activity-art="stitch-garden"');
    expect(childFacing(html)).not.toMatch(/\bsaved\b|\d/i);
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenCalledWith("stitch-garden");
    expect(onCollection).not.toHaveBeenCalled();
    h.lang = "he";
    const he = valley();
    expect(strip(he)).toContain("ממשיכים ביצירה שלי");
    expect(childFacing(he)).not.toMatch(/נשמר|\d/);
  });
  it("without onActivity, Continue opens My creations", () => {
    h.made = [CLOTH];
    const onCollection = vi.fn();
    valley({ onCollection });
    button("data-studio3-continue")!.onClick();
    expect(onCollection).toHaveBeenCalledTimes(1);
  });
  it("only a read-back, acknowledged creation: pending, error, a stale read, another owner or a bad row shows nothing", () => {
    h.made = [CLOTH];
    h.madeState = { confirmed: false, error: false, current: true };
    expect(valley()).not.toContain("data-studio3-continue");
    h.madeState = { confirmed: true, error: true, current: true };
    expect(valley()).not.toContain("data-studio3-continue");
    h.madeState = { confirmed: true, error: false, current: false };
    expect(valley()).not.toContain("data-studio3-continue");
    h.madeState = { confirmed: true, error: false, current: true };
    h.made = [{ ...CLOTH, ownerId: "someone-else" }];
    expect(valley()).not.toContain("data-studio3-continue");
    h.made = [{ ...CLOTH, childId: "another-child" }, { ...CLOTH, creation: { kind: "textile", cloth: "velvet", motifs: [] } }];
    expect(valley()).not.toContain("data-studio3-continue");
  });
  it("a bowl is never offered (Mend the Bowl does not reopen it); the quest keeps the card", () => {
    h.made = [BOWL];
    const html = valley();
    expect(html).not.toContain("data-studio3-continue");
    expect(html).toContain("data-studio-open-quest");
  });
  it("the rhythm activity's own kind only: a tune without Hero Band, a dance with it", () => {
    h.made = [DANCE];
    expect(valley()).not.toContain("data-studio3-continue");
    h.made = [TUNE];
    expect(valley()).toContain('data-studio3-continue="melody"');
    h.band = true;
    expect(valley()).not.toContain("data-studio3-continue");
    h.made = [DANCE];
    expect(valley()).toContain('data-studio3-continue="dance"');
  });
  it("KS3-H-2: Continue on a corner or a dance marks the resume hint for the game it opens", () => {
    takeStudio3Resume("calm-builder");
    h.made = [CORNER];
    const onActivity = vi.fn();
    valley({ onActivity });
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenCalledWith("calm-builder");
    expect(takeStudio3Resume("calm-builder")).toBe(true);
    h.buttons = []; h.band = true; h.made = [DANCE];
    valley({ onActivity });
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenLastCalledWith("rhythm-garden");
    expect(takeStudio3Resume("rhythm-garden")).toBe(true);
    // Without onActivity (My creations opens instead) no hint is left behind.
    h.buttons = [];
    valley({});
    button("data-studio3-continue")!.onClick();
    expect(takeStudio3Resume("rhythm-garden")).toBe(false);
  });
  it("several creations: textile, then bottle, then corner, then the tune", () => {
    h.made = [TUNE, CORNER, CLOTH];
    expect(valley()).toContain('data-studio3-continue="textile"');
    h.made = [TUNE, CORNER];
    expect(valley()).toContain('data-studio3-continue="corner"');
  });
  it("an activity this child is not offered (age) falls through to the quest", () => {
    h.age = 2;
    h.made = [CLOTH];
    const html = valley();
    expect(html).not.toContain("data-studio3-continue");
    expect(html).toContain("data-studio-open-quest");
  });
  it("while creations load, the card waits (nothing jumps from quest to continue)", () => {
    h.made = [CLOTH];
    h.loaded = { books: true, studioQuestProgress: true, studioCreations: false };
    const html = valley();
    expect(html).toContain('data-s3-rail="pending"');
    expect(html).not.toContain("s3-rail ");
  });
  it("a running plan keeps the card; the creation becomes Sprout's first hint, with Take me", () => {
    h.rows = [plan];
    h.made = [CLOTH];
    const onActivity = vi.fn();
    const html = valley({ onActivity });
    expect(html).toContain("data-kid-plan-rail");
    expect(html).not.toContain("data-studio3-continue");
    expect(html).toContain('data-studio3-take-me="continue"');
    expect(strip(html)).toContain("My cloth is waiting.");
    button("data-studio3-take-me")!.onClick();
    expect(onActivity).toHaveBeenCalledWith("stitch-garden");
  });
});

describe("3.0 valley: Sprout's hint with Take me (checklist #4)", () => {
  it("the Continue card displaces the quest into Sprout's first hint; Take me starts it", () => {
    h.made = [CLOTH];
    const onQuest = vi.fn();
    const html = valley({ onQuest });
    expect(html).toContain('data-studio3-take-me="quest"');
    expect(strip(html)).toContain("Your cozy corner waits.");
    button("data-studio3-take-me")!.onClick();
    expect(onQuest).toHaveBeenCalledTimes(1);
  });
  it("otherwise the hint names a room and Take me opens it (EN and HE)", () => {
    const onRoom = vi.fn();
    const html = valley({ onRoom });
    expect(html).toContain('data-studio3-take-me="toybox"');
    button("data-studio3-take-me")!.onClick();
    expect(onRoom).toHaveBeenCalledWith("toybox");
    h.lang = "he";
    const he = strip(valley());
    expect(he).toContain("בואו נלך");
    expect(he).not.toMatch(/\d/);
  });
  it("a child with no hero: hint and Take me from the first paint; the no-hero line in Sprout's own bubble", () => {
    h.hero = { name: "Noa", sheet: null, url: null };
    const html = valley();
    expect(html).toContain("data-studio3-take-me");
    expect(html).toContain('data-s3-say="no-hero"');
    expect(html.match(/data-mascot/g)?.length).toBe(1);
  });
  it("two choices stay two: Play and Make are the dock's only action buttons", () => {
    const html = valley();
    expect(html.match(/studio-v2__action-button/g)?.length).toBe(1);
    expect(html).toContain("data-studio3-make");
  });
});

describe("3.0 valley: dock labels and All games tiles", () => {
  it("every dock button shows its word, EN and HE (no icon-only button)", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = valley();
      const dock = html.slice(html.indexOf('class="s3-dock"'));
      const buttons = [...dock.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => strip(m[1]).trim());
      expect(buttons).toHaveLength(5);
      for (const word of buttons) expect(word.length, lang).toBeGreaterThan(0);
    }
  });
});
