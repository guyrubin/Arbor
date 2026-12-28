import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* Arbor 3.0 V15 · Lane B1 — the record objects render what is recorded, say the
   unknowns, and write nothing while browsing. Synthetic child and records only. */

const writes = vi.hoisted(() => ({ calls: 0 }));
const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
const data = vi.hoisted(() => ({ logs: [] as unknown[], loops: [] as unknown[] }));

vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v), uiLang: state.lang }) };
});
vi.mock("../../context/ArborContext", () => {
  const write = () => { writes.calls += 1; return Promise.resolve(); };
  return {
    useArbor: () => ({
      childProfile: { id: "child-a", name: "Sam Example", gender: null, birthDate: "2023-08-01" },
      milestones: [], behaviorLogs: data.logs, actionLoop: data.loops,
      seedCoach: write, requestLearnRead: write,
      fileMomentOnShelf: write, restoreLog: write, recordPracticeDose: write, removeTodayAction: write, updateBehaviorLog: write, upsertActionLoop: write,
    }),
  };
});

import AreaLandscape from "./AreaLandscape";
import AreaRecord from "../areas/AreaRecord";
import { AREA_COPY } from "../areas/areaCopy";
import RecordsTimeline from "./RecordsTimeline";
import RecordsCompare, { compareRows } from "./RecordsCompare";
import { recState, timelineEntries, type TimelineEntry } from "./recordsModel";
import { RECORDS_COPY } from "./recordsCopy";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { DOMAIN_IDS } from "../../lib/domains/registry";
import type { Observation } from "../../lib/observations";
import type { LeavesByDomain, PortraitLeaf } from "../companion/portrait/portraitRings";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

function leaf(id: string, domain: PortraitLeaf["domain"], at: string, kind: PortraitLeaf["kind"], value: Observation["value"], subArea?: string): PortraitLeaf {
  const observation = { id, childId: "child-a", at, domains: [domain], subArea, kind: "moment", value, source: "parent_typed", origin: id.split(":")[0], ageAtObservationMonths: 30, pretermCorrected: false } as unknown as Observation;
  return { id, domain, at, kind, observation };
}
const W1 = leaf("langObs:w1", "talking", "2026-12-04T18:00:00.000Z", "word", { type: "word", language: "en", phrase: "moon" }, "expressive");
const M1 = leaf("behaviorLogs:m1", "talking", "2026-12-07T09:00:00.000Z", "moment", { type: "moment", behaviorType: "moment" });
const H1 = leaf("behaviorLogs:h1", "feelings", "2026-12-06T07:00:00.000Z", "hard", { type: "moment", behaviorType: "tantrum" });
data.logs = [
  { id: "m1", timestamp: M1.at, behaviorType: "moment", durationMinutes: 0, trigger: "sang the bath song" },
  { id: "h1", timestamp: H1.at, behaviorType: "tantrum", durationMinutes: 5, trigger: "leaving the park" },
];
const PLAN = { id: "plan1", recommendation: "Read the last page with the night light on", source: "today-guidance", capacity: "tiny", status: "accepted", acceptedAt: "2026-12-03T08:00:00.000Z" } as ActionLoopEntry;
data.loops = [PLAN];

const leaves = Object.fromEntries(DOMAIN_IDS.map((d) => [d, []])) as unknown as LeavesByDomain;
leaves.talking.push(M1, W1);
leaves.feelings.push(H1);
const entries = timelineEntries(leaves, [PLAN], new Date("2026-12-08T12:00:00.000Z"));
const nav = vi.fn();
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ");
const q = (s: string) => recState(new URLSearchParams(s), "talking");

describe("Lane B1 · landscape render", () => {
  it("shows every part with its own count or 'No records', area-level kept apart", () => {
    state.lang = "en";
    const html = renderToStaticMarkup(<AreaLandscape domain="talking" leaves={leaves.talking} sub={null} onSelect={() => undefined} onShowRecords={() => undefined} areaName="Talking" lang="en" />);
    expect((html.match(/data-testid="landscape-region"/g) ?? []).length).toBe(7);
    expect(text(html)).toContain("1 record");
    expect((text(html).match(/No records/g) ?? []).length).toBe(6);
    expect(text(html)).toContain("1 record kept for the whole area");
    expect(text(html)).toContain("Area-level records are not reassigned to a part.");
    expect(html).toContain('aria-pressed="false"');
    expect(verdictTextTokens([text(html)])).toBe(0);
  });

  it("the selected part's inspector: what it is, what is recorded, honest about area-level records", () => {
    const html = renderToStaticMarkup(<AreaLandscape domain="talking" leaves={leaves.talking} sub="expressive" onSelect={() => undefined} onShowRecords={() => undefined} areaName="Talking" lang="en" />);
    expect(html).toMatch(/data-sub="expressive"[^>]*>|aria-pressed="true"[^>]*data-sub="expressive"/);
    expect(html).toContain('data-testid="inspector-name">Words<');
    expect(text(html)).toContain("1 record filed to this part directly.");
    expect(text(html)).toContain("Editorial navigation");
    expect(html).toContain('data-testid="inspector-ask"');
    // selected on a phone: expanded, not the compact strip
    expect(html).not.toContain("landscape-strip");
  });

  it("phone, nothing selected: the compact strip of equal segments", () => {
    const html = renderToStaticMarkup(<AreaLandscape domain="talking" leaves={leaves.talking} sub={null} onSelect={() => undefined} onShowRecords={() => undefined} areaName="Talking" lang="en" />);
    // Painted home, 28 Dec 2026: closed, it is one line and its button (the record's own filter names the parts).
    expect(html).toMatch(/data-testid="landscape-toggle"/);
    expect(html).toMatch(/class="rc-land-body"[^>]*hidden/);
    expect(html).toContain('aria-expanded="false"');
  });
});

describe("Lane B1 · the area record follows the landscape's selection", () => {
  it("controlled: the selected part filters the list, and each record returns to the selection", () => {
    state.lang = "en";
    const html = renderToStaticMarkup(<AreaRecord domain="talking" leaves={leaves.talking} copy={AREA_COPY.en} name="Sam" sub="expressive" onSub={() => undefined}
      ret="view=area&area=talking&sub=expressive" aside={<span data-testid="door" />} listId="ar-record-list" />);
    expect([...html.matchAll(/data-leaf="([^"]+)"/g)].map((m) => m[1])).toEqual(["langObs:w1"]);
    expect(html).toMatch(/aria-pressed="true" data-sub="expressive"/);
    expect(html).toContain("ret=view%3Darea%26area%3Dtalking%26sub%3Dexpressive");
    expect(html).toContain('data-testid="door"');
    expect(html).toContain('id="ar-record-list"');
  });
});

describe("Lane B1 · timeline render", () => {
  it("dated entries across types, a plan labelled a plan, filters in the address", () => {
    state.lang = "en";
    const html = renderToStaticMarkup(<RecordsTimeline domain="talking" state={q("rec=timeline&ta=all&pick=langObs:w1")} nav={nav} entries={entries} areaName="Talking" />);
    expect([...html.matchAll(/data-entry="([^"]+)"/g)].map((m) => m[1])).toEqual(["behaviorLogs:m1", "behaviorLogs:h1", "langObs:w1", "step:plan1"]);
    expect(html).toContain('dateTime="2026-12-04T18:00:00.000Z"');
    expect(text(html)).toContain("A plan, not an observation");
    expect(text(html)).toContain("4 records");
    // the exact source: a kept record opens its LeafSource, returning to this timeline
    expect(html).toContain("leaf=langObs%3Aw1&amp;from=area&amp;ret=");
    // the pick is selected; one more can be chosen
    expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="timeline-pick"|data-testid="timeline-pick"[^>]*aria-pressed="true"/);
    expect(text(html)).toContain("Choose one more record.");
    expect(verdictTextTokens([text(html)])).toBe(0);
  });

  it("filters: area and type narrow the list; nothing matching says so", () => {
    const hard = renderToStaticMarkup(<RecordsTimeline domain="talking" state={q("rec=timeline&ta=all&tt=hard")} nav={nav} entries={entries} areaName="Talking" />);
    expect([...hard.matchAll(/data-entry="([^"]+)"/g)].map((m) => m[1])).toEqual(["behaviorLogs:h1"]);
    const own = renderToStaticMarkup(<RecordsTimeline domain="talking" state={q("rec=timeline")} nav={nav} entries={entries} areaName="Talking" />);
    expect([...own.matchAll(/data-entry="([^"]+)"/g)].map((m) => m[1])).toEqual(["behaviorLogs:m1", "langObs:w1"]);
    const none = renderToStaticMarkup(<RecordsTimeline domain="talking" state={q("rec=timeline&ta=body")} nav={nav} entries={entries} areaName="Talking" />);
    expect(none).toContain('data-testid="timeline-empty-filtered"');
  });

  it("two picked: the third is disabled and Compare is enabled", () => {
    const html = renderToStaticMarkup(<RecordsTimeline domain="talking" state={q("rec=timeline&ta=all&pick=langObs:w1,behaviorLogs:h1")} nav={nav} entries={entries} areaName="Talking" />);
    expect((html.match(/disabled=""[^>]*data-testid="timeline-pick"/g) ?? []).length).toBe(2);
    expect(html).not.toMatch(/disabled=""[^>]*data-testid="tray-compare"/);
  });
});

describe("Lane B1 · comparison", () => {
  const pair = [entries.find((e) => e.id === "behaviorLogs:h1")!, entries.find((e) => e.id === "langObs:w1")!] as [TimelineEntry, TimelineEntry];

  it("a structured table of facts; before/after only when recorded, interpretation never established", () => {
    state.lang = "en";
    const html = renderToStaticMarkup(<RecordsCompare domain="talking" state={q("rec=compare&ta=all&pick=behaviorLogs:h1,langObs:w1")} nav={nav} entries={entries} name="Sam" />);
    const row = (key: string) => text(html.split(`data-row="${key}"`)[1].split("</tr>")[0]);
    expect(row("type")).toContain("Hard moment");
    expect(row("type")).toContain("Word");
    expect(row("area")).toContain("Feelings");
    expect(row("area")).toContain("area-level");
    expect(row("words")).toContain("“moon”");
    expect(row("known")).toContain("Not an assessment.");
    // the hard moment's own "what happened first" is recorded; the word has none
    expect(row("before")).toContain("leaving the park");
    expect(row("before")).toContain("not a cause");
    expect(row("before")).toContain("Not recorded");
    expect((row("after").match(/Not recorded/g) ?? []).length).toBe(2);
    expect((row("interpretation").match(/Not established/g) ?? []).length).toBe(2);
    expect(text(html)).toContain("2 days apart");
    expect(text(html)).toContain("Compares only records you confirmed");
    expect(html).toContain('data-testid="compare-open-1"');
    expect(html).toContain('data-testid="compare-open-2"');
    expect(verdictTextTokens([text(html)])).toBe(0);
  });

  it("a plan in the table is typed a plan and never given an outcome", () => {
    const rows = compareRows([entries.find((e) => e.id === "step:plan1")!, pair[1]], [
      { what: PLAN.recommendation, words: null, how: "From Now", known: RECORDS_COPY.en.known.plan, before: null, after: null, answer: null, from: "Now" },
      { what: "moon", words: "moon", how: "A word you noted", known: RECORDS_COPY.en.known.word, before: null, after: null, answer: null, from: null },
    ], { rc: RECORDS_COPY.en, lang: "en", areaName: (d) => d, subName: (s) => s });
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by.type.cells[0]).toBe("Plan");
    expect(by.known.cells[0]).toMatch(/not an observation/);
    expect(by.area.cells[0]).toBe("No area recorded");
    expect(by.words.cells[0]).toBe(`The step: ${PLAN.recommendation}`);
    expect(by.after.cells[0]).toBe("Not recorded");
    expect(by.after.unknown).toEqual([true, true]);
    expect(rows.map((r) => r.key)).not.toContain("score");
  });

  it("fewer than two records: asks for two, no table", () => {
    const html = renderToStaticMarkup(<RecordsCompare domain="talking" state={q("rec=compare&pick=langObs:w1")} nav={nav} entries={entries} name="Sam" />);
    expect(html).toContain('data-testid="compare-need-two"');
    expect(html).not.toContain("compare-table");
  });

  it("Hebrew: the same unknowns in Hebrew", () => {
    state.lang = "he";
    const html = renderToStaticMarkup(<RecordsCompare domain="talking" state={q("rec=compare&ta=all&pick=behaviorLogs:h1,langObs:w1")} nav={nav} entries={entries} name="Sam" />);
    expect(text(html)).toContain("לא תועד");
    expect(text(html)).toContain("לא בוסס");
    expect(text(html)).toContain("השוואה בין שתי רשומות");
    state.lang = "en";
  });
});

describe("Lane B1 · browse is read-only", () => {
  it("rendering every object writes nothing and navigates nowhere", () => {
    writes.calls = 0;
    nav.mockClear();
    renderToStaticMarkup(<AreaLandscape domain="talking" leaves={leaves.talking} sub="expressive" onSelect={() => undefined} onShowRecords={() => undefined} areaName="Talking" lang="en" />);
    renderToStaticMarkup(<RecordsTimeline domain="talking" state={q("rec=timeline&ta=all")} nav={nav} entries={entries} areaName="Talking" />);
    renderToStaticMarkup(<RecordsCompare domain="talking" state={q("rec=compare&ta=all&pick=behaviorLogs:h1,langObs:w1")} nav={nav} entries={entries} name="Sam" />);
    expect(writes.calls).toBe(0);
    expect(nav).not.toHaveBeenCalled();
  });
});
