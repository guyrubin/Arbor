/** KS-05 Story Stage (KIDS-07): the authored scene states, their copy in both languages, and the
 *  kid-register guards (no pressure mechanic, no score word, no microphone). */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findBannedKidCopy } from "../../../../lib/comicCopyFirewall";
import {
  STAGE_PROPS, STAGE_PROP_CELL, STAGE_SPOTS, STAGE_START, canUndo, isOnStage, stageFull, stageLines, stagePhase, stageReduce,
  storyStageCopy, type StageAction, type StageState,
} from "./storyStageModel";
import { studio3BackOrigin, originFrom, originTarget } from "./studio3Origin";
import { STUDIO3_ROOMS } from "./studio3Rooms";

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
  it("uses the shipped story-props-v2 sheet's six cells and the stage's three painted rings", () => {
    expect(STAGE_PROPS).toHaveLength(6);
    expect(new Set(Object.values(STAGE_PROP_CELL).map(String)).size).toBe(6);
    expect(STAGE_SPOTS.map((s) => s.key)).toEqual(["left", "middle", "right"]);
    for (const s of STAGE_SPOTS) { expect(s.x).toBeGreaterThan(30); expect(s.x).toBeLessThan(70); }
  });
});

describe("Story Stage copy: English and Hebrew, kid register", () => {
  const all = (lang: "en" | "he") => {
    const c = storyStageCopy(lang);
    return [c.title, c.door, c.tray, c.undo, c.act, c.puppet, ...Object.values(c.say), ...Object.values(c.propNames), ...Object.values(c.propActs), ...Object.values(c.spotNames)];
  };
  it("every string exists in both languages, Hebrew in Hebrew, with the same keys", () => {
    const en = storyStageCopy("en"), he = storyStageCopy("he");
    expect(all("en").length).toBe(all("he").length);
    for (const line of all("en")) expect(line).toBeTruthy();
    for (const line of all("he")) expect(line).toMatch(HEBREW);
    for (const k of ["say", "propNames", "propActs", "spotNames"] as const) expect(Object.keys(he[k]).sort()).toEqual(Object.keys(en[k]).sort());
  });
  it("no pressure mechanic (comicCopyFirewall), no score or verdict word, no digit", () => {
    for (const lang of ["en", "he"] as const) for (const line of all(lang)) {
      expect(findBannedKidCopy(line), line).toEqual([]);
      expect(line.toLowerCase()).not.toMatch(/score|points|level up|wrong|fail|streak|correct|well done|best|ציון|נקוד|טעות|נכון/);
      expect(line).not.toMatch(/\d/);
    }
  });
});

describe("Story Stage: in the Story room, back to the Story room", () => {
  it("the Story room's theatre opens it; Story Theater keeps a place in the same room", () => {
    expect(STUDIO3_ROOMS.story.find((s) => s.key === "stage")!.target).toEqual({ kind: "storyStage" });
    expect(STUDIO3_ROOMS.story.find((s) => s.key === "hills")!.target).toEqual({ kind: "activity", id: "feelings-forest" });
  });
  it("Back from the stage goes to the Story room, and a puppet opened there comes back to it", () => {
    expect(originTarget(studio3BackOrigin("studio-stage", null, null))).toEqual({ view: "studio-room", id: "story" });
    expect(originFrom("studio-stage", null)).toEqual({ kind: "inRoom", room: "story" });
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
