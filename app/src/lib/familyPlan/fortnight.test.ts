/**
 * H06 / H08 — the fortnight, clashes and "zero false covered".
 *
 * Every state is built through the real transitions (askAdult, answerRequest
 * yes / no / stale, applyChange after a yes, takeIt, withdrawAsk, cancelDate,
 * the co-parent's hand-back) and the derived views are asserted to never count
 * an asked, declined, withdrawn, handed-back or re-asked date as covered.
 * Synthetic adults only.
 */
import { describe, expect, it } from "vitest";
import {
  answerRequest, applyChange, askAdult, cancelDate, createDate, isCovered, markDone, takeIt, withdrawAsk,
  type FamilyPlanAdult, type FamilyPlanDate,
} from "./model";
import { coParentHandBack } from "./coParentView";
import {
  adultCounts, ASK_REMINDER_HOUR, caughtCounts, clashes, fortnight, lanes, planCounts, prepByDay, reminders, unansweredAskReminders,
} from "./week";

const NOW = new Date(2026, 10, 16, 8, 0); // Mon 16 Nov 2026, 08:00 local
const ISO = NOW.toISOString();
const LATER = new Date(2026, 10, 16, 9, 0).toISOString();
const owner: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const mk = (id: string, date = "2026-11-19", time: string | undefined = "10:00", prep: string[] = []) =>
  createDate({ id, kind: "join", title: `Date ${id}`, date, time, origin: "message", messageId: "m1", prep }, owner.uid, ISO);

const yes = (d: FamilyPlanDate, version = d.version) => {
  const r = answerRequest(d, co, "yes", version, LATER);
  if ("error" in r) throw new Error(r.error);
  return r.item;
};
const no = (d: FamilyPlanDate) => {
  const r = answerRequest(d, co, "no", d.version, LATER);
  if ("error" in r) throw new Error(r.error);
  return r.item;
};

/** Every state a date can reach, named, with whether it is covered. */
function matrix(): { name: string; item: FamilyPlanDate; covered: boolean }[] {
  const asked = askAdult(mk("asked"), owner.uid, co, "", ISO);
  const accepted = yes(askAdult(mk("accepted"), owner.uid, co, "", ISO));
  const declined = no(askAdult(mk("declined"), owner.uid, co, "", ISO));
  const stale = answerRequest(applyChange(askAdult(mk("stale"), owner.uid, co, "", ISO), { date: "2026-11-19", time: "11:30" }, owner.uid, LATER, "again?"), co, "yes", 1, LATER);
  const reasked = applyChange(yes(askAdult(mk("reasked"), owner.uid, co, "", ISO)), { date: "2026-11-19", time: "11:30" }, owner.uid, LATER, "again?");
  const withdrawn = withdrawAsk(askAdult(mk("withdrawn"), owner.uid, co, "", ISO), owner.uid, LATER);
  const handed = coParentHandBack(yes(askAdult(mk("handed"), owner.uid, co, "", ISO)), co.uid, LATER);
  if ("error" in handed) throw new Error(handed.error);
  // A row written by any other path with a yes for an older version than the date's.
  const acc = yes(askAdult(mk("staleholder"), owner.uid, co, "", ISO));
  const staleHolder = { ...acc, version: 2 };
  return [
    { name: "new", item: mk("new"), covered: false },
    { name: "asked", item: asked, covered: false },
    { name: "accepted", item: accepted, covered: true },
    { name: "declined", item: declined, covered: false },
    { name: "stale yes refused", item: stale.ok ? stale.item : askAdult(mk("x"), owner.uid, co, "", ISO), covered: false },
    { name: "re-asked after a change", item: reasked, covered: false },
    { name: "withdrawn", item: withdrawn, covered: false },
    { name: "handed back", item: handed.item, covered: false },
    { name: "stale holder", item: staleHolder, covered: false },
    { name: "took it", item: takeIt(mk("took"), owner, ISO), covered: true },
    { name: "taken then cancelled", item: cancelDate(takeIt(mk("cancelled"), owner, ISO), owner.uid, LATER), covered: false },
    { name: "taken then done", item: markDone(takeIt(mk("done"), owner, ISO), owner.uid, LATER), covered: false },
  ];
}

describe("zero false covered", () => {
  it("the stale yes is refused by the model itself", () => {
    const r = answerRequest(applyChange(askAdult(mk("s"), owner.uid, co, "", ISO), { date: "2026-11-19", time: "11:30" }, owner.uid, LATER, "?"), co, "yes", 1, LATER);
    expect(r).toEqual({ ok: false, error: "date_changed" });
  });

  it.each(matrix().map((m) => [m.name, m] as const))("%s", (_name, m) => {
    expect(isCovered(m.item)).toBe(m.covered);
    const f = fortnight([m.item], "2026-11-16");
    const coveredRow = f.covered.find((r) => r.item.id === m.item.id);
    if (m.item.status === "cancelled") {
      expect(f.needs.length + f.covered.length).toBe(0);
    } else if (m.covered) {
      expect(coveredRow?.state).toBe("covered");
    } else if (m.item.status === "done") {
      expect(coveredRow?.state).toBe("done");
    } else {
      expect(f.needs.map((r) => r.item.id)).toEqual([m.item.id]);
      expect(coveredRow).toBeUndefined();
    }
    const counts = adultCounts([m.item], [owner, co]).reduce((n, a) => n + a.dates, 0);
    expect(counts).toBe(m.covered ? 1 : 0);
    if (m.item.status === "open" && !m.covered) {
      // The lanes always keep an uncovered date in Nobody yet.
      expect(lanes([m.item], [owner, co]).find((l) => l.key === "nobody")!.dates).toHaveLength(1);
      expect(planCounts([m.item]).nobodyYet).toBe(1);
    }
  });

  it("withdrawAsk closes only an asked request, says who withdrew it, and is a no-op otherwise", () => {
    const asked = askAdult(mk("w"), owner.uid, co, "", ISO);
    const w = withdrawAsk(asked, owner.uid, LATER);
    expect(w.request).toMatchObject({ status: "closed", answeredAt: LATER });
    expect(w.holder).toBeNull();
    expect(w.history.at(-1)).toEqual({ at: LATER, kind: "request_closed", by: owner.uid, who: co.uid, version: 1 });
    const acc = yes(askAdult(mk("w2"), owner.uid, co, "", ISO));
    expect(withdrawAsk(acc, owner.uid, LATER)).toBe(acc);
    expect(withdrawAsk(mk("w3"), owner.uid, LATER).history).toHaveLength(1);
  });
});

describe("clashes", () => {
  const a = takeIt(mk("a", "2026-11-24", "13:00"), owner, ISO);
  const b = takeIt(mk("b", "2026-11-24", "13:30"), owner, ISO);
  it("the same adult, the same day, starts within the hour: both marked, each naming the other", () => {
    const cl = clashes([a, b]);
    expect(cl.get("a")).toEqual({ otherId: "b", uid: owner.uid });
    expect(cl.get("b")).toEqual({ otherId: "a", uid: owner.uid });
    expect(planCounts([a, b]).clash).toBe(2);
    expect(fortnight([a, b], "2026-11-16").needs.map((r) => r.state)).toEqual(["clash", "clash"]);
  });
  it("an hour apart, another day, another adult, untimed, cancelled or done: no clash", () => {
    expect(clashes([a, takeIt(mk("c", "2026-11-24", "14:00"), owner, ISO)]).size).toBe(0);
    expect(clashes([a, takeIt(mk("c", "2026-11-25", "13:00"), owner, ISO)]).size).toBe(0);
    expect(clashes([a, takeIt(mk("c", "2026-11-24", "13:00"), co, ISO)]).size).toBe(0);
    expect(clashes([a, takeIt(mk("c", "2026-11-24", undefined), owner, ISO)]).size).toBe(0);
    expect(clashes([a, cancelDate(b, owner.uid, LATER)]).size).toBe(0);
    expect(clashes([a, markDone(b, owner.uid, LATER)]).size).toBe(0);
    expect(clashes([mk("n1", "2026-11-24", "13:00"), mk("n2", "2026-11-24", "13:00")]).size).toBe(0);
  });
  it("an ask is a claim on the asked adult's time", () => {
    const held = takeIt(mk("h", "2026-11-24", "13:00"), co, ISO);
    const asked = askAdult(mk("q", "2026-11-24", "13:15"), owner.uid, co, "", ISO);
    expect(clashes([held, asked]).get("q")).toEqual({ otherId: "h", uid: co.uid });
  });
});

describe("the fortnight", () => {
  it("fourteen days from today; needs someone first, then covered, each soonest first; outside the window left out", () => {
    const rows = [
      takeIt(mk("cov2", "2026-11-18"), owner, ISO),
      mk("none2", "2026-11-25"),
      askAdult(mk("ask1", "2026-11-17"), owner.uid, co, "", ISO),
      takeIt(mk("cov1", "2026-11-16", "18:00"), co, ISO),
      mk("past", "2026-11-15"),
      mk("far", "2026-11-30"),
    ];
    const f = fortnight(rows, "2026-11-16");
    expect(f.days).toHaveLength(14);
    expect(f.days[13]).toBe("2026-11-29");
    expect(f.needs.map((r) => [r.item.id, r.state])).toEqual([["ask1", "asked"], ["none2", "none"]]);
    expect(f.covered.map((r) => r.item.id)).toEqual(["cov1", "cov2"]);
  });
});

describe("get ready, by day", () => {
  it("prep is due the day before its date (today when that has passed), grouped and in order", () => {
    const d1 = mk("p1", "2026-11-19", "10:00", ["Hat", "Water"]);
    const d2 = mk("p2", "2026-11-16", undefined, ["Form"]);
    const d3 = cancelDate(mk("p3", "2026-11-20", undefined, ["Gone"]), owner.uid, LATER);
    const days = prepByDay([d1, d2, d3], "2026-11-16");
    expect(days.map((d) => [d.day, d.lines.map((l) => l.prep.text)])).toEqual([["2026-11-16", ["Form"]], ["2026-11-18", ["Hat", "Water"]]]);
  });
});

describe("one reminder for an unanswered ask", () => {
  it("to the asker, once, at 18:00 the day before; none after a yes, none when asked after that moment", () => {
    const asked = askAdult(mk("r", "2026-11-19"), owner.uid, co, "", ISO);
    const rs = unansweredAskReminders([asked], NOW);
    expect(rs).toHaveLength(1);
    expect(rs[0]).toMatchObject({ kind: "ask_unanswered", forUid: owner.uid, status: "queued", id: "r@ask@v1" });
    expect(new Date(rs[0].atMs)).toEqual(new Date(2026, 10, 18, ASK_REMINDER_HOUR, 0));
    expect(reminders([asked], NOW).filter((r) => r.kind === "ask_unanswered")).toHaveLength(1);
    expect(unansweredAskReminders([yes(asked)], NOW)).toEqual([]);
    const late = askAdult(mk("l", "2026-11-17"), owner.uid, co, "", new Date(2026, 10, 16, 19, 0).toISOString());
    expect(unansweredAskReminders([late], NOW)).toEqual([]);
    // Due (not repeated) once the moment has passed and still no answer.
    const due = unansweredAskReminders([asked], new Date(2026, 10, 18, 18, 30));
    expect(due.map((r) => r.status)).toEqual(["due"]);
  });
});

describe("what Arbor caught, who carries the fortnight", () => {
  it("counts kept dates, applied changes and things to bring since a moment; never a score", () => {
    const kept = mk("k", "2026-11-19", "10:00", ["Hat", "Water"]);
    const moved = applyChange(mk("m", "2026-11-20"), { date: "2026-11-20", time: "11:30" }, owner.uid, LATER, "");
    const old = { ...mk("o"), createdAt: "2026-10-01T08:00:00.000Z" };
    const manual = createDate({ id: "h", kind: "event", title: "By hand", date: "2026-11-19", origin: "manual" }, owner.uid, ISO);
    expect(caughtCounts([kept, moved, old, manual], new Date(2026, 10, 10).getTime())).toEqual({ datesKept: 2, timesChanged: 1, toBring: 2 });
  });
  it("per adult: covered open dates only, in roster order", () => {
    const rows = [takeIt(mk("1"), owner, ISO), takeIt(mk("2"), owner, ISO), askAdult(mk("3"), owner.uid, co, "", ISO), markDone(takeIt(mk("4"), co, ISO), co.uid, LATER)];
    expect(adultCounts(rows, [owner, co]).map((a) => [a.adult.uid, a.dates])).toEqual([[owner.uid, 2], [co.uid, 0]]);
  });
});
