/* H18 — the clip coach's notes on the phone (pure). Synthetic words only. */
import { describe, expect, it } from "vitest";
import { barTurns, isClipCoachResponse, newChildWords, parentRunOf, type ClipLine } from "./clipCoachNotes";

const L = (who: ClipLine["who"], text: string, startSec: number, endSec: number): ClipLine => ({ who, text, startSec, endSec });
const clip = [L("parent", "Here comes the train.", 1, 2.5), L("child", "train", 4.5, 5.2), L("other", "Me!", 5.3, 5.6), L("parent", "Long train.", 6, 7), L("parent", "Where?", 7.2, 8), L("child", "up hill", 9, 10)];

describe("clipCoachNotes", () => {
  it("the turn bar shows parent and child turns and the waits between, never another speaker", () => {
    const bar = barTurns(clip);
    expect(bar.map((t) => t.who)).toEqual(["parent", "pause", "child", "parent", "parent", "child"]);
    expect(bar[1]).toEqual({ who: "pause", startSec: 2.5, endSec: 4.5 });
  });

  it("the parent's longest run of turns", () => {
    expect(parentRunOf(clip)).toBe(2);
    expect(parentRunOf([])).toBe(0);
  });

  it("new words count the child's words no earlier kept clip held (Hebrew too)", () => {
    expect(newChildWords(clip, [])).toBe(3);
    expect(newChildWords(clip, [[L("child", "Train!", 0, 1)]])).toBe(2);
    expect(newChildWords([L("child", "רכבת ארוכה", 0, 1)], [[L("child", "רכבת", 0, 1)], [L("parent", "ארוכה", 0, 1)]])).toBe(1);
  });

  it("only a complete answer is used; anything else falls back to the phone", () => {
    expect(isClipCoachResponse({ turns: [], counts: { waits: 0 }, coachingLine: "Wait." })).toBe(true);
    expect(isClipCoachResponse({ turns: [], counts: { waits: 0 }, coachingLine: " " })).toBe(false);
    expect(isClipCoachResponse({ turns: [], coachingLine: "Wait." })).toBe(false);
    expect(isClipCoachResponse(null)).toBe(false);
  });
});
