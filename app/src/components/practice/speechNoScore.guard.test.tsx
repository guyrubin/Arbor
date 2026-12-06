/**
 * CARE-03 / A2-06 (Guy, 5 Dec 2026) — #/speech stays, child scoring goes.
 *
 * The speech surface used to rate the child: an auto-recogniser verdict
 * ("a match! / a close try / a different word") with "Save this score", age
 * norm chips ("Typical by 2–3"), band headings "typically by …", sound tips
 * "usually later than {name}'s age", and consent copy about "the practice
 * score". This guard renders the REAL SpeechCoachTab (parent and kid
 * registers, EN and HE, with legacy rated rows in the data) and scans the
 * markup and every copy key the tab can render for score, percent and
 * age-norm wording. It also pins the count-only write.
 *
 * Synthetic data only (Dylan Example). No browser, no microphone, no model.
 */
import React, { type ReactNode } from "react";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { en, he, translate, type UiLang } from "../../lib/i18n";
import { soundStats } from "../../practice/signals";
import { watchSignals } from "../../practice/watch";
import { CATEGORY_ROUNDS, EXPRESS_PROMPTS, VOCAB_SETS } from "../../practice/playContent";
import type { SpeechAttempt } from "../../types";

const harness = vi.hoisted(() => ({
  locale: "en" as UiLang,
  kid: false,
  cursor: 0,
  overrides: new Map<number, unknown>(),
  speech: [] as SpeechAttempt[],
  upsert: vi.fn(),
}));

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    // SSR has no client snapshot: Kid Mode is read from the harness.
    useSyncExternalStore: () => harness.kid,
    useState: (initial: unknown) => {
      const index = harness.cursor++;
      const value = harness.overrides.has(index) ? harness.overrides.get(index) : typeof initial === "function" ? (initial as () => unknown)() : initial;
      return [value, () => {}];
    },
  };
});
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ childProfile: { id: "synthetic-child", name: "Dylan Example", birthDate: "2022-03-01" }, setActiveTab: vi.fn(), seedCoach: vi.fn() }),
}));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({
    uiLang: harness.locale,
    aiLang: harness.locale,
    t: (key: string, vars?: Record<string, string | number>) => translate(harness.locale, key, vars),
  }),
}));
vi.mock("../../practice/usePracticeData", async () => {
  const signals = await vi.importActual<typeof import("../../practice/signals")>("../../practice/signals");
  return {
    usePracticeData: () => ({
      speech: { items: harness.speech, upsert: harness.upsert },
      events: { items: [], upsert: vi.fn() },
      stats: signals.soundStats(harness.speech),
    }),
  };
});
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: vi.fn(), step: null }) }));
vi.mock("../kidmode/game/GameShell", () => ({
  GameShell: ({ children, title, instruction }: { children: ReactNode; title: string; instruction: string }) => <main><h1>{title}</h1><p>{instruction}</p>{children}</main>,
}));
vi.mock("../../lib/analytics", () => ({ track: vi.fn() }));
vi.mock("../../lib/tts", () => ({ speak: vi.fn() }));

import SpeechCoachTab from "./SpeechCoachTab";

/* The ban. EN: score / percent / norm / verdict words; HE: the same family. */
const EN_BANNED = /\bscor(?:e|es|ed|ing)\b|percent|percentile|%|\btypical(?:ly)?\b|\bnorms?\b|\bnormal\b|accuracy|\bgrades?\b|\brat(?:ed|ing|ings)\b|on track|\bbehind\b|\bdelay|\ba match\b|close try|different word|later than|\bby \d|\bstars?\b|\bof 3\b|\bcorrect\b|\bwrong\b/i;
const HE_BANNED = /ציון|דירוג|לדרג|אחוז|%|גיל מקובל|מקובל|טיפוסי|בדרך כלל|נורמ|תקין|עיכוב|מאחור|התאמה מלאה|ניסיון קרוב|מילה אחרת|לשמור את התוצאה|כוכב|מתוך 3|תשובה נכונה|התשובה הנכונה|שגוי|טעות/;

const RATED_LEGACY: SpeechAttempt[] = Array.from({ length: 8 }, (_, i) => ({
  id: `legacy-${i}`,
  sound: "p",
  level: "word",
  target: "pig",
  result: i % 2 ? "missed" : "got",
  method: i % 3 ? "parent" : "auto",
  heard: i % 3 ? undefined : "big",
  timestamp: `2026-11-0${(i % 9) + 1}T10:00:00.000Z`,
}));

function render(lang: UiLang, kid: boolean, overrides: Record<number, unknown> = {}): string {
  harness.locale = lang;
  harness.kid = kid;
  harness.cursor = 0;
  harness.overrides = new Map(Object.entries(overrides).map(([k, v]) => [Number(k), v]));
  return renderToStaticMarkup(<SpeechCoachTab />);
}
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const attrs = (html: string) => [...html.matchAll(/\s(?:title|aria-label)="([^"]*)"/g)].map((m) => m[1]).join(" | ");

beforeEach(() => {
  harness.speech = [...RATED_LEGACY];
  harness.upsert.mockReset();
});

describe("CARE-03 · the speech surface renders no score, percent or norm wording", () => {
  // useState order in SpeechCoachTab: 9 = roundSaid, 10 = roundDone.
  const ROUND_DONE = { 9: 6, 10: true };

  for (const lang of ["en", "he"] as const) {
    const banned = lang === "en" ? EN_BANNED : HE_BANNED;
    it(`${lang}: parent register (with legacy rated rows) — markup and tooltips are clean`, () => {
      const html = render(lang, false);
      // The sound drill is English content; a Hebrew session gets the honest
      // door to Hebrew language work instead (W2-SHELLPLAY law 8).
      expect(html).toContain(lang === "en" ? 'data-testid="speech-said-together"' : 'data-testid="speech-he-door"');
      const visible = `${text(html)} | ${attrs(html)}`;
      expect(visible.match(banned), visible.match(banned)?.[0]).toBeNull();
      // Neither register mixes in: the kid Sound Lab title is absent.
      expect(html).not.toContain(translate(lang, "elev.play.soundlab.title") + "</h1>");
    });

    it(`${lang}: parent register at the end of a round — a count, kept as a moment, no verdict`, () => {
      // HE renders the Hebrew door (no English drill); its end-of-round copy is
      // covered by the copy-key scan below and checked here for presence.
      if (lang === "he") {
        for (const k of ["elev.practice.speech.roundDone", "elev.practice.speech.roundDone.kept"]) {
          expect(/[\u0590-\u05FF]/.test(translate("he", k, { n: 6, name: "Dylan" })), k).toBe(true);
        }
        return;
      }
      const html = render(lang, false, ROUND_DONE);
      expect(html).toContain('data-testid="speech-round-done"');
      expect(html).toContain('data-testid="speech-round-kept"');
      const visible = text(html);
      expect(visible).toContain(translate(lang, "elev.practice.speech.roundDone", { n: 6 }));
      expect(visible.match(banned), visible.match(banned)?.[0]).toBeNull();
    });

    it(`${lang}: kid register (Sound Lab) — clean, and no parent copy`, () => {
      const html = render(lang, true);
      const visible = `${text(html)} | ${attrs(html)}`;
      expect(visible.match(banned), visible.match(banned)?.[0]).toBeNull();
      expect(html).not.toContain('data-testid="speech-said-together"');
    });
  }

  it("EN parent shows no age chip and no 'typically by' band heading; the picker uses neutral headings", () => {
    const html = render("en", false);
    expect(html).not.toMatch(/Typical by|typically by|Early sounds ·/);
    expect(html).toContain(en["prac.speech.band.early"]);
    expect(html).not.toContain("Save this score");
    // The legacy rows' tries still count on the picker (a count, never a %).
    expect(html).toContain(translate("en", "prac.speech.sound.tipCount", { label: "P as in Pig", n: 8 }));
  });

  it("every copy key the page can render is clean in EN and HE (covers closed branches and the reading track it mounts)", () => {
    // The #/speech page is SpeechCoachTab plus EarlyReadingTrack (mounted in its "more" disclosure).
    const src = ["SpeechCoachTab.tsx", "EarlyReadingTrack.tsx"].map((f) => fs.readFileSync(path.join(__dirname, f), "utf8")).join("\n");
    const keys = new Set([...src.matchAll(/\bt\(\s*"([^"]+)"/g)].map((m) => m[1]));
    for (const m of src.matchAll(/t\(([a-zA-Z]+) \? "([^"]+)" : "([^"]+)"/g)) { keys.add(m[2]); keys.add(m[3]); }
    for (const band of ["early", "middle", "late"]) keys.add(`prac.speech.band.${band}`);
    for (const kind of ["question", "scene", "story-starter"]) keys.add(`prac.lang.express.kind.${kind}`);
    expect(keys.size).toBeGreaterThan(25);
    const bad: string[] = [];
    for (const key of keys) {
      const e = en[key] ?? translate("en", key);
      const h = he[key] ?? translate("he", key);
      if (EN_BANNED.test(e)) bad.push(`en ${key}: ${e}`);
      if (HE_BANNED.test(h)) bad.push(`he ${key}: ${h}`);
    }
    expect(bad).toEqual([]);
  });

  it("NEGATIVE CONTROL: the removed copy trips the bans", () => {
    for (const s of ["2 of 3 stars", "Warm retry: talk through why the correct one belongs.", "Save this score", "Typical by 2–3", "Early sounds · typically by 2–3", "looks like a close try", "Arbor keeps the practice score — never the recording.", "60%"]) {
      expect(EN_BANNED.test(s), s).toBe(true);
    }
    for (const s of ["2 מתוך 3 כוכבים", "לשמור את התוצאה", "גיל מקובל 2–3", "ארבור שומר את דירוג התרגול", "התאמה מלאה!"]) {
      expect(HE_BANNED.test(s), s).toBe(true);
    }
  });
});

describe("CARE-03 · practice is kept as a count, old rated rows still read safely", () => {
  const src = fs.readFileSync(path.join(__dirname, "SpeechCoachTab.tsx"), "utf8");
  const body = src.slice(src.indexOf("const saidTogether = () => {"), src.indexOf("if (!kidMode) {"));

  it("the said-together turn writes one count-only speechAttempts row (no result, no heard)", () => {
    expect(body).toContain("void data.speech.upsert(practised);");
    expect(body).toContain('method: "parent"');
    expect(body).not.toMatch(/\bresult\s*:/);
    expect(body).not.toMatch(/\bheard\s*:/);
    expect(src).not.toContain("saveAttempt(");
  });

  it("soundStats counts count-only rows as tries and never reads them as 'not landing'", () => {
    const countOnly: SpeechAttempt[] = Array.from({ length: 9 }, (_, i) => ({
      id: `c-${i}`, sound: "r", level: "word", target: "rain", method: "parent", timestamp: `2026-12-0${(i % 4) + 1}T09:00:00.000Z`,
    }));
    const [r] = soundStats(countOnly);
    expect(r.attempts).toBe(9);
    expect(r.rated).toBe(0);
    expect(Number.isNaN(r.accuracy)).toBe(false);
    // An older child with many count-only tries raises no speech watch signal.
    const signals = watchSignals({ age: 9, screeningWatchLabels: [], logs: [], milestones: [], stats: [r], bands: [], missions: [], adventureScenes: 0 } as unknown as Parameters<typeof watchSignals>[0]);
    expect(signals.find((s) => s.id === "speech-sounds")).toBeUndefined();
  });

  it("legacy rated rows (with result and heard) still load; their tries are counted", () => {
    const [p] = soundStats(RATED_LEGACY);
    expect(p.attempts).toBe(8);
    expect(p.rated).toBe(8);
  });
});

describe("CARE-03 · the category pick never colours an answer right or wrong", () => {
  it("every tile stays idle, before and after a pick (no correct/wrong/dim state reaches ChoiceTile)", () => {
    const src = fs.readFileSync(path.join(__dirname, "SpeechCoachTab.tsx"), "utf8");
    const round = src.slice(src.indexOf("categoryRound.options.map("), src.indexOf("categoryPick !== null && ("));
    expect(round).toContain('const state = "idle" as const;');
    expect(round).not.toMatch(/"correct"|"wrong"|"dim"/);
  });
});

describe("Hebrew session · the Words & Express content is Hebrew, not English", () => {
  // useState order in SpeechCoachTab: 3 = vocabSetId, 4 = vocabIdx, 5 = categoryIdx, 7 = expressIdx.
  const section = (html: string, from: string, to: string) => {
    const start = html.indexOf(`data-testid="${from}"`);
    expect(start, from).toBeGreaterThan(-1);
    const end = to === "</button>" ? html.indexOf(to, start) : html.indexOf(`data-testid="${to}"`, start);
    expect(end, to).toBeGreaterThan(start);
    // Drop aria-hidden icon ligatures (a glyph name like "sell" is not copy), tags,
    // a cut-off trailing tag, and entities (&#x27; is markup, not copy).
    return html.slice(html.indexOf(">", start) + 1, end)
      .replace(/<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, " ")
      .replace(/<[^>]+>/g, " ").replace(/<[^>]*$/, " ").replace(/&[#\w]+;/g, " ")
      // The synthetic child's own (Latin) name is the family's data, not copy.
      .replace(/Dylan/g, " ");
  };
  const LATIN = /[A-Za-z]/;

  it("every category round and express prompt renders with no Latin letters, and every vocab set too", () => {
    const rounds = Math.max(CATEGORY_ROUNDS.length, EXPRESS_PROMPTS.length);
    for (let i = 0; i < rounds; i++) {
      const html = render("he", false, { 5: i, 7: i });
      const category = section(html, "speech-category", "speech-express");
      const express = section(html, "speech-express", "</button>");
      for (const [name, body] of [["category", category], ["express", express]] as const) {
        expect(body.match(LATIN), `${name} #${i}: ${body}`).toBeNull();
        expect(/[\u0590-\u05FF]/.test(body), `${name} #${i}`).toBe(true);
        expect(body.match(HE_BANNED), `${name} #${i}`).toBeNull();
      }
      expect(category).toContain(CATEGORY_ROUNDS[i % CATEGORY_ROUNDS.length].questionHe);
      expect(express).toContain(EXPRESS_PROMPTS[i % EXPRESS_PROMPTS.length].promptHe);
    }
    for (const set of VOCAB_SETS) {
      for (let j = 0; j < set.items.length; j++) {
        const vocab = section(render("he", false, { 3: set.id, 4: j }), "speech-vocab", "speech-category");
        expect(vocab.match(LATIN), `${set.id} #${j}: ${vocab}`).toBeNull();
        expect(vocab).toContain(set.items[j].wordHe);
      }
    }
  });

  it("the English session keeps the English content (selected by the UI language only)", () => {
    const html = render("en", false, { 5: 0, 7: 0 });
    expect(section(html, "speech-category", "speech-express")).toContain(CATEGORY_ROUNDS[0].question);
    expect(section(html, "speech-express", "</button>")).toContain(EXPRESS_PROMPTS[0].prompt);
    expect(html).not.toContain(CATEGORY_ROUNDS[0].questionHe);
  });

  it("NEGATIVE CONTROL: an English word in the Hebrew section trips the Latin check", () => {
    expect(LATIN.test("מה מאלה זה פרי? banana")).toBe(true);
  });
});
