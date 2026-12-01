import { afterEach, describe, expect, it, vi } from "vitest";
import { buildChatContext, readWeeklyContextConsent, sanitizeWeeklyContext, writeWeeklyContextConsent } from "./chatContext";
import { buildChatPrompt, type ChatPromptArgs } from "./prompts";
import { composeWhatChanged } from "../components/overview/whatChangedEvents";
import { whatChangedLineText } from "../components/overview/WhatChanged";
import { buildTimeline, signalTitle } from "../lib/signalTimeline";
import { translate } from "../lib/i18n";

/* B-GROWTH-15 (1 Dec proof, end to end) — two Hebrew words a parent writes
   down today travel ONE path:
     record (Journal words row) = Now's What changed line, EN + HE, count and language only;
     the approved weekly context (G-15: default ON per child, the parent's off
     honoured per child) → the /chat body carries wordsLoggedCount: 2;
     the server re-sanitises it to 2; no word text anywhere on that path;
     the per-answer disclosure names the words count EN + HE.
   The coach prompt does NOT read the count yet: the rendered coach_chat
   prompt is byte-identical with and without it (the prompt line is gated on
   a coach-core re-pin), so this row changes no prompt or pinned suite. */

const NOW = new Date("2026-12-01T16:00:00.000Z");
const CHILD = "child-words";
const WORDS = [
  { id: "w1", timestamp: "2026-12-01T09:00:00.000Z", language: "Hebrew", phrase: "כדור" },
  { id: "w2", timestamp: "2026-12-01T10:30:00.000Z", language: "Hebrew", phrase: "עוד" },
];
const PHRASES = WORDS.map((w) => w.phrase);
const strip = (s: string) => s.replace(/[⁦-⁩]/g, "");
const tr = (lang: "en" | "he") => (k: string, v?: Record<string, string | number>) => translate(lang, k, v);

const store = new Map<string, string>();
const fakeLocalStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
afterEach(() => { store.clear(); vi.unstubAllGlobals(); });

const sendBody = () => buildChatContext({
  thread: [], behaviorLogs: [], milestones: [], actionLoop: [], langObs: WORDS,
  weeklyContextEnabled: readWeeklyContextConsent(CHILD), now: NOW,
});

const chatArgs = (weeklyContext: ChatPromptArgs["weeklyContext"]): ChatPromptArgs => ({
  developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile: { id: CHILD, name: "Noa", age: 2 },
  scholar: { name: "s", concept: "c", method: "m", defaultFrame: "f" }, message: "How do I help her talk more?", languageDirective: "", weeklyContext,
});

describe("B-GROWTH-15 · two Hebrew words: record, Now and the weekly context agree", () => {
  it("the record's words row and Now's What changed line say the same thing, EN + HE, without the words", () => {
    const row = buildTimeline({ langObs: WORDS })[0];
    const line = composeWhatChanged({ previousVisitAt: "2026-11-30T08:00:00.000Z", behaviorLogs: [], playLogs: [], milestones: [], actionLoop: [], approvedFactsSince: 0, firstsState: { seen: [] }, langObs: WORDS })
      .lines.find((l) => l.kind === "words")!;
    expect(line).toMatchObject({ kind: "words", count: 2, language: "Hebrew" });
    const expected = { en: "2 new words in Hebrew", he: "2 מילים חדשות בעברית" } as const;
    for (const lang of ["en", "he"] as const) {
      const record = strip(signalTitle(row, tr(lang)));
      const now = strip(whatChangedLineText(line, tr(lang), lang, "Noa").title);
      expect(record).toBe(expected[lang]);
      expect(now).toBe(record);
      for (const p of PHRASES) { expect(record).not.toContain(p); expect(now).not.toContain(p); }
    }
  });

  it("G-15 default ON: with nothing stored the send carries weeklyContext.wordsLoggedCount: 2, a number and never the words", () => {
    vi.stubGlobal("localStorage", fakeLocalStorage);
    const body = sendBody();
    expect(body.weeklyContext).toEqual({ momentCount: 0, milestonesCrossedCount: 0, wordsLoggedCount: 2 });
    const wire = JSON.stringify(body);
    for (const p of [...PHRASES, "Hebrew"]) expect(wire).not.toContain(p);
    // what the /chat route hands the prompt builder after its own sanitation
    expect(sanitizeWeeklyContext(JSON.parse(wire).weeklyContext)).toEqual({ momentCount: 0, milestonesCrossedCount: 0, wordsLoggedCount: 2 });
  });

  it("per-child off: this child's off removes the whole weekly context; another child stays on", () => {
    vi.stubGlobal("localStorage", fakeLocalStorage);
    writeWeeklyContextConsent(CHILD, false);
    expect("weeklyContext" in sendBody()).toBe(false);
    expect(readWeeklyContextConsent("another-child")).toBe(true);
  });

  it("disclosed: the per-answer 'based on' line names the words count, EN + HE", () => {
    expect(translate("en", "companion.basedOn.weekWords", { n: 0, words: 2 })).toBe("This week: 0 moments kept, 2 words you wrote down");
    expect(translate("he", "companion.basedOn.weekWords", { n: 0, words: 2 })).toBe("השבוע: 0 רגעים ששמרתם, ו־2 מילים שכתבתם");
  });

  it("no prompt change: the coach_chat prompt is byte-identical with and without wordsLoggedCount, and never carries the words", () => {
    const withWords = buildChatPrompt(chatArgs({ momentCount: 0, milestonesCrossedCount: 0, wordsLoggedCount: 2 }));
    const without = buildChatPrompt(chatArgs({ momentCount: 0, milestonesCrossedCount: 0 }));
    expect(withWords).toBe(without);
    for (const p of PHRASES) expect(withWords).not.toContain(p);
  });
});
