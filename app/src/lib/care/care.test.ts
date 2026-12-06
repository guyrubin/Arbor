/**
 * Arbor 2.0 R2 Care (H21, H35, H34, H18, H20) — the pure rules.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Appointment } from "../careTrack";
import { circlePeople, editContact, makeContact, parseCircle, readCircle, removeContact, writeCircle, type CircleContact } from "./circle";
import { betweenStrip, shownLines, stepPlacesForRole, visitScreenLines } from "./visitScreen";
import { appendLedger, listLedger, parseLedger, shareStateOf } from "./shareLedger";
import { answerQuestion, draftSteps, makeOutcome, makeQuestion, moveQuestion, questionsFor, setStep, splitLines, undoStep, type VisitQuestion } from "./visitOutcome";
import { cardDiff, changesIn, diffIsEmpty } from "./cardDiff";
import { moveKeepingHolder, planDateForVisit, visitDateId, visitDatesOf, visitPlanWrites } from "./visitPlanSync";
import { createDate, takeIt, type FamilyPlanDate } from "../familyPlan/model";
import { familyPlanToIcs } from "../familyPlan/ics";
import { recordExport } from "../../consult/exportHistory";
import { placePractice, placeVisitDate, unplacePractice } from "./stepPlacement";
import { HOME_EXERCISES_MAX } from "../../content/programs/homeProgram";

const NOW = new Date(2026, 10, 16, 10, 30).getTime(); // Mon 16 Nov 2026, local
const at = (d: number, h = 10) => new Date(2026, 10, d, h, 0).toISOString();
const appt = (id: string, profession: Appointment["profession"], whenIso: string, status: Appointment["status"] = "confirmed"): Appointment =>
  ({ id, who: "", role: "", profession, when: "", whenIso, mode: "In person", status });

class MemStore {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

beforeEach(() => { (globalThis as { localStorage?: unknown }).localStorage = new MemStore(); });

describe("H21 the circle", () => {
  it("stored contacts and visit roles, soonest next visit first", () => {
    const c = makeContact({ role: "teacher", name: "Hila", phone: "050-1234567" }, "a", "2026-11-01T00:00:00.000Z")!;
    const appts = [appt("s1", "slp", at(25)), appt("s0", "slp", at(11)), appt("t1", "teacher", at(19, 11))];
    const people = circlePeople([c], appts, NOW);
    expect(people.map((p) => p.key)).toEqual(["c:a", "r:slp"]);
    expect(people[0].next?.id).toBe("t1");
    expect(people[1].next?.id).toBe("s1");
    expect(people[1].last?.id).toBe("s0");
  });
  it("a role with a contact is listed once; unknown roles and junk never parse", () => {
    const c = makeContact({ role: "slp" }, "a", "x")!;
    expect(circlePeople([c], [appt("s", "slp", at(25))], NOW)).toHaveLength(1);
    expect(makeContact({ role: "wizard" }, "b", "x")).toBeNull();
    expect(parseCircle([{ id: "z", role: "nope", addedAt: "x" }, null, "x"])).toEqual([]);
  });
  it("edit, remove and the phone's storage (child id as a dot segment)", () => {
    const c = makeContact({ role: "slp", name: "  Dana  " }, "a", "x")! as CircleContact;
    expect(c.name).toBe("Dana");
    const edited = editContact([c], "a", { role: "ot", name: "Noa" });
    expect(edited[0]).toMatchObject({ id: "a", role: "ot", name: "Noa", addedAt: "x" });
    expect(removeContact(edited, "a")).toEqual([]);
    expect(writeCircle("kid-1", edited)).toBe(true);
    expect(localStorage.getItem("arbor.careCircle.kid-1")).toContain("Noa");
    expect(readCircle("kid-1")).toEqual(edited);
  });
});

describe("H21 between visits and the visit screen (counts only)", () => {
  it("fifteen days from the last visit, practice marks only up to today", () => {
    const s = betweenStrip({ last: appt("s0", "slp", at(11)), next: appt("s1", "slp", at(25)), practice: new Set(["2026-11-12", "2026-11-13", "2026-11-15", "2026-11-20"]), nowMs: NOW });
    expect(s.days).toHaveLength(15);
    expect(s.days[0]).toMatchObject({ key: "2026-11-11", mark: "visit" });
    expect(s.days[14]).toMatchObject({ key: "2026-11-25", mark: "next" });
    expect(s.days.find((d) => d.today)?.key).toBe("2026-11-16");
    expect(s.practiced).toBe(3);
    expect(s.toGo).toBe(9);
  });
  it("lines leave zeros out and keep the board's defaults (clips and milestones off)", () => {
    const lines = visitScreenLines({
      role: "slp", sinceMs: new Date(at(11)).getTime(), nowMs: NOW,
      programs: [{ id: "e", programId: "home-slp", startedAt: "2026-11-11", enrolledAt: "", currentWeek: 1, status: "active", baseline: { childProxy: null, capturedAt: null }, updatedAt: "", home: { profession: "slp", exercises: [{ id: "ex-1", text: "x", shelf: "words" }], weeks: 2, nextVisit: null, proposedGoals: [], done: { "ex-1": ["2026-11-12", "2026-11-13", "2026-11-10"] } } } as never],
      langObs: [{ id: "w", timestamp: at(12), language: "English", phrase: "more apple" }, { id: "o", timestamp: at(1), language: "English", phrase: "old" }],
      questionsOpen: 3, clips: 2, milestones: [], logs: [], sleep: [], stepsKept: 0,
    });
    expect(lines.map((l) => [l.id, l.n, l.defaultOn])).toEqual([["practice", 2, true], ["words", 1, true], ["questions", 3, true], ["clips", 2, false]]);
    expect(shownLines(lines, { questions: false, clips: true }).map((l) => l.id)).toEqual(["practice", "words", "clips"]);
  });
});

describe("H35 one ledger, every share says its kind", () => {
  it("rows keep metadata only, newest first; previewed is a state, never a row", () => {
    appendLedger("kid", { kind: "pdf", at: "2026-11-16T09:00:00.000Z", who: "slp", what: "visit-screen", lines: 3 });
    appendLedger("kid", { kind: "shown", at: "2026-11-16T10:04:00.000Z", endAt: "2026-11-16T10:21:00.000Z", who: "slp", what: "visit-screen", lines: 3 });
    const rows = listLedger("kid");
    expect(rows.map((r) => r.kind)).toEqual(["shown", "pdf"]);
    expect(shareStateOf(rows, "slp", "visit-screen").state).toBe("shown");
    expect(shareStateOf(rows, "teacher", "visit-screen").state).toBe("previewed");
    expect(shareStateOf(rows, "slp", "visit-screen", "2026-11-17T00:00:00.000Z").state).toBe("previewed");
    expect(parseLedger([{ id: "x", kind: "previewed", at: "2026-11-16T09:00:00.000Z", who: "a", what: "b" }])).toEqual([]);
  });
  it("every existing export lands in the same ledger with its kind", () => {
    recordExport("kid2", "pediatrician", "2026-11-16T09:00:00.000Z");
    recordExport("kid2", "teacher", "2026-11-16T09:05:00.000Z", "copy");
    expect(listLedger("kid2").map((r) => [r.kind, r.what])).toEqual([["sent", "brief"], ["pdf", "summary"]]);
  });
});

describe("H34 the visit outcome in the parent's words", () => {
  it("drafts steps by rule: notice → record, the rest → practice, a booked next visit → plan", () => {
    expect(splitLines("Two-word asks at every snack.\nNotice two-word asks. Stop correcting him!")).toEqual(["Two-word asks at every snack.", "Notice two-word asks.", "Stop correcting him!"]);
    const steps = draftSteps(["Snack game, daily", "Notice two-word asks", "שימו לב לבקשות של שתי מילים"], "2026-12-09T10:00", "Next visit Wed 9 Dec", (i) => `s${i}`);
    expect(steps.map((s) => s.place)).toEqual(["practice", "record", "record", "plan"]);
    expect(steps.every((s) => s.state === "open")).toBe(true);
  });
  it("a teacher or 'other' contact has no daily cards: recommendations go to the record, never practice (H34 fix)", () => {
    expect(stepPlacesForRole("teacher")).toEqual({ practice: false, plan: true });
    expect(stepPlacesForRole(null)).toEqual({ practice: false, plan: false });
    expect(stepPlacesForRole("slp")).toEqual({ practice: true, plan: true });
    const o = makeOutcome({ summary: "", recs: "Practise two-word asks at snack", nextVisit: "2026-12-09T10:00", nextLabel: "Next visit" }, (i) => `s${i}`, "t", stepPlacesForRole("teacher"))!;
    expect(o.steps.map((s) => s.place)).toEqual(["record", "plan"]);
    const none = makeOutcome({ summary: "", recs: "Practise two-word asks at snack", nextVisit: "2026-12-09T10:00", nextLabel: "Next visit" }, (i) => `s${i}`, "t", stepPlacesForRole(null))!;
    expect(none.steps.map((s) => s.place)).toEqual(["record"]);
  });
  it("nothing to keep → null; approve, not now and Undo", () => {
    expect(makeOutcome({ summary: " ", recs: "", nextLabel: "" }, (i) => `s${i}`, "t")).toBeNull();
    const o = makeOutcome({ summary: "Good visit.", recs: "Snack game, daily", nextLabel: "" }, (i) => `s${i}`, "t")!;
    const ok = setStep(o, "s0", { state: "approved", placedId: "e#ex-2" });
    expect(ok.steps[0]).toMatchObject({ state: "approved", placedId: "e#ex-2" });
    expect(undoStep(ok, "s0").steps[0]).toEqual({ id: "s0", place: "practice", text: "Snack game, daily", state: "open" });
  });
  it("questions: per role plus the unassigned ones from answers, in the parent's order", () => {
    const legacy: VisitQuestion = { id: "q1", text: "From an answer" };
    const a = makeQuestion("slp", "Snake game?", [legacy], "q2", "2026-11-12T00:00:00.000Z")!;
    const b = makeQuestion("slp", "Hebrew and English?", [legacy, a], "q3", "2026-11-13T00:00:00.000Z")!;
    const other = makeQuestion("teacher", "Who does he play with?", [], "q4", "x")!;
    const all = [legacy, a, b, other];
    expect(questionsFor(all, "slp").map((q) => q.id)).toEqual(["q1", "q2", "q3"]);
    const moved = moveQuestion(questionsFor(all, "slp"), "q3", -1);
    const after = questionsFor(all.map((q) => moved.find((m) => m.id === q.id) ?? q), "slp").map((q) => q.id);
    expect(after).toEqual(["q1", "q3", "q2"]);
    const ans = answerQuestion(legacy, " Yes. ", "visit", "now", "slp");
    expect(ans).toMatchObject({ role: "slp", answer: "Yes.", apptId: "visit", answeredAt: "now" });
    expect(questionsFor([ans, a], "slp").map((q) => q.id)).toEqual(["q2", "q1"]);
  });
});

describe("H18 the therapist's words update the cards (before and after)", () => {
  const cards = [
    { id: "ex-1", text: "Snake game: “sss” at the start of words" },
    { id: "ex-2", text: "Two-word asks at snack: “more apple”" },
    { id: "ex-3", text: "Read “The door opens again”, leave the gap" },
  ];
  it("stop retires the card it names, a new ask is added, the rest stay", () => {
    const d = cardDiff(cards, "Drop the snake game. Start ‘k’ at the end of words, like book and duck.");
    expect(d.rows.map((r) => r.sign)).toEqual(["-", "+", "=", "="]);
    expect(d.retired).toEqual(["ex-1"]);
    expect(d.next[0]).toMatch(/end of words/);
    expect(d.next).toHaveLength(3);
  });
  it("Hebrew stop words, and a sentence that changes nothing", () => {
    const he = [{ id: "ex-1", text: "משחק הנחש: „ססס” בתחילת מילים" }];
    expect(cardDiff(he, "להפסיק את משחק הנחש").retired).toEqual(["ex-1"]);
    expect(diffIsEmpty(cardDiff(cards, "Two-word asks at snack, more apple").rows)).toBe(true);
    expect(changesIn("a. b; ccc!\nddd")).toEqual(["ccc", "ddd"]);
  });
});

describe("H20 visits are family-plan dates with who takes the child", () => {
  const me = { uid: "me", role: "owner" as const };
  it("an upcoming visit becomes a date nobody has yet; past and done visits do not", () => {
    const w = visitPlanWrites({ appts: [appt("s1", "slp", at(25)), appt("old", "slp", at(11)), appt("d", "slp", at(20), "done")], dates: [], titleOf: () => "Speech therapist", byUid: "me", nowMs: NOW });
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ id: visitDateId("s1"), origin: "visit", apptId: "s1", date: "2026-11-25", time: "10:00", title: "Speech therapist", holder: null });
  });
  it("a moved visit keeps who takes it; a removed one is cancelled; nothing to do is nothing", () => {
    const d0 = takeIt(createDate({ id: "visit-s1", kind: "event", title: "Speech therapist", date: "2026-11-25", time: "10:00", origin: "visit", apptId: "s1" }, "me", "t"), me, "t");
    const moved = visitPlanWrites({ appts: [appt("s1", "slp", at(25, 11))], dates: [d0], titleOf: () => "", byUid: "me", nowMs: NOW });
    expect(moved[0]).toMatchObject({ time: "11:00", version: 2, holder: { uid: "me" } });
    expect(moved[0].previous?.[0]).toMatchObject({ time: "10:00" });
    expect(visitPlanWrites({ appts: [appt("s1", "slp", at(25))], dates: [d0], titleOf: () => "", byUid: "me", nowMs: NOW })).toEqual([]);
    const gone = visitPlanWrites({ appts: [], dates: [d0], titleOf: () => "", byUid: "me", nowMs: NOW });
    expect(gone[0].status).toBe("cancelled");
    expect(planDateForVisit([d0], "s1")?.id).toBe("visit-s1");
    expect(moveKeepingHolder(d0, "2026-11-26", undefined, "me", "t").time).toBeUndefined();
  });
  it("A2-03 (critic): in the household's plan, one child's appointments never cancel a sibling's visit date", () => {
    const leni = createDate({ id: "visit-leni-appt", kind: "event", title: "Physio", date: "2026-11-24", time: "09:00", origin: "visit", apptId: "leni-appt", childIds: ["leni"] }, "me", "t");
    // Dylan in view with no appointments: Leni's date is not his to cancel.
    expect(visitPlanWrites({ appts: [], dates: [leni], titleOf: () => "", byUid: "me", nowMs: NOW, childId: "dylan" })).toEqual([]);
    // Dylan's own new visit names him; Leni's date is untouched.
    const w = visitPlanWrites({ appts: [appt("d1", "slp", at(25))], dates: [leni], titleOf: () => "Speech therapist", byUid: "me", nowMs: NOW, childId: "dylan" });
    expect(w.map((d) => [d.id, d.childIds])).toEqual([[visitDateId("d1"), ["dylan"]]]);
    // Leni's own removed appointment still cancels her date.
    expect(visitPlanWrites({ appts: [], dates: [leni], titleOf: () => "", byUid: "me", nowMs: NOW, childId: "leni" })[0]).toMatchObject({ id: "visit-leni-appt", status: "cancelled" });
    // A visit date that names no child is in play only for the child whose appointment it mirrors.
    const unnamed = createDate({ id: "visit-x", kind: "event", title: "Visit", date: "2026-11-24", time: "09:00", origin: "visit", apptId: "x" }, "me", "t");
    expect(visitDatesOf([unnamed], [], "dylan")).toEqual([]);
    expect(visitDatesOf([unnamed], [{ id: "x" }], "dylan")).toHaveLength(1);
    expect(placeVisitDate({ apptId: "d2", whenIso: at(26), title: "OT", me, adults: [me], nowIso: "t", childId: "dylan" }).date.childIds).toEqual(["dylan"]);
  });
  it("the calendar file says who takes it, and names the child only when chosen", () => {
    const d0: FamilyPlanDate = takeIt(createDate({ id: "visit-s1", kind: "event", title: "Speech therapist", date: "2026-11-25", time: "10:00", origin: "visit", apptId: "s1" }, "me", "t"), me, "t");
    const plain = familyPlanToIcs([d0], NOW)!.content;
    expect(plain).toContain("SUMMARY:Speech therapist");
    expect(plain).not.toContain("DESCRIPTION");
    const named = familyPlanToIcs([d0], NOW, { whoOf: () => "You take it", titlePrefix: "Dylan" })!.content;
    expect(named).toContain("SUMMARY:Dylan: Speech therapist");
    expect(named).toContain("DESCRIPTION:You take it");
  });
});

import { splitVoices, tryNextKey, turnNotes } from "./turnAnalysis";

describe("H18 the parent's turns, worked out on the phone (times and pitch only)", () => {
  const RATE = 8000;
  const clip = (parts: Array<[number, number, number]>, total: number) => {
    const x = new Float32Array(Math.round(total * RATE));
    for (const [from, to, hz] of parts) for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) x[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE);
    return x;
  };
  it("two voices: the higher is the child's; a pause before their turn is a wait", () => {
    const x = clip([[0, 2, 150], [4, 5, 350], [5.2, 6.4, 150], [6.6, 7.2, 350], [7.4, 8, 150], [8.1, 8.6, 150], [8.7, 9.2, 150], [9.3, 9.8, 150]], 10);
    const n = turnNotes(x, RATE);
    expect(n.twoVoices).toBe(true);
    expect(n.turns.filter((t) => t.who !== "pause").map((t) => t.who)).toEqual(["parent", "child", "parent", "child", "parent"]);
    expect(n.turns.some((t) => t.who === "pause")).toBe(true);
    expect(n.waits).toBe(1);
    expect(n.childTurns).toBe(2);
    expect(["wait", "fewer", "keep"]).toContain(tryNextKey(n));
  });
  it("one voice cannot be split; silence has no turns", () => {
    expect(splitVoices([150, 160, 155]).cut).toBeNull();
    expect(tryNextKey({ waits: 0, parentRun: 1, parentTurns: 1, childTurns: 0, twoVoices: false })).toBe("one");
    expect(turnNotes(new Float32Array(RATE), RATE).turns).toEqual([]);
    expect(tryNextKey({ waits: 0, parentRun: 5, parentTurns: 9, childTurns: 2, twoVoices: true })).toBe("fewer");
  });
});

describe("H34 approved steps land and Undo takes them back out (stepPlacement)", () => {
  const now = new Date(NOW);
  const program = (id: string, n: number, status: "active" | "paused" = "active", extra: Record<string, unknown> = {}) => ({
    id, programId: "home-slp", startedAt: "2026-11-01", enrolledAt: at(1), currentWeek: 1, status, baseline: { childProxy: null, capturedAt: null }, updatedAt: at(1), ...extra,
    home: { profession: "slp", weeks: 2, nextVisit: null, proposedGoals: [], done: {}, exercises: Array.from({ length: n }, (_, i) => ({ id: `ex-${i + 1}`, text: `Card ${i + 1}`, shelf: "words" })) },
  });
  const apply = (rows: Record<string, unknown>[], writes: { id: string }[], remove?: string | null) => {
    const m = new Map(rows.map((r) => [r.id as string, r]));
    if (remove) m.delete(remove);
    for (const w of writes) m.set(w.id, w as unknown as Record<string, unknown>);
    return [...m.values()];
  };

  it("a full program refuses the approval and stays as it is (never retired for a one-card program)", () => {
    const rows = [program("home-slp.full", HOME_EXERCISES_MAX)];
    expect(placePractice(rows, "slp", "New card", null, now)).toEqual({ ok: false, reason: "full" });
  });

  it("a program with room gains the card; Undo removes only that card", () => {
    const rows = [program("home-slp.a", 3)];
    const made = placePractice(rows, "slp", "New card", null, now);
    if (!("writes" in made)) throw new Error("expected writes");
    expect(made.placed.placedId).toBe("home-slp.a#ex-4");
    const after = apply(rows, made.writes);
    const undo = unplacePractice(after, made.placed, now);
    expect(undo.remove).toBeNull();
    expect((undo.upserts[0] as unknown as { home: { exercises: unknown[] } }).home.exercises).toHaveLength(3);
  });

  it("a new program that retires a paused one: Undo removes the new one and brings the paused one back as it was", () => {
    const rows = [program("home-slp.p", HOME_EXERCISES_MAX, "paused", { pausedAt: at(2) })];
    const made = placePractice(rows, "slp", "New card", null, now);
    if (!("writes" in made)) throw new Error("expected writes");
    expect(made.placed.retired).toEqual([{ id: "home-slp.p", status: "paused", pausedAt: at(2) }]);
    const after = apply(rows, made.writes) as unknown as { id: string; status: string }[];
    expect(after.find((r) => r.id === "home-slp.p")?.status).toBe("done");
    const undo = unplacePractice(after, made.placed, now);
    const back = apply(after as unknown as Record<string, unknown>[], undo.upserts, undo.remove) as unknown as { id: string; status: string; pausedAt?: string; finishedAt?: string; home: { exercises: unknown[] } }[];
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ id: "home-slp.p", status: "paused", pausedAt: at(2) });
    expect(back[0].finishedAt).toBeUndefined();
    expect(back[0].home.exercises).toHaveLength(HOME_EXERCISES_MAX);
  });

  it("a plan step 30 days out still writes its plan date, asks the other adult, and says 'yours' when there is none", () => {
    const me = { uid: "u-me", role: "owner" as const };
    const other = { uid: "u-co", role: "co_parent" as const, email: "co@example.test" };
    const whenIso = new Date(NOW + 30 * 86_400_000).toISOString();
    const asked = placeVisitDate({ apptId: "ap1", whenIso, title: "Speech therapist", me, adults: [me, other], nowIso: at(16) });
    expect(asked.planned).toBe("asked");
    expect(asked.date).toMatchObject({ id: visitDateId("ap1"), origin: "visit", apptId: "ap1" });
    expect(asked.date.request?.status).toBe("asked");
    expect(asked.date.request?.toUid).toBe("u-co");
    const yours = placeVisitDate({ apptId: "ap1", whenIso, title: "Speech therapist", me, adults: [me], nowIso: at(16) });
    expect(yours.planned).toBe("yours");
    expect(yours.date.holder?.uid).toBe("u-me");
    // The plan sync leaves a visit date beyond its horizon alone (never cancels the asked date).
    expect(visitPlanWrites({ appts: [appt("ap1", "slp", whenIso)], dates: [asked.date], titleOf: () => "Speech therapist", byUid: "u-me", nowMs: NOW })).toEqual([]);
  });
});
