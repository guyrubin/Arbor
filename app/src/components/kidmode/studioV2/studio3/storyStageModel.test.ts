/** KS-05 Story Stage (KIDS-07): the authored scene states, their copy in both languages, and the
 *  kid-register guards (no pressure mechanic, no score word, no microphone). */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findBannedKidCopy } from "../../../../lib/comicCopyFirewall";
import {
  STAGE_PROPS, STAGE_PROP_CELL, STAGE_SPOTS, STAGE_START, canUndo, decodeStageDraft, encodeStageDraft, isOnStage, readStageDraft, stageFull, stageLines, stagePhase,
  stagePlacedProps, stageReadingOrder, stageReduce, storyStageCopy, writeStageDraft, type StageAction, type StageState,
} from "./storyStageModel";
import { backToLabel, decodeOrigin, encodeOrigin, studio3BackOrigin, originFrom, originTarget, originWords } from "./studio3Origin";
import { STUDIO3_ROOMS, studio3RoomForActivity } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HEBREW = /[֐-׿]/;
const run = (...actions: StageAction[]): StageState => actions.reduce(stageReduce, STAGE_START);

describe("Story Stage: the authored scene states (empty, picked, placed, acting, undo)", () => {
  it("starts empty with nothing to undo or act", () => {
    expect(stagePhase(STAGE_START)).toBe("empty");
    expect(canUndo(STAGE_START)).toBe(false);
    expect(run({ type: "act" })).toBe(STAGE_START);
    expect(run({ type: "undo" })).toBe(STAGE_START);
    // a spot tap with nothing picked does nothing (never an error)
    expect(run({ type: "place", spot: 1 })).toBe(STAGE_START);
  });
  it("pick, place, act, undo", () => {
    const picked = run({ type: "pick", prop: "basket" });
    expect(stagePhase(picked)).toBe("picked");
    const placed = stageReduce(picked, { type: "place", spot: 1 });
    expect(placed.placed).toEqual([null, "basket", null]);
    expect(stagePhase(placed)).toBe("placed");
    expect(isOnStage(placed, "basket")).toBe(true);
    // a prop on the stage cannot be picked twice
    expect(stageReduce(placed, { type: "pick", prop: "basket" })).toBe(placed);
    const acting = stageReduce(placed, { type: "act" });
    expect(stagePhase(acting)).toBe("acting");
    const undone = stageReduce(acting, { type: "undo" });
    expect(undone.placed).toEqual([null, null, null]);
    expect(stagePhase(undone)).toBe("empty");
  });
  it("tapping the picked prop again puts it back; Undo drops a pick first", () => {
    const twice = run({ type: "pick", prop: "map" }, { type: "pick", prop: "map" });
    expect(twice.picked).toBeNull();
    const s = run({ type: "pick", prop: "map" }, { type: "place", spot: 0 }, { type: "pick", prop: "bench" }, { type: "undo" });
    expect(s.picked).toBeNull();
    expect(s.placed).toEqual(["map", null, null]);
  });
  it("placing on a filled spot swaps, and Undo brings the first prop back", () => {
    const s = run({ type: "pick", prop: "tower" }, { type: "place", spot: 2 }, { type: "pick", prop: "plant" }, { type: "place", spot: 2 });
    expect(s.placed).toEqual([null, null, "plant"]);
    expect(isOnStage(s, "tower")).toBe(false);
    expect(stageReduce(s, { type: "undo" }).placed).toEqual([null, null, "tower"]);
  });
  it("a full stage says so; any change ends the show", () => {
    const s = run({ type: "pick", prop: "blocks" }, { type: "place", spot: 0 }, { type: "pick", prop: "tower" }, { type: "place", spot: 1 }, { type: "pick", prop: "bench" }, { type: "place", spot: 2 });
    expect(stageFull(s)).toBe(true);
    expect(s.last).toBe("full");
    const acting = stageReduce(s, { type: "act" });
    expect(stageReduce(acting, { type: "undo" }).acting).toBe(false);
  });
  it("the show is the curtain line, then each placed prop's part, left to right", () => {
    const s = run({ type: "pick", prop: "plant" }, { type: "place", spot: 2 }, { type: "pick", prop: "map" }, { type: "place", spot: 0 }, { type: "act" });
    const en = storyStageCopy("en");
    expect(stageLines(s, "en")).toEqual([en.say.curtain, en.propActs.map, en.propActs.plant]);
    expect(stageLines(STAGE_START, "he")).toEqual([storyStageCopy("he").say.start]);
  });
  it("Hebrew narrates in reading order, right to left across the stage; the picture never mirrors", () => {
    // map on the left ring, basket in the middle, plant on the right (the painted plate, LTR).
    const s = run({ type: "pick", prop: "plant" }, { type: "place", spot: 2 }, { type: "pick", prop: "map" }, { type: "place", spot: 0 }, { type: "pick", prop: "basket" }, { type: "place", spot: 1 }, { type: "act" });
    expect(s.placed).toEqual(["map", "basket", "plant"]);
    const en = storyStageCopy("en"), he = storyStageCopy("he");
    expect(stageReadingOrder(s, "en")).toEqual(["map", "basket", "plant"]);
    expect(stageReadingOrder(s, "he")).toEqual(["plant", "basket", "map"]);
    expect(stageLines(s, "en")).toEqual([en.say.curtain, en.propActs.map, en.propActs.basket, en.propActs.plant]);
    expect(stageLines(s, "he")).toEqual([he.say.curtain, he.propActs.plant, he.propActs.basket, he.propActs.map]);
    // Only the narration follows the language: the state, the spots and the puppet hand-off keep the plate's order.
    expect(s.placed).toEqual(["map", "basket", "plant"]);
    expect(STAGE_SPOTS.map((x) => x.key)).toEqual(["left", "middle", "right"]);
    expect(stagePlacedProps(s)).toEqual(["map", "basket", "plant"]);
    // A gap on the stage is skipped in both orders.
    const gap = run({ type: "pick", prop: "bench" }, { type: "place", spot: 0 }, { type: "pick", prop: "tower" }, { type: "place", spot: 2 }, { type: "act" });
    expect(stageLines(gap, "he")).toEqual([he.say.curtain, he.propActs.tower, he.propActs.bench]);
  });
  it("uses the shipped story-props-v2 sheet's six cells and the stage's three painted rings", () => {
    expect(STAGE_PROPS).toHaveLength(6);
    expect(new Set(Object.values(STAGE_PROP_CELL).map(String)).size).toBe(6);
    expect(STAGE_SPOTS.map((s) => s.key)).toEqual(["left", "middle", "right"]);
    for (const s of STAGE_SPOTS) { expect(s.x).toBeGreaterThan(30); expect(s.x).toBeLessThan(70); }
  });
});

describe("Story Stage: Undo is a step back, never praised", () => {
  it("an Undo that leaves props gives the neutral cue; one that empties the stage says the prop went back", () => {
    const two = run({ type: "pick", prop: "map" }, { type: "place", spot: 0 }, { type: "pick", prop: "plant" }, { type: "place", spot: 1 });
    for (const lang of ["en", "he"] as const) {
      const c = storyStageCopy(lang);
      const once = stageReduce(two, { type: "undo" });
      expect(stageLines(once, lang)).toEqual([c.say.again]);
      expect(stageLines(once, lang)).not.toContain(c.say.place);
      expect(stageLines(stageReduce(once, { type: "undo" }), lang)).toEqual([c.say.undo]);
      // putting a picked prop back, or stopping the show, with props on the stage: the same neutral cue
      expect(stageLines(stageReduce(stageReduce(two, { type: "pick", prop: "bench" }), { type: "undo" }), lang)).toEqual([c.say.again]);
      expect(c.say.again).not.toBe(c.say.place);
    }
    expect(storyStageCopy("en").say.again).not.toMatch(/lovely|great|yay|!/i);
  });
});

describe("Story Stage copy: English and Hebrew, kid register", () => {
  const all = (lang: "en" | "he") => {
    const c = storyStageCopy(lang);
    return [c.title, c.invite, c.door, c.tray, c.undo, c.act, c.puppet, c.watch, c.books, c.onSet, ...Object.values(c.say), ...Object.values(c.propNames), ...Object.values(c.propActs), ...Object.values(c.spotNames)];
  };
  it("every string exists in both languages, Hebrew in Hebrew, with the same keys", () => {
    const en = storyStageCopy("en"), he = storyStageCopy("he");
    expect(all("en").length).toBe(all("he").length);
    for (const line of all("en")) expect(line).toBeTruthy();
    for (const line of all("he")) expect(line).toMatch(HEBREW);
    for (const k of ["say", "propNames", "propActs", "spotNames"] as const) expect(Object.keys(he[k]).sort()).toEqual(Object.keys(en[k]).sort());
  });
  it("one place, one name: the stage is Story Stage (the Story room's own name); the room's pill is an action", () => {
    for (const lang of ["en", "he"] as const) {
      const c = storyStageCopy(lang);
      expect(c.title).toBe(studio3Copy(lang).rooms.story.title);
      expect(c.invite).not.toBe(c.title);
    }
    expect(storyStageCopy("en").title).toBe("Story Stage");
    expect(storyStageCopy("he").title).toBe("במת הסיפור");
    // The invitation is a verb phrase (the action), never a second place name.
    expect(storyStageCopy("en").invite).toMatch(/^Put on a show$/);
    expect(storyStageCopy("he").invite).toMatch(/^מעלים הצגה$/);
  });
  it("no pressure mechanic (comicCopyFirewall), no score or verdict word, no digit", () => {
    for (const lang of ["en", "he"] as const) for (const line of all(lang)) {
      expect(findBannedKidCopy(line), line).toEqual([]);
      expect(line.toLowerCase()).not.toMatch(/score|points|level up|wrong|fail|streak|correct|well done|best|ציון|נקוד|טעות|נכון/);
      expect(line).not.toMatch(/\d/);
    }
  });
});

describe("Story Stage: in the Story room; what it opens comes back to it", () => {
  it("the Story room's theatre opens it, and the theatre's Story Theater is its Watch a story door (the room keeps its shipped objects)", () => {
    expect(STUDIO3_ROOMS.story.find((s) => s.key === "stage")!.target).toEqual({ kind: "storyStage", watch: "feelings-forest" });
    expect(STUDIO3_ROOMS.story.map((s) => s.key)).not.toContain("hills");
    expect(studio3RoomForActivity("feelings-forest")).toBe("story");
  });
  it("Back from the stage goes to the Story room, even after a trip out and back", () => {
    expect(originTarget(studio3BackOrigin("studio-stage", null, null))).toEqual({ view: "studio-room", id: "story" });
    expect(originTarget(studio3BackOrigin("studio-stage", null, { kind: "inRoom", room: "story" }))).toEqual({ view: "studio-room", id: "story" });
    expect(originTarget(studio3BackOrigin("studio-stage", null, { kind: "stage" }))).toEqual({ view: "studio-room", id: "story" });
  });
  it("a puppet, a story or the books opened on the stage come back to the stage, by its name", () => {
    const from = originFrom("studio-stage", null);
    expect(from).toEqual({ kind: "stage" });
    for (const id of ["clay-theatre", "feelings-forest"]) expect(originTarget(studio3BackOrigin("studio-game", id, from))).toEqual({ view: "studio-stage", id: null });
    expect(originTarget(studio3BackOrigin("journeys", null, from))).toEqual({ view: "studio-stage", id: null });
    for (const lang of ["en", "he"] as const) {
      const words = originWords(from, lang);
      expect(words.name).toBe(storyStageCopy(lang).title);
      expect(words.back).toBe(backToLabel(storyStageCopy(lang).title, lang));
      expect(words.room).toBe("story");
    }
    expect(decodeOrigin(encodeOrigin(from))).toEqual(from);
  });
  it("?studio3=0: a stage record never sends the 2.0 home to the stage", () => {
    expect(originTarget(studio3BackOrigin("studio-game", "clay-theatre", { kind: "stage" }, { rooms: false }))).toEqual({ view: "studio-world", id: "stories" });
  });
});

describe("Story Stage: the stage the child left is the stage they come back to", () => {
  it("keeps the placed props and their Undo history, never a show or a lifted prop", () => {
    const s = run({ type: "pick", prop: "plant" }, { type: "place", spot: 0 }, { type: "pick", prop: "basket" }, { type: "place", spot: 2 }, { type: "act" }, { type: "pick", prop: "map" });
    const back = decodeStageDraft(encodeStageDraft(s))!;
    expect(back.placed).toEqual(["plant", null, "basket"]);
    expect(back.history).toEqual(s.history);
    expect(back.acting).toBe(false);
    expect(back.picked).toBeNull();
    expect(stagePhase(back)).toBe("placed");
    expect(stageLines(back, "en")).toEqual([storyStageCopy("en").say.back]);
    expect(stageLines(back, "he")).toEqual([storyStageCopy("he").say.back]);
    // Undo still walks it back after the trip
    expect(stageReduce(back, { type: "undo" }).placed).toEqual(["plant", null, null]);
    expect(stagePlacedProps(back)).toEqual(["plant", "basket"]);
  });
  it("an empty stage comes back saying the first line", () => {
    const back = decodeStageDraft(encodeStageDraft(STAGE_START))!;
    expect(stageLines(back, "en")).toEqual([storyStageCopy("en").say.start]);
  });
  it("ignores an old or broken value", () => {
    for (const raw of [null, "", "{", "[]", JSON.stringify({ placed: ["plant"] }), JSON.stringify({ placed: ["plant", "plant", null] }), JSON.stringify({ placed: ["moon", null, null] })]) expect(decodeStageDraft(raw), String(raw)).toBeNull();
    expect(decodeStageDraft(JSON.stringify({ placed: [null, "map", null], history: [{ spot: 9, prev: null }, "x", { spot: 1, prev: null }] }))!.history).toEqual([{ spot: 1, prev: null }]);
  });
  it("round-trips through this tab's storage, per child", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    try {
      const s = run({ type: "pick", prop: "bench" }, { type: "place", spot: 1 });
      writeStageDraft("kid-a", s);
      expect(readStageDraft("kid-a")!.placed).toEqual([null, "bench", null]);
      expect(readStageDraft("kid-b")).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("Story Stage source: no microphone (D7), reduced motion respected", () => {
  const tsx = readFileSync(path.join(HERE, "StoryStage.tsx"), "utf8");
  const css = readFileSync(path.join(HERE, "storyStage.css"), "utf8");
  it("never touches the microphone or speech recognition", () => {
    const code = tsx.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).toMatch(/useGameVoice/);
    expect(code).not.toMatch(/getUserMedia|SpeechRecognition|useMic|microphone|kidListen|startListening/i);
  });
  it("reduced motion: no pulse, curtain or wobble", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\{\s*(?:\/\*[^*]*\*\/\s*)?\.s3-stage \*\{animation:none!important;transition:none!important\}\s*\.s3-stage__curtain\{display:none\}/);
  });
  it("draws only shipped art (the v30 stage and story-props-v2) through the art seam", () => {
    expect(tsx).not.toMatch(/\/visuals\//);
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
