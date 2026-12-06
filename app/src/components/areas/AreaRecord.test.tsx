import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* Arbor 3.0 V15 · slice A — My child › Talking: the child's own dated record
   first, read-only. Synthetic children and records only. */

const writes = vi.hoisted(() => ({ calls: 0 }));
const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", child: "child-a" }));

vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v), uiLang: state.lang }) };
});
vi.mock("../../context/ArborContext", () => {
  const write = () => { writes.calls += 1; return Promise.resolve(); };
  return {
    useArbor: () => ({
      childProfile: { id: state.child, name: "Sam Example", gender: null, birthDate: "2023-08-01" },
      milestones: [], behaviorLogs: [],
      fileMomentOnShelf: write, restoreLog: write, recordPracticeDose: write, removeTodayAction: write, updateBehaviorLog: write,
    }),
  };
});

import AreaRecord, { RECORD_PREVIEW, recordHref, recordsFor } from "./AreaRecord";
import { AREA_COPY } from "./areaCopy";
import type { PortraitLeaf } from "../companion/portrait/portraitRings";
import type { Observation } from "../../lib/observations";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

function word(id: string, childId: string, at: string, phrase: string, subArea?: string): PortraitLeaf {
  const observation = {
    id: `words:${id}`, childId, at, domains: ["talking"], subArea, kind: "parent_reflection",
    value: { type: "word", phrase }, source: "parent_typed", origin: "words",
    ageAtObservationMonths: 30, pretermCorrected: false,
  } as unknown as Observation;
  return { id: observation.id, domain: "talking", at, kind: "word", observation };
}

const A = [
  word("a1", "child-a", "2026-11-02T09:00:00.000Z", "said ball at the park", "expressive"),
  word("a2", "child-a", "2026-11-20T09:00:00.000Z", "pointed and said more"),
  word("a3", "child-a", "2026-10-11T09:00:00.000Z", "followed two steps", "receptive"),
  word("a4", "child-a", "2026-12-01T09:00:00.000Z", "named the dog", "expressive"),
  word("a5", "child-a", "2026-09-30T09:00:00.000Z", "waved bye"),
];
const B = [word("b1", "child-b", "2026-11-28T09:00:00.000Z", "sang a song")];

const render = (leaves: readonly PortraitLeaf[]) =>
  renderToStaticMarkup(<AreaRecord domain="talking" leaves={leaves} copy={AREA_COPY[state.lang]} name="Sam" />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");

describe("V15 slice A · the area's own record", () => {
  it("lists the whole area newest first; a sub-area shows only records filed to it directly", () => {
    expect(recordsFor(A, null).map((l) => l.id)).toEqual(["words:a4", "words:a2", "words:a1", "words:a3", "words:a5"]);
    expect(recordsFor(A, "expressive").map((l) => l.id)).toEqual(["words:a4", "words:a1"]);
    expect(recordsFor(A, "receptive").map((l) => l.id)).toEqual(["words:a3"]);
    // An area-level record is never re-filed under a sub-area.
    expect(recordsFor(A, "speech_sounds")).toEqual([]);
    // The caller's list is not reordered in place.
    expect(A[0].id).toBe("words:a1");
  });

  it("renders dated records before anything else, capped, each opening its existing source view", () => {
    state.lang = "en"; state.child = "child-a";
    const html = render(A);
    const items = [...html.matchAll(/data-leaf="([^"]+)"/g)].map((m) => m[1]);
    expect(items).toEqual(["words:a4", "words:a2", "words:a1", "words:a3"].slice(0, RECORD_PREVIEW));
    expect(html).toContain('dateTime="2026-12-01T09:00:00.000Z"');
    expect(html).toContain("named the dog");
    expect(html).toContain("Show all 5");
    expect(html).toContain(`href="${recordHref(A[3]).replace(/&/g, "&amp;")}"`);
    expect(recordHref(A[3])).toBe("#/development?area=talking&leaf=words%3Aa4&from=area");
    // The filter starts on All; every sub-area of Talking is offered.
    expect(html).toMatch(/aria-pressed="true"[^>]*>All</);
    expect((html.match(/data-sub="/g) ?? []).length).toBe(7);
    expect(verdictTextTokens([text(html)])).toBe(0);
  });

  it("empty: says nothing was recorded, never that a skill is missing", () => {
    state.lang = "en";
    const html = render([]);
    expect(html).toContain('data-testid="area-record-empty"');
    expect(text(html)).toContain("No observations recorded for this area yet.");
    expect(text(html)).toContain("not a measure of Sam");
    expect(html).not.toContain("area-record-subs");
  });

  it("a switched child shows only that child's records (no leakage)", () => {
    state.lang = "en"; state.child = "child-b";
    const html = render(B);
    expect(html).toContain("sang a song");
    for (const l of A) expect(html).not.toContain(l.id);
  });

  it("is read-only: rendering writes nothing", () => {
    writes.calls = 0;
    render(A); render([]); render(B);
    expect(writes.calls).toBe(0);
  });

  it("Hebrew: right words, no Latin copy of its own", () => {
    state.lang = "he"; state.child = "child-a";
    const html = render(A);
    expect(text(html)).toContain("רגעים שתיעדתם");
    expect(text(html)).toContain("הכול");
    const own = AREA_COPY.he.record;
    for (const s of [own.title, own.all, own.empty, own.showFewer, own.helpBelow, own.filter]) expect(s).toMatch(/[֐-׿]/);
    expect(verdictTextTokens([text(html)])).toBe(0);
    state.lang = "en";
  });
});
