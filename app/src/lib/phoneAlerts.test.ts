/**
 * H29 — phone alerts: the pure decision. Synthetic family only.
 */
import { describe, expect, it } from "vitest";
import { answerRequest, askAdult, createDate, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "./familyPlan/model";
import { ASK_REMINDER_HOUR, REMINDER_HOUR } from "./familyPlan/week";
import {
  alertCandidates,
  alertText,
  inQuietMinutes,
  planRecipient,
  shiftDay,
  wallClock,
  whenWords,
  zonedMs,
  ASK_REMINDER_TIME,
  EVENING_REMINDER_TIME,
  PHONE_ALERTS_DAILY_CAP,
  type PhoneAlertCandidate,
  type PhoneAlertKind,
  type PhoneAlertRecipient,
} from "./phoneAlerts";

const TZ = "Asia/Jerusalem";
const OWNER: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.a@example.test" };
const CO: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.b@example.test" };
const CARER: FamilyPlanAdult = { uid: "carer:grant-1", role: "carer" };
const CHILD_NAME = "Dylan";

const date = (over: Partial<FamilyPlanDate> = {}, at = "2026-11-15T10:00:00.000Z"): FamilyPlanDate => ({
  ...createDate({ id: "d1", kind: "join", title: `${CHILD_NAME}’s group visit`, date: "2026-11-19", time: "10:00", origin: "manual", sourceLine: `${CHILD_NAME} brings a hat` }, OWNER.uid, at),
  ...over,
});

const rec = (over: Partial<PhoneAlertRecipient> = {}): PhoneAlertRecipient => ({
  uid: CO.uid, timeZone: TZ, locale: "en", quietFrom: "21:00", quietTo: "08:00", sent: {}, sentCount: {}, ...over,
});

describe("time zones", () => {
  it("zonedMs gives the instant of a wall clock in a zone (winter and summer)", () => {
    expect(new Date(zonedMs("2026-11-19", "10:00", TZ)).toISOString()).toBe("2026-11-19T08:00:00.000Z");
    expect(new Date(zonedMs("2026-07-01", "10:00", TZ)).toISOString()).toBe("2026-07-01T07:00:00.000Z");
    expect(new Date(zonedMs("2026-11-19", "10:00", "UTC")).toISOString()).toBe("2026-11-19T10:00:00.000Z");
  });

  it("wallClock and shiftDay", () => {
    expect(wallClock(Date.parse("2026-11-18T22:30:00Z"), TZ)).toEqual({ day: "2026-11-19", minutes: 30 });
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("quiet hours wrap midnight and an empty window is never quiet", () => {
    expect(inQuietMinutes(22 * 60, "21:00", "08:00")).toBe(true);
    expect(inQuietMinutes(7 * 60 + 59, "21:00", "08:00")).toBe(true);
    expect(inQuietMinutes(8 * 60, "21:00", "08:00")).toBe(false);
    expect(inQuietMinutes(13 * 60, "12:00", "14:00")).toBe(true);
    expect(inQuietMinutes(13 * 60, "09:00", "09:00")).toBe(false);
  });

  it("the moments are the in-app reminders' moments (lib/familyPlan/week.ts)", () => {
    expect(EVENING_REMINDER_TIME).toBe(`${String(REMINDER_HOUR).padStart(2, "0")}:00`);
    expect(ASK_REMINDER_TIME).toBe(`${String(ASK_REMINDER_HOUR).padStart(2, "0")}:00`);
  });
});

describe("alertCandidates", () => {
  const tzOf = () => TZ;

  it("an ask goes to the asked adult at once; its unanswered reminder to the asker at 18:00 the day before", () => {
    const asked = askAdult(date(), OWNER.uid, CO, `Can you take ${CHILD_NAME}?`, "2026-11-16T07:00:00.000Z");
    const c = alertCandidates([{ ownerUid: OWNER.uid, childId: "child-1", item: asked }], tzOf);
    const ask = c.find((x) => x.kind === "ask")!;
    expect(ask.toUid).toBe(CO.uid);
    expect(new Date(ask.atMs).toISOString()).toBe("2026-11-16T07:00:00.000Z");
    const unans = c.find((x) => x.kind === "ask_unanswered")!;
    expect(unans.toUid).toBe(OWNER.uid);
    expect(new Date(unans.atMs).toISOString()).toBe("2026-11-18T16:00:00.000Z");
    // Nobody has it yet: the evening reminder goes to the owner for the family.
    expect(c.find((x) => x.kind === "evening")).toMatchObject({ toUid: OWNER.uid, holds: false });
  });

  it("after a yes: the asker gets one answer alert, the evening reminder goes to the new holder", () => {
    const asked = askAdult(date(), OWNER.uid, CO, "", "2026-11-16T07:00:00.000Z");
    const yes = answerRequest(asked, CO, "yes", asked.version, "2026-11-16T07:10:00.000Z");
    if (!yes.ok) throw new Error("answer failed");
    const c = alertCandidates([{ ownerUid: OWNER.uid, childId: "child-1", item: yes.item }], tzOf);
    expect(c.map((x) => x.kind).sort()).toEqual(["answer", "evening"]);
    expect(c.find((x) => x.kind === "answer")!.toUid).toBe(OWNER.uid);
    expect(c.find((x) => x.kind === "evening")).toMatchObject({ toUid: CO.uid, holds: true });
  });

  it("carers have no account and are never addressed; closed, done and cancelled dates send nothing", () => {
    const carerHas = takeIt(date(), CARER, "2026-11-16T07:00:00.000Z");
    expect(alertCandidates([{ ownerUid: OWNER.uid, childId: "c", item: carerHas }], tzOf)).toEqual([]);
    expect(alertCandidates([{ ownerUid: OWNER.uid, childId: "c", item: date({ status: "done" }) }], tzOf)).toEqual([]);
    expect(alertCandidates([{ ownerUid: OWNER.uid, childId: "c", item: date({ status: "cancelled" }) }], tzOf)).toEqual([]);
  });

  it("an ask made after 18:00 the day before gets no unanswered reminder (it would only nag)", () => {
    const late = askAdult(date(), OWNER.uid, CO, "", "2026-11-18T17:00:00.000Z");
    expect(alertCandidates([{ ownerUid: OWNER.uid, childId: "c", item: late }], tzOf).some((x) => x.kind === "ask_unanswered")).toBe(false);
  });
});

describe("planRecipient: quiet hours, two a day, fresh, once", () => {
  const cand = (id: string, atIso: string, over: Partial<PhoneAlertCandidate> = {}): PhoneAlertCandidate => ({
    id, kind: "evening", toUid: CO.uid, atMs: Date.parse(atIso), untilMs: Date.parse("2026-11-19T08:00:00Z"), date: "2026-11-19", time: "10:00", holds: true, ...over,
  });

  it("sends what is due, outside quiet hours", () => {
    const p = planRecipient([cand("a", "2026-11-18T17:00:00Z")], rec(), Date.parse("2026-11-18T17:05:00Z"));
    expect(p.send.map((c) => c.id)).toEqual(["a"]);
    expect(p.day).toBe("2026-11-18");
  });

  it("inside quiet hours nothing goes; it is not consumed, so it goes when they end", () => {
    const c = [cand("a", "2026-11-18T19:30:00Z")]; // 21:30 local
    const night = planRecipient(c, rec(), Date.parse("2026-11-18T19:45:00Z"));
    expect(night.send).toEqual([]);
    expect(night.consumed).toEqual([]);
    expect(night.counts.quiet).toBe(1);
    const morning = planRecipient(c, rec(), Date.parse("2026-11-19T06:00:00Z")); // 08:00 local
    expect(morning.send.map((x) => x.id)).toEqual(["a"]);
  });

  it(`at most ${PHONE_ALERTS_DAILY_CAP} a day: the third is consumed, never sent later`, () => {
    const c = ["a", "b", "c"].map((id, i) => cand(id, `2026-11-18T1${i}:00:00Z`));
    const p = planRecipient(c, rec(), Date.parse("2026-11-18T15:00:00Z"));
    expect(p.send.map((x) => x.id)).toEqual(["a", "b"]);
    expect(p.consumed.map((x) => x.id)).toEqual(["c"]);
    const already = planRecipient(c, rec({ sentCount: { "2026-11-18": 2 } }), Date.parse("2026-11-18T15:00:00Z"));
    expect(already.send).toEqual([]);
  });

  it("not due, stale (over 14 h, or the date has started) and already sent are skipped", () => {
    const now = Date.parse("2026-11-18T17:00:00Z");
    const p = planRecipient([
      cand("future", "2026-11-18T18:00:00Z"),
      cand("old", "2026-11-17T12:00:00Z"),
      cand("started", "2026-11-18T16:00:00Z", { untilMs: now - 1 }),
      cand("done", "2026-11-18T16:00:00Z"),
    ], rec({ sent: { done: "2026-11-18T16:01:00Z" } }), now);
    expect(p.send).toEqual([]);
    expect(p.counts).toMatchObject({ not_due: 1, stale: 2, already: 1 });
  });
});

describe("the words: name-free by construction", () => {
  const kinds: PhoneAlertKind[] = ["ask", "answer", "evening", "ask_unanswered"];
  const now = Date.parse("2026-11-18T10:00:00Z");

  it("no kind, in either language, carries anything but a day and time", () => {
    for (const locale of ["en", "he"] as const) {
      for (const kind of kinds) {
        for (const holds of [true, false]) {
          const t = alertText({ kind, locale, date: "2026-11-19", time: "10:00", holds, nowMs: now, timeZone: TZ });
          const all = `${t.title} ${t.body}`;
          expect(all).not.toMatch(new RegExp(`${CHILD_NAME}|example\\.test|hat|visit`, "i"));
          expect(t.body.length).toBeGreaterThan(10);
          expect(t.title).toContain(locale === "he" ? "ארבור" : "Arbor");
        }
      }
    }
  });

  it("the job's text input type has no field for a title, a note or a name", () => {
    const asked = askAdult(date(), OWNER.uid, CO, `Can you take ${CHILD_NAME}?`, "2026-11-16T07:00:00.000Z");
    const [c] = alertCandidates([{ ownerUid: OWNER.uid, childId: "child-1", item: asked }], () => TZ).filter((x) => x.kind === "ask");
    expect(JSON.stringify(c)).not.toContain(CHILD_NAME);
    expect(Object.keys(c).sort()).toEqual(["atMs", "date", "id", "kind", "priorIds", "time", "toUid", "untilMs"]);
    // The prior (per-child) ids carry ids only, never a title, note or name.
    expect(c.priorIds).toEqual([`ask:${OWNER.uid}/child-1/d1@v${asked.request!.forVersion}@${asked.request!.askedAt}`]);
  });

  it("when: today, tomorrow, or a day (EN and HE)", () => {
    expect(whenWords("en", "2026-11-18", "10:00", now, TZ)).toBe("today at 10:00");
    expect(whenWords("en", "2026-11-19", undefined, now, TZ)).toBe("tomorrow");
    expect(whenWords("en", "2026-11-24", "13:00", now, TZ)).toBe("on Tue 24 Nov at 13:00");
    expect(whenWords("he", "2026-11-19", "10:00", now, TZ)).toBe("מחר בשעה 10:00");
    expect(whenWords("he", "2026-11-24", undefined, now, TZ)).toBe("ב-24.11");
  });
});
