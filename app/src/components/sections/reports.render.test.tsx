/**
 * W2-CAREPRO r2 — rendered "Your full record" (EN + HE).
 *
 * P1s: no "Exportable reports" card header (the H1 frames the list); every row
 * title in one family (body face, t-sm bold — HE titles were h3 in the display
 * face and read smaller than their own descriptions); a ~720 px measure; a door
 * to the one complete-record export (Settings > Your data). New items: the lead
 * record opens on a counts-only line from the record (B-CAREPRO-NEW-2e) and a
 * quoted "kept this week" well from the parent's own words (B-CAREPRO-NEW-2f).
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";
import { fmtDayV10 } from "../../lib/formatDate";
import { careCopy } from "../care/v10/careV10Copy";
import { buildMomentLog } from "../../content/behaviorTaxonomy";

const DAY = 86_400_000;
const harness = vi.hoisted(() => ({
  locale: "en" as "en" | "he",
  logs: [] as { id: string; timestamp: string; behaviorType: string; notes?: string; trigger?: string }[],
  openSettings: vi.fn(),
  short: false,
  composition: "phone" as "phone" | "desk",
}));
vi.mock("../care/useShortCareViewport", () => ({ useShortCareViewport: () => harness.short }));
vi.mock("../../design/useComposition", async (orig) => ({
  ...(await orig<typeof import("../../design/useComposition")>()),
  useComposition: () => harness.composition,
}));

vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({
    childProfile: { id: "c1", name: "Dylan Cohen", age: 5 },
    setActiveTab: vi.fn(),
    requestConsultPrefill: vi.fn(),
    behaviorLogs: harness.logs,
    milestones: [
      { id: "m1", checked: true, observationUpdatedAt: new Date(Date.now() - 2 * DAY).toISOString() },
      { id: "m2", checked: true, observationUpdatedAt: new Date(Date.now() - 40 * DAY).toISOString() },
      { id: "m3", checked: false, observationUpdatedAt: new Date(Date.now() - DAY).toISOString() },
    ],
    actionPlans: [],
    checkedMilestones: 2,
    totalMilestones: 3,
  }),
}));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({
    uiLang: harness.locale,
    t: (key: string, vars?: Record<string, string | number>) => translate(harness.locale, key, vars),
  }),
}));
vi.mock("../ui/HeroAvatar", () => ({ useHeroAvatar: () => ({ url: null, isGenerated: false }) }));
vi.mock("../../hooks/useChildCollection", () => ({
  useChildCollection: () => ({ items: [], loaded: true, upsert: vi.fn(), remove: vi.fn() }),
}));
vi.mock("../layout/settingsBus", () => ({ requestOpenSettings: harness.openSettings }));

import Reports, { reportsLeadCounts, keptThisWeek } from "./Reports";

beforeEach(() => {
  harness.short = false;
  harness.locale = "en";
  harness.composition = "phone";
  harness.logs = [
    { id: "l1", timestamp: new Date(Date.now() - DAY).toISOString(), behaviorType: "Moment", notes: "I did the gate by myself." },
    { id: "l2", timestamp: new Date(Date.now() - 3 * DAY).toISOString(), behaviorType: "Moment" },
    { id: "l3", timestamp: new Date(Date.now() - 20 * DAY).toISOString(), behaviorType: "Moment", notes: "old" },
  ];
});

describe("W2-CAREPRO r2 · one layer of chrome, one row family, a measure", () => {
  for (const locale of ["en", "he"] as const) {
    it(`${locale}: no 'Exportable reports' header; row titles are body-face p (no h3); a 720 px measure`, () => {
      harness.locale = locale;
      const html = renderToStaticMarkup(<Reports />);
      expect(html).not.toContain(translate(locale, "elev.reports.section"));
      const catalogue = html.slice(html.indexOf('data-module="reports-catalogue"'));
      expect(catalogue).not.toMatch(/<h3/);
      const titles = catalogue.match(/<p data-testid="reports-row-title" class="([^"]*)" style="([^"]*)"/g) ?? [];
      // W2-CAREPRO c2 r1: the lead is the combined record; all five documents are quiet rows.
      expect(titles.length).toBe(5);
      for (const tag of titles) {
        expect(tag).toContain("t-sm font-bold");
        expect(tag).toContain("var(--font-sans)");
      }
      // design v10.1: the record's scene beside the documents rail (no stretched column)
      expect(html).toContain("care-records-row");
      expect(html).toContain('id="records-docs"');
      expect(html).not.toContain("max-w-[1180px]");
    });

    it(`${locale}: the last row is the one door to Your data, named for the child`, () => {
      harness.locale = locale;
      const html = renderToStaticMarkup(<Reports />);
      const door = html.slice(html.indexOf('data-testid="reports-your-data"'));
      expect(door).toContain(translate(locale, "elev.reports.yourData", { name: "Dylan" }).replace(/'/g, "&#x27;"));
      expect(door).toContain("min-h-11");
      expect(html.lastIndexOf("<li")).toBeLessThan(html.indexOf('data-testid="reports-your-data"'));
    });
  }

  it("source: the door opens Settings on the data row", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./Reports.tsx", import.meta.url), "utf8");
    expect(src).toContain('onClick={() => requestOpenSettings({ focus: "data" })}');
    expect(src).not.toContain("<SectionCard");
  });
});

describe("B-CAREPRO-NEW-2e · the lead line counts what the parent logged (numerators only)", () => {
  it("unit: this week on a first visit; since the last save after one", () => {
    const now = Date.now();
    const logs = [{ timestamp: new Date(now - DAY).toISOString() }, { timestamp: new Date(now - 3 * DAY).toISOString() }, { timestamp: new Date(now - 20 * DAY).toISOString() }];
    const ms = [{ checked: true, observationUpdatedAt: new Date(now - 2 * DAY).toISOString() }, { checked: false, observationUpdatedAt: new Date(now - DAY).toISOString() }];
    expect(reportsLeadCounts({ logs, milestones: ms, sinceIso: null, nowMs: now })).toMatchObject({ moments: 2, milestones: 1 });
    expect(reportsLeadCounts({ logs, milestones: ms, sinceIso: new Date(now - 2 * DAY).toISOString(), nowMs: now })).toMatchObject({ moments: 1, milestones: 0 });
  });

  for (const locale of ["en", "he"] as const) {
    it(`${locale}: design V77 — the record since it began, by kind: whole-record counts, each kind's latest date; no %, no denominator, no zero`, () => {
      harness.locale = locale;
      const html = renderToStaticMarkup(<Reports />);
      const c = careCopy(locale).records;
      const start = new Date(Date.now() - 40 * DAY).toISOString();
      // V77 audit: the heading is the record itself; on a phone (this harness) the date the record began sits under it
      // ("Since …"), on a desktop in the kicker ("Your full record · since …").
      expect(/<p data-testid="reports-lead-since"[^>]*>([^<]*)<\/p>/.exec(html)![1]).toBe(c.ledgerSince(fmtDayV10(start, locale)));
      expect(html).toContain(`<span class="kicker">${translate(locale, "sec.reports.title")}</span>`);
      expect(/<h1[^>]*data-testid="reports-lead-title"[^>]*>([^<]*)<\/h1>/.exec(html)![1].replace(/&#x27;/g, "'")).toBe(translate(locale, "elev.reports.record.title", { name: "Dylan" }));
      // the counts sentence gave way to the ledger (one row per kind that has records)
      expect(html).not.toContain('data-testid="reports-lead-counts"');
      const rows = [...html.matchAll(/data-testid="records-ledger-row" data-kind="([^"]+)" data-count="(\d+)"/g)].map((m) => [m[1], Number(m[2])]);
      expect(rows).toEqual([["moments", 3], ["milestones", 2]]);
      // the ledger runs to its marks note (on a phone Save leads it; see "where Save sits")
      const ledger = html.slice(html.indexOf('data-testid="records-ledger"'), html.indexOf("care-ledger-note"));
      expect(ledger).toContain(c.ledgerLatest(fmtDayV10(new Date(Date.now() - DAY).toISOString(), locale)));
      expect(ledger).not.toMatch(/%|\/\s*\d|\bof\b|מתוך/);
      expect(ledger).not.toMatch(/>0</);
      expect(html.indexOf('data-testid="records-ledger"')).toBeLessThan(html.indexOf("care-ledger-note"));
      expect(html).toContain(c.ledgerMarksNote);
    });
  }
});

describe("B-CAREPRO-NEW-2f · kept this week, in the parent's words", () => {
  it("unit: the newest note inside 7 days, else null", () => {
    const now = Date.now();
    expect(keptThisWeek(harness.logs, now)?.quote).toBe("I did the gate by myself.");
    // W2-CAREPRO c2 r1: nothing this week → the newest kept words in the record, dated.
    expect(keptThisWeek([{ timestamp: new Date(now - 20 * DAY).toISOString(), notes: "old" }], now)).toMatchObject({ quote: "old", thisWeek: false });
    expect(keptThisWeek([], now)).toBeNull();
  });

  it("unit: a moment built by the capture sheet (words in trigger, no notes) is the parent's words; an incident trigger is not", () => {
    const now = Date.now();
    const m = buildMomentLog("Sang the whole bath song on his own", "Home", {}, new Date(now - DAY))!;
    expect("notes" in m).toBe(false);
    expect(keptThisWeek([m], now)?.quote).toBe("Sang the whole bath song on his own");
    expect(keptThisWeek([{ timestamp: m.timestamp, behaviorType: "Transition Refusal", trigger: "Leaving the house" }], now)).toBeNull();
  });

  for (const locale of ["en", "he"] as const) {
    it(`${locale}: design V77 — the parent's words are not repeated here (offered once, in Visits); the moment is counted in the ledger`, () => {
      harness.locale = locale;
      const m = buildMomentLog(locale === "he" ? "שר לבד את כל שיר האמבטיה" : "Sang the whole bath song on his own", "Home", {}, new Date(Date.now() - DAY))!;
      harness.logs = [{ ...m, behaviorType: m.behaviorType as string }];
      const html = renderToStaticMarkup(<Reports />);
      expect(html).not.toContain('data-testid="reports-kept"');
      expect(html).not.toContain(m.trigger);
      expect(html).toMatch(/data-kind="moments" data-count="1"/);
    });

    it(`${locale}: the stamped lead saves "{name}'s record" — the full record the H1 promises`, () => {
      harness.locale = locale;
      const html = renderToStaticMarkup(<Reports />).replace(/&#x27;/g, "'");
      const lead = html.slice(html.indexOf('data-primary-move="export-report"'));
      expect(lead.slice(0, 900)).toContain(translate(locale, "elev.reports.lead.cta", { name: "Dylan" }));
      expect(html).toContain(translate(locale, "elev.reports.record.title", { name: "Dylan" }));
      expect(translate(locale, "elev.reports.lead.cta", { name: "x" })).not.toMatch(/week|השבוע/i);
    });
  }

  for (const locale of ["en", "he"] as const) {
    it(`${locale}: one gradient (the stamped CTA), a neutral Consult door; an empty record shows no ledger and no CTA of its own`, () => {
      harness.locale = locale;
      const html = renderToStaticMarkup(<Reports />);
      expect(html).not.toContain("var(--arbor-peach-wash)");
      expect(html).not.toContain("--arbor-peach-soft");
      // One gradient on the page: the stamped CTA. The Consult door chip is neutral.
      expect((html.match(/gradient/g) ?? []).length).toBe(1);
      const door = html.slice(html.indexOf('data-testid="reports-consult-door"'), html.indexOf("</button>", html.indexOf('data-testid="reports-consult-door"')));
      expect(door).toContain("background:var(--arbor-paper-deep);color:var(--arbor-muted)");
      harness.logs = [];
      const empty = renderToStaticMarkup(<Reports />);
      expect(empty).not.toMatch(/data-kind="moments"/);
      expect((empty.match(/data-primary-move="/g) ?? []).length).toBe(1);
    });
  }
});

/* W2-CAREPRO c2 r2 (reports · product P1 G1): after the parent saves, the lead
 * still names the whole record since it began — never "Since you last saved
 * …: 0 moments" — and the second line appears only for n > 0 new moments. */
describe("W2-CAREPRO c2 r2 · the lead is permanent after a save", () => {
  function installLocalStorage() {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    } as Storage;
  }
  for (const locale of ["en", "he"] as const) {
    it(`${locale}: saved just now → the whole-record line stays; no zero clause; the kept moment reads 'Saved with …'`, async () => {
      harness.locale = locale;
      installLocalStorage();
      const { recordExport } = await import("../../consult/exportHistory");
      const { REPORTS_WEEKLY_EXPORT_KEY } = await import("./Reports");
      recordExport("c1", REPORTS_WEEKLY_EXPORT_KEY, new Date().toISOString());
      const html = renderToStaticMarkup(<Reports />).replace(/&#x27;/g, "'");
      const start = new Date(Date.now() - 40 * DAY).toISOString();
      expect(/<p data-testid="reports-lead-since"[^>]*>([^<]*)<\/p>/.exec(html)![1]).toBe(careCopy(locale).records.ledgerSince(fmtDayV10(start, locale)));
      expect(html).toMatch(/data-kind="moments" data-count="3"/);
      expect(html).not.toMatch(/(?:^|[^\d])0 (?:moments|רגעים|milestones|אבני דרך)/);
      expect(html).not.toContain('data-testid="reports-lead-new"');
    });

    it(`${locale}: saved 2 days ago → '1 new moment since you last opened it on …' (n > 0 only)`, async () => {
      harness.locale = locale;
      installLocalStorage();
      const { recordExport } = await import("../../consult/exportHistory");
      const { REPORTS_WEEKLY_EXPORT_KEY } = await import("./Reports");
      const savedAt = new Date(Date.now() - 2 * DAY).toISOString();
      recordExport("c1", REPORTS_WEEKLY_EXPORT_KEY, savedAt);
      const html = renderToStaticMarkup(<Reports />).replace(/&#x27;/g, "'");
      const extra = /<p data-testid="reports-lead-new"[^>]*>([^<]*)<\/p>/.exec(html)![1];
      expect(extra).toBe(translate(locale, "elev.reports.lead.new.one", { n: 1, date: fmtDayV10(savedAt, locale) }));
      expect(html.indexOf('data-testid="records-ledger"')).toBeLessThan(html.indexOf('data-testid="reports-lead-new"'));
    });
  }
});

/* V77 phone composition (integration decision, 17 Nov): the page's one action,
 * "Save {name}'s record", leads the ledger on a phone (thumb order, under the
 * header band); desktop keeps N-Records-D's order (ledger, then Save). */
describe("V77 · where Save sits", () => {
  const order = (html: string) => ({
    save: html.indexOf('data-primary-move="export-report"'),
    ledger: html.indexOf('data-testid="records-ledger"'),
    note: html.indexOf("care-ledger-note"),
    stamps: (html.match(/data-primary-move="/g) ?? []).length,
  });
  for (const locale of ["en", "he"] as const) {
    it(`${locale}: phone — Save comes before the ledger, once; the marks note stays after the ledger`, () => {
      harness.locale = locale;
      harness.composition = "phone";
      const o = order(renderToStaticMarkup(<Reports />));
      expect(o.save).toBeGreaterThan(0);
      expect(o.save).toBeLessThan(o.ledger);
      expect(o.note).toBeGreaterThan(o.ledger);
      expect(o.stamps).toBe(1);
    });
    it(`${locale}: short desktop keeps a single Save above the ledger and the note below it`, () => {
      harness.locale = locale;
      harness.composition = "desk";
      harness.short = true;
      const o = order(renderToStaticMarkup(<Reports />));
      expect(o.save).toBeGreaterThan(0);
      expect(o.save).toBeLessThan(o.ledger);
      expect(o.note).toBeGreaterThan(o.ledger);
      expect(o.stamps).toBe(1);
    });
    it(`${locale}: NEGATIVE CONTROL — desktop keeps the board's order: the ledger, then Save, once`, () => {
      harness.locale = locale;
      harness.composition = "desk";
      const o = order(renderToStaticMarkup(<Reports />));
      expect(o.ledger).toBeGreaterThan(0);
      expect(o.save).toBeGreaterThan(o.ledger);
      expect(o.stamps).toBe(1);
    });
  }
});
