import { horizonFor } from "../games/horizon/catalogue";
/**
 * Stream A (home parity hotfix): the Kids Studio 3.0 valley carries what the
 * legacy home's bottom rail did. A running Everyday Plan keeps the step and title
 * private in the book, with Open my book and "I tried!" on the home; an unfinished cozy corner is one
 * of the ideas; a child with no hero is met by the open world's friend.
 *
 * Colour Studio (28 Dec 2026): the home is one sheet of colour per open world. ONE sheet is open and
 * makes one invitation (line + toy + Play), with at most one white second choice beside it: "I tried!"
 * while a plan runs, else "Continue". There is no rail and no second card.
 *
 * Single owner: both homes use useStudioPlanRail, so "I tried!" is the same
 * control on either home; its write cases live in useStudioPlanRail.test.ts.
 * FIREWALL: no grown-up word, no count, no streak, no "missed".
 *
 * KS3-I (stream A): one dark primary (Let's play) with "Take me" folded in; the
 * dock is Let's play, Read, My creations and All games; All games is a picture
 * index of the rooms (no world doors); one name per destination; the greeting is
 * spoken once per visit and a hero tap says "Where shall we go?".
 */
import { roomsForAge } from "../../kidSession";
import { kidSessionCopy } from "../../kidSessionCopy";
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
  say: vi.fn(),
  buttons: [] as Record<string, unknown>[],
  roots: [] as Record<string, unknown>[],
}));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") h.buttons.push(props as Record<string, unknown>);
  if (type === "section" && props && typeof props === "object" && "data-studio3-home" in (props as object)) h.roots.push(props as Record<string, unknown>);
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
// The rhythm activity's creation kind follows the Next games switch (dance with Hero Band).
vi.mock("../studioNextFlag", async (original) => ({ ...(await original<typeof import("../studioNextFlag")>()), studioNextFlagOn: () => h.band }));
vi.mock("../StudioActivityArt", () => ({ StudioActivityArt: ({ id }: { id: string }) => <i data-activity-art={id} /> }));
vi.mock("../../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../../../../lib/timeOfDay", () => ({ bedtimeDoorOpen: () => h.evening }));
vi.mock("../../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => h.books }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: (n: string) => h.sfx(n), kidSay: (...a: unknown[]) => h.say(...a), kidHush: vi.fn() }));
vi.mock("../../kidPrefetch", () => ({ prefetchKidSurfaces: () => undefined }));
vi.mock("../../HoldExitButton", () => ({ HoldExitButton: () => null }));
vi.mock("../../hero/HeroFigure", () => ({ HeroFigure: () => null }));
vi.mock("../../../ui/ArborMascot", () => ({ ArborMascot: () => <i data-mascot="" /> }));
vi.mock("../useStudioHero", () => ({ useStudioHero: () => h.hero }));
vi.mock("../StudioPortrait", () => ({ StudioPortrait: () => <i data-portrait="" /> }));
vi.mock("../StudioSprout", () => ({ StudioSprout: () => null }));

import Studio3Home from "./Studio3Home";
import { peekStudio3Resume, spendStudio3Resume } from "./studio3Continue";
import StudioHome from "../StudioHome";
import { QUEST_CHOICES, QUEST_STEPS, STUDIO_QUEST_ID } from "../studioProgress";
import { studioCopy, studioHomeCopy } from "../studioCopy";
import { studio3Copy } from "./studio3Copy";
import { originName } from "./studio3Origin";
import { studio3SheetSections } from "./studio3Rooms";
import { STUDIO_V2_WORLDS, isStudioMakerId, studioMenuActivities } from "../studioCatalog";
import { translate } from "../../../../lib/i18n";
import { sneakFreezeFlagOn } from "../../kidWorlds";
import { readFileSync } from "node:fs";
import path from "node:path";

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
const childFacing = (html: string) => [strip(html), ...[...html.matchAll(/\s(?:aria-label|title|alt|aria-valuetext)="([^"]*)"/g)].map((m) => m[1].replace(/&[a-z#0-9]+;/gi, " "))].join(" ");

beforeEach(() => {
  h.rows = []; h.quest = []; h.made = []; h.madeState = { confirmed: true, error: false, current: true }; h.age = 4; h.band = false; h.books = []; h.evening = false; h.lang = "en"; h.buttons = []; h.roots = []; h.loaded = { books: true, studioQuestProgress: true };
  h.hero = { name: "Noa", sheet: null, url: "/portrait.png" };
  h.upsert.mockReset(); h.upsert.mockImplementation(async () => {}); h.sfx.mockClear(); h.say.mockClear();
});
afterEach(() => { vi.useRealTimers(); });

describe("3.0 valley: Everyday Plan rail (checklist #5, #6, #7)", () => {
  it("no plan: no plan line and no plan control", () => {
    const html = valley();
    expect(html).not.toContain("data-s3-plan-line");
    expect(html).not.toContain("data-kid-plan-bubble");
    expect(html).not.toContain("data-kid-plan-open");
    expect(html).not.toContain("data-kid-plan-tried");
  });

  it("a running plan offers the book and try without displaying the private title or step", () => {
    h.rows = [plan]; h.books = [entry];
    const html = valley();
    expect(html).toContain('data-s3-hint="plan"');
    expect(html).toContain('data-studio3-play="plan"');
    expect(strip(html)).not.toContain(def.title.en);
    expect(strip(html)).toContain("Want to read our plan?");
    expect(childFacing(html)).not.toContain("toilet");
    expect(html.match(/data-kid-plan-open=""/g)).toHaveLength(1);
    // A2: the visible label is short so it never wraps on a phone; its full name stays its accessible name.
    expect(html).toContain('aria-label="Open my book"');
    expect(strip(html)).toContain("My book");
    expect(html).toContain('data-kid-plan-tried=""');
    expect(strip(html)).toContain("I tried!");
    expect(html).not.toContain("data-studio3-continue"); // one white second choice at a time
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

  // DUP-10: the write itself (one sparse day key once a day, a pending double tap, retry, an
  // ownership change) is the shared hook's and is tested there (useStudioPlanRail.test.ts). The
  // valley only renders the hook's state and hands its button the hook's handler.
  it("I tried! renders the shared hook's state: ready, then done tonight after a try", () => {
    h.rows = [plan]; h.books = [entry];
    const ready = valley();
    expect(ready).toContain('data-kid-plan-tried=""');
    expect(ready).toContain('aria-pressed="false"');
    expect(strip(ready)).toContain("I tried!");
    expect(typeof button("data-kid-plan-tried")!.onClick).toBe("function");
    h.rows = [recordTry(plan, new Date())]; h.buttons = [];
    const done = valley();
    expect(done).toContain('data-kid-plan-tried="tonight"');
    expect(done).toContain('aria-pressed="true"');
    expect(strip(done)).toContain("I tried tonight!");
  });

  it("the valley and the legacy home render the same I tried! control (one shared hook)", () => {
    h.rows = [plan]; h.books = [entry];
    const pick = (html: string) => /<button[^>]*data-kid-plan-tried[^>]*>/.exec(html)?.[0].match(/(?:aria-pressed|data-kid-plan-tried)="[^"]*"/g);
    expect(pick(valley())).toEqual(pick(legacyHome()));
    expect(h.upsert).not.toHaveBeenCalled(); // rendering never writes
  });

  it("Hebrew: the rail is Hebrew, in the girl's form, with no English and no numeral", () => {
    h.lang = "he"; h.rows = [plan]; h.books = [entry]; h.evening = true;
    const html = valley();
    expect(html).toContain('dir="rtl"');
    expect(childFacing(html)).not.toContain(def.title.he);
    expect(childFacing(html)).not.toContain("שירותים");
    expect(strip(html)).toContain("רוצה לקרוא את התוכנית שלנו?");
    expect(html).toContain('aria-label="לפתוח את הספר שלי"');
    expect(strip(html)).toContain("הספר שלי");
    expect(strip(html)).toContain("ניסיתי!");
    expect(strip(html)).not.toMatch(/Tonight|I tried|MY PLAN|Open my book/);
    expect(childFacing(html)).not.toMatch(/\d/);
  });
});

describe("3.0 valley: nothing jumps when late data arrives (A2)", () => {
  const openSheet = (html: string) => /<div class="s3-band" data-world="([^"]+)" data-open/.exec(html)?.[1];
  it("the same sheet is open before and after the plan, a creation and the quest arrive", () => {
    h.rows = [plan]; h.books = [entry]; h.made = [CLOTH];
    h.loaded = { books: false, studioQuestProgress: false, studioCreations: false };
    const pending = valley();
    expect(pending).not.toContain("data-kid-plan-tried");
    expect(pending).not.toContain("data-studio3-continue");
    const first = openSheet(pending);
    expect(first).toBe("toybox");
    h.loaded = { books: true, studioQuestProgress: true, studioCreations: true };
    const plannedHome = valley();
    expect(plannedHome).toContain('data-s3-hint="plan"');
    expect(openSheet(plannedHome)).toBe(first);
    h.rows = [];
    const madeHome = valley();
    expect(madeHome).toContain('data-studio3-continue="textile"');
    expect(openSheet(madeHome)).toBe(first);
  });
  it("exactly one sheet is open, and Play, the line and the open sheet name one thing", () => {
    for (const age of [4, 6, 9]) {
      h.age = age;
      const html = valley();
      expect(html.match(/data-open="true"/g), String(age)).toHaveLength(1);
      expect(html.match(/data-suggested="true"/g), String(age)).toHaveLength(1);
      expect(/data-studio3-play="([^"]+)"/.exec(html)![1]).toBe(/data-s3-hint="([^"]+)"/.exec(html)![1]);
    }
  });
});

describe("3.0 valley: quest entry (checklist #8)", () => {
  const steps = (n: number) => QUEST_STEPS.slice(0, n).map((step) => ({ id: `${STUDIO_QUEST_ID}:${step}`, questId: STUDIO_QUEST_ID, step, choice: QUEST_CHOICES[step][0] }));
  /** What a tap on the friend offers next, from the home as it first stands. */
  const nextIdea = () => { h.buttons = []; h.say.mockClear(); const html = valley(); (h.buttons.find((b) => b.className === "s3-home__hero") as { onClick: () => void }).onClick(); return { html, said: h.say.mock.calls.at(-1)![1] }; };
  it("an unfinished corner is the very next idea, EN and HE, at every step", () => {
    for (const lang of ["en", "he"] as const) for (const n of [0, 2]) {
      h.lang = lang; h.quest = steps(n);
      const { html, said } = nextIdea();
      expect(said, `${lang} ${n}`).toBe(studio3Copy(lang).sprout.quest);
      expect(childFacing(html)).not.toMatch(/\d/);
    }
  });
  it("Play on that idea opens the corner (the hint carries onQuest)", () => {
    const src = readFileSync(path.join(__dirname, "Studio3Home.tsx"), "utf8");
    expect(src).toMatch(/standing\.splice\(1, 0, \{ key: "quest", line: copy\.sprout\.quest, room: "cozy", go: onQuest \}\)/);
  });
  it("P0 age eligibility: where Cozy World is hidden, the cozy quest is not offered, EN and HE", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang; h.buttons = []; h.say.mockClear();
      const html = valley({ rooms: ["toybox", "story"] });
      expect(html).not.toContain('data-s3-hint="quest"');
      (h.buttons.find((b) => b.className === "s3-home__hero") as { onClick: () => void }).onClick();
      expect(h.say.mock.calls.at(-1)![1]).not.toBe(studio3Copy(lang).sprout.quest);
    }
  });
  it("while the quest loads, and once it is finished, it is not an idea (My creations keeps the finished corner)", () => {
    h.loaded.studioQuestProgress = false;
    expect(nextIdea().said).not.toBe(studio3Copy("en").sprout.quest);
    h.loaded.studioQuestProgress = true; h.quest = steps(4);
    expect(nextIdea().said).not.toBe(studio3Copy("en").sprout.quest);
    const page = readFileSync(path.join(__dirname, "..", "StudioCollection.tsx"), "utf8");
    expect(page).toContain("const open = isQuest ? onQuest");
  });
});

describe("3.0 valley: hero fallback (checklist #2)", () => {
  it("no hero: the open world's friend stands there, one greeting, EN and HE", () => {
    h.hero = { name: "Noa", sheet: null, url: null };
    const html = valley();
    expect(html).toContain('data-avatar-source="mascot"');
    expect(html).toMatch(/class="s3-home__pal" src="\/visuals\/studio-v2\/makers\/kit-pep-playful-480\.webp"/);
    expect(html).not.toContain("data-portrait");
    expect(strip(html)).toContain("Hi Noa!");
    expect(strip(html)).not.toContain("Hi! I’m Sprout. Let’s play!");
    expect(strip(html)).not.toContain("A place for your hero");
    h.lang = "he";
    const he = strip(valley());
    expect(he).toContain(studio3Copy("he").hello("Noa"));
    expect(he).not.toContain("היי! אני נבט. בואו נשחק!");
    expect(he.replace(/Noa/g, "")).not.toMatch(/[A-Za-z]{3}/);
  });
  it("a portrait hero shows the portrait, not the mascot", () => {
    const html = valley();
    expect(html).toContain('data-avatar-source="current-portrait"');
    expect(html).toContain("data-portrait");
    expect(html).not.toContain("s3-home__pal");
  });
});

const row = (creation: Record<string, unknown>) => ({ id: String(creation.kind), ownerId: "local-sandbox", childId: "kid", creation });
const CLOTH = row({ kind: "textile", cloth: "linen", motifs: [{ flower: "daisy", cell: 0, thread: 0 }] });
const CORNER = row({ kind: "corner", layout: ["cushion", null, null, null, null, null], light: "day", scene: "garden" });
const TUNE = row({ kind: "melody", notes: [0, 1, 2], tempo: 760 });
const DANCE = row({ kind: "dance", moves: [0, null, 1, null, 2, null, 3, null], tempo: 500 });
const BOWL = row({ kind: "bowl", glaze: "celadon", pattern: 0, seams: [0, 1, 2, 3] });
describe("3.0 valley: Continue my creation (BP H6) as the white second choice", () => {
  it("no creation: no Continue", () => {
    const html = valley();
    expect(html).not.toContain("data-studio3-continue");
  });
  it("a confirmed creation is offered (EN and HE), never says saved, and opens its maker", () => {
    h.made = [CLOTH];
    const onActivity = vi.fn(), onCollection = vi.fn();
    const html = valley({ onActivity, onCollection });
    expect(html).toContain('data-studio3-continue="textile"');
    expect(html).toContain('aria-label="Continue my creation"');
    expect(html).toContain('aria-description="My cloth is waiting."');
    expect(strip(html)).toContain("Continue");
    expect(html).toContain("/visuals/studio-v2/colour/toy-embroidery.webp"); // the maker's own toy
    expect(html).not.toContain('data-studio3-play="continue"'); // Play stays the open sheet's invitation
    expect(childFacing(html)).not.toMatch(/\bsaved\b|\d/i);
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenCalledWith("stitch-garden");
    expect(onCollection).not.toHaveBeenCalled();
    h.lang = "he";
    const he = valley();
    expect(he).toContain('aria-label="ממשיכים ביצירה שלי"');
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
  it("a bowl is never offered (Mend the Bowl does not reopen it)", () => {
    h.made = [BOWL];
    const html = valley();
    expect(html).not.toContain("data-studio3-continue");
  });
  it("the rhythm activity's own kind only: a tune without Hero Band, a dance with it", () => {
    h.age = 6;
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
    spendStudio3Resume();
    h.made = [CORNER];
    const onActivity = vi.fn();
    valley({ onActivity });
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenCalledWith("calm-builder");
    expect(peekStudio3Resume("calm-builder")).toBe(true);
    spendStudio3Resume();
    h.age = 6; h.buttons = []; h.band = true; h.made = [DANCE];
    valley({ onActivity });
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenLastCalledWith("rhythm-garden");
    expect(peekStudio3Resume("rhythm-garden")).toBe(true);
    spendStudio3Resume();
    // Without onActivity (My creations opens instead) no hint is left behind.
    h.buttons = [];
    valley({});
    button("data-studio3-continue")!.onClick();
    expect(peekStudio3Resume("rhythm-garden")).toBe(false);
  });
  it("filters both the card and the guide by the sitting, even when the maker fits the child", () => {
    h.age = 6;
    h.made = [CLOTH, TUNE];
    const sound = valley({ rooms: ["sound"] });
    expect(sound).toContain('data-studio3-continue="melody"');
    expect(sound).not.toContain(studio3Copy("en").today.waiting.textile);
    const story = valley({ rooms: ["story"] });
    expect(story).not.toContain("data-studio3-continue");
    expect(story).not.toContain('data-studio3-play="continue"');
    h.rows = [plan];
    h.buttons = [];
    valley({ rooms: ["story"] });
    (h.buttons.find((b) => b.className === "s3-home__hero") as { onClick: () => void }).onClick();
    expect(h.say.mock.calls.at(-1)?.[1]).toBe(studio3Copy("en").sprout.rooms.story);
    h.age = 5; h.rows = []; h.made = [TUNE];
    expect(valley()).not.toContain("data-studio3-continue");
  });
  it("several creations: textile, then bottle, then corner, then the tune", () => {
    h.made = [TUNE, CORNER, CLOTH];
    expect(valley()).toContain('data-studio3-continue="textile"');
    h.made = [TUNE, CORNER];
    expect(valley()).toContain('data-studio3-continue="corner"');
  });
  it("an activity this child is not offered (age) is not offered back", () => {
    h.age = 2;
    h.made = [CLOTH];
    const html = valley({ rooms: ["toybox", "story", "cozy"] });
    expect(html).not.toContain("data-studio3-continue");
    expect(valley()).not.toContain("data-studio3-continue");
  });
  it("while creations load, no Continue is drawn", () => {
    h.made = [CLOTH];
    h.loaded = { books: true, studioQuestProgress: true, studioCreations: false };
    const html = valley();
    expect(html).not.toContain("data-studio3-continue");
  });
  it("the primary action follows the discreet plan invitation, then the guide offers a waiting creation", () => {
    h.rows = [plan];
    h.made = [CLOTH];
    const onActivity = vi.fn(), onOpenBook = vi.fn();
    h.books = [entry];
    const html = valley({ onActivity, onOpenBook });
    expect(html).toContain("data-kid-plan-tried");
    expect(html).not.toContain("data-studio3-continue");
    // The title and private steps stay in the plan reader.
    expect(html).toContain("data-s3-plan-line");
    expect(html).toContain('data-studio3-play="plan"');
    button("data-studio3-play")!.onClick();
    expect(onOpenBook).toHaveBeenCalledWith(plan.bookId);
    expect(onActivity).not.toHaveBeenCalled();
    (h.buttons.find((b) => b.className === "s3-home__hero") as { onClick: () => void }).onClick();
    expect(h.say.mock.calls.at(-1)?.[1]).toBe(studio3Copy("en").today.waiting.textile);
  });
});

describe("3.0 valley: one primary, Play (KS3-I A5)", () => {
  const actionButtons = (html: string) => html.match(/class="[^"]*\bstudio-v2__action-button\b[^"]*"/g)?.length ?? 0;
  it("no creation: Play goes where the open sheet says (a room)", () => {
    const onRoom = vi.fn();
    const html = valley({ onRoom });
    expect(html).toContain('data-studio3-play="toybox"');
    expect(html).toContain('data-s3-hint="toybox"');
    button("data-studio3-play")!.onClick();
    expect(onRoom).toHaveBeenCalledWith("toybox");
    h.lang = "he";
    expect(childFacing(valley())).not.toMatch(/\d/);
  });
  it("a creation: Continue opens it, Play keeps the open sheet's own invitation", () => {
    h.made = [CLOTH];
    const onRoom = vi.fn(), onActivity = vi.fn();
    const html = valley({ onRoom, onActivity });
    expect(html).toContain('data-studio3-play="toybox"');
    button("data-studio3-continue")!.onClick();
    expect(onActivity).toHaveBeenCalledWith("stitch-garden");
    button("data-studio3-play")!.onClick();
    expect(onRoom).toHaveBeenCalledWith("toybox");
  });
  it("a child with no hero: the hint from the first paint, one friend", () => {
    h.hero = { name: "Noa", sheet: null, url: null };
    const html = valley();
    expect(html).toContain("data-s3-hint");
    expect(html.match(/s3-home__pal/g)).toHaveLength(1);
  });
  it("exactly one dark primary on the valley: no plan, a plan, a creation; Make is a dock destination", () => {
    expect(actionButtons(valley())).toBe(1);
    h.rows = [plan]; h.books = [entry];
    expect(actionButtons(valley())).toBe(1);
    h.made = [CLOTH];
    expect(actionButtons(valley())).toBe(1);
    h.rows = [];
    const html = valley();
    expect(actionButtons(html)).toBe(1);
    expect(html.match(/data-studio3-make/g)?.length).toBe(1);
    expect(html).toMatch(/class="s3-dock__mini" data-studio3-make=""/);
    expect(html.match(/data-studio3-play=/g)).toHaveLength(1);

  });
});

describe("3.0 valley: one tap-sound seam (KS3-I A10)", () => {
  it("the root makes the tap sound for an enabled button; no button wires its own", () => {
    valley();
    const down = h.roots[0].onPointerDownCapture as (e: { target: unknown }) => void;
    down({ target: { closest: (sel: string) => (sel === "button:not([disabled])" ? {} : null) } });
    expect(h.sfx).toHaveBeenCalledWith("tap");
    h.sfx.mockClear();
    down({ target: { closest: () => null } });
    expect(h.sfx).not.toHaveBeenCalled();
    const src = readFileSync(path.join(__dirname, "Studio3Home.tsx"), "utf8");
    expect(src).not.toContain('kidSfx("tap")');
  });
  it("I tried! makes no tap sound (its cheer is the saved acknowledgement's, kids-plan-save-browser)", () => {
    h.rows = [plan]; h.books = [entry];
    valley();
    const down = h.roots[0].onPointerDownCapture as (e: { target: unknown }) => void;
    down({ target: { closest: (sel: string) => (sel === "[data-kid-plan-tried]" || sel === "button:not([disabled])" ? {} : null) } });
    expect(h.sfx).not.toHaveBeenCalled();
  });
});

describe("3.0 valley: the dock (KS3-I A4/A5)", () => {
  it("four fixed destinations, no duplicate guide action or index, EN and HE", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = valley();
      const dock = html.slice(html.indexOf('class="s3-dock"'));
      const buttons = [...dock.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => strip(m[1]).replace(/\s+/g, " ").trim());
      const c = studio3Copy(lang);
      expect(buttons).toEqual(lang === "he" ? ["משחקים", "ליצור", "ספרים", "שלי"] : ["Games", "Make", "Books", "Mine"]);
      expect(dock).toContain(`aria-label="${c.dock.read}"`); // the destination's one full name
      expect(dock).not.toContain("data-studio3-play");
      expect(dock).toContain("data-studio3-read");
      expect(dock).toContain("data-studio-open-collection");
      expect(dock).toContain(studioCopy(lang).collection);
      expect(dock).toContain(kidSessionCopy(lang).dock.make);
      expect(dock).toContain(c.dock.all);
      expect(html.match(/data-studio3-all=/g)).toHaveLength(1);
      expect(html.match(/data-studio3-play=/g)).toHaveLength(1);
      expect(html.slice(0, html.indexOf("</nav>"))).not.toContain("data-studio3-all");
    }
  });
  it("one name per destination: My creations and My books read the same everywhere, EN and HE", () => {
    const want = { en: "My creations", he: "היצירות שלי" } as const;
    for (const lang of ["en", "he"] as const) {
      expect(studioCopy(lang).collection).toBe(want[lang]);
      expect(originName({ kind: "collection" }, lang)).toBe(want[lang]);
      expect(studio3Copy(lang).dock.read).toBe(translate(lang, "kidBooks.title"));
      expect(studio3Copy(lang).dock).not.toHaveProperty("mine");
      expect(studio3Copy(lang).dock).not.toHaveProperty("make");
      expect(studio3Copy(lang).dock).not.toHaveProperty("allTitle");
    }
    // The collection page's (screen-reader) heading is the same word; the bar shows it.
    const page = readFileSync(path.join(__dirname, "..", "StudioCollection.tsx"), "utf8");
    expect(page).toContain('data-studio-collection-title="">{names.collection}</h1>');
    expect(JSON.stringify([studioCopy("en"), studioCopy("he")])).not.toMatch(/My keepsakes/);
  });
});

describe("3.0 valley: All games is a picture index of the rooms (KS3-I A1)", () => {
  it("the dock keeps a single index for each picker, books and creations when open", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      for (const initialSheetOpen of [false, true]) {
        const html = valley({ initialSheetOpen });
        expect(html).not.toContain("data-s3-index");
        expect(html.match(/aria-controls="s3-all-games"/g)).toHaveLength(1);
        expect(html.match(/aria-controls="s3-make"/g)).toHaveLength(1);
        expect(html).toContain(`aria-expanded="${initialSheetOpen}" aria-controls="s3-all-games"`);
        expect(html).toContain("data-studio3-read");
        expect(html).toContain("data-studio-open-collection");
      }
    }
  });
  it("Make offers only the sitting's makers and creation games, with its own Back destination", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      h.age = 6;
      h.buttons = [];
      const onActivity = vi.fn(), onGarage = vi.fn();
      const rooms = ["toybox", "cozy"] as const;
      const html = valley({ rooms, onActivity, onGarage, initialMakeOpen: true });
      expect(html).toContain('id="s3-make"');
      expect(html).not.toContain('id="s3-all-games"');
      const tiles = [...html.matchAll(/data-studio3-sheet-tile="([^"]+)"/g)].map((m) => m[1]);
      expect(tiles).toEqual(expect.arrayContaining(["chaos-garage", "stitch-garden", "calm-builder"]));
      expect(tiles.every(id => isStudioMakerId(id) || id === "chaos-garage" || id === "calm-builder")).toBe(true);
      expect(html).not.toContain('data-studio3-sheet-room="story"');
      for (const id of ["chaos-garage", "stitch-garden"]) {
        (h.buttons.find(b => b["data-studio3-sheet-tile"] === id) as { onClick: () => void }).onClick();
      }
      expect(onActivity).toHaveBeenCalledWith("stitch-garden", { kind: "make" });
      expect(onGarage).toHaveBeenCalledWith({ kind: "make" });
      const cozy = valley({ rooms: ["cozy"], initialMakeOpen: true });
      expect(cozy).toContain('data-studio3-sheet-tile="stitch-garden"');
      expect(cozy).not.toContain('data-studio3-sheet-tile="chaos-garage"');
    }
  });
  it("keeps the direct bridge invitation only when the sheet offers Sneak & Freeze", () => {
    h.age = 6;
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      h.buttons = [];
      const onActivity = vi.fn();
      const offered = valley({ rooms: ["trail"], onActivity });
      expect(offered).toContain('data-s3-hint="sneak"');
      expect(offered).toContain('data-studio3-play="sneak"');
      button("data-studio3-play")!.onClick();
      expect(onActivity).toHaveBeenCalledWith("sneak");
      expect(valley({ rooms: ["story"], onActivity })).not.toContain('data-s3-hint="sneak"');
    }
  });
  it("a Story-only sitting at nine keeps Echo Heist and no maker index", () => {
    h.age = 9;
    const story = valley({ initialSheetOpen: true, rooms: ["story"] });
    expect(story).toContain('data-horizon-game="echo-heist"');
    expect(story).not.toContain("data-studio3-make");
    expect(valley({ initialMakeOpen: true, rooms: ["story"] })).not.toContain('id="s3-make"');
  });
  it("a sitting with books and no games cannot restore an empty sheet", () => {
    const html = valley({ initialSheetOpen: true, rooms: [] });
    expect(html).toContain("data-studio3-read");
    expect(html).not.toContain("data-studio3-all");
    expect(html).not.toContain("data-s3-index");
    expect(html).not.toContain('id="s3-all-games"');
  });
  it("closed by default; initialSheetOpen opens it (Back from a sheet tile reopens it)", () => {
    expect(valley()).not.toContain('id="s3-all-games"');
    expect(valley({ initialSheetOpen: true })).toContain('id="s3-all-games"');
  });
  it("sheet = room spots + garage = menu + garage, for every band, EN and HE; no world doors or names", () => {
    for (const age of [2, 3, 4, 5, 6, 9]) for (const lang of ["en", "he"] as const) {
      h.age = age; h.lang = lang;
      const html = valley({ initialSheetOpen: true });
      const tiles = [...html.matchAll(/data-studio3-sheet-tile="([^"]+)"/g)].map((m) => m[1]);
      const child = { id: "kid", name: "Noa", gender: "girl", age, languages: ["English"] } as never;
      // KS-01 "Age 3–5": three places (Toybox, Story, Cozy); the others are absent, never locked.
      const sections = studio3SheetSections(child, lang, { sneakEnabled: sneakFreezeFlagOn() }).filter((sec) => roomsForAge(child).includes(sec.room));
      const featured = [...html.matchAll(/data-horizon-game="([^"]+)"/g)].map(m => m[1]);
      expect(featured).toEqual(sections.flatMap(({ room }) => horizonFor(child, [room]).map(g => g.id)));
      expect([...tiles, ...featured].sort()).toEqual(sections.flatMap((sec) => sec.tiles.map((t) => t.kind === "activity" ? t.id : "chaos-garage")).sort());
      expect([...html.matchAll(/data-studio3-sheet-room="([^"]+)"/g)].map((m) => m[1])).toEqual(sections.map(sec => sec.room));
      const menu = STUDIO_V2_WORLDS.flatMap((world) => studioMenuActivities(world, child, lang, undefined, { sneakEnabled: sneakFreezeFlagOn() }).map((a) => a.id as string));
      if (age >= 6) expect(new Set([...tiles, ...featured]), `${age} ${lang}`).toEqual(new Set([...menu, "chaos-garage"]));
      else {
        expect(new Set([...menu, "chaos-garage"]), `${age} ${lang}`).toEqual(new Set([...menu, "chaos-garage", ...tiles, ...featured]));
        expect([...html.matchAll(/data-studio3-sheet-room="([^"]+)"/g)].map((m) => m[1]).every((r) => ["toybox", "story", "cozy"].includes(r)), `${age} ${lang}`).toBe(true);
      }
      expect(html).not.toContain("data-studio3-world");
      const text = strip(html.slice(html.indexOf('id="s3-all-games"')));
      for (const w of Object.values(studioCopy(lang).worlds)) {
        const roomOrActivity = [...Object.values(studio3Copy(lang).rooms).map((r) => r.title), ...Object.values(studioCopy(lang).activities).map((a) => a.title)];
        if (roomOrActivity.includes(w.title)) continue; // a shared word is a room's or an activity's own name
        expect(text, `${age} ${lang}: world title ${w.title}`).not.toContain(w.title);
      }
      expect(html.match(/data-mascot|data-portrait/g)?.length ?? 0).toBeLessThanOrEqual(1);
    }
  });
  it("a tile opens its activity from the sheet; the garage tile opens Chaos Garage from the sheet", () => {
    const onActivity = vi.fn(), onGarage = vi.fn();
    valley({ initialSheetOpen: true, onActivity, onGarage });
    const tile = h.buttons.find((b) => typeof b["data-studio3-sheet-tile"] === "string" && b["data-studio3-sheet-tile"] !== "chaos-garage") as { onClick: () => void; "data-studio3-sheet-tile": string };
    tile.onClick();
    expect(onActivity).toHaveBeenCalledWith(tile["data-studio3-sheet-tile"], { kind: "allGames" });
    (h.buttons.find((b) => b["data-studio3-sheet-tile"] === "chaos-garage") as { onClick: () => void }).onClick();
    expect(onGarage).toHaveBeenCalledWith({ kind: "allGames" });
  });
  it("every poster shows its name and describes itself, the close button is named (EN and HE), and no digit", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = valley({ initialSheetOpen: true });
      const sheet = html.slice(html.indexOf(">", html.indexOf('id="s3-all-games"')) + 1);
      const tiles = [...sheet.matchAll(/<button[^>]*class="s3-tile"[^>]*>([\s\S]*?)<\/button>/g)];
      expect(tiles.length, lang).toBeGreaterThan(5);
      for (const m of tiles) { expect(strip(m[1]).trim().length, lang).toBeGreaterThan(0); expect(m[0], lang).toMatch(/aria-description="[^"]+"/); }
      expect(sheet, lang).toMatch(new RegExp(`class="s3-sheet__close" aria-label="${studio3Copy(lang).dock.close}"`));
      expect(childFacing(sheet)).not.toMatch(/\d/);
    }
  });
});

describe("3.0 valley: the greeting and the hero's tap speak (KS3-I A7)", () => {
  it("a hero tap says the next suggestion aloud for every avatar (the one guide), EN and HE", () => {
    for (const hero of [{ name: "Noa", sheet: null, url: "/portrait.png" }, { name: "Noa", sheet: null, url: null }]) for (const lang of ["en", "he"] as const) {
      h.hero = hero; h.lang = lang; h.buttons = []; h.say.mockClear();
      valley();
      (h.buttons.find((b) => b.className === "s3-home__hero") as { onClick: () => void }).onClick();
      const said = h.say.mock.calls.at(-1)!;
      expect(said[0]).toBe("kid");
      expect([...Object.values(studio3Copy(lang).sprout.rooms), studio3Copy(lang).sprout.quest]).toContain(said[1]);
      expect(said[2]).toBe(lang);
    }
  });
  it("a child with no hero: each tap on the friend moves the idea on (and Play with it)", () => {
    h.hero = { name: "Noa", sheet: null, url: null };
    valley();
    const hero = () => h.buttons.find((b) => b.className === "s3-home__hero") as { onClick: () => void };
    hero().onClick();
    expect(h.say.mock.calls.at(-1)![1]).toBe(studio3Copy("en").sprout.quest);
    // A static render keeps no state, so read the handler's intent from the source instead.
    const src = readFileSync(path.join(__dirname, "Studio3Home.tsx"), "utf8");
    expect(src).toMatch(/const onHeroTap = \(\) => \{[^}]*kidSay\(childProfile\.id, nextHint\(\), lang\)/);
  });
  it("the greeting is spoken once per visit, the same hello the header shows", () => {
    const src = readFileSync(path.join(__dirname, "Studio3Home.tsx"), "utf8");
    // The guard is the overlay's (one per Kid Mode sitting), so Back to the valley does not greet again.
    expect(src).toContain("const greeted = visitGreeted ?? mountGreeted;");
    const overlay = readFileSync(path.join(__dirname, "../../KidModeOverlay.tsx"), "utf8");
    expect(overlay).toContain("visitGreeted={homeGreetedRef}");
    expect(src).toContain("if (greeted.current || handedOver) return;");
    expect(src).toContain("greeted.current = true;");
    expect(src).toContain("kidSay(childProfile.id, copy.hello(name), lang)");
    // the static render speaks nothing (effects run only on mount in a browser)
    valley();
    expect(h.say).not.toHaveBeenCalled();
  });
  it("after Sprout's hand-over the valley does not say hello again: its header reads 'Where to?', EN and HE", () => {
    const overlay = readFileSync(path.join(__dirname, "../../KidModeOverlay.tsx"), "utf8");
    expect(overlay).toContain("handedOver={handedOver}");
    for (const hero of [{ name: "Dylan", sheet: null, url: "/portrait.png" }, { name: "Dylan", sheet: null, url: null }]) for (const lang of ["en", "he"] as const) {
      h.hero = hero; h.lang = lang;
      const before = strip(valley());
      expect(before, lang).toContain(studio3Copy(lang).hello("Dylan"));
      const html = valley({ handedOver: true });
      const text = strip(html);
      expect(html, lang).toContain('data-s3-title="where-to"');
      expect(text, lang).toContain(studio3Copy(lang).mapTitle);
      expect(text, lang).not.toContain(studio3Copy(lang).hello("Dylan"));
      // No second hello from the terrace Sprout either.
      expect(text, lang).not.toContain(studioHomeCopy(lang).sproutHello);
    }
  });
});

describe("P0 age eligibility (6 Dec 2026): no room card or Sprout suggestion leads to a dead end", () => {
  it("from 9 the three arcade rooms open, with Chaos Garage still in Toybox", () => {
    for (const lang of ["en", "he"] as const) {
      h.age = 9; h.lang = lang;
      const html = valley({ initialSheetOpen: true });
      expect([...html.matchAll(/data-studio3-portal="([^"]+)"/g)].map((m) => m[1]), lang).toEqual(["toybox", "story", "trail"]);
      expect([...html.matchAll(/data-studio3-sheet-room="([^"]+)"/g)].map((m) => m[1]), lang).toEqual(["toybox", "story", "trail"]);
      expect([...html.matchAll(/data-studio3-sheet-tile="([^"]+)"/g)].map((m) => m[1]), lang).toEqual(["chaos-garage"]);
      expect([...html.matchAll(/data-horizon-game="([^"]+)"/g)].map(m => m[1]), lang).toEqual(["flip-fever", "echo-heist", "skyshift"]);
      expect(html).toContain('data-s3-places="3"');
      expect(html).toContain("data-studio3-make");
    }
  });
  it("ages 6–8 keep all five places and ages 3–5 keep Toybox, Story and Cozy (not widened)", () => {
    h.age = 6;
    expect([...valley().matchAll(/data-studio3-portal="([^"]+)"/g)].map((m) => m[1])).toEqual(["toybox", "story", "sound", "trail", "cozy"]);
    h.age = 5;
    expect([...valley().matchAll(/data-studio3-portal="([^"]+)"/g)].map((m) => m[1])).toEqual(["toybox", "story", "cozy"]);
  });
});
