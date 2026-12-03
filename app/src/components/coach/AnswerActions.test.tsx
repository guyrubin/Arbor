/**
 * H01 / H02 — the three buttons under Arbor's answer, their short forms and
 * the one receipt line (components/coach/AnswerActions.tsx).
 *
 *  - ≤3 buttons, only the first filled, Save last where it appears;
 *  - every button opens a short PREFILLED form (or, for Read it to me / the
 *    calm timer / Keep the moment, acts at once with nothing written), and
 *    NOTHING is written before the parent confirms;
 *  - Save writes only the keepable contract fields (never risk, domains,
 *    hypotheses, escalation or avoid) and answers with ONE receipt naming
 *    For you › Your playbook, with Undo that removes the row;
 *  - Make it a routine starts a plan-routine-answer-<ms> plan with the days
 *    and time chosen; Undo deletes it;
 *  - the visit buttons write each confirmed line to the durable Care list
 *    (`apptQuestions`, Care › Visits › Questions for the next visit) in place;
 *    two hand-offs both survive and Undo removes only its own rows;
 *  - telemetry carries ids only.
 * State/interaction unit evidence with stable hook slots (no DOM).
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachContract, ActionPlan } from "../../types";
import { routineIdOfPlan } from "../../lib/routineTemplates";
import { translate } from "../../lib/i18n";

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
}));
const voice = vi.hoisted(() => ({ speakText: vi.fn(() => 7), stopVoice: vi.fn(), voiceSupported: vi.fn(() => true) }));
vi.mock("../../lib/voice", () => voice);
const kpi = vi.hoisted(() => ({ trackAnswerButtonTap: vi.fn() }));
vi.mock("../../lib/kpiEvents", () => kpi);

import AnswerActions, { type AnswerHost } from "./AnswerActions";

type El = React.ReactElement<Record<string, any>>;
function elements(node: React.ReactNode): El[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement<Record<string, any>>(node)) return [];
  const e = node as El;
  return [e, ...React.Children.toArray(e.props.children).flatMap(elements)];
}
function text(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return React.isValidElement<Record<string, any>>(node) ? text((node as El).props.children) : "";
}
const byTestId = (tree: React.ReactNode, id: string) => elements(tree).find((e) => e.props["data-testid"] === id || e.props.testId === id);
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function contract(over: Partial<CoachContract> = {}): CoachContract {
  return {
    text: "Leaving the house is the hard switch.", riskLevel: "low", ageBand: "", domains: ["social_development"] as CoachContract["domains"],
    nonDiagnosticHypotheses: [{ label: "HYPOTHESIS", confidence: "low", rationale: "r" }],
    todayPlan: ["Give a two-minute heads-up before shoes go on in the hallway.", "Play the same song.", "One goodbye at the door."],
    parentScript: "Two more minutes, then shoes.", observe: ["Whether the song helps."], avoid: ["AVOID LINE"],
    escalateIf: ["ESCALATE LINE"], memoryProposals: [], frameRouting: { aim: "", twoAxes: "", story: "", shadow: "", marriage: "", shepherd: "" },
    handoffNotes: { teacher: "", professional: "" }, ...over,
  };
}
function host(over: Partial<AnswerHost> = {}): AnswerHost {
  return {
    surface: "coach", question: "Mornings are still a fight when it's time to leave. What should I try this week?",
    saveAnswer: vi.fn(() => ({ id: "saved-answer-1", write: Promise.resolve() })),
    unsaveAnswer: vi.fn(async () => {}),
    startRoutine: vi.fn(async () => {}),
    deleteRoutine: vi.fn(async () => {}),
    addVisitQuestions: vi.fn(async (lines: string[]) => lines.map((_, i) => `q-${i}`)),
    removeVisitQuestions: vi.fn(async () => {}),
    keepMoment: vi.fn(),
    now: () => Date.parse("2026-12-02T09:00:00Z"),
    ...over,
  };
}
type Props = React.ComponentProps<typeof AnswerActions>;
const render = (props: Props) => { hooks.cursor = 0; return AnswerActions(props); };
const buttons = (tree: React.ReactNode) => elements(byTestId(tree, "coach-answer-buttons")).filter((e) => e.type === "button");

beforeEach(() => { hooks.cursor = 0; hooks.slots = []; vi.clearAllMocks(); });
afterEach(() => vi.unstubAllGlobals());

describe("H01 · three buttons, only the first filled, Save last", () => {
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] This week: Make it a routine (filled) · Remind me · Save`, () => {
      const tree = render({ contract: contract(), kind: "try", lang, host: host() });
      const row = buttons(tree);
      expect(row.map((b) => b.props["data-answer-button"])).toEqual(["routine", "remind", "save"]);
      expect(row.filter((b) => b.props["data-primary"] === "true")).toHaveLength(1);
      expect(row[0].props.className).toContain("is-primary");
      for (const b of row.slice(1)) expect(b.props.className).not.toContain("is-primary");
      expect(text(row[0].props.children)).toContain(translate(lang, "answer.btn.routine"));
      // each button names where it lands
      expect(text(row[2].props.children)).toContain(translate(lang, "answer.lands.playbook"));
    });
  }

  // polish 2 Dec (T-Answer-Phone): Right now's third button is Save; Keep the moment
  // remains the door when the answer holds nothing to save.
  it("Right now: Read it to me · Calm timer · Save", () => {
    const row = buttons(render({ contract: contract({ governedEscalation: "GOVERNED" }), kind: "right_now", lang: "en", host: host() }));
    expect(row.map((b) => b.props["data-answer-button"])).toEqual(["read", "calm", "save"]);
  });

  it("Right now with nothing to save: Keep the moment opens the capture sheet with the parent's words", () => {
    const h = host();
    const tree = render({ contract: contract({ governedEscalation: "GOVERNED", todayPlan: [], observe: [], parentScript: "" }), kind: "right_now", lang: "en", host: h });
    const row = buttons(tree);
    expect(row.map((b) => b.props["data-answer-button"])).toEqual(["calm", "keepMoment"]);
    row[1].props.onClick();
    expect(h.keepMoment).toHaveBeenCalledWith(h.question);
    expect(h.saveAnswer).not.toHaveBeenCalled();
  });

  it("Read it to me speaks Say this then the steps; its receipt's Stop stops the voice", async () => {
    const tree = render({ contract: contract(), kind: "right_now", lang: "en", host: host() });
    buttons(tree)[0].props.onClick();
    expect(voice.speakText).toHaveBeenCalledWith(expect.stringMatching(/^Two more minutes, then shoes\.\. Give a two-minute/), expect.any(Object), "en");
    const receipt = byTestId(render({ contract: contract(), kind: "right_now", lang: "en", host: host() }), "answer-receipt")!;
    expect(text(receipt.props.children)).toBe("Reading aloud");
    await receipt.props.undo.onUndo();
    expect(voice.stopVoice).toHaveBeenCalledOnce();
  });

  it("no speech on this device → the Read slot is omitted, never replaced", () => {
    voice.voiceSupported.mockReturnValueOnce(false);
    const row = buttons(render({ contract: contract(), kind: "right_now", lang: "en", host: host() }));
    expect(row.map((b) => b.props["data-answer-button"])).toEqual(["calm", "save"]);
    expect(row[0].props["data-primary"]).toBe("true");
  });

  it("telemetry: the kind, the slot and the surface — ids only, never text", () => {
    const tree = render({ contract: contract(), kind: "try", lang: "en", host: host({ surface: "council" }) });
    buttons(tree)[2].props.onClick();
    expect(kpi.trackAnswerButtonTap).toHaveBeenCalledWith({ kind: "try", slot: "save", surface: "council" });
    const props = kpi.trackAnswerButtonTap.mock.calls[0][0];
    expect(JSON.stringify(props)).not.toMatch(/Mornings|shoes|minutes/);
  });
});

describe("H02 · Save: under the answer, prefilled, allow-listed, one receipt with Undo", () => {
  it("opens a prefilled form; nothing is written before confirm", () => {
    const h = host();
    buttons(render({ contract: contract(), kind: "try", lang: "en", host: h }))[2].props.onClick();
    const tree = render({ contract: contract(), kind: "try", lang: "en", host: h });
    const form = byTestId(tree, "answer-save-sheet")!;
    expect(form.props.open).toBe(true);
    expect(form.props.lands).toBe("For you › Your playbook");
    const inside = elements(form.props.children);
    const title = inside.find((e) => e.type === "input" && e.props.type === "text")!;
    // the parent's own question, cut at a word to 80 characters, editable
    expect(title.props.value.length).toBeLessThanOrEqual(80);
    expect(h.question.startsWith(title.props.value)).toBe(true);
    const boxes = inside.filter((e) => e.type === "input" && e.props.type === "checkbox");
    expect(boxes).toHaveLength(5); // three steps, the words, one observation
    expect(boxes.every((b) => b.props.checked === true)).toBe(true);
    const offered = text(form.props.children);
    for (const never of ["HYPOTHESIS", "AVOID LINE", "ESCALATE LINE", "social_emotional", "low"]) expect(offered).not.toContain(never);
    expect(h.saveAnswer).not.toHaveBeenCalled();
  });

  it("confirm saves only the chosen allow-listed lines; the receipt names For you › Your playbook, links there, and Undo removes the row", async () => {
    const h = host();
    const props: Props = { contract: contract(), kind: "try", lang: "en", host: h };
    buttons(render(props))[2].props.onClick();
    let tree = render(props);
    const boxes = elements(byTestId(tree, "answer-save-sheet")!.props.children).filter((e) => e.type === "input" && e.props.type === "checkbox");
    boxes[1].props.onChange({ target: { checked: false } });
    tree = render(props);
    byTestId(tree, "answer-save-sheet")!.props.onConfirm();
    await settle();
    expect(h.saveAnswer).toHaveBeenCalledOnce();
    const saved = (h.saveAnswer as any).mock.calls[0][0];
    expect(saved.lines.map((l: { field: string }) => l.field)).toEqual(["todayPlan", "todayPlan", "parentScript", "observe"]);
    expect(saved.lines.map((l: { text: string }) => l.text)).not.toContain("Play the same song.");
    expect(saved.answerKind).toBe("try");
    expect(saved.promptKey).toBe("coach_chat");
    for (const key of Object.keys(saved)) expect(["title", "lines", "answerKind", "promptKey", "promptVersion"]).toContain(key);
    tree = render(props);
    expect(byTestId(tree, "answer-save-sheet")).toBeUndefined();
    const receipt = byTestId(tree, "answer-receipt")!;
    expect(text(receipt.props.children)).toBe("Saved to For you › Your playbook");
    expect(receipt.props.link).toEqual({ where: "For you › Your playbook", href: "#/masterclasses?view=playbook" });
    await receipt.props.undo.onUndo();
    expect(h.unsaveAnswer).toHaveBeenCalledWith("saved-answer-1");
    expect(byTestId(render(props), "answer-receipt")).toBeUndefined();
  });

  it("a failed write keeps the form open with one calm line; no receipt claims it was saved", async () => {
    const h = host({ saveAnswer: vi.fn(() => ({ id: "x", write: Promise.reject(new Error("offline")) })) });
    const props: Props = { contract: contract(), kind: "try", lang: "en", host: h };
    buttons(render(props))[2].props.onClick();
    byTestId(render(props), "answer-save-sheet")!.props.onConfirm();
    await settle();
    const tree = render(props);
    expect(byTestId(tree, "answer-save-sheet")!.props.error).toBe("It wasn't saved. You can try again.");
    expect(byTestId(tree, "answer-receipt")).toBeUndefined();
  });
});

describe("H01 · Make it a routine: a prefilled form, a routine in place, Undo deletes it", () => {
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] prefill: the name from step 1 (≤32, at a word), the locale's school days, the three steps; nothing started before confirm`, () => {
      const h = host();
      const props: Props = { contract: contract(), kind: "try", lang, host: h };
      buttons(render(props))[0].props.onClick();
      const form = byTestId(render(props), "answer-routine-sheet")!;
      const inside = elements(form.props.children);
      const name = inside.find((e) => e.type === "input" && e.props.type === "text")!;
      expect(name.props.value.length).toBeLessThanOrEqual(32);
      expect("Give a two-minute heads-up before shoes go on in the hallway.").toContain(name.props.value);
      const days = inside.filter((e) => e.type === "button" && e.props["aria-pressed"] !== undefined);
      expect(days).toHaveLength(7);
      for (const d of days) expect(Number(d.props.style?.minWidth ?? 44)).toBeGreaterThanOrEqual(44);
      const on = days.filter((d) => d.props["aria-pressed"]).map((d) => d.props["aria-label"]);
      expect(on).toEqual(lang === "he" ? ["ראשון", "שני", "שלישי", "רביעי", "חמישי"] : ["Mon", "Tue", "Wed", "Thu", "Fri"]);
      expect(h.startRoutine).not.toHaveBeenCalled();
    });
  }

  it("confirm starts one plan-routine-answer plan with the chosen schedule; the receipt names Together › Routines; Undo deletes it", async () => {
    const h = host();
    const props: Props = { contract: contract(), kind: "try", lang: "en", host: h };
    buttons(render(props))[0].props.onClick();
    let form = byTestId(render(props), "answer-routine-sheet")!;
    const time = elements(form.props.children).find((e) => e.type === "input" && e.props.type === "time")!;
    time.props.onChange({ target: { value: "07:30" } });
    form = byTestId(render(props), "answer-routine-sheet")!;
    form.props.onConfirm();
    await settle();
    expect(h.startRoutine).toHaveBeenCalledOnce();
    const plan = (h.startRoutine as any).mock.calls[0][0] as ActionPlan;
    expect(plan.id).toMatch(/^plan-routine-answer-\d{10,}$/);
    expect(routineIdOfPlan(plan)).toBe("answer");
    expect(plan.routineSchedule).toEqual({ days: [1, 2, 3, 4, 5], time: "07:30" });
    expect(plan.phases[0].steps.map((s) => s.text)).toEqual(contract().todayPlan);
    expect(plan.phases[0].steps.every((s) => s.completed === false)).toBe(true);
    const receipt = byTestId(render(props), "answer-receipt")!;
    expect(text(receipt.props.children)).toMatch(/^Routine “.+” · ⁨?Mon to Fri⁩?, ⁨?07:30⁩?$/);
    expect(receipt.props.link).toEqual({ where: "Together › Routines", href: "#/practice" });
    await receipt.props.undo.onUndo();
    expect(h.deleteRoutine).toHaveBeenCalledWith(plan.id);
  });
});

describe("H01 · the visit buttons add durable questions to Care › Visits, in place", () => {
  /** A stand-in for the `apptQuestions` child collection (one row per line). */
  function careList() {
    const rows = new Map<string, string>();
    let stamp = 0;
    return {
      rows,
      addVisitQuestions: vi.fn(async (lines: string[]) => {
        stamp += 1;
        return lines.map((text, i) => { const id = `q${stamp}-a${i}`; rows.set(id, text); return id; });
      }),
      removeVisitQuestions: vi.fn(async (ids: string[]) => { for (const id of ids) rows.delete(id); }),
    };
  }

  it("Understand: Ask at the visit (filled) · Save — the form carries the lines; confirm writes one row per line, never navigates; Undo removes them", async () => {
    const list = careList();
    const h = host(list);
    const c = contract({ todayPlan: [], observe: ["Whether he names the feeling.", "When it starts."] });
    const props: Props = { contract: c, kind: "understand", lang: "en", host: h };
    const row = buttons(render(props));
    expect(row.map((b) => b.props["data-answer-button"])).toEqual(["askVisit", "save"]);
    row[0].props.onClick();
    const form = byTestId(render(props), "answer-visit-sheet")!;
    expect(elements(form.props.children).find((e) => e.type === "textarea")!.props.value).toBe("- Whether he names the feeling.\n- When it starts.");
    expect(list.addVisitQuestions).not.toHaveBeenCalled();
    form.props.onConfirm();
    await settle();
    expect(list.addVisitQuestions).toHaveBeenCalledWith(["Whether he names the feeling.", "When it starts."]);
    expect([...list.rows.values()]).toEqual(["Whether he names the feeling.", "When it starts."]);
    const receipt = byTestId(render(props), "answer-receipt")!;
    expect(text(receipt.props.children)).toBe("Added to your questions for the visit · nothing sent");
    expect(receipt.props.link).toEqual({ where: "Care › Visits › Questions for the next visit", href: "#/appointments" });
    await receipt.props.undo.onUndo();
    expect(list.removeVisitQuestions).toHaveBeenCalledWith(["q1-a0", "q1-a1"]);
    expect(list.rows.size).toBe(0);
  });

  it("two hand-offs from two answers both survive; Undo on the first removes only its own rows", async () => {
    const list = careList();
    const first: Props = { contract: contract({ todayPlan: [], observe: ["When it starts."] }), kind: "understand", lang: "en", host: host(list) };
    buttons(render(first))[0].props.onClick();
    byTestId(render(first), "answer-visit-sheet")!.props.onConfirm();
    await settle();
    const firstUndo = byTestId(render(first), "answer-receipt")!.props.undo;

    hooks.slots = [];
    const second: Props = { contract: contract({ todayPlan: [], observe: ["What helps him settle."] }), kind: "understand", lang: "he", host: host(list) };
    buttons(render(second))[0].props.onClick();
    byTestId(render(second), "answer-visit-sheet")!.props.onConfirm();
    await settle();
    expect([...list.rows.values()]).toEqual(["When it starts.", "What helps him settle."]);
    expect(text(byTestId(render(second), "answer-receipt")!.props.children)).toBe(translate("he", "answer.receipt.visit"));

    await firstUndo.onUndo();
    expect([...list.rows.values()]).toEqual(["What helps him settle."]);
  });

  it("a blank form writes nothing and cannot be confirmed", () => {
    const list = careList();
    const props: Props = { contract: contract({ todayPlan: [], observe: ["When it starts."] }), kind: "understand", lang: "en", host: host(list) };
    buttons(render(props))[0].props.onClick();
    const textarea = elements(byTestId(render(props), "answer-visit-sheet")!.props.children).find((e) => e.type === "textarea")!;
    textarea.props.onChange({ target: { value: " - \n  " } });
    expect(byTestId(render(props), "answer-visit-sheet")!.props.busy).toBe(true);
    expect(list.addVisitQuestions).not.toHaveBeenCalled();
  });

  it("Care without a dated visit omits Add to calendar; with one it sits between the visit notes and Save", () => {
    const c = contract({ todayPlan: [], document: { documentType: "", keyPoints: [], questionsForProfessional: ["What does the group practise?"], handoffNote: "", suggestedMemory: [] } });
    expect(buttons(render({ contract: c, kind: "care", lang: "en", host: host() })).map((b) => b.props["data-answer-button"])).toEqual(["visitNotes", "save"]);
    const appointment = { id: "a1", who: "Dr. Example", role: "", when: "", mode: "In person", whenIso: "2026-12-09T10:00:00" };
    hooks.slots = [];
    expect(buttons(render({ contract: c, kind: "care", lang: "en", host: host({ appointment }) })).map((b) => b.props["data-answer-button"])).toEqual(["visitNotes", "calendar", "save"]);
  });
});

describe("Remind me: a calendar file on this device, said honestly", () => {
  it("prefills tomorrow 07:25; the receipt has no Undo and says how to take it back", async () => {
    const downloadWeb = vi.fn(() => true);
    const h = host({ icsDeps: { isNative: () => false, shareNative: vi.fn(), downloadWeb } });
    const props: Props = { contract: contract(), kind: "try", lang: "en", host: h };
    buttons(render(props))[1].props.onClick();
    const form = byTestId(render(props), "answer-remind-sheet")!;
    const when = elements(form.props.children).find((e) => e.type === "input" && e.props.type === "datetime-local")!;
    expect(when.props.value).toMatch(/T07:25$/);
    expect(downloadWeb).not.toHaveBeenCalled();
    form.props.onConfirm();
    await settle();
    expect(downloadWeb).toHaveBeenCalledOnce();
    const file = (downloadWeb as any).mock.calls[0][0];
    expect(file.content).toContain("BEGIN:VALARM");
    expect(file.content).not.toContain("Mornings are still a fight");
    const tree = render(props);
    const receipt = byTestId(tree, "answer-receipt")!;
    expect(text(receipt.props.children)).toMatch(/^Calendar file ready · /);
    expect(receipt.props.undo).toBeNull();
    expect(text(tree)).toContain("To take it back, delete the event in your calendar.");
  });

  it("when this device cannot make the file, nothing claims it did", async () => {
    const h = host({ icsDeps: { isNative: () => false, shareNative: vi.fn(), downloadWeb: () => false } });
    const props: Props = { contract: contract(), kind: "try", lang: "en", host: h };
    buttons(render(props))[1].props.onClick();
    byTestId(render(props), "answer-remind-sheet")!.props.onConfirm();
    await settle();
    expect(byTestId(render(props), "answer-receipt")).toBeUndefined();
    expect(byTestId(render(props), "answer-remind-sheet")!.props.error).toBeTruthy();
  });
});
