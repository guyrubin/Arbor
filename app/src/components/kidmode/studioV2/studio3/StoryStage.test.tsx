/** KS-05 Story Stage (KIDS-07): the rendered stage in English and Hebrew. Synthetic child only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", age: 4, owner: "local-sandbox" as string | null }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Dylan Example", gender: "boy", age: h.age, birthDate: new Date(Date.UTC(2026 - h.age, 0, 1)).toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (k: string) => k }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {}, kidHush: () => undefined }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));

import StoryStage, { showReduce, STORY_STAGE_BOAT, STORY_STAGE_WATCH } from "./StoryStage";
import { STAGE_START, encodeStageDraft, writeStageDraft, stageReadingOrder, stageReduce, stageWithBook, stageWithMoment, stageWithScene, storyStageCopy, type StageState } from "./storyStageModel";
import { FOREST_STORIES } from "../games/adventures/forestStories";
import { STUDIO3_CAST, STUDIO3_STAGE, studio3Host } from "../../../../lib/studio3Art";
import { originWords } from "./studio3Origin";
import { stagePropSpots } from "../games/makers/clayTheatre/clayTheatreRules";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "..", "..", "..", "..", "..", "public");
const noop = () => {};
/** `null`: no initial stage (the child's saved one, or empty); `books: false`: no books door;
 *  `fromBooks`: the child arrived from My books; `back`: the real origin's Back words. */
const render = (initial: StageState | null = STAGE_START, { books = true, fromBooks = true, back = undefined as string | undefined, book = false, bookTitle = undefined as string | undefined } = {}) =>
  renderToStaticMarkup(<StoryStage ownerUid={h.owner} onActivity={noop} onBooks={books ? noop : undefined} fromBooks={fromBooks} onBook={book ? noop : undefined} bookTitle={bookTitle} back={back ? { label: back, onBack: noop } : undefined} initial={initial ?? undefined} />);

// These synthetic birthdays are relative to 2026. Keep the age bands stable across New Year.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => { vi.useRealTimers(); });

beforeEach(() => { h.lang = "en"; h.age = 4; h.owner = "local-sandbox"; });

describe("StoryStage render", () => {
  it("lets a child revisit the last line without undoing their set or replaying the curtain", () => {
    const state = stageReduce(stageWithScene(STAGE_START, { story: "picnic", action: "help" }), { type: "act" });
    const opening = { state, beat: 0, shows: 1, cue: 1 };
    expect(showReduce(opening, { type: "previous" })).toBe(opening);
    const next = showReduce(opening, { type: "next", lang: "en" });
    expect(next.beat).toBe(1);
    expect(showReduce(next, { type: "previous" })).toEqual({ ...opening, cue: 3 });
    expect(render(state)).toContain("Previous line");
    h.lang = "he";
    expect(render(state)).toContain("לשורה הקודמת");
  });

  it("empty: three spots, six props in the tray, Undo and Act it out off, Make a puppet on", () => {
    const html = render();
    expect(html).toContain('data-studio3-stage="empty"');
    expect(html.match(/data-stage-spot="/g)).toHaveLength(3);
    expect(html.match(/data-stage-tray="/g)).toHaveLength(6);
    expect(html).toMatch(/<button[^>]*data-stage-undo=""[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*data-stage-act=""[^>]*disabled=""/);
    expect(html).toContain("data-stage-puppet");
    expect(html).toContain(storyStageCopy("en").say.start);
    expect(html).toContain('dir="ltr"');
  });
  it("acting: the curtain, the placed prop wobbling and the prop's authored part", () => {
    const s = [{ type: "pick", prop: "basket" }, { type: "place", spot: 1 }, { type: "act" }].reduce((a, x) => stageReduce(a, x as never), STAGE_START);
    const html = render(s);
    expect(html).toContain('data-studio3-stage="acting"');
    expect(html).toContain("data-stage-curtain");
    expect(html).toMatch(/data-acting="true"[^>]*><span[^>]*data-stage-prop="basket"/);
    expect(html).toContain(storyStageCopy("en").propActs.basket);
    expect(html).toMatch(/data-stage-tray="basket"[^>]*data-out="true"|data-out="true"[^>]*data-stage-tray="basket"/);
  });
  it("Hebrew: the stage reads RTL, the picture stays LTR, every label is Hebrew", () => {
    h.lang = "he";
    const html = render();
    const he = storyStageCopy("he");
    expect(html).toMatch(/<section[^>]*dir="rtl"/);
    expect(html).toContain('class="s3-stage__plate" dir="ltr"');
    for (const word of [he.undo, he.act, he.puppet, he.say.start, he.propNames.map]) expect(html).toContain(word);
    expect(html).not.toContain(storyStageCopy("en").act);
  });
  it("A2-03 review (I): Hebrew focus and screen-reader order cross the stage right to left, as the show narrates it; the art stays put", () => {
    // Placed left → middle → right, so each spot's name also says which prop it holds.
    const s = [["basket", 0], ["map", 1], ["plant", 2]].reduce((a, [prop, spot]) => stageReduce(stageReduce(a, { type: "pick", prop } as never), { type: "place", spot } as never), STAGE_START);
    const spots = (html: string) => [...html.matchAll(/<button[^>]*data-stage-spot="([a-z]+)"[^>]*style="left:([\d.]+)%/g)].map((m) => [m[1], m[2]]);
    const en = spots(render(s));
    expect(en.map(([k]) => k)).toEqual(["left", "middle", "right"]);
    h.lang = "he";
    const htmlHe = render(s);
    const he = spots(htmlHe);
    // DOM (Tab and swipe) order is the Hebrew reading order...
    expect(he.map(([k]) => k)).toEqual(["right", "middle", "left"]);
    // ...every spot keeps its painted place inside the LTR plate (nothing mirrored)...
    expect(Object.fromEntries(he)).toEqual(Object.fromEntries(en));
    expect(htmlHe).toContain('class="s3-stage__plate" dir="ltr"');
    // ...and the order a screen reader meets the props is the order the show narrates them.
    const stageHe = storyStageCopy("he");
    const labels = [...htmlHe.matchAll(/<button[^>]*data-stage-spot="[a-z]+"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
    const props = labels.map((l) => (["basket", "map", "plant"] as const).find((p) => l.includes(stageHe.propNames[p])));
    const acting = stageReduce(s, { type: "act" } as never);
    expect(props).toEqual(stageReadingOrder(acting, "he"));
  });
  it("under five gets the young (72 px) targets, the same cut as the kid bar (KidModeOverlay: < 60 months)", () => {
    expect(render()).toContain('data-young="true"');
    h.age = 5;
    expect(render()).toContain('data-young="false"');
    h.age = 7;
    expect(render()).toContain('data-young="false"');
  });
  it("one place, one host: the Story room's own host guides the stage (not a second mascot)", () => {
    const html = render();
    const host = studio3Host("story");
    expect(html).toContain(`data-studio3-host="${host.crew}"`);
    expect(html).toContain(host.src480);
    expect(html).not.toContain("arbor-mascot");
  });
  it("KS-05 joins: Watch a story (Story Theater) and Back to the books, in both languages", () => {
    expect(STORY_STAGE_WATCH).toBe("feelings-forest");
    h.age = 6;
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = render();
      expect(html).toContain("data-stage-watch");
      expect(html).toContain("data-stage-books");
      expect(html).toContain(storyStageCopy(lang).watch);
      expect(html).toContain(storyStageCopy(lang).books);
    }
    // without a books door the button is not drawn
    expect(render(STAGE_START, { books: false })).not.toContain("data-stage-books");
  });
  it("Back to the books only when the child came from the books; otherwise the pill names the real origin", () => {
    h.age = 6;
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const room = originWords({ kind: "inRoom", room: "story" }, lang).back;
      const fromRoom = render(STAGE_START, { fromBooks: false, back: room });
      expect(fromRoom).not.toContain("data-stage-books");
      expect(fromRoom).not.toContain(storyStageCopy(lang).books);
      expect(fromRoom).toContain("data-stage-back");
      expect(fromRoom).toContain(`aria-label="${room}"`);
      expect(fromRoom).toContain(storyStageCopy(lang).toRoom);
      const fromBooks = render(STAGE_START, { fromBooks: true, back: room });
      expect(fromBooks).toContain("data-stage-books");
      expect(fromBooks).not.toContain("data-stage-back");
      // not from the books and no origin given: no "back" pill at all, never a false one
      expect(render(STAGE_START, { fromBooks: false })).not.toMatch(/data-stage-books|data-stage-back/);
    }
  });
  it("after Undo the guide gives a neutral cue, never the place praise", () => {
    const placed2 = [{ type: "pick", prop: "map" }, { type: "place", spot: 0 }, { type: "pick", prop: "plant" }, { type: "place", spot: 1 }].reduce((a, x) => stageReduce(a, x as never), STAGE_START);
    const undone = stageReduce(placed2, { type: "undo" });
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = render(undone);
      expect(html).toContain(storyStageCopy(lang).say.again);
      expect(html).not.toContain(storyStageCopy(lang).say.place);
    }
  });
  it.each(["en", "he"] as const)("isolates an acted scene across accounts in %s", (lang) => {
    h.lang = lang;
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });
    try {
      h.owner = "family.a";
      const left = stageWithScene(STAGE_START, { story: "new-path", action: "help" });
      writeStageDraft("kid", left, h.owner);
      expect(render(null)).toContain('data-stage-prop="map"');
      h.owner = "family.b";
      expect(render(null)).toContain('data-studio3-stage="empty"');
      writeStageDraft("kid", stageWithMoment(STAGE_START, "boat"), h.owner);
      expect(render(null)).toContain('data-stage-prop="boat"');
      h.owner = null;
      expect(render(null)).toContain('data-studio3-stage="empty"');
      h.owner = "family.a";
      expect(render(null)).toContain('data-stage-prop="map"');
      expect(render(null)).not.toContain('data-stage-prop="boat"');
    } finally { vi.unstubAllGlobals(); }
  });
  it("comes back to the stage the child left (this tab's draft), saying so", () => {
    const left = [{ type: "pick", prop: "map" }, { type: "place", spot: 2 }].reduce((a, x) => stageReduce(a, x as never), STAGE_START);
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => k === "arbor.kids.stageDraft.kid" ? encodeStageDraft(left) : null, setItem: () => undefined });
    try {
      const html = render(null);
      expect(html).toContain('data-studio3-stage="placed"');
      expect(html).toMatch(/data-stage-spot="right"[^>]*>.*?data-stage-prop="map"/);
      expect(html).toContain(storyStageCopy("en").say.back);
    } finally { vi.unstubAllGlobals(); }
  });
  it("acting draws the curtain's two panels under a valance", () => {
    const s = [{ type: "pick", prop: "plant" }, { type: "place", spot: 0 }, { type: "act" }].reduce((a, x) => stageReduce(a, x as never), STAGE_START);
    expect(render(s)).toMatch(/data-stage-curtain=""><i data-side="left"><\/i><i data-side="right"><\/i><b><\/b>/);
  });
  it("Make a puppet: the placed props stand at the edges of Clay Theatre's set, on the floor, in order", () => {
    const cloth = { x: 20, w: 360 };
    expect(stagePropSpots(cloth, 0)).toEqual([]);
    const three = stagePropSpots(cloth, 3);
    expect(three).toHaveLength(3);
    for (const [x, y] of three) { expect(x).toBeGreaterThanOrEqual(cloth.x); expect(x).toBeLessThanOrEqual(cloth.x + cloth.w); expect(y).toBe(250); }
    // the hero keeps the middle of the set
    for (const [x] of three) expect(Math.abs(x - (cloth.x + cloth.w / 2))).toBeGreaterThan(cloth.w * 0.25);
    expect(stagePropSpots(cloth, 9)).toHaveLength(3);
  });
  it("the art it draws is on disk", () => {
    for (const p of [STUDIO3_STAGE.plate.src800, STUDIO3_STAGE.plate.srcLarge, STUDIO3_STAGE.props, STUDIO3_STAGE.moments]) expect(existsSync(path.join(PUBLIC, p)), p).toBe(true);
  });
  it("A2-09 Paper Boat: Play this moment stands the boat on the stage, in the tray, with Make a boat, in both languages", () => {
    expect(STORY_STAGE_BOAT).toBe("paper-boat");
    h.age = 6;
    const s = stageWithMoment(STAGE_START, "boat");
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const c = storyStageCopy(lang);
      const html = render(s);
      expect(html).toMatch(/data-stage-spot="middle"[^>]*>.*?data-stage-prop="boat"/);
      expect(html.match(/data-stage-tray="/g)).toHaveLength(7);
      expect(html).not.toContain(`url(${STUDIO3_STAGE.moments})`);
      expect(html.match(/viewBox="0 0 80 60"/g)).toHaveLength(2);
      const gradients = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map((match) => match[1]);
      expect(new Set(gradients).size).toBe(8); // each boat has its own four gradients
      expect(html).toContain(c.who);
      expect(html).toContain('data-stage-rider="bebe"');
      expect(html).toContain('data-stage-rider="gobgob"');
      const withRider = render(stageReduce(s, { type: "ride", rider: "gobgob" }));
      expect(withRider).toContain('data-stage-aboard="gobgob"');
      expect(withRider).toContain(STUDIO3_CAST.gobgob.src360);
      expect(withRider).toContain(c.aboard.gobgob);
      expect(html).toContain("data-stage-boat");
      expect(html).toContain(c.makeBoat);
      expect(html).toContain(c.say.moment);
      expect(html).toContain(`aria-label="${c.spotWith(c.spotNames.middle, c.propNames.boat)}"`);
    }
    expect(storyStageCopy("he").makeBoat).toBe("להכין סירה");
    expect(storyStageCopy("he").playMoment).toBe("לשחק את הרגע");
    // no moment: no boat in the tray and no Make a boat (the board's stage: Undo, Act it out, Make a puppet)
    const plain = render();
    expect(plain).not.toContain("data-stage-boat");
    expect(plain).not.toContain('data-stage-prop="boat"');
  });
  it("A2-09 Paper Boat: Make a boat follows the catalogue (hidden, not locked, where the maker does not fit)", () => {
    h.age = 2;
    expect(render(stageWithMoment(STAGE_START, "boat"))).not.toContain("data-stage-boat");
  });
  it("A2-09 Read → Play → Make → Return: Back to the book takes the place of the other way back", () => {
    h.age = 6;
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const room = originWords({ kind: "inRoom", room: "story" }, lang).back;
      const html = render(STAGE_START, { fromBooks: true, back: room, book: true });
      expect(html).toContain("data-stage-book=");
      expect(html).toContain(storyStageCopy(lang).book);
      expect(html).not.toContain("data-stage-books");
      expect(html).not.toContain("data-stage-back");
      // the way to make something stays on the stage (Make a puppet)
      expect(html).toContain("data-stage-puppet");
    }
  });
  it("A2-09 Story Theater: the scene played comes back as the stage's state and the show plays it", () => {
    h.age = 6;
    const picnic = FOREST_STORIES.find((f) => f.id === "picnic")!;
    const s = stageWithScene(STAGE_START, { story: "picnic", action: "help" });
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = render(s);
      expect(html).toMatch(/data-stage-spot="middle"[^>]*>.*?data-stage-prop="basket"/);
      expect(html).toContain(storyStageCopy(lang).say.scene);
      const acting = render(stageReduce(s, { type: "act" }));
      expect(acting).toContain(picnic.story[lang].replace(/"/g, "&quot;"));
      expect(acting).not.toContain(picnic.responses.help[lang].replace(/"/g, "&quot;"));
      expect(acting).toContain('data-stage-next=""');
      expect(acting).toContain(storyStageCopy(lang).next);
      expect(acting).toContain('data-spotlight=""');
      // nothing on the stage grades the choice
      expect(acting).not.toMatch(/score|correct|wrong|נכון|טעות/i);
    }
  });
  it("A2-09 follow-up: a library book's Play this moment arrives with the book's own name in the guide's line, EN and HE", () => {
    h.age = 6;
    const titles = { en: "Five Smooth Stones", he: "חָמֵשׁ אֲבָנִים חֲלָקוֹת" } as const;
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = render(stageWithBook(STAGE_START), { book: true, bookTitle: titles[lang] });
      const line = html.match(/data-stage-say="">([^<]*)</)?.[1] ?? "";
      expect(line).toContain(titles[lang]);
      expect(line.replace(/&quot;/g, '"')).toBe(storyStageCopy(lang).bookOn(titles[lang]));
      // the book's way back is there, and nothing is cut from it that the stage cannot show
      expect(html).toContain("data-stage-book=");
      expect(html.match(/data-stage-tray="/g)).toHaveLength(6);
      // with no book door (the book is not this stage's), the title is never named
      const plain = render(stageWithBook(STAGE_START), { book: false, bookTitle: titles[lang] });
      expect(plain).not.toContain(titles[lang]);
      expect(plain).toContain(storyStageCopy(lang).say.start);
    }
  });
});
