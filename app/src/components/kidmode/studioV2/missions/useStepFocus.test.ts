/** Wave 5 play pass: when a mission moves to a new step, focus goes to the new step's own control
 *  instead of falling to the page body (found in the browser: Lost Tune, Bottle Post and the big
 *  track all left a keyboard or screen-reader user on <body> after every step). It never steals
 *  focus from something still on screen outside the mission. Fake DOM nodes; no browser. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[] };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], layout: 0, passive: 0 }));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const equal = (a?: readonly unknown[], b?: readonly unknown[]) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  return { ...actual,
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useEffect(run: () => void, deps?: readonly unknown[]) { h.passive += 1; const i = h.cursor++, old = h.slots[i]; if (equal(old?.deps, deps)) return; h.slots[i] = { deps }; run(); },
    useLayoutEffect(run: () => void, deps?: readonly unknown[]) { h.layout += 1; const i = h.cursor++, old = h.slots[i]; if (equal(old?.deps, deps)) return; h.slots[i] = { deps }; run(); },
  };
});

import { missionEscape, returnFocusTo, stepFocusLost, stepFocusTarget, useStepFocus } from "./useStepFocus";

class FakeEl {
  isConnected = true;
  focused = 0;
  constructor(public name: string, public kids: FakeEl[] = [], public matches: string[] = []) {}
  focus() { this.focused += 1; doc.activeElement = this as never; }
  contains(n: unknown): boolean { return n === this || this.kids.some((k) => k.contains(n)); }
  querySelector(sel: string): FakeEl | null { for (const k of this.kids) { if (k.matches.includes(sel)) return k; const deep = k.querySelector(sel); if (deep) return deep; } return null; }
}
const body = new FakeEl("body");
const doc = { body, documentElement: new FakeEl("html"), activeElement: body as unknown };

beforeEach(() => { h.slots = []; h.layout = 0; h.passive = 0; doc.activeElement = body; vi.stubGlobal("document", doc); });
afterEach(() => { vi.unstubAllGlobals(); });

function render(root: FakeEl, step: string, selector?: string | null, onMount = false, sync?: boolean) {
  h.cursor = 0;
  useStepFocus({ current: root as never }, step, selector, onMount, sync);
}

describe("stepFocusTarget / stepFocusLost", () => {
  it("prefers the step's selector, else the first enabled button", () => {
    const go = new FakeEl("go", [], ["[data-go]", "button:not([disabled])"]);
    const close = new FakeEl("close", [], ["button:not([disabled])"]);
    const root = new FakeEl("root", [close, go]);
    expect(stepFocusTarget(root as never, "[data-go]")).toBe(go);
    expect(stepFocusTarget(root as never, "[data-missing]")).toBe(close);
    expect(stepFocusTarget(root as never)).toBe(close);
    expect(stepFocusTarget(null)).toBeNull();
  });
  it("focus is lost on body, nothing or a detached node; ours inside the mission; kept elsewhere", () => {
    const inside = new FakeEl("inside"), outside = new FakeEl("bar sound toggle"), gone = new FakeEl("gone");
    gone.isConnected = false;
    const root = new FakeEl("root", [inside]);
    expect(stepFocusLost(null, root as never, doc as never)).toBe(true);
    expect(stepFocusLost(body as never, root as never, doc as never)).toBe(true);
    expect(stepFocusLost(gone as never, root as never, doc as never)).toBe(true);
    expect(stepFocusLost(inside as never, root as never, doc as never)).toBe(true);
    expect(stepFocusLost(outside as never, root as never, doc as never)).toBe(false);
  });
});

describe("useStepFocus", () => {
  it("a new step moves focus off the body to the step's control; the first render does not (unless asked)", () => {
    const tile = new FakeEl("tile", [], [".band__body button", "button:not([disabled])"]);
    const root = new FakeEl("root", [tile]);
    render(root, "invite", ".band__body button");
    expect(tile.focused).toBe(0);
    render(root, "build", ".band__body button");
    expect(tile.focused).toBe(1);
    expect(doc.activeElement).toBe(tile);
    render(root, "build", ".band__body button"); // same step: nothing moves
    expect(tile.focused).toBe(1);
  });
  it("onMount: a screen that replaced its door takes focus at once", () => {
    const wind = new FakeEl("wind", [], ["button:not([disabled])"]);
    render(new FakeEl("root", [wind]), "drive:1", null, true);
    expect(wind.focused).toBe(1);
  });
  it("never steals focus from a control still on screen outside the mission", () => {
    const outside = new FakeEl("sound toggle");
    const btn = new FakeEl("btn", [], ["button:not([disabled])"]);
    const root = new FakeEl("root", [btn]);
    render(root, "a");
    doc.activeElement = outside;
    render(root, "b");
    expect(btn.focused).toBe(0);
    expect(doc.activeElement).toBe(outside);
  });
});

describe("useStepFocus sync (wave 8: the Wind-up Racer's phases and the big track's stages)", () => {
  it("moves focus in a layout effect (the same commit as the step swap); the default stays after paint", () => {
    const wind = new FakeEl("wind", [], ["[data-garage-drive-wind]", "button:not([disabled])"]);
    const root = new FakeEl("root", [wind]);
    render(root, "drive:0", "[data-garage-drive-wind]", true, true);
    doc.activeElement = body; // the step swap removed the focused control
    render(root, "rest:0", "[data-garage-drive-wind]", true, true);
    expect(h.layout).toBe(2); expect(h.passive).toBe(0);
    expect(wind.focused).toBe(2); expect(doc.activeElement).toBe(wind);
    render(root, "arrival:0", "[data-garage-drive-wind]", true);
    expect(h.passive).toBe(1); expect(h.layout).toBe(2);
  });
  it("sync still never steals focus from a control outside the mission", () => {
    const outside = new FakeEl("sound toggle");
    const btn = new FakeEl("btn", [], ["button:not([disabled])"]);
    const root = new FakeEl("root", [btn]);
    render(root, "a", null, false, true);
    doc.activeElement = outside;
    render(root, "b", null, false, true);
    expect(btn.focused).toBe(0); expect(doc.activeElement).toBe(outside);
  });
});

describe("returnFocusTo (a mission closed)", () => {
  it("focus lost to the body goes back to the door in the room; a live control keeps it; no door, nothing", () => {
    const door = new FakeEl("door", [], ["[data-band-entry]"]);
    const page = { ...doc, activeElement: body as unknown, querySelector: (sel: string) => (sel === "[data-band-entry]" ? door : null) };
    door.focus = () => { door.focused += 1; page.activeElement = door; };
    returnFocusTo("[data-band-entry]", page as never);
    expect(door.focused).toBe(1);
    const sound = new FakeEl("sound toggle");
    page.activeElement = sound;
    returnFocusTo("[data-band-entry]", page as never);
    expect(door.focused).toBe(1);
    page.activeElement = body;
    returnFocusTo("[data-bottle-post-door]", page as never); // the child went on to Bottle Lab: no door here
    expect(page.activeElement).toBe(body);
  });
});

describe("missionEscape (Kid Mode's page-wide Escape lock would swallow the mission's onKeyDown)", () => {
  it("Escape pressed inside the mission closes it and marks the event handled; elsewhere or another key, nothing", () => {
    const inside = new FakeEl("close"), outside = new FakeEl("bar");
    const root = new FakeEl("mission", [inside]);
    let closed = 0;
    const ev = (key: string, target: unknown) => ({ key, target, prevented: false, preventDefault() { this.prevented = true; } });
    const esc = ev("Escape", inside);
    expect(missionEscape(esc as never, root as never, () => { closed += 1; })).toBe(true);
    expect(closed).toBe(1); expect(esc.prevented).toBe(true);
    expect(missionEscape(ev("Escape", outside) as never, root as never, () => { closed += 1; })).toBe(false);
    expect(missionEscape(ev("Enter", inside) as never, root as never, () => { closed += 1; })).toBe(false);
    expect(missionEscape(ev("Escape", inside) as never, null, () => { closed += 1; })).toBe(false);
    expect(closed).toBe(1);
  });
});

