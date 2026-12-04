import { describe, expect, it } from "vitest";
import type { BehaviorLog } from "../../types";
import type { DomainId } from "../../lib/domains/registry";
import type { Observation } from "../../lib/observations";
import { waitingMoments } from "./waiting";
import { noticedReadings } from "./noticed";
import { JOURNAL_COPY } from "./journalCopy";

/**
 * AB-Child-D rail models — Waiting for you (the shared filing queue) and
 * Arbor noticed (when and where only). Invented records only.
 */

const NOW = new Date(2026, 10, 16, 20); // Mon 16 Nov 2026, 20:00 local
const at = (d: number, h = 12, m = 11) => new Date(2026, m - 1, d, h).toISOString();
let n = 0;
const log = (over: Partial<BehaviorLog>): BehaviorLog => ({
  id: `log-${++n}`, timestamp: at(15), behaviorType: "Moment", durationMinutes: 0, trigger: "", ...over,
});
const obs = (when: string, domains: DomainId[], context?: string, behaviorType = "Moment"): Observation => ({
  id: `behaviorLogs:o${++n}`, childId: "c", at: when, domains, kind: "moment",
  value: { type: "moment", behaviorType, ...(context ? { context } : {}) },
  source: "parent_typed", origin: "behaviorLogs", ageAtObservationMonths: null, pretermCorrected: false,
});

describe("Waiting for you — the parent's unfiled words, with Arbor's area guess", () => {
  it("keeps every unfiled plain moment of the last two weeks in the parent's own words, newest first, guessed or not", () => {
    const counted = log({ trigger: "He counted the ducks: one, two, three!", timestamp: at(15) });
    const shoes = log({ trigger: "Put his shoes on, wrong feet, very proud.", timestamp: at(14) });
    const filed = log({ trigger: "Said the whole song", shelf: "words", timestamp: at(15) });
    const hard = log({ behaviorType: "Sibling Conflict", trigger: "tower fell", timestamp: at(15) });
    const old = log({ trigger: "Counted to three", timestamp: at(1, 12, 10) });
    const draft = log({ trigger: "Counted the cars", contentSource: "ai_draft", timestamp: at(15) });
    const noCue = log({ trigger: "A quiet afternoon", timestamp: at(15, 10) });
    const queue = waitingMoments([shoes, filed, hard, old, draft, noCue, counted], new Set(), NOW);
    // A moment with no word-list cue still waits (the parent picks its area): the count never depends on the guess.
    expect(queue.map(w => w.log.id)).toEqual([counted.id, noCue.id, shoes.id]);
    expect(queue.map(w => w.guess)).toEqual(["thinking", null, "hands"]);
  });

  it("the queue is the same in English and Hebrew words: a Hebrew moment with no cue is still counted", () => {
    const he = log({ trigger: "ישבנו יחד אחרי הגן", timestamp: at(15, 9) });
    const en = log({ trigger: "Sat together after kindergarten", timestamp: at(15, 8) });
    const queue = waitingMoments([he, en], new Set(), NOW);
    expect(queue).toHaveLength(2);
  });

  it("a moment the parent said Not this to is not offered again", () => {
    const a = log({ trigger: "Counted the spoons", timestamp: at(15) });
    expect(waitingMoments([a], new Set([a.id]), NOW)).toEqual([]);
  });
});

describe("Arbor noticed — where and when, never how", () => {
  it("a place reading needs three filed moments in two or more places, and names them", () => {
    const moments = [obs(at(15), ["talking"], "Home"), obs(at(12), ["talking"], "Transit"), obs(at(10), ["talking"], "Home")];
    const [reading] = noticedReadings(moments, NOW);
    expect(reading.kind).toBe("place");
    expect(reading.domain).toBe("talking");
    expect(reading.places).toEqual(["Home", "Transit"]);
    expect(reading.moments).toHaveLength(3);
    expect(noticedReadings(moments.slice(0, 2), NOW)).toEqual([]);
  });

  it("a weekend reading: every recent moment in an area fell on Saturday or Sunday", () => {
    const sat = obs(at(14, 11), ["feelings"]);
    const sun = obs(at(8, 16), ["feelings"]);
    const readings = noticedReadings([sat, sun], NOW);
    expect(readings).toHaveLength(1);
    expect(readings[0]).toMatchObject({ kind: "weekend", domain: "feelings" });
  });

  it("a hard moment is never read, and an unfiled moment has no area to read", () => {
    const hard = [obs(at(14, 11), ["feelings"], undefined, "Sibling Conflict"), obs(at(8, 16), ["feelings"], undefined, "Sibling Conflict")];
    expect(noticedReadings(hard, NOW)).toEqual([]);
    expect(noticedReadings([obs(at(14), [], "Home"), obs(at(13), [], "Public"), obs(at(12), [], "Home")], NOW)).toEqual([]);
  });

  it("the copy says what a reading is never about, in both languages, with no grade words", () => {
    for (const lang of ["en", "he"] as const) {
      const c = JOURNAL_COPY[lang];
      const lines = [c.noticedFoot("Noa"), c.placeReading("Talking", c.list(["at home", "on the way"])), c.weekendReading(2, "Feelings"), c.lookBackReading("Talking", "at home", 2), c.reassure];
      for (const line of lines) expect(line).not.toMatch(/%|on track|behind|ahead|delay|score|norm|percentile|בפיגור|ציון|נורמה/i);
    }
    expect(JOURNAL_COPY.en.noticedFoot("Noa")).toBe("About when and where things happen, never about how Noa is doing.");
    expect(JOURNAL_COPY.en.lookBackReading("Talking", "at home and on the way", 2)).toContain("not a finding");
    expect(JOURNAL_COPY.he.lookBackReading("דיבור", "בבית", 2)).toContain("לא ממצא");
  });

  it("every journal string has a Hebrew counterpart", () => {
    expect(Object.keys(JOURNAL_COPY.he).sort()).toEqual(Object.keys(JOURNAL_COPY.en).sort());
    expect(Object.keys(JOURNAL_COPY.he.phone).sort()).toEqual(Object.keys(JOURNAL_COPY.en.phone).sort());
    expect(JOURNAL_COPY.he.title).toMatch(/[֐-׿]/);
  });
});
