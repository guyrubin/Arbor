import { describe, expect, it } from "vitest";
import { PRACTICES } from "../../content/practices";
import { PLAY_ACTIVITIES } from "../../playbank/content";
import { FEATURED_FIELDS, TECHNIQUE_FIELDS } from "../../content/activityFields";
import { OLDER_ACTIVITIES } from "../../content/areaContent";
import { areaCoverage, olderActivity, playActivity, practiceActivity, sentences } from "./activity";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

/* H37 (Arbor 2.0, handoff board §4b) — every practice and activity carries
   why, you need, change it, source and tried it (with steps and a next step);
   a field the content lacks is null and the card says so in one line. */

describe("H37 · the five fields on every practice", () => {
  it("every practice shows why, you need, change it, source and steps, in both languages", () => {
    for (const p of PRACTICES) for (const lang of ["en", "he"] as const) {
      const a = practiceActivity(p, lang, "Sam", null);
      expect(a.why, `${p.id} ${lang} why`).toBeTruthy();
      expect(a.easier, `${p.id} easier`).toBeTruthy();
      expect(a.harder, `${p.id} harder`).toBeTruthy();
      expect(a.source?.label, `${p.id} source`).toBeTruthy();
      expect(a.steps.length, `${p.id} steps`).toBeGreaterThan(0);
      expect(a.minutes).toBeGreaterThan(0);
      if (lang === "he") expect(`${a.why} ${a.easier} ${a.harder}`).not.toMatch(/[A-Za-z]{3,}/);
    }
  });
  it("the board's enhanced activities carry their authored fields", () => {
    const say = practiceActivity(PRACTICES.find((p) => p.id === "pr-words-07")!, "en");
    expect(say.why).toBe("Your child hears the word the usual way, inside your reply, without being corrected.");
    expect(say.steps).toHaveLength(3);
    expect(say.next).toBe("Talk Together, week 5: Add one word");
    const pasta = playActivity(PLAY_ACTIVITIES.find((a) => a.id === "motor-thread-the-pasta")!, "en");
    expect(pasta.domain).toBe("hands");
    expect(pasta.easier).toBe("Big rigatoni and a stiff lace.");
    expect(pasta.source?.url).toBeTruthy();
    for (const id of Object.keys(FEATURED_FIELDS)) expect(PRACTICES.some((p) => p.id === id) || PLAY_ACTIVITIES.some((a) => a.id === id), id).toBe(true);
  });
  it("an activity without a source or variation keeps the field as null (the card's gap line)", () => {
    const bare = PLAY_ACTIVITIES.find((a) => !a.source && !a.easierVariation)!;
    const a = playActivity(bare, "en");
    expect(a.source).toBeNull();
    expect(a.easier).toBeNull();
    expect(a.steps.length).toBeGreaterThan(0);
  });
  it("the school-age Body and Family activities are authored in full", () => {
    for (const [domain, bands] of Object.entries(OLDER_ACTIVITIES)) for (const o of Object.values(bands!)) {
      const a = olderActivity(o, domain as never, "he");
      expect([a.why, a.easier, a.harder, a.source, a.things, a.notice].every(Boolean), o.id).toBe(true);
      expect(a.steps.length).toBe(3);
    }
  });
  it("sentences() splits an authored line into steps", () => {
    expect(sentences("Do one. Then two! Three?")).toEqual(["Do one.", "Then two!", "Three?"]);
  });
  it("no field word is a verdict, in either language", () => {
    const all = Object.values(TECHNIQUE_FIELDS).flatMap((f) => [f.purpose, f.easier, f.harder])
      .concat(Object.values(FEATURED_FIELDS).flatMap((f) => Object.values(f)));
    for (const x of all) for (const lang of ["en", "he"] as const) {
      expect(verdictTextTokens([x[lang]]), x[lang]).toBe(0);
      expect(x[lang]).not.toMatch(/%|score|ציון|behind|delay|עיכוב/i);
    }
  });
});

describe("H37 · §4b coverage per area", () => {
  const rows = areaCoverage();
  const by = Object.fromEntries(rows.map((r) => [r.domain, r]));
  it("counts the practices and activities the board names (2 Dec)", () => {
    expect([by.talking.practices, by.moving.practices, by.hands.practices, by.thinking.practices, by.playing.practices, by.feelings.practices, by.body.practices, by.family.practices])
      .toEqual([44, 19, 5, 31, 27, 5, 27, 4]);
    expect(by.moving.activities + by.hands.activities).toBe(54); // "54 motor Daily Play activities"
    expect(by.thinking.activities).toBe(57);
    expect(by.playing.activities).toBe(51);
    expect(by.body.activities + by.family.activities).toBe(0);
  });
  it("every card shows why, you need, steps and tried it; every practice change it and source", () => {
    for (const r of rows) {
      const n = r.practices + r.activities;
      expect(r.shown.why, r.domain).toBe(n);
      expect(r.shown.need).toBe(n);
      expect(r.shown.triedIt).toBe(n);
      expect(r.shown.steps).toBe(n);
      expect(r.shown.changeIt).toBeGreaterThanOrEqual(r.practices);
      expect(r.shown.source).toBeGreaterThanOrEqual(r.practices);
    }
    // Talking: 3 of 44 practices had variations before this item (board §4b "3 of 44").
    expect(by.talking.authored.variations).toBeGreaterThanOrEqual(4);
  });
});
