/** KS-05 Story Stage (KIDS-07): the authored scene states, their copy in both languages, and the
 *  kid-register guards (no pressure mechanic, no score word, no microphone). */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isChildScopedKey } from "../../../../lib/childLocalState";
import { findBannedKidCopy } from "../../../../lib/comicCopyFirewall";
import {
  STAGE_PROPS, STAGE_PROP_CELL, STAGE_SPOTS, STAGE_START, canUndo, decodeStageDraft, encodeStageDraft, isOnStage, readStageDraft, stageFull, stageLines, stagePhase,
  stagePlacedProps, stageReadingOrder, stageReduce, storyStageCopy, writeStageDraft, type StageAction, type StageState,
} from "./storyStageModel";
import { backToLabel, decodeOrigin, encodeOrigin, studio3BackOrigin, originFrom, originTarget, originWords } from "./studio3Origin";
import { STUDIO3_ROOMS, studio3RoomForActivity } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";
import {
  STAGE_RIDERS, stageBeats, STAGE_SCENE_PROP, isKitProp, isStageScene, sceneLines, settledStage, stageKitProps, stageTray, stageWithBook, stageWithMoment, stageWithScene,
} from "./storyStageModel";
import { FOREST_STORIES } from "../games/adventures/forestStories";
import { STORY_PROP_CELL } from "../games/adventures/StoryProp";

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
    return [c.title, c.invite, c.door, c.tray, c.undo, c.act, c.next, c.replay, c.toRoom, c.who, ...Object.values(c.riders), ...Object.values(c.aboard), c.puppet, c.watch, c.books, c.book, c.playMoment, c.makeBoat, c.onSet, ...Object.values(c.say), ...Object.values(c.propNames), ...Object.values(c.propActs), ...Object.values(c.spotNames)];
  };
  it("every string exists in both languages, Hebrew in Hebrew, with the same keys", () => {
    const en = storyStageCopy("en"), he = storyStageCopy("he");
    expect(all("en").length).toBe(all("he").length);
    for (const line of all("en")) expect(line).toBeTruthy();
    for (const line of all("he")) expect(line).toMatch(HEBREW);
    for (const k of ["say", "propNames", "propActs", "spotNames", "riders", "aboard"] as const) expect(Object.keys(he[k]).sort()).toEqual(Object.keys(en[k]).sort());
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
  it("keeps the account boundary through pick, place, undo, interrupted auth and child erasure", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });
    try {
      const played = stageReduce(stageReduce(STAGE_START, { type: "pick", prop: "map" }), { type: "place", spot: 1 });
      writeStageDraft("kid", played); // previous unscoped sandbox data
      expect(readStageDraft("kid", "owner.a")).toBeNull();
      writeStageDraft("kid", played, "owner.a");
      expect(readStageDraft("kid", "owner%2Ea")).toBeNull();
      expect(readStageDraft("kid-other", "owner.a")).toBeNull();
      expect(readStageDraft("kid", null)).toBeNull();
      writeStageDraft("kid", STAGE_START, null);
      expect(store.size).toBe(2);
      const restored = readStageDraft("kid", "owner.a")!;
      expect(restored.placed[1]).toBe("map");
      expect(stageReduce(restored, { type: "undo" }).placed[1]).toBeNull();
      expect([...store.keys()].every(k => isChildScopedKey(k, "kid"))).toBe(true);
      expect([...store.keys()].some(k => isChildScopedKey(k, "a"))).toBe(false);
    } finally { vi.unstubAllGlobals(); }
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

/* ── A2-09: KS-05 joins (the Paper Boat moment, the Story Theater scene, the book's return) ── */

describe("A2-09 joins: the Paper Boat's moment on the stage", () => {
  it("Play this moment puts the boat on the free middle ring, and the boat joins the tray", () => {
    const s = stageWithMoment(STAGE_START, "boat");
    expect(s.placed).toEqual([null, "boat", null]);
    expect(s.moment).toBe("boat");
    expect(stageTray(s)).toEqual([...STAGE_PROPS, "boat"]);
    expect(stageTray(STAGE_START)).toEqual([...STAGE_PROPS]);
    for (const lang of ["en", "he"] as const) expect(stageLines(s, lang)).toEqual([storyStageCopy(lang).say.moment]);
  });
  it("it never wipes the child's stage: a filled middle keeps its prop, the boat takes the first free ring", () => {
    const placed = run({ type: "pick", prop: "map" }, { type: "place", spot: 1 });
    expect(stageWithMoment(placed, "boat").placed).toEqual(["boat", "map", null]);
    const full = run({ type: "pick", prop: "map" }, { type: "place", spot: 0 }, { type: "pick", prop: "plant" }, { type: "place", spot: 1 }, { type: "pick", prop: "bench" }, { type: "place", spot: 2 });
    const swapped = stageWithMoment(full, "boat");
    expect(swapped.placed).toEqual(["map", "boat", "bench"]);
    // Undo walks the boat back to the tray and the plant back onto its ring
    expect(stageReduce(swapped, { type: "undo" }).placed).toEqual(["map", "plant", "bench"]);
    // a second Play this moment with the boat already standing changes nothing on the stage
    expect(stageWithMoment(swapped, "boat").placed).toEqual(swapped.placed);
  });
  it("the boat is a stage prop like any other: picked, placed, acted in the book's words, undone", () => {
    const s = stageReduce(stageReduce(stageReduce(stageWithMoment(STAGE_START, "boat"), { type: "undo" }), { type: "pick", prop: "boat" }), { type: "place", spot: 2 });
    expect(s.placed).toEqual([null, null, "boat"]);
    for (const lang of ["en", "he"] as const) {
      const c = storyStageCopy(lang);
      expect(stageLines(stageReduce(s, { type: "act" }), lang)).toEqual([c.say.curtain, c.propActs.boat]);
    }
    // without the moment the boat is not in the tray and cannot be picked
    expect(stageReduce(STAGE_START, { type: "pick", prop: "boat" })).toBe(STAGE_START);
  });
  it("Make a puppet carries only the kit props (Clay Theatre's set draws the story-props-v2 sheet)", () => {
    const s = stageReduce(stageReduce(stageWithMoment(STAGE_START, "boat"), { type: "pick", prop: "basket" }), { type: "place", spot: 0 });
    expect(stagePlacedProps(s)).toEqual(["basket", "boat"]);
    expect(stageKitProps(s)).toEqual(["basket"]);
    expect(isKitProp("boat")).toBe(false);
  });
  it("only the boat carries a rider, survives a return and lets the child change or remove the rider", () => {
    const boat = stageWithMoment(STAGE_START, "boat");
    for (const rider of STAGE_RIDERS) {
      expect(stageReduce(STAGE_START, { type: "ride", rider })).toBe(STAGE_START);
      const aboard = stageReduce(boat, { type: "ride", rider });
      expect(aboard.rider).toBe(rider);
      const draft = decodeStageDraft(encodeStageDraft(aboard))!;
      expect(draft.rider).toBe(rider);
      expect(stageReduce(draft, { type: "ride", rider }).rider).toBeNull();
      const undone = stageReduce(draft, { type: "undo" });
      expect(stageReduce(undone, { type: "ride", rider })).toBe(undone);
      for (const lang of ["en", "he"] as const) {
        const c = storyStageCopy(lang);
        expect(stageLines(aboard, lang)).toEqual([c.aboard[rider]]);
        expect(stageBeats(draft, lang)).toEqual([{ prop: "boat", text: c.propActs.boat }, { prop: "boat", text: c.aboard[rider] }]);
      }
    }
    const rider = stageReduce(boat, { type: "ride", rider: "bebe" });
    expect(stageReduce(rider, { type: "ride", rider: "gobgob" }).rider).toBe("gobgob");
    expect(decodeStageDraft(JSON.stringify({ ...boat, rider: "other" }))?.rider).toBeUndefined();
    expect(decodeStageDraft(JSON.stringify({ ...STAGE_START, rider: "bebe" }))?.rider).toBeUndefined();
  });
  it("the spotlight follows each spoken line in reading order, including both parts of a scene", () => {
    const s = stageWithScene(run({ type: "pick", prop: "plant" }, { type: "place", spot: 0 }), { story: "picnic", action: "help" });
    const on = stageReduce(s, { type: "act" });
    expect(stageBeats(on, "en").map((b) => b.prop)).toEqual(["plant", "basket", "basket"]);
    expect(stageBeats(on, "he").map((b) => b.prop)).toEqual(["basket", "basket", "plant"]);
    for (const lang of ["en", "he"] as const) expect(stageBeats(on, lang).map((b) => b.text)).toEqual(stageLines(on, lang).slice(1));
  });
});

describe("A2-09 joins: Story Theater's scene choices become the stage's authored states", () => {
  it("every Story Theater scene stands on the stage as the very cell its picture is cut from", () => {
    expect(Object.keys(STAGE_SCENE_PROP).sort()).toEqual(FOREST_STORIES.map((f) => f.id).sort());
    for (const [story, prop] of Object.entries(STAGE_SCENE_PROP)) expect(STAGE_PROP_CELL[prop], story).toEqual(STORY_PROP_CELL[story]);
  });
  it("a scene comes back onto the stage and the show plays it in the theatre's own words, in reading order", () => {
    for (const f of FOREST_STORIES) for (const action of ["together", "space", "help"] as const) {
      const s = stageWithScene(STAGE_START, { story: f.id as keyof typeof STAGE_SCENE_PROP, action });
      expect(s.placed[1]).toBe(STAGE_SCENE_PROP[f.id as keyof typeof STAGE_SCENE_PROP]);
      for (const lang of ["en", "he"] as const) {
        expect(stageLines(s, lang)).toEqual([storyStageCopy(lang).say.scene]);
        expect(stageLines(stageReduce(s, { type: "act" }), lang)).toEqual([storyStageCopy(lang).say.curtain, f.story[lang], f.responses[action][lang]]);
      }
    }
    // with other props, each keeps its own part around the scene, in the child's reading order
    const s = stageReduce(stageReduce(stageReduce(stageWithScene(STAGE_START, { story: "picnic", action: "together" }), { type: "pick", prop: "bench" }), { type: "place", spot: 0 }), { type: "act" });
    const picnic = FOREST_STORIES.find((f) => f.id === "picnic")!;
    expect(stageLines(s, "en")).toEqual([storyStageCopy("en").say.curtain, storyStageCopy("en").propActs.bench, picnic.story.en, picnic.responses.together.en]);
    expect(stageLines(s, "he")).toEqual([storyStageCopy("he").say.curtain, picnic.story.he, picnic.responses.together.he, storyStageCopy("he").propActs.bench]);
  });
  it("a newer scene replaces the older one; a scene whose prop left the stage plays nothing of it", () => {
    const one = stageWithScene(STAGE_START, { story: "seed", action: "help" });
    const two = stageWithScene(one, { story: "tower", action: "space" });
    expect(two.scene).toEqual({ story: "tower", action: "space" });
    expect(two.placed).toEqual(["blocks", "plant", null]);
    const gone = stageReduce(stageReduce(two, { type: "undo" }), { type: "act" });
    expect(sceneLines(two.scene!, "en")).toHaveLength(2);
    expect(stageLines(gone, "en")).toEqual([storyStageCopy("en").say.curtain, storyStageCopy("en").propActs.plant]);
  });
  it("only a known story and a kind way are accepted (no feeling, no count, nothing else)", () => {
    expect(isStageScene({ story: "picnic", action: "help" })).toBe(true);
    expect(isStageScene({ story: "picnic", action: "right" })).toBe(false);
    expect(isStageScene({ story: "volcano", action: "help" })).toBe(false);
    expect(isStageScene(null)).toBe(false);
    expect(Object.keys(stageWithScene(STAGE_START, { story: "picnic", action: "help" }).scene!).sort()).toEqual(["action", "story"]);
  });
});

describe("A2-09 joins: the stage the child left still carries the moment and the scene", () => {
  it("round-trips the moment and the scene; the arrival line is said once, then the stage is as left", () => {
    const s = stageWithScene(stageWithMoment(STAGE_START, "boat"), { story: "bench", action: "together" });
    const back = decodeStageDraft(encodeStageDraft(s))!;
    expect(back.placed).toEqual(s.placed);
    expect(back.moment).toBe("boat");
    expect(back.scene).toEqual({ story: "bench", action: "together" });
    expect(back.last).toBe("scene");
    const settled = decodeStageDraft(encodeStageDraft(settledStage(s)))!;
    expect(settled.last).toBe("back");
    expect(settled.scene).toEqual(s.scene);
  });
  it("a boat without its moment, or a broken scene, is not trusted", () => {
    expect(decodeStageDraft(JSON.stringify({ placed: [null, "boat", null], history: [] }))).toBeNull();
    const odd = decodeStageDraft(JSON.stringify({ placed: [null, "bench", null], history: [], scene: { story: "bench", action: "score" }, arrive: "scene" }))!;
    expect(odd.scene).toBeNull();
    expect(odd.last).toBe("back");
    // an old draft (before A2-09) still opens as it was
    expect(decodeStageDraft(JSON.stringify({ placed: ["map", null, null], history: [] }))!.placed).toEqual(["map", null, null]);
  });
});

describe("A2-09 follow-up: a library book's Play this moment names the book on the stage", () => {
  const titles = { en: "The toilet champion", he: "הבטן שלי לומדת לשחרר" } as const;
  it("the book arrives as its own name in the guide's line, EN and HE, in the kid register", () => {
    for (const lang of ["en", "he"] as const) {
      const c = storyStageCopy(lang);
      const s = stageWithBook(STAGE_START);
      expect(s.last).toBe("book");
      expect(stageLines(s, lang, titles[lang])).toEqual([c.bookOn(titles[lang])]);
      expect(c.bookOn(titles[lang])).toContain(titles[lang]);
      if (lang === "he") expect(c.bookOn("x")).toMatch(HEBREW);
      expect(findBannedKidCopy(c.bookOn(titles[lang]))).toEqual([]);
      expect(c.bookOn(titles[lang])).not.toMatch(/score|correct|wrong|נכון|טעות/i);
    }
  });
  it("without a title the arrival falls back to the plain line (never an empty name)", () => {
    expect(stageLines(stageWithBook(STAGE_START), "en")).toEqual([storyStageCopy("en").say.start]);
    expect(stageLines(stageWithBook(STAGE_START), "en", "  ")).toEqual([storyStageCopy("en").say.start]);
    const placed = stageWithBook(run({ type: "pick", prop: "bench" }, { type: "place", spot: 1 }));
    expect(stageLines(placed, "he")).toEqual([storyStageCopy("he").say.back]);
  });
  it("keeps the stage as the child left it (props, history, a boat moment) and ends a show", () => {
    const left = stageReduce(stageWithMoment(run({ type: "pick", prop: "map" }, { type: "place", spot: 0 }), "boat"), { type: "act" });
    const s = stageWithBook(left);
    expect(s.placed).toEqual(left.placed);
    expect(s.history).toEqual(left.history);
    expect(s.moment).toBe("boat");
    expect(s.acting).toBe(false);
    expect(s.picked).toBeNull();
  });
  it("the arrival is greeted once: it survives the hand-over through the draft, then settles to the back line", () => {
    const s = stageWithBook(run({ type: "pick", prop: "plant" }, { type: "place", spot: 2 }));
    const round = decodeStageDraft(encodeStageDraft(s))!;
    expect(round.last).toBe("book");
    expect(round.placed).toEqual(s.placed);
    expect(settledStage(round).last).toBe("back");
    expect(decodeStageDraft(encodeStageDraft(settledStage(round)))!.last).toBe("back");
  });
});
