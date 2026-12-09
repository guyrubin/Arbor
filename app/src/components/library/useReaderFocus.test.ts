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

import { READER_FOCUS_ORDER, readerFocusShouldMove, readerFocusTarget, useReaderFocus } from "./useReaderFocus";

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
