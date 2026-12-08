/**
 * V15 Lane B4 — the Family coordination board's grouping derivation: pure,
 * read-only, and every column built from the same canonical plan rows.
 */
import { describe, expect, it } from "vitest";
import { answerRequest, askAdult, cancelDate, createDate, markDone, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "./model";
import { boardByPerson, boardByStatus, boardColumns, boardCounts, boardGroupingOf, boardScope, boardSelection, boardStatusOf, commitmentSteps } from "./board";

const me: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const T0 = "2026-12-08T08:00:00.000Z";
const T1 = "2026-12-08T09:00:00.000Z";
const T2 = "2026-12-08T10:00:00.000Z";

const mk = (id: string, date: string, time?: string) => createDate({ id, kind: "event", title: id, date, ...(time ? { time } : {}), origin: "manual" }, me.uid, T0);

function seed(): FamilyPlanDate[] {
  const nobody = mk("nobody", "2026-12-10");
  const asked = askAdult(mk("asked", "2026-12-11", "10:00"), me.uid, co, "Can you?", T1);
  const mine = takeIt(mk("mine", "2026-12-09"), me, T1);
  const theirs = answerRequest(askAdult(mk("theirs", "2026-12-12", "13:00"), me.uid, co, "Can you?", T1), co, "yes", 1, T2);
  if (!theirs.ok) throw new Error("answer failed");
  const clashA = takeIt(mk("clashA", "2026-12-12", "13:30"), co, T1);
  const done = markDone(takeIt(mk("done", "2026-12-07"), me, T1), me.uid, T2);
  const gone = cancelDate(mk("gone", "2026-12-10"), me.uid, T1);
  const old = takeIt(mk("old", "2026-11-20"), me, T1);
  const later = mk("later", "2027-01-20");
  return [nobody, asked, mine, theirs.item, clashA, done, gone, old, later];
}

const deepFreeze = <T,>(o: T): T => { if (o && typeof o === "object") { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
const ids = (cards: { item: FamilyPlanDate }[]) => cards.map((c) => c.item.id);

describe("board scope", () => {
  it("keeps every date that is not cancelled from the first day on, soonest first — later dates included", () => {
    expect(boardScope(seed(), "2026-12-06").map((d) => d.id)).toEqual(["done", "mine", "nobody", "asked", "theirs", "clashA", "later"]);
  });
});

describe("grouping by where it stands", () => {
  const items = boardScope(seed(), "2026-12-06");
  it("four columns in order, each date exactly once", () => {
    const cols = boardByStatus(items);
    expect(cols.map((c) => c.key)).toEqual(["none", "asked", "has", "done"]);
    expect(ids(cols[0].cards)).toEqual(["nobody", "later"]);
    expect(ids(cols[1].cards)).toEqual(["asked"]);
    expect(ids(cols[2].cards)).toEqual(["mine", "theirs", "clashA"]);
    expect(ids(cols[3].cards)).toEqual(["done"]);
    expect(cols.flatMap((c) => ids(c.cards)).sort()).toEqual(items.map((d) => d.id).sort());
  });
  it("an asked date is not accepted: it waits in Asked until the adult says yes", () => {
    expect(boardStatusOf(items.find((d) => d.id === "asked")!)).toBe("asked");
    expect(boardStatusOf(items.find((d) => d.id === "theirs")!)).toBe("has");
  });
  it("marks a clash only where the existing rule finds one (same adult, timed, within the hour), naming the other date", () => {
    const has = boardByStatus(items)[2].cards;
    const theirs = has.find((c) => c.item.id === "theirs")!;
    const clashA = has.find((c) => c.item.id === "clashA")!;
    expect(theirs.state).toBe("clash");
    expect(theirs.clash?.otherId).toBe("clashA");
    expect(clashA.clash?.otherId).toBe("theirs");
    expect(has.find((c) => c.item.id === "mine")!.clash).toBeUndefined();
    expect(has.find((c) => c.item.id === "mine")!.state).toBe("covered");
  });
  it("counts are counts of dates", () => {
    expect(boardCounts(items)).toEqual({ none: 2, asked: 1, has: 3, done: 1 });
  });
});

describe("grouping by who has it", () => {
  const items = boardScope(seed(), "2026-12-06");
  it("one column per adult, then Nobody yet; an asked date sits in the asked adult's column (marked asked) AND in Nobody yet", () => {
    const cols = boardByPerson(items, [me, co]);
    expect(cols.map((c) => c.key)).toEqual(["owner-1", "co-1", "nobody"]);
    expect(ids(cols[0].cards)).toEqual(["done", "mine"]);
    expect(ids(cols[1].cards)).toEqual(["asked", "theirs", "clashA"]);
    expect(cols[1].cards[0].askedHere).toBe(true);
    expect(cols[1].cards[1].askedHere).toBeUndefined();
    expect(ids(cols[2].cards)).toEqual(["nobody", "asked", "later"]);
    expect(cols[2].cards.find((c) => c.item.id === "asked")!.askedHere).toBeUndefined();
  });
  it("the address picks the grouping; anything else is by status", () => {
    expect(boardGroupingOf(new URLSearchParams("view=board&by=person"))).toBe("person");
    expect(boardGroupingOf(new URLSearchParams("view=board&by=x"))).toBe("status");
    expect(boardGroupingOf(new URLSearchParams(""))).toBe("status");
    expect(boardColumns(items, [me, co], "person")).toHaveLength(3);
    expect(boardColumns(items, [me, co], "status")).toHaveLength(4);
  });
});

describe("browsing writes nothing", () => {
  it("every derivation leaves the stored rows untouched (frozen input, same JSON after)", () => {
    const rows = deepFreeze(seed());
    const before = JSON.stringify(rows);
    const items = boardScope(rows, "2026-12-06");
    boardByStatus(items); boardByPerson(items, deepFreeze([me, co])); boardCounts(items);
    boardSelection(items, "asked"); boardSelection(items, null); boardSelection(items, "missing");
    for (const d of items) commitmentSteps(d);
    expect(JSON.stringify(rows)).toBe(before);
  });
  it("selection opens the date asked for, else the first needing someone — and never a date off the board", () => {
    const items = boardScope(seed(), "2026-12-06");
    expect(boardSelection(items, "theirs")?.id).toBe("theirs");
    expect(boardSelection(items, "gone")?.id).toBe("nobody");
    expect(boardSelection(items, null)?.id).toBe("nobody");
    expect(boardSelection([], null)).toBeNull();
  });
});

describe("the recorded path of one commitment", () => {
  const rows = seed();
  const get = (id: string) => rows.find((d) => d.id === id)!;
  it("asked, waiting: requested at is recorded; accepted and done are not", () => {
    const s = commitmentSteps(get("asked"));
    expect(s.map((x) => x.key)).toEqual(["added", "asked", "accepted", "done"]);
    expect(s[0].at).toBe(T0);
    expect(s[1]).toMatchObject({ at: T1, who: "co-1", answer: null });
    expect(s[2].at).toBeNull();
    expect(s[3].at).toBeNull();
  });
  it("a yes to an ask: accepted at the answer, by the adult who said yes", () => {
    const s = commitmentSteps(get("theirs"));
    expect(s[1]).toMatchObject({ at: T1, who: "co-1", answer: "accepted" });
    expect(s[2]).toMatchObject({ at: T2, who: "co-1", how: "yes" });
  });
  it("taken without an ask: no request recorded, accepted as took", () => {
    const s = commitmentSteps(get("mine"));
    expect(s[1].at).toBeNull();
    expect(s[2]).toMatchObject({ at: T1, who: "owner-1", how: "took" });
  });
  it("done carries its receipt time and who marked it", () => {
    const s = commitmentSteps(get("done"));
    expect(s[3]).toMatchObject({ at: T2, who: "owner-1" });
  });
  it("a row with no history lines says not recorded rather than filling one in", () => {
    const bare = { ...get("nobody"), history: [], createdAt: "", createdBy: "" } as FamilyPlanDate;
    const s = commitmentSteps(bare);
    expect(s.every((x) => x.at === null)).toBe(true);
    expect(s.slice(1).every((x) => x.at === null)).toBe(true);
  });
});
