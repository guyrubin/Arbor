/** Wave 5 play pass (found in the browser on The Festival of Many Flowers): opening a book left
 *  focus on the shelf tile BEHIND the reader, and every page turn dropped it to the page body.
 *  The reader now takes focus on open and hands it to the new page's main control on a turn, only
 *  when focus was lost or sat on the page (never away from the bar's Close or Sound). Fake DOM
 *  nodes; no browser. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[] };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[] }));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const equal = (a?: readonly unknown[], b?: readonly unknown[]) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  return { ...actual,
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useEffect(run: () => void, deps?: readonly unknown[]) { const i = h.cursor++, old = h.slots[i]; if (equal(old?.deps, deps)) return; h.slots[i] = { deps }; run(); },
  };
});

import { readFileSync } from "node:fs";
import { READER_FOCUS_ORDER, readerFocusShouldMove, readerFocusTarget, returnReaderFocus, useReaderFocus } from "./useReaderFocus";
import { missionEscape } from "../kidmode/studioV2/missions/useStepFocus";

class El {
  isConnected = true;
  focused = 0;
  disabled?: boolean;
  constructor(public name: string, public kids: El[] = [], public sel: string[] = []) {}
  focus() { this.focused += 1; doc.activeElement = this; }
  contains(n: unknown): boolean { return n === this || this.kids.some((k) => k.contains(n)); }
  querySelector(s: string): El | null { for (const k of this.kids) { if (k.sel.includes(s)) return k; const d = k.querySelector(s); if (d) return d; } return null; }
}
const body = new El("body");
const doc = { body, documentElement: new El("html"), activeElement: body as unknown };
beforeEach(() => { h.slots = []; doc.activeElement = body; vi.stubGlobal("document", doc); });
afterEach(() => { vi.unstubAllGlobals(); });

function page(controls: El[]) {
  const close = new El("close", [], ["[data-book-close]"]);
  const stage = new El("stage", controls);
  const reader = new El("reader", [close, stage]);
  return { reader, stage, close };
}
const render = (reader: El, stage: El, step: string) => { h.cursor = 0; useReaderFocus({ current: reader as never }, { current: stage as never }, step); };

describe("the book reader's focus", () => {
  it("finds the gesture that reveals the next picture and follows each repair piece to its successor", () => {
    const waiting = new El("tap", [], ["[data-wait-for-tap]"]);
    const next = new El("next", [], ["[data-book-next]"]);
    const p = page([next, waiting]);
    render(p.reader, p.stage, "picture:waiting");
    expect(doc.activeElement).toBe(waiting);
    for (const id of ["top", "bottom"]) {
      const piece = new El(id, [], ["[data-book-item]"]);
      p.stage.kids = [piece];
      doc.activeElement = body;
      render(p.reader, p.stage, "repair:" + id);
      expect(doc.activeElement).toBe(piece);
    }
    doc.activeElement = body;
    p.stage.kids = [next];
    render(p.reader, p.stage, "repair:done");
    expect(doc.activeElement).toBe(next);
  });
  it("prefers the page's main control; a held (disabled) Next gives way to the page's words", () => {
    const open = new El("open", [], ["[data-book-open]"]);
    expect(readerFocusTarget(page([open]).reader)).toBe(open);
    const next = new El("next", [], ["[data-book-next]"]); next.disabled = true;
    const words = new El("words", [], ["section[data-book-text]"]);
    const back = new El("back", [], ["[data-book-back]"]);
    expect(readerFocusTarget(page([back, words, next]).reader)).toBe(words);
    next.disabled = false;
    expect(readerFocusTarget(page([back, words, next]).reader)).toBe(next);
    expect(READER_FOCUS_ORDER.indexOf("[data-book-choose]")).toBeLessThan(READER_FOCUS_ORDER.indexOf("[data-book-next]"));
  });
  it("on open, focus leaves the shelf tile behind the reader and lands on Open", () => {
    const tile = new El("shelf tile");
    doc.activeElement = tile;
    const open = new El("open", [], ["[data-book-open]"]);
    const { reader, stage } = page([open]);
    render(reader, stage, "cover:words");
    expect(open.focused).toBe(1);
    expect(doc.activeElement).toBe(open);
  });
  it("a turn: lost focus (old page's node gone) moves to the new page's control; the bar's Sound keeps it", () => {
    const open = new El("open", [], ["[data-book-open]"]);
    const p = page([open]);
    render(p.reader, p.stage, "cover:words");
    open.isConnected = false; // the old page unmounted under the child's finger
    const next = new El("next", [], ["[data-book-next]"]);
    p.stage.kids = [next];
    render(p.reader, p.stage, "p1:words");
    expect(next.focused).toBe(1);
    // The decision: Choose goes away, the cards come in on the same page.
    const card = new El("card a", [], ["[data-choice-card]"]);
    p.stage.kids = [card];
    next.isConnected = false;
    render(p.reader, p.stage, "p2:cards");
    expect(card.focused).toBe(1);
    // A turn by arrow key while the bar's Sound toggle has focus: left alone.
    const sound = new El("sound");
    p.reader.kids.push(sound);
    doc.activeElement = sound;
    p.stage.kids = [new El("next 2", [], ["[data-book-next]"])];
    render(p.reader, p.stage, "p3:words");
    expect(doc.activeElement).toBe(sound);
  });
  it("readerFocusShouldMove: opening unless already inside; a turn only when lost or on the page", () => {
    const inPage = new El("in page"), inBar = new El("in bar"), gone = new El("gone");
    gone.isConnected = false;
    const stage = new El("stage", [inPage]);
    const reader = new El("reader", [inBar, stage]);
    const d = doc as never;
    expect(readerFocusShouldMove(true, new El("tile") as never, reader as never, stage as never, d)).toBe(true);
    expect(readerFocusShouldMove(true, inBar as never, reader as never, stage as never, d)).toBe(false);
    expect(readerFocusShouldMove(false, body as never, reader as never, stage as never, d)).toBe(true);
    expect(readerFocusShouldMove(false, gone as never, reader as never, stage as never, d)).toBe(true);
    expect(readerFocusShouldMove(false, inPage as never, reader as never, stage as never, d)).toBe(true);
    expect(readerFocusShouldMove(false, inBar as never, reader as never, stage as never, d)).toBe(false);
    expect(readerFocusShouldMove(false, null, reader as never, stage as never, d)).toBe(true);
  });
});

// Wave 6: Escape did nothing in the Kid Mode reader (KidModeOverlay swallows Escape at document
// capture, so the reader's own window listener never heard it). The Kid Mode reader now listens at
// the same capture stage, the way a mission does, closes once, and focus goes back to the opener.
describe("Escape closes the Kid Mode book reader and focus returns to the opener", () => {
  const kidView = readFileSync(new URL("../kidmode/KidBookReaderView.tsx", import.meta.url), "utf8");
  it("the Kid Mode reader is wired like a mission: a capture-stage Escape on its own root, one close, the opener remembered", () => {
    expect(kidView).toMatch(/useMissionEscape\(rootRef, onClose\)/);
    expect(kidView).toMatch(/<div ref=\{rootRef\} className="arbor-play" data-kid-library-book=/);
    expect(kidView).toMatch(/useReaderOpener\(`button\[data-kid-library-book=/);
    // the reader's close toy, END Close and Escape all go through the one-shot close
    expect(kidView).toMatch(/if \(closed\.current\) return;/);
    expect(kidView).toMatch(/<BookReader [^>]*onClose=\{onClose\}/);
  });
  it("an Escape pressed inside the reader closes it; one pressed elsewhere does not", () => {
    const words = new El("words");
    const reader = new El("reader", [words]);
    const onClose = vi.fn();
    const prevented = vi.fn();
    expect(missionEscape({ key: "Escape", target: words as never, preventDefault: prevented }, reader as never, onClose)).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(prevented).toHaveBeenCalledTimes(1);
    expect(missionEscape({ key: "Escape", target: new El("tile") as never, preventDefault: prevented }, reader as never, onClose)).toBe(false);
    expect(missionEscape({ key: "ArrowRight", target: words as never, preventDefault: prevented }, reader as never, onClose)).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("returnReaderFocus: the opener gets focus back when it was lost; a gone opener falls back to the book's tile; a live focus is left alone", () => {
    const tile = new El("tile", [], ['button[data-kid-library-book="festival-of-many-flowers"]']);
    const shelf = new El("shelf", [tile]);
    const d = { ...doc, activeElement: body as unknown, querySelector: (sel: string) => shelf.querySelector(sel) };
    d.activeElement = body;
    const opener = new El("plan rail book");
    opener.focus = function () { this.focused += 1; d.activeElement = this; };
    returnReaderFocus(opener as never, 'button[data-kid-library-book="festival-of-many-flowers"]', d as never);
    expect(opener.focused).toBe(1);
    // the opener is gone (the screen behind re-rendered): the book's own tile
    d.activeElement = body;
    opener.isConnected = false;
    tile.focus = function () { this.focused += 1; d.activeElement = this; };
    returnReaderFocus(opener as never, 'button[data-kid-library-book="festival-of-many-flowers"]', d as never);
    expect(tile.focused).toBe(1);
    // the child went on (a mission took focus): nothing moves
    const mission = new El("mission");
    d.activeElement = mission;
    returnReaderFocus(tile as never, null, d as never);
    expect(tile.focused).toBe(1);
    expect(d.activeElement).toBe(mission);
  });
});
