import { describe, expect, it } from "vitest";
import { prepareDates, reviewed, reviewMessage, toKeep, type ReviewChoice, type ReviewKeep } from "./draft";
import { answerRequest, applyChange, askAdult, childrenNamedIn, createDate, editDate, holdChange, isCovered, mergeDateWrites, type FamilyPlanAdult, type FamilyPlanDate } from "./model";

const now = "2026-12-14T08:00:00Z";
const day = { date: "2026-12-15", time: "15:00", kind: "event" as const };
const adult: FamilyPlanAdult = { uid: "other", role: "co_parent" };
const reload = <T>(records: T): T => JSON.parse(JSON.stringify(records));
const household = () => ["child"];
const build = (input: ReviewKeep, id: string, origin: "message" | "manual" = "message") =>
  createDate({ ...input, childIds: household(), id, origin }, "owner", now);
const accepted = (date: FamilyPlanDate) => {
  const reply = answerRequest(askAdult(date, "owner", adult, "", now), adult, "yes", date.version, now);
  if (!reply.ok) throw new Error("fixture");
  return reply.item;
};

describe.each([
  { lang: "en", title: "Pickup", old: "Pickup gate A", next: "Pickup gate B", prep: "Pack lunch", a: "Class A meeting", b: "Class B meeting" },
  { lang: "he", title: "איסוף", old: "איסוף שער א׳", next: "איסוף שער ב׳", prep: "לארוז אוכל", a: "מפגש כיתה א׳", b: "מפגש כיתה ב׳" },
])("H05 · $lang · review and final save", (words) => {
  const old = build({ ...day, title: words.title, sourceLine: words.old, prep: [words.prep] }, "before");
  const incoming: ReviewChoice = { ...day, id: "read", title: words.title, sourceLine: words.next, line: 2, quote: words.next, keep: true };
  const sibling = build({ ...day, title: words.b, prep: [words.prep] }, "sibling");

  it("keeps a second imported date only when confirmed, including its prep, then stops a second forward in either order", () => {
    const saved = [old, sibling];
    const [review] = reviewMessage([incoming], saved, household);
    expect(review).toMatchObject({ include: false, match: { kind: "change", existing: old } });
    const [confirmed] = reviewMessage([{ ...incoming, keepBoth: reviewed(old) }], saved, household);
    expect(confirmed.include).toBe(true);
    const keep = { ...toKeep(confirmed), prep: [words.prep] };
    const batch = prepareDates([keep], saved, household);
    expect(batch.needsReview).toBe(false);
    const loaded = reload([...saved, ...batch.inputs.map((input) => build(input, "kept"))]);
    expect(loaded).toHaveLength(3);
    expect(loaded[0]).toEqual(old);
    expect(loaded[1]).toEqual(sibling);
    expect(loaded[2]).toMatchObject({ sourceLine: words.next, prep: [{ text: words.prep, done: false }] });
    expect(loaded[2]).not.toHaveProperty("keepBoth");
    expect(loaded[2]).not.toHaveProperty("draftId");
    for (const dates of [loaded, [...loaded].reverse()]) {
      expect(reviewMessage([incoming], dates, household)[0].match.kind).toBe("duplicate");
      expect(prepareDates([keep], dates, household)).toMatchObject({ duplicates: 1, inputs: [] });
    }
  });

  it("rechecks manual keep both at save, rejects a stale choice and preserves both gate names after reload", () => {
    const prior = build({ ...day, title: words.old }, "prior", "manual");
    const input = { ...day, title: words.next };
    expect(prepareDates([input], [prior], household).needsReview).toBe(true);
    const decision = { ...input, keepBoth: reviewed(prior) };
    expect(prepareDates([decision], [{ ...prior, version: 2 }], household).needsReview).toBe(true);
    const { inputs } = prepareDates([decision], [prior], household);
    const dates = reload([prior, ...inputs.map((item) => build(item, "new", "manual"))]);
    expect(dates.map((item) => item.title)).toEqual([words.old, words.next]);
    expect(prepareDates([decision], dates, household).duplicates).toBe(1);
  });

  it("keeps distinct classes in either input order and flags an exact repeat before saving the batch", () => {
    const a = { ...incoming, title: words.a, id: "a" };
    const b = { ...incoming, title: words.b, id: "b" };
    for (const pair of [[a, b], [b, a]]) {
      const rows = reviewMessage([...pair, { ...a, id: "again" }], [], household);
      expect(rows.map((r) => r.match.kind)).toEqual(["new", "new", "duplicate"]);
      expect(rows[2].fromBatch).toBe(true);
      const batch = prepareDates(rows.filter((r) => r.include).map(toKeep), [], household);
      expect(batch.inputs.map((item) => item.title)).toEqual(pair.map((r) => r.title));
    }
  });

  it("shows a same-hour change within a single import and keeps both after explicit review", () => {
    const first = { ...incoming, id: "line1", sourceLine: words.old };
    const [, second] = reviewMessage([first, incoming], [], household);
    expect(second.fromBatch).toBe(true);
    if (second.match.kind !== "change") throw new Error("missed change");
    const rows = reviewMessage([first, { ...incoming, keepBoth: reviewed(second.match.existing) }], [], household);
    const { inputs } = prepareDates(rows.filter((r) => r.include).map(toKeep), [], household);
    expect(inputs.map((item) => item.sourceLine)).toEqual([words.old, words.next]);
  });

  it("holds the correction, preserves preparation and requires a fresh yes on a source-only change or manual rename", () => {
    const prior = accepted(old);
    const held = reload(holdChange(prior, { ...day, title: words.next, sourceLine: words.next }, now));
    expect(held.pendingChange).toMatchObject({ sourceLine: words.next, title: words.next });
    expect(held.title).toBe(words.title);
    expect(isCovered(held)).toBe(true);
    const applied = applyChange(held, held.pendingChange!, "owner", now, "");
    expect(applied).toMatchObject({ title: words.next, sourceLine: words.next });
    const sourceOnly = applyChange(prior, toKeep(incoming), "owner", now, "");
    const renamed = editDate(prior, { title: words.next }, "owner", now, "");
    for (const changed of reload([applied, sourceOnly, renamed])) {
      expect(changed).toMatchObject({ version: 2, holder: null, request: { status: "asked", forVersion: 2 }, previous: [{ sourceLine: words.old }] });
      expect(changed.prep).toEqual(old.prep);
      expect(isCovered(changed)).toBe(false);
      expect(answerRequest(changed, adult, "yes", 1, now)).toEqual({ ok: false, error: "date_changed" });
      const reply = answerRequest(changed, adult, "yes", 2, now);
      expect(reply.ok && isCovered(reply.item)).toBe(true);
    }
  });
});

it("uses the same child scope when reviewing a title and saving it", () => {
  const children = [{ id: "one", name: "Dylan" }, { id: "two", name: "Piper" }];
  const scope = (title: string) => childrenNamedIn(title, children);
  const title = "Dylan pickup";
  const old = createDate({ ...day, id: "prior", title, origin: "manual", childIds: ["two"] }, "owner", now);
  const [row] = reviewMessage([{ ...day, id: "new", title, keep: true, sourceLine: "", quote: "", line: 1 }], [old], scope);
  expect(row.match.kind).toBe("new");
  expect(prepareDates([toKeep(row)], [old], scope).inputs[0].childIds).toEqual(["one"]);
});

describe("simultaneous pickup edits", () => {
  const original = build({ ...day, title: "Pickup", sourceLine: "Pickup at gate A" }, "shared");
  const pending = askAdult(original, "owner", adult, "", now);
  const moved = applyChange(pending, { ...day, time: "16:00" }, "owner", "2026-12-14T09:00:00Z", "At 16:00");
  const renamed = editDate(pending, { title: "Class B pickup" }, "owner", "2026-12-14T10:00:00Z", "At 15:00");

  it("preserves the move, the matching ask and the new title in either order", () => {
    for (const merged of [mergeDateWrites(moved, renamed), mergeDateWrites(renamed, moved)]) {
      expect(merged).toMatchObject({ title: renamed.title, time: moved.time, request: moved.request, version: 2 });
      expect(mergeDateWrites(merged, renamed)).toEqual(merged);
      expect(answerRequest(merged, adult, "yes", 1, now).ok).toBe(false);
    }
  });

  it("keeps a location-only source correction when another device renames the pickup", () => {
    const gate = applyChange(pending, { ...day, sourceLine: "Pickup at gate B" }, "owner", "2026-12-14T09:00:00Z", "");
    for (const merged of [mergeDateWrites(gate, renamed), mergeDateWrites(renamed, gate)]) {
      expect(merged).toMatchObject({ sourceLine: gate.sourceLine, title: renamed.title, request: gate.request });
    }
  });

  it("rejects a reply for one copy after combining different pickup details", () => {
    for (const [one, other] of [[moved, renamed], [renamed, moved]]) {
      const answer = answerRequest(one, adult, "yes", one.version, "2026-12-14T11:00:00Z");
      if (!answer.ok) throw new Error("fixture");
      const merged = mergeDateWrites(answer.item, other);
      expect(merged).toMatchObject({ time: moved.time, title: renamed.title, version: 3, holder: null, request: { status: "asked", forVersion: 3 } });
      expect(answerRequest(merged, adult, "yes", 2, now).ok).toBe(false);
      expect(answerRequest(merged, adult, "yes", 3, now).ok).toBe(true);
    }
  });
});

describe.each([
  { lang: "en", title: "School pickup", uncertain: "Pickup on Tuesday or Wednesday", named: "Mika pickup", second: "Mika or Alex?" },
  { lang: "he", title: "איסוף מבית הספר", uncertain: "איסוף ביום שלישי או רביעי", named: "איסוף מיקה", second: "מיקה או אלכס?" },
])("H05 · $lang · uncertain details", ({ title, uncertain, named, second }) => {
  const scope = (s: string) => s === named ? ["one"] : s === second ? ["one", "two"] : [];
  it.each([uncertain, named, second])("requires confirmation for %s and invalidates a stale decision", (sourceLine) => {
    const draft = { ...day, id: "draft", title, keep: true, sourceLine, quote: sourceLine, line: 1 };
    const [row] = reviewMessage([draft], [], scope);
    expect(row.checkDetails).toBeTruthy();
    expect(row.include).toBe(false);
    expect(prepareDates([toKeep(row)], [], scope).needsReview).toBe(true);
    const decided = { ...draft, confirmedDetails: row.checkDetails };
    expect(reviewMessage([decided], [], scope)[0].include).toBe(true);
    const saved = prepareDates([toKeep(decided)], [], scope);
    expect(saved.needsReview).toBe(false);
    expect(saved.inputs[0]).not.toHaveProperty("confirmedDetails");
    expect(prepareDates([{ ...toKeep(decided), date: "2026-12-16" }], [], scope).needsReview).toBe(true);
    const old = createDate({ ...saved.inputs[0], id: "existing", origin: "message" }, "owner", now);
    expect(reviewMessage([draft], [old], scope)[0]).toMatchObject({ match: { kind: "duplicate" }, include: false, checkDetails: undefined });
  });
});
