/**
 * H18 — the clip coach card's flow (Guy 2 Dec 2026 child_voice approval, clip
 * coach only): "Get coaching" sends the clip, the words heard and the line
 * come back in pencil, "Keep these notes" keeps them, Undo follows every keep,
 * discard and delete, a crisis shows the helplines and keeps nothing, the
 * phone counts the turns when the server cannot coach, and revoking voice
 * consent deletes the notes.
 *
 * Real component callbacks with stable hook slots (the coachReportInteractions
 * pattern): state and interaction evidence, not a DOM or visual audit.
 * Synthetic data only.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ cursor: 0, slots: [] as any[], effects: [] as (() => unknown)[] }));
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
  useEffect: (fn: () => unknown) => { hooks.effects.push(fn); },
}));

const h = vi.hoisted(() => ({
  items: [] as any[],
  upsert: vi.fn(async (_doc: any) => {}),
  remove: vi.fn(async (_id: string) => {}),
  clipCoach: vi.fn(),
  setActiveTab: vi.fn(),
}));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "synthetic-child", name: "Noa" }, setActiveTab: h.setActiveTab }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: "en", t: (k: string) => k }) }));
vi.mock("../../../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: h.items, loaded: true, upsert: h.upsert, remove: h.remove }) }));
vi.mock("../../../../lib/api", async (original) => {
  const real = await original<typeof import("../../../../lib/api")>();
  return { ...real, api: { ...real.api, clipCoach: h.clipCoach, listConsent: vi.fn(async () => ({ grants: [] })), grantConsent: vi.fn() } };
});
vi.mock("../../../../lib/care/turnAnalysis", async (original) => ({
  ...await original<typeof import("../../../../lib/care/turnAnalysis")>(),
  turnNotes: () => ({ turns: [{ who: "parent", startSec: 0, endSec: 1 }, { who: "pause", startSec: 1, endSec: 3 }, { who: "child", startSec: 3, endSec: 4 }], waits: 1, parentRun: 1, parentTurns: 1, childTurns: 1, twoVoices: true }),
}));

import ClipCoach, { ClipConsent, countLine, keptWordId } from "./ClipCoach";
import { ApiError, EscalationRequiredError } from "../../../../lib/api";
import { UrgentSupport } from "../../../safety/UrgentSupport";
import AiDisclosureLine from "../../../companion/AiDisclosureLine";
import { careR2Copy } from "../careR2Copy";

const c = careR2Copy("en").clip;
type El = React.ReactElement<Record<string, any>>;
function elements(node: React.ReactNode): El[] {
  if (!React.isValidElement<Record<string, any>>(node)) return Array.isArray(node) ? node.flatMap(elements) : [];
  const e = node as El;
  return [e, ...React.Children.toArray(e.props.children).flatMap(elements)];
}
function text(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return React.isValidElement<Record<string, any>>(node) ? text((node as El).props.children) : "";
}
const byId = (tree: React.ReactNode, id: string) => elements(tree).find((e) => e.props["data-testid"] === id);

// Slots in the component's hook order.
const S = { consent: 0, consentTick: 1, consentBusy: 2, phase: 3, draft: 4, secs: 5, audioUrl: 6, error: 7, notice: 8, crisis: 9, undo: 10, blob: 11, voiceOff: 14 };
function render() { hooks.cursor = 0; hooks.effects = []; return ClipCoach(); }
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };

const RESPONSE = {
  turns: [
    { who: "parent", text: "Here comes the train.", startSec: 1, endSec: 2.5 },
    { who: "child", text: "train", startSec: 4.5, endSec: 5.2 },
    { who: "parent", text: "Long train.", startSec: 6, endSec: 7 },
  ],
  counts: { parentTurns: 2, childTurns: 1, waits: 1, addedWords: 1, questionRun: 0, childWords: 1 },
  coachingLine: "Wait five seconds after your turn.",
  durationSec: 20,
};

/** A recorded clip, waiting for "Get coaching". */
function recorded() {
  hooks.slots = [];
  render();
  hooks.slots[S.consent] = "granted";
  hooks.slots[S.phase] = "recorded";
  hooks.slots[S.secs] = 20;
  hooks.slots[S.blob] = { current: new Blob([new Uint8Array(400)], { type: "audio/webm" }) };
}

beforeEach(() => {
  h.items = [];
  vi.clearAllMocks();
  vi.stubGlobal("FileReader", class {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    error = null;
    readAsDataURL(_b: Blob) { this.result = `data:audio/webm;base64,${"A".repeat(600)}`; setTimeout(() => this.onload?.(), 0); }
  });
  vi.stubGlobal("URL", Object.assign(globalThis.URL, { revokeObjectURL: vi.fn() }));
});

describe("H18 clip coach — Get coaching, pencil, keep, undo", () => {
  it("before sending: the line about what leaves the phone and the AI line sit with the Get coaching button", () => {
    recorded();
    const tree = render();
    expect(text(byId(tree, "care-clip-leaves")!.props.children)).toBe(c.leaves);
    expect(text(byId(tree, "care-clip-coach-go")!.props.children)).toBe("Get coaching");
    expect(elements(tree).some((e) => e.type === AiDisclosureLine)).toBe(true);
  });

  it("Get coaching sends the clip once and shows the words heard and the line in pencil; nothing is kept yet", async () => {
    recorded();
    h.clipCoach.mockResolvedValue(RESPONSE);
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    expect(h.clipCoach).toHaveBeenCalledTimes(1);
    const sent = h.clipCoach.mock.calls[0][0];
    expect(sent).toMatchObject({ childId: "synthetic-child", durationSec: 20, language: "en", childName: "Noa" });
    expect(sent.audio.dataUrl).toMatch(/^data:audio\/webm;base64,/);
    // The recording is dropped once the notes are made (D7).
    expect(hooks.slots[S.blob].current).toBeNull();
    const tree = render();
    expect(byId(tree, "care-clip-notes")!.props["data-source"]).toBe("arbor");
    expect(text(byId(tree, "care-clip-try")!.props.children)).toBe(RESPONSE.coachingLine);
    expect(text(byId(tree, "care-clip-transcript")!)).toContain("Long train.");
    expect(byId(tree, "care-clip-keep")).toBeDefined();
    expect(text(tree)).toContain(c.pencil);
    expect(text(tree)).toContain(c.added(1));
    expect(h.upsert).not.toHaveBeenCalled();
  });

  // polish 2 Dec (CAP-Speech): "What you did" is a card whose lines lead with a bold count, and the
  // child's words are chips; a chip the parent keeps goes to the Words shelf (langObs), once per clip and word.
  it("What you did leads each line with a bold count; a word chip keeps the word on the Words shelf", async () => {
    recorded();
    h.clipCoach.mockResolvedValue(RESPONSE);
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    const tree = render();
    const did = elements(byId(tree, "care-clip-did")!);
    expect(did.filter((e) => e.type === "b" && e.props.className === "c2-num").map((e) => text(e.props.children))).toEqual(["1", "1", "2"]);
    const chips = elements(tree).filter((e) => e.props["data-testid"] === "care-clip-word");
    expect(chips.map((e) => text(e.props.children[0]))).toEqual(["train"]);
    const draftId = hooks.slots[S.draft].id;
    byId(tree, "care-clip-word-keep")!.props.onClick();
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.upsert.mock.calls[0][0]).toMatchObject({ id: keptWordId(draftId, "train"), phrase: "train" });
    // Kept: the chip says so, and a second tap takes it back.
    h.items = [{ id: keptWordId(draftId, "train"), timestamp: "x", language: "English", phrase: "train" }];
    const kept = render();
    expect(byId(kept, "care-clip-word-keep")!.props["aria-pressed"]).toBe(true);
    byId(kept, "care-clip-word-keep")!.props.onClick();
    expect(h.remove).toHaveBeenCalledWith(keptWordId(draftId, "train"));
    expect(countLine("No count here")).toBe("No count here");
  });

  it("Keep these notes keeps them with the transcript and counts; Undo takes them back to pencil", async () => {
    recorded();
    h.clipCoach.mockResolvedValue(RESPONSE);
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    await byId(render(), "care-clip-keep")!.props.onClick();
    expect(h.upsert).toHaveBeenCalledTimes(1);
    const kept = h.upsert.mock.calls[0][0];
    expect(kept).toMatchObject({ source: "arbor", coachingLine: RESPONSE.coachingLine, addedWords: 1, newWords: 1 });
    expect(kept.transcript).toHaveLength(3);
    expect(JSON.stringify(kept)).not.toMatch(/base64|dataUrl|audio/);
    h.items = [kept];
    let tree = render();
    expect(text(byId(tree, "care-clip-undo")!)).toContain(c.kept);
    byId(tree, "care-clip-undo-btn")!.props.onClick();
    expect(h.remove).toHaveBeenCalledWith(kept.id);
    h.items = [];
    tree = render();
    expect(byId(tree, "care-clip-keep")).toBeDefined();
  });

  it("Don't keep and Delete both offer Undo", async () => {
    recorded();
    h.clipCoach.mockResolvedValue(RESPONSE);
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    byId(render(), "care-clip-discard")!.props.onClick();
    let tree = render();
    expect(byId(tree, "care-clip-notes")).toBeUndefined();
    byId(tree, "care-clip-undo-btn")!.props.onClick();
    expect(byId(render(), "care-clip-keep")).toBeDefined();

    const doc = { ...hooks.slots[S.draft] };
    hooks.slots[S.draft] = null;
    h.items = [doc];
    byId(render(), "care-clip-remove")!.props.onClick();
    expect(h.remove).toHaveBeenCalledWith(doc.id);
    tree = render();
    expect(text(byId(tree, "care-clip-undo")!)).toContain(c.removed);
    byId(tree, "care-clip-undo-btn")!.props.onClick();
    expect(h.upsert).toHaveBeenCalledWith(doc);
  });
});

describe("H18 clip coach — crisis, fallback, consent", () => {
  it("a crisis in the transcript shows the helplines and keeps nothing", async () => {
    recorded();
    h.clipCoach.mockRejectedValue(new EscalationRequiredError("Professional support recommended", { category: "self_harm" }));
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    const tree = render();
    const card = elements(tree).find((e) => e.type === UrgentSupport);
    expect(card?.props).toMatchObject({ testId: "care-clip-urgent-support", requestLang: "en", lead: c.crisisLead });
    expect(byId(tree, "care-clip-notes")).toBeUndefined();
    expect(hooks.slots[S.draft]).toBeNull();
    expect(hooks.slots[S.blob].current).toBeNull();
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("when the server cannot coach, the phone counts the turns (offline fallback) and says so", async () => {
    vi.stubGlobal("window", Object.assign(globalThis.window ?? {}, {
      AudioContext: class { decodeAudioData = async () => ({ getChannelData: () => new Float32Array(8000), sampleRate: 8000 }); close = async () => {}; },
    }));
    recorded();
    (hooks.slots[S.blob].current as Blob).arrayBuffer = async () => new ArrayBuffer(8);
    h.clipCoach.mockRejectedValue(new ApiError("Clip coaching is not available here", 503));
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    const tree = render();
    expect(byId(tree, "care-clip-notes")!.props["data-source"]).toBe("phone");
    expect(text(byId(tree, "care-clip-notice")!)).toBe(c.onPhone);
    expect(byId(tree, "care-clip-transcript")).toBeUndefined();
    expect(byId(tree, "care-clip-keep")).toBeDefined();
  });

  it("over the daily clip meter, the phone counts and the notice says Arbor is resting", async () => {
    vi.stubGlobal("window", Object.assign(globalThis.window ?? {}, {
      AudioContext: class { decodeAudioData = async () => ({ getChannelData: () => new Float32Array(8000), sampleRate: 8000 }); close = async () => {}; },
    }));
    recorded();
    (hooks.slots[S.blob].current as Blob).arrayBuffer = async () => new ArrayBuffer(8);
    h.clipCoach.mockRejectedValue(new ApiError("Daily clip limit reached", 429));
    byId(render(), "care-clip-coach-go")!.props.onClick();
    await settle();
    expect(text(byId(render(), "care-clip-notice")!)).toBe(c.resting);
  });

  it("revoking voice consent deletes the kept notes and drops the draft in pencil", async () => {
    hooks.slots = [];
    h.items = [{ id: "clip-a", at: "2026-12-01T10:00:00.000Z", durationSec: 30, turns: [], waits: 0, parentRun: 0, tryKey: "keep" }, { id: "clip-b", at: "2026-12-02T10:00:00.000Z", durationSec: 30, turns: [], waits: 0, parentRun: 0, tryKey: "keep" }];
    render();
    hooks.slots[S.consent] = "absent";
    // Voice processing itself is off (not only a Speech Coach grant that never covered the clip).
    hooks.slots[S.voiceOff] = true;
    hooks.slots[S.draft] = { id: "clip-pencil", at: "2026-12-02T11:00:00.000Z", durationSec: 30, turns: [], waits: 0, parentRun: 0, tryKey: "keep" };
    render();
    for (const fn of hooks.effects) fn();
    expect(h.remove.mock.calls.map((x) => x[0]).sort()).toEqual(["clip-a", "clip-b"]);
    expect(hooks.slots[S.draft]).toBeNull();
  });

  it("a Speech Coach grant that never covered the clip shows the consent block but deletes no kept notes", async () => {
    hooks.slots = [];
    h.items = [{ id: "clip-a", at: "2026-12-01T10:00:00.000Z", durationSec: 30, turns: [], waits: 0, parentRun: 0, tryKey: "keep" }];
    render();
    hooks.slots[S.consent] = "absent";
    hooks.slots[S.voiceOff] = false;
    const tree = render();
    for (const fn of hooks.effects) fn();
    expect(elements(tree).some((e) => e.type === ClipConsent)).toBe(true);
    expect(h.remove).not.toHaveBeenCalled();
  });
});
