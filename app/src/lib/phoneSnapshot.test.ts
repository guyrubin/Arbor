import { describe, expect, it } from "vitest";
import {
  applicableAnswers, atLocal, buildPhoneSnapshot, namesChild, parseQueuedAnswers, phoneLine, phoneSnapshotKey, phoneSurfacesOn,
  type PhoneSnapshotInput,
} from "./phoneSnapshot";
import { DEFAULT_PHONE_SETTINGS, getPhoneSettings, type PhoneSettings } from "./phoneSettingsRead";

/** H27/H28 — synthetic family only ("Noa" is a placeholder name). */
const at = (h: number, m = 0) => new Date(2026, 10, 16, h, m, 0, 0); // Monday 16 Nov 2026, local
const ON: PhoneSettings = { lockScreen: { on: true, showChildName: false }, widgets: { on: true, showChildName: false } };
const NAMED: PhoneSettings = { lockScreen: { on: true, showChildName: true }, widgets: { on: true, showChildName: true } };

const base = (over: Partial<PhoneSnapshotInput> = {}): PhoneSnapshotInput => ({
  now: at(19, 40),
  lang: "en",
  settings: ON,
  childName: "Noa",
  bedtimeFrom: "20:15",
  bedtime: { kind: "plan", title: "The door opens again", night: 9, total: 14 },
  question: { kind: "lookBack", id: "c1|2026-11-15", text: "Mornings, this week?", answers: [{ id: "easier", label: "Easier" }, { id: "same", label: "Same" }, { id: "harder", label: "Harder" }] },
  leaf: { id: "m1", words: "Sang the whole bath song on her own", at: "2026-11-15T18:00:00.000Z" },
  ...over,
});

describe("H27/H28 D2: off by default", () => {
  it("defaults read off, with no name", () => {
    expect(DEFAULT_PHONE_SETTINGS).toEqual({ lockScreen: { on: false, showChildName: false }, widgets: { on: false, showChildName: false } });
    expect(getPhoneSettings("u1", { getItem: () => null })).toEqual(DEFAULT_PHONE_SETTINGS);
    expect(phoneSurfacesOn(DEFAULT_PHONE_SETTINGS)).toBe(false);
  });

  it("reads the account's own slot of Settings › On your phone", () => {
    const store = { getItem: () => JSON.stringify({ u1: { lockScreen: { on: true }, widgets: { on: "yes" } }, u2: { widgets: { on: true } } }) };
    expect(getPhoneSettings("u1", store)).toEqual({ lockScreen: { on: true, showChildName: false }, widgets: { on: false, showChildName: false } });
    expect(getPhoneSettings("u2", store).widgets.on).toBe(true);
    expect(getPhoneSettings("u3", store)).toEqual(DEFAULT_PHONE_SETTINGS);
  });

  it("with both switches off, the snapshot carries nothing of tonight", () => {
    const s = buildPhoneSnapshot(base({ settings: DEFAULT_PHONE_SETTINGS }));
    expect(s.bedtime).toBeNull();
    expect(s.question).toBeNull();
    expect(s.leaf).toBeNull();
    expect(s.lockScreenOn).toBe(false);
    expect(s.widgetsOn).toBe(false);
  });
});

describe("H27 the lock-screen bedtime card", () => {
  it("draws tonight's plan night with the minutes to the family's bedtime (A-Phone frame 2)", () => {
    const s = buildPhoneSnapshot(base());
    expect(s.bedtime).toMatchObject({ eyebrow: "Arbor · Bedtime plan", title: "The door opens again", sub: "Night 9 of 14", minutes: 35 });
    expect(s.bedtime!.bedtimeAt).toBe(at(20, 15).getTime());
    expect(s.bedtime!.marks).toHaveLength(14);
    expect(s.bedtime!.marks.filter((m) => m === "done")).toHaveLength(8);
    expect(s.bedtime!.marks[8]).toBe("now");
    expect(s.windowFrom).toBe(at(19, 30).getTime());
    expect(s.windowTo).toBe(at(21, 0).getTime());
  });

  it("draws the bedtime routine as steps done / now / next (AB-Phone frame 3)", () => {
    const s = buildPhoneSnapshot(base({ bedtime: { kind: "routine", title: "Bedtime", steps: ["Wind down", "Story", "Diary"], done: [0] } }));
    expect(s.bedtime).toMatchObject({ eyebrow: "Arbor · Tonight", title: "Story next", marks: ["done", "now", "next"], labels: ["Wind down · done", "Story", "Diary"] });
  });

  it("never invents a bedtime: no time set, or past it, means no countdown", () => {
    expect(buildPhoneSnapshot(base({ bedtimeFrom: null })).bedtime!.minutes).toBeNull();
    expect(buildPhoneSnapshot(base({ bedtimeFrom: "19:00" })).bedtime!.bedtimeAt).toBeNull();
    expect(buildPhoneSnapshot(base({ bedtimeFrom: "25:99" })).bedtime!.minutes).toBeNull();
  });

  it("is silent after 21:00 and absent with no plan or routine", () => {
    expect(buildPhoneSnapshot(base({ now: at(21, 0) })).bedtime).toBeNull();
    expect(buildPhoneSnapshot(base({ bedtime: null })).bedtime).toBeNull();
  });

  it("is gated by its own switch only", () => {
    const s = buildPhoneSnapshot(base({ settings: { ...ON, lockScreen: { on: false, showChildName: false } } }));
    expect(s.bedtime).toBeNull();
    expect(s.question?.lockScreen).toBe(false);
    expect(s.question?.widgets).toBe(true);
  });

  it("names the child only when chosen (D2)", () => {
    expect(buildPhoneSnapshot(base()).bedtime!.eyebrow).not.toContain("Noa");
    expect(buildPhoneSnapshot(base({ settings: NAMED })).bedtime!.eyebrow).toBe("Arbor · Noa’s bedtime plan");
    const routine = { kind: "routine" as const, title: "Bedtime", steps: ["Noa’s bath", "Story"], done: [] };
    expect(buildPhoneSnapshot(base({ bedtime: routine })).bedtime).toMatchObject({ title: "Arbor · Tonight", labels: [] });
    expect(buildPhoneSnapshot(base({ bedtime: routine, settings: NAMED })).bedtime!.title).toBe("Noa’s bath next");
  });

  it("speaks Hebrew in Hebrew, right to left", () => {
    const s = buildPhoneSnapshot(base({ lang: "he" }));
    expect(s.dir).toBe("rtl");
    expect(s.bedtime).toMatchObject({ eyebrow: "Arbor · תוכנית השינה", sub: "לילה 9 מתוך 14" });
    expect(s.labels.channelName).toBe("הערב");
  });

  it("compresses a long plan to at most 14 marks, tonight still marked", () => {
    const s = buildPhoneSnapshot(base({ bedtime: { kind: "plan", title: "Long", night: 30, total: 30 } }));
    expect(s.bedtime!.marks).toHaveLength(14);
    expect(s.bedtime!.marks[13]).toBe("now");
  });
});

describe("H28 widgets: tonight's question and the newest leaf", () => {
  it("carries the question with its answers as ids the app applies", () => {
    const s = buildPhoneSnapshot(base());
    expect(s.question).toMatchObject({ kind: "lookBack", id: "c1|2026-11-15", eyebrow: "Arbor asks", text: "Mornings, this week?", lockScreen: true, widgets: true });
    expect(s.question!.answers.map((a) => a.id)).toEqual(["easier", "same", "harder"]);
  });

  it("carries the newest leaf in the parent's words, only with widgets on", () => {
    expect(buildPhoneSnapshot(base()).leaf).toEqual({ id: "m1", eyebrow: "Newest leaf", text: "Sang the whole bath song on her own" });
    expect(buildPhoneSnapshot(base({ settings: { ...ON, widgets: { on: false, showChildName: false } } })).leaf).toBeNull();
  });

  it("keeps a line that names the child off a surface where the name is not chosen (D2)", () => {
    const named = base({ leaf: { id: "m2", words: "Noa sang the bath song", at: "2026-11-15T18:00:00.000Z" } });
    expect(buildPhoneSnapshot(named).leaf!.text).toBe("A new moment kept");
    expect(buildPhoneSnapshot({ ...named, settings: NAMED }).leaf!.text).toBe("Noa sang the bath song");
    const q = base({ question: { kind: "notice", id: "c1|m", text: "Did Noa point today?", answers: [{ id: "yes", label: "Seen it" }] } });
    expect(buildPhoneSnapshot(q).question).toBeNull();
    expect(buildPhoneSnapshot({ ...q, settings: { lockScreen: { on: true, showChildName: false }, widgets: { on: true, showChildName: true } } }).question)
      .toMatchObject({ lockScreen: false, widgets: true });
  });

  it("recognises the name with Hebrew prefixes, never inside another word", () => {
    expect(namesChild("ונועה שרה", "נועה")).toBe(true);
    expect(namesChild("Noah ate", "Noa")).toBe(false);
    expect(namesChild("NOA ate", "Noa")).toBe(true);
    expect(namesChild("anything", "")).toBe(false);
  });

  it("keeps lines short for a glance", () => {
    expect(phoneLine("a  b\n c")).toBe("a b c");
    const long = phoneLine("x".repeat(100));
    expect(long).toHaveLength(60);
    expect(long.endsWith("…")).toBe(true);
  });

  it("has no score, percent or verdict anywhere in the snapshot", () => {
    const json = JSON.stringify(buildPhoneSnapshot(base({ settings: NAMED })));
    expect(json).not.toMatch(/%|score|percentile|behind|ahead of|delay/i);
  });
});

describe("answers given outside the app", () => {
  const today = "2026-11-16";
  it("parses only well-formed taps", () => {
    const parsed = parseQueuedAnswers([
      { kind: "notice", questionId: "c1|m", answer: "yes", day: today, at: 1 },
      { kind: "notice", questionId: "c1|m", answer: "maybe", day: today, at: 2 },
      { kind: "weird", questionId: "x", answer: "yes", day: today },
      { kind: "practice", questionId: "", answer: "did", day: today },
      null, "x",
    ]);
    expect(parsed).toEqual([{ kind: "notice", questionId: "c1|m", answer: "yes", day: today, at: 1 }]);
    expect(parseQueuedAnswers(undefined)).toEqual([]);
  });

  it("drops a forged kind that names an Object prototype key, keeping the rest of the queue", () => {
    const parsed = parseQueuedAnswers([
      { kind: "constructor", questionId: "c1|m", answer: "yes", day: today, at: 1 },
      { kind: "toString", questionId: "c1|m", answer: "yes", day: today, at: 1 },
      { kind: "notice", questionId: "c1|m", answer: "not_yet", day: today, at: 3 },
    ]);
    expect(parsed).toEqual([{ kind: "notice", questionId: "c1|m", answer: "not_yet", day: today, at: 3 }]);
  });

  it("applies only a tap on the question Now holds, today, the newest tap winning", () => {
    const q = [
      { kind: "lookBack" as const, questionId: "c1|2026-11-15", answer: "same", day: today, at: 1 },
      { kind: "lookBack" as const, questionId: "c1|2026-11-15", answer: "harder", day: today, at: 5 },
      { kind: "lookBack" as const, questionId: "c2|2026-11-15", answer: "easier", day: today, at: 9 },
    ];
    expect(applicableAnswers(q, { kind: "lookBack", id: "c1|2026-11-15" }, at(20))?.answer).toBe("harder");
    expect(applicableAnswers(q, { kind: "notice", id: "c1|2026-11-15" }, at(20))).toBeNull();
    expect(applicableAnswers(q, { kind: "lookBack", id: "c1|2026-11-15" }, new Date(2026, 10, 17, 8))).toBeNull();
    expect(applicableAnswers(q, null, at(20))).toBeNull();
  });
});

describe("the native write is skipped when nothing changed", () => {
  it("ignores the build time and the minute's countdown", () => {
    const a = buildPhoneSnapshot(base({ now: at(19, 40) }));
    const b = buildPhoneSnapshot(base({ now: at(19, 41) }));
    expect(phoneSnapshotKey(a)).toBe(phoneSnapshotKey(b));
    expect(phoneSnapshotKey(a)).not.toBe(phoneSnapshotKey(buildPhoneSnapshot(base({ leaf: null }))));
  });

  it("reads HH:MM on the snapshot's own day", () => {
    expect(atLocal(at(10), "19:30")).toBe(at(19, 30).getTime());
    expect(atLocal(at(10), null)).toBeNull();
  });
});
