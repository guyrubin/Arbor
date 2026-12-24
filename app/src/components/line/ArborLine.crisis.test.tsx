/**
 * S2 · B-ASKJB-49 (critic S2-C1-01) — the crisis screen on the Arbor Line's own Keep.
 *
 * The capture sheet's save reaches /api/extract-log, whose crisis screen answers 409 and shows
 * the helplines. The Line's in-bar Keep writes directly, so it must run the SAME screen first:
 * crisis words are never suggested or kept by the bar, nothing is written, the words stay in
 * the draft, and the helplines are raised above the bar in the request's language. Ordinary
 * words still go through Arbor suggests → Keep. Synthetic words only.
 *
 * Interaction evidence with stable hook slots (no DOM), as AnswerActions.test does.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ cursor: 0, slots: [] as any[] }));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState: (initial: any) => {
    const at = hooks.cursor++;
    if (!(at in hooks.slots)) hooks.slots[at] = typeof initial === "function" ? initial() : initial;
    return [hooks.slots[at], (next: any) => { hooks.slots[at] = typeof next === "function" ? next(hooks.slots[at]) : next; }];
  },
  useRef: (initial: any) => {
    const at = hooks.cursor++;
    if (!(at in hooks.slots)) hooks.slots[at] = { current: initial };
    return hooks.slots[at];
  },
  useEffect: () => {},
  useId: () => ":line:",
}));

const host = vi.hoisted(() => ({
  draft: "",
  crisis: false,
  saveMoment: vi.fn(async () => ({ id: "log-1", trigger: "x" })),
  openCaptureSheet: vi.fn(),
  setChatInput: vi.fn((v: string) => { host.draft = v; }),
  raiseLineCrisis: vi.fn(),
}));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  activeTab: "development", childProfile: { id: "c1", name: "Dylan Cohen" }, chatInput: host.draft, setChatInput: host.setChatInput,
  openCaptureSheet: host.openCaptureSheet, setActiveTab: () => undefined, activeFamilyTopic: null,
  saveMoment: host.saveMoment, deleteLog: async () => undefined,
}) }));
vi.mock("../search/useSearchResults", () => ({ useSearchResults: () => ({
  ordered: host.draft.trim() ? [{ kind: "keep", id: "keep", label: "Keep a moment", icon: "bookmark", go: () => undefined }] : [],
  kindLabel: () => "",
}) }));
vi.mock("../../lib/lineCrisis", () => ({ useLineCrisis: () => host.crisis ? { childId: "c1", requestLang: "he" } : null, clearLineCrisis: () => undefined, raiseLineCrisis: host.raiseLineCrisis }));
vi.mock("../../lib/analytics", () => ({ track: () => undefined }));
vi.mock("../../lib/api", () => ({ getAiLanguage: () => "he" }));
vi.mock("../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams() }));
vi.mock("../../hooks/useSyncStatus", () => ({ useOnline: () => true }));
vi.mock("../../design/useComposition", () => ({ useComposition: () => "desk" }));
vi.mock("../../lib/lineScope", async (original) => ({ ...await original<typeof import("../../lib/lineScope")>(), useLineArea: () => "talking" }));

import ArborLine, { LineSuggest } from "./ArborLine";
import { lineKeepScreen } from "./lineKeepScreen";

type El = React.ReactElement<Record<string, any>>;
function elements(node: React.ReactNode): El[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement<Record<string, any>>(node)) return [];
  const e = node as El;
  return [e, ...React.Children.toArray(e.props.children).flatMap(elements)];
}
const onHardMoment = vi.fn();
const render = (hardMomentDoor = false) => {
  hooks.cursor = 0;
  return ArborLine({
    uiLang: "en", inputRef: { current: null }, hardMomentDoor,
    onOpen: () => undefined, onSend: () => undefined, onVoice: () => undefined, onHardMoment, onKnows: () => undefined,
  });
};
const byTestId = (tree: React.ReactNode, id: string) => elements(tree).find((e) => e.props["data-testid"] === id);
const suggestEl = (tree: React.ReactNode) => elements(tree).find((e) => e.type === LineSuggest);
const state = (tree: React.ReactNode) => byTestId(tree, "arbor-line")?.props["data-state"] ?? (suggestEl(tree) ? "suggest" : undefined);

/** Type the words, open the results, pick the "Keep a moment" row. */
const pickKeepRow = (words: string) => {
  host.draft = words;
  byTestId(render(), "line-input")!.props.onFocus();
  const keepRow = byTestId(render(), "line-keep-row");
  expect(keepRow).toBeTruthy();
  keepRow!.props.onClick();
  return render();
};

// Synthetic crisis words a parent could type, in the languages the screen covers.
const CRISIS = [
  "He said he wants to die and hurt himself",
  "She says she wants to hurt herself",
  "I might hurt myself tonight",
  "הוא אמר שהוא רוצה למות",
  "היא אמרה שהיא רוצה לפגוע בעצמה",
];
const ORDINARY = ["He said butterfly for the first time", "הוא אמר פרפר בפעם הראשונה", "She climbed the big slide by herself"];

beforeEach(() => {
  hooks.slots = [];
  host.draft = "";
  host.crisis = false;
  onHardMoment.mockClear();
  host.saveMoment.mockClear(); host.openCaptureSheet.mockClear(); host.setChatInput.mockClear(); host.raiseLineCrisis.mockClear();
});

describe("S2 · the Line's Keep runs the crisis screen /extract-log runs (B-ASKJB-49)", () => {
  it("keeps the crisis handoff clear on focus return, while allowing an explicit tap", () => {
    host.crisis = true;
    byTestId(render(), "line-input")!.props.onFocus();
    expect(byTestId(render(), "line-input")!.props["aria-expanded"]).toBe(false);
    expect(byTestId(render(), "line-crisis")).toBeTruthy();
    byTestId(render(), "line-input")!.props.onClick();
    expect(byTestId(render(), "line-input")!.props["aria-expanded"]).toBe(true);
    expect(byTestId(render(), "line-crisis")).toBeTruthy();
  });

  it.each(CRISIS)("crisis words (%s): no suggestion, nothing kept, helplines raised, words stay", (words) => {
    const tree = pickKeepRow(words);
    expect(state(tree)).toBe("ready");
    expect(suggestEl(tree)).toBeUndefined();
    expect(host.saveMoment).not.toHaveBeenCalled();
    expect(host.openCaptureSheet).not.toHaveBeenCalled();
    expect(host.raiseLineCrisis).toHaveBeenCalledTimes(1);
    expect(host.raiseLineCrisis).toHaveBeenCalledWith({ childId: "c1", requestLang: "he" });
    // The draft is never cleared: the parent's words are still theirs.
    expect(host.setChatInput).not.toHaveBeenCalled();
    expect(host.draft).toBe(words);
  });

  it.each(ORDINARY)("ordinary words (%s): Arbor suggests, and Keep writes once", async (words) => {
    const tree = pickKeepRow(words);
    expect(host.raiseLineCrisis).not.toHaveBeenCalled();
    const suggest = suggestEl(tree);
    expect(suggest).toBeTruthy();
    suggest!.props.onKeep();
    await vi.waitFor(() => expect(host.saveMoment).toHaveBeenCalledTimes(1));
    expect(host.raiseLineCrisis).not.toHaveBeenCalled();
  });

  it("the screen is the server's own input screen, on the same field", () => {
    for (const words of CRISIS) expect(lineKeepScreen(words)).not.toBeNull();
    for (const words of ORDINARY) expect(lineKeepScreen(words)).toBeNull();
    expect(lineKeepScreen("   ")).toBeNull();
    const screen = readFileSync(new URL("./lineKeepScreen.ts", import.meta.url), "utf8");
    expect(screen).toContain("screenForImmediateEscalation({ message })");
  });

  it("Keep screens again before it writes (never written by the bar), and the stop raises the card", () => {
    const src = readFileSync(new URL("./ArborLine.tsx", import.meta.url), "utf8");
    const keepFn = src.slice(src.indexOf("const keep = async () => {"), src.indexOf("const undo = async () => {"));
    expect(keepFn.indexOf("if (stopForCrisis(words)) return;")).toBeGreaterThan(-1);
    expect(keepFn.indexOf("if (stopForCrisis(words)) return;")).toBeLessThan(keepFn.indexOf("saveMoment("));
    const stop = src.slice(src.indexOf("const stopForCrisis = "), src.indexOf("const suggest = "));
    expect(stop).toContain("lineKeepScreen(words)");
    expect(stop).toContain("raiseLineCrisis({ childId: childProfile.id, requestLang: getAiLanguage() });");
    expect(stop).not.toMatch(/saveMoment|setChatInput|track\(/);
  });
});

describe("S2 · the hard-moment door's taps reach the one sheet (critic S2-C1-05)", () => {
  it("the gated quick row opens it once, and is absent when the gate is closed", () => {
    byTestId(render(true), "line-input")!.props.onFocus();
    const row = elements(render(true)).find((e) => e.props["data-line-quick"] === "hard");
    expect(row).toBeTruthy();
    row!.props.onClick();
    expect(onHardMoment).toHaveBeenCalledOnce();
    expect(host.openCaptureSheet).not.toHaveBeenCalled();
    hooks.slots = [];
    byTestId(render(false), "line-input")!.props.onFocus();
    expect(elements(render(false)).find((e) => e.props["data-line-quick"] === "hard")).toBeUndefined();
  });
  it("beside Arbor's suggestion it opens the same sheet once and drops the suggestion", () => {
    host.draft = "She cried at drop-off and then calmed down";
    byTestId(render(true), "line-input")!.props.onFocus();
    byTestId(render(true), "line-keep-row")!.props.onClick();
    const suggest = suggestEl(render(true));
    expect(suggest!.props.hardMomentDoor).toBe(true);
    suggest!.props.onHardMoment();
    expect(onHardMoment).toHaveBeenCalledOnce();
    expect(state(render(true))).toBe("ready");
  });
});
