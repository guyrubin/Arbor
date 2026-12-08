import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* V15 lane B3 — the program JOURNEY. Stage states come from the enrolment
   alone (past · current · paused · ahead · preview), each stage's record
   is the program's own counts for THAT week's seven days, a week not reached
   carries no record at all, and a program not started is a preview whose
   stages are content only. No "done", "complete", %, bar or svg; one primary
   move per state; the selected stage is deep-linkable (`week`). */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));

vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return {
    useLanguage: () => ({
      t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v),
      uiLang: state.lang,
    }),
  };
});

import { ProgramPageView } from "./ProgramPage";
import { journeyCopy, journeyFrom, journeyReturnHash } from "./journeyCopy";
import { journeyReads } from "./ProgramJourney";
import { journeyStageState, nothingRecorded, programJourney, selectedStageN } from "../../lib/programs/journey";
import { programPacketLine, programPageModel, startablePrograms } from "../../lib/programPage";
import { pauseEnrolment, type ProgramEnrolment } from "../../lib/programs/enrolment";
import { programById } from "../../content/programs";
import { translate } from "../../lib/i18n";
import { loopFirewallHits } from "../../lib/loop/firewall";
import type { ActionLoopEntry } from "../../actionLoop/model";

const NOW = new Date(2026, 9, 10, 12, 0, 0); // 10 Oct 2026 → week 5 of a 9 Sep start
const ENROLMENT: ProgramEnrolment = {
  id: "talk-together.2026-09-09",
  programId: "talk-together",
  startedAt: "2026-09-09",
  enrolledAt: "2026-09-09T08:00:00.000Z",
  currentWeek: 5,
  status: "active",
  baseline: { childProxy: null, capturedAt: null },
  updatedAt: "2026-10-07T08:00:00.000Z",
};
const dose = (day: string, selfCount: number): ActionLoopEntry => ({
  id: `practice.child-1.${day}`, recommendation: "practice", source: "practice", capacity: "low", status: "completed",
  acceptedAt: `${day}T09:00:00.000Z`, outcome: "helped", selfCount, shelf: "words",
} as unknown as ActionLoopEntry);
// week 1: 2 days · weeks 2–3: nothing · week 4: 3 days · week 5: 2 days
const LOOPS = [dose("2026-09-09", 1), dose("2026-09-12", 1), dose("2026-09-30", 2), dose("2026-10-02", 2), dose("2026-10-04", 2), dose("2026-10-08", 3), dose("2026-10-09", 2)];
const word = (day: string) => ({ at: new Date(`${day}T12:00:00`).toISOString(), shelf: "words", value: { type: "word", language: "en", phrase: "ball" } });
const INPUTS = { childId: "child-1", actionLoops: LOOPS, observations: [word("2026-09-10"), word("2026-10-09")] as never, sleepLogs: [] };
const TT = programById("talk-together")!;

const decode = (html: string) => html.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const noop = () => undefined;

function view(lang: "en" | "he", props: Partial<React.ComponentProps<typeof ProgramPageView>> = {}, enrolment: ProgramEnrolment | null = ENROLMENT) {
  state.lang = lang;
  const t = (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
  const model = enrolment ? programPageModel([enrolment], INPUTS, NOW, lang, "boy") : null;
  return renderToStaticMarkup(
    <ProgramPageView childName="Dylan" model={model} startable={startablePrograms(28, lang, NOW)} packetLine={model ? programPacketLine(model, t) : ""}
      onBack={noop} onDoToday={noop} onResume={noop} onPause={noop} onFinish={noop} onEnrol={noop} now={NOW} inputs={INPUTS} {...props} />,
  );
}
const tiles = (html: string) => [...html.matchAll(/data-testid="program-week-row" data-week="(\d+)" data-state="([a-z]+)"/g)].map((m) => [Number(m[1]), m[2]]);

describe("stage state from the enrolment alone", () => {
  it("past before the enrolment's week, current on it, ahead after; paused freezes the week; no enrolment or done → preview", () => {
    expect(journeyStageState(2, { status: "active" }, 5)).toBe("past");
    expect(journeyStageState(5, { status: "active" }, 5)).toBe("current");
    expect(journeyStageState(6, { status: "active" }, 5)).toBe("ahead");
    expect(journeyStageState(5, { status: "paused" }, 5)).toBe("paused");
    expect(journeyStageState(1, null, null)).toBe("preview");
    expect(journeyStageState(1, { status: "done" }, 8)).toBe("preview");
  });

  it("week 5 of 8: four past, one current, three ahead — from the calendar, never from a count", () => {
    const j = programJourney(TT, ENROLMENT, INPUTS, NOW, "en");
    expect(j.mode).toBe("enrolled");
    expect(j.week).toBe(5);
    expect(j.stages.map((s) => s.state)).toEqual(["past", "past", "past", "past", "current", "ahead", "ahead", "ahead"]);
    // a past week with nothing recorded is still "past" (not failed, not skipped)
    expect(j.stages[1].state).toBe("past");
    expect(nothingRecorded(j.stages[1])).toBe(true);
  });

  it("each stage's record is that week's own counts; weeks not reached carry none; ahead weeks keep their calendar", () => {
    const j = programJourney(TT, ENROLMENT, INPUTS, NOW, "en");
    const days = (n: number) => j.stages[n - 1].recorded?.find((c) => c.id === "dose")?.value;
    expect(days(1)).toBe(2);
    expect(days(2)).toBe(0);
    expect(days(4)).toBe(3);
    expect(days(5)).toBe(2);
    expect(j.stages[0].recorded?.find((c) => c.id === "child")?.value).toBe(1);
    for (const n of [6, 7, 8]) {
      expect(j.stages[n - 1].recorded).toBeNull();
      expect(j.stages[n - 1].range).not.toBeNull();
    }
    expect(j.stages[5].range?.from).toBe("2026-10-14");
  });

  it("paused: the week freezes, later weeks have no dates (resume moves them) and no record", () => {
    const paused = pauseEnrolment(ENROLMENT, new Date(2026, 8, 20, 9)); // paused in week 2
    const j = programJourney(TT, paused, INPUTS, NOW, "en");
    expect(j.status).toBe("paused");
    expect(j.stages.map((s) => s.state)).toEqual(["past", "paused", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead"]);
    expect(j.stages[2].range).toBeNull();
    expect(j.stages[2].recorded).toBeNull();
  });

  it("not enrolled (or another program's enrolment): a preview with content only", () => {
    for (const e of [null, { ...ENROLMENT, programId: "steady-nights" }, { ...ENROLMENT, status: "done" as const }]) {
      const j = programJourney(TT, e, INPUTS, NOW, "en");
      expect(j.mode).toBe("preview");
      expect(j.status).toBe("not-started");
      expect(j.stages.every((s) => s.state === "preview" && s.recorded === null && s.range === null)).toBe(true);
      expect(j.stages.every((s) => s.skill.length > 0)).toBe(true);
    }
  });

  it("an unloaded source is unknown, never zero", () => {
    const j = programJourney(TT, ENROLMENT, { childId: "child-1" }, NOW, "en");
    expect(j.stages[0].recorded?.every((c) => c.value === null)).toBe(true);
    expect(nothingRecorded(j.stages[0])).toBe(false);
  });

  it("the selected stage: a whole week inside the program, else the enrolment's week, else week 1", () => {
    const j = { week: 5, weeks: 8 };
    expect(selectedStageN("3", j)).toBe(3);
    expect(selectedStageN("9", j)).toBe(5);
    expect(selectedStageN("0", j)).toBe(5);
    expect(selectedStageN("2.5", j)).toBe(5);
    expect(selectedStageN(null, j)).toBe(5);
    expect(selectedStageN("x", { week: null, weeks: 6 })).toBe(1);
  });
});

describe("the journey on the program page", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: eight stage tiles with their states, this week selected, one primary move, no svg, %, bar or verdict`, () => {
      const html = view(lang);
      expect(tiles(html)).toEqual([[1, "past"], [2, "past"], [3, "past"], [4, "past"], [5, "current"], [6, "ahead"], [7, "ahead"], [8, "ahead"]]);
      expect(html).toMatch(/data-testid="program-week-row" data-week="5" data-state="current" aria-pressed="true"/);
      expect(html).toMatch(/data-testid="program-week-band" data-week="5"/);
      expect((html.match(/data-primary-move=/g) || []).length).toBe(1);
      expect(html).toContain('data-testid="program-do-today"');
      expect(html).not.toMatch(/<svg|role="progressbar"|<progress/);
      expect(text(html)).not.toMatch(/%/);
      expect(loopFirewallHits(text(html))).toEqual([]);
      expect((html.match(/data-module="/g) || []).length).toBe(3);
      if (lang === "he") expect(text(html)).not.toMatch(/[֐-׿]\/[֐-׿]/);
    });

    it(`${lang}: a deep-linked past week shows its own record and returns to this week; nothing-recorded is said`, () => {
      const c = journeyCopy(lang);
      const wk2 = view(lang, { initialWeek: "2" });
      expect(wk2).toMatch(/data-testid="program-week-band" data-week="2" data-state="past"/);
      expect(text(wk2)).toContain(c.nothingRecorded);
      expect(wk2).toContain('data-testid="journey-to-current"');
      expect(wk2).not.toContain('data-primary-move=');
      const wk4 = view(lang, { initialWeek: "4" });
      expect(wk4).toContain('data-testid="journey-record-counts"');
      expect(wk4).toMatch(/data-count="dose"[\s\S]*?class="pj-num">3</);
    });

    it(`${lang}: this week's counts appear once, in the inspector, each beside the first week; the lower module keeps the professional's line`, () => {
      const html = view(lang);
      expect((html.match(/data-testid="program-counts"/g) || []).length).toBe(1);
      expect((html.match(/data-testid="program-count"/g) || []).length).toBe(3);
      const band = html.slice(html.indexOf('data-testid="program-week-band"'), html.indexOf('data-module="program-counts"'));
      expect(band).toContain('data-testid="program-counts"');
      expect(band).toContain('data-testid="program-count-baseline"');
      expect(band).not.toContain('data-testid="journey-record-counts"');
      const lower = html.slice(html.indexOf('data-module="program-counts"'));
      expect(lower).toContain('data-testid="program-packet-line"');
      expect(lower).not.toContain('data-testid="program-count"');
    });

    it(`${lang}: a past week's record carries the family's own first week beside it (week 1 carries none)`, () => {
      const wk4 = view(lang, { initialWeek: "4" });
      expect(text(wk4)).toContain(journeyCopy(lang).firstWeek(2));
      const wk1 = view(lang, { initialWeek: "1" });
      expect(wk1).not.toContain('data-testid="journey-record-first"');
    });

    it(`${lang}: an ahead week has no record and says so; it never claims progress`, () => {
      const c = journeyCopy(lang);
      const html = view(lang, { initialWeek: "7" });
      expect(html).toContain('data-testid="journey-record-ahead"');
      expect(text(html)).toContain(c.notReached);
      expect(html).not.toContain('data-testid="journey-record-counts"');
    });

    it(`${lang}: a program not started is a preview — stages from content, "not started", the existing Start only`, () => {
      const preview = startablePrograms(28, lang, NOW).find((p) => p.id === "steady-nights")!;
      const html = view(lang, { preview }, null);
      expect(html).toContain('data-state="preview"');
      expect(tiles(html).every(([, s]) => s === "preview")).toBe(true);
      expect(tiles(html)).toHaveLength(6);
      expect(html).toContain('data-testid="journey-record-preview"');
      expect(html).toContain('data-testid="program-start"');
      expect((html.match(/data-primary-move=/g) || []).length).toBe(1);
      expect(html).not.toContain('data-testid="journey-record-counts"');
    });

    it(`${lang}: one program at a time — a preview or a paused program while another runs offers that program, never a refused write`, () => {
      const preview = startablePrograms(28, lang, NOW).find((p) => p.id === "steady-nights")!;
      const blocked = view(lang, { preview, blockedBy: { id: "talk-together", name: "Talk Together" }, onOpenProgram: noop }, null);
      expect(blocked).not.toContain('data-testid="program-start"');
      expect(blocked).toContain('data-testid="journey-open-other"');
      const paused = pauseEnrolment(ENROLMENT, new Date(2026, 9, 9, 9));
      const html = view(lang, { blockedBy: { id: "steady-nights", name: "Steady Nights" }, onOpenProgram: noop }, paused);
      expect(html).not.toContain('data-testid="program-resume"');
      expect(html).toContain('data-testid="journey-blocked"');
      expect((html.match(/data-primary-move=/g) || []).length).toBe(1);
      // without another active program, the paused page still resumes through the existing write
      expect(view(lang, {}, paused)).toContain('data-testid="program-resume"');
    });
  }

  it("connected knowledge: only eligible Learn reads, the selected week's first, labelled editorial", () => {
    const j = programJourney(TT, ENROLMENT, INPUTS, NOW, "en");
    const reads = journeyReads(j, 3, NOW);
    expect(reads[0].n).toBe(3);
    expect(new Set(reads.map((r) => r.card.id)).size).toBe(reads.length);
    const html = view("en");
    expect(text(html)).toContain(journeyCopy("en").knowledgeNote);
    expect(html).toContain('data-testid="journey-ask"');
  });
});

describe("copy and return", () => {
  it("EN and HE have the same shape; no completion, grade or percent word", () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map((x) => `${k}.${x}`) : [k])).sort();
    expect(keys(journeyCopy("he"))).toEqual(keys(journeyCopy("en")));
    const en = JSON.stringify(Object.values(journeyCopy("en")).filter((v) => typeof v === "string")) + Object.values(journeyCopy("en").state).join(" ");
    expect(en).not.toMatch(/\b(done|complete|completed|passed|failed|progress|score|behind schedule)\b|%/i);
  });

  it("from and the exact return hash are allow-listed", () => {
    expect(journeyFrom("care")).toBe("care");
    expect(journeyFrom("evil")).toBeNull();
    expect(journeyReturnHash("/consult?view=practice&who=slp")).toBe("#/consult?view=practice&who=slp");
    expect(journeyReturnHash("#/programs")).toBe("#/programs");
    expect(journeyReturnHash("https://example.com")).toBeNull();
    expect(journeyReturnHash("/development?view=program&program=x")).toBeNull();
    expect(journeyReturnHash("/x?a=<script>")).toBeNull();
  });
});
