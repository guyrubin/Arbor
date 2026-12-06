import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/* Arbor 3.0 V15 CC-04 — the running Challenge plan's today-first block. The
   night and step come from the plan's row (approvedAt, durationDays, nights),
   never a static value; the control is the screen's existing night write
   (recordNight / unrecordNight through the `books` upsert) and its receipt
   shows only after that write resolved; a rejected write shows the failure
   line. Synthetic data only. */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, aiLang: state.lang, t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v) }) };
});

import { ChallengeRunNow, challengeRunFacts, trackNightWrite, type NightWrite } from "./ChallengeRunNow";
import { ChallengeScreen } from "./ChallengeScreen";
import { PLANS_COPY } from "./plansCopy";
import { activePlans, recordNight } from "../../../lib/plans/planWeek";
import { authoredPatterns, getPattern } from "../../../lib/library/plans/planBooks";
import type { PlanBookDoc } from "../../../lib/library/plans/planBookDoc";

const NOW = new Date(2026, 10, 16, 18, 0, 0); // Mon 16 Nov 2026, local evening
const dropoff = getPattern("plan-dropoff")!;
const row = (approved: Date, over: Partial<PlanBookDoc> = {}): PlanBookDoc => ({
  id: "plan-dropoff.c1", bookId: "plan-dropoff.c1", kind: "plan", pattern: "plan-dropoff", lang: "en",
  stepMenuIds: ["goodbye-ritual", "thing-from-home", "door-opens-again"], minutes: 3, time: "morning",
  boxItemIds: [dropoff.boxItems[0].id], durationDays: 14,
  approvedAt: approved.toISOString(), approvedBy: "p", createdAt: approved.toISOString(), updatedAt: "t", status: "active",
  nights: [], ...over,
});
const planOf = (doc: PlanBookDoc, now = NOW) => activePlans([doc], now)[0];
const decode = (html: string) => html.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (html: string, testId: string, name: string) => html.match(new RegExp(`data-testid="${testId}"[^>]*?${name}="([^"]+)"`))?.[1];
const noop = () => {};
const render = (doc: PlanBookDoc, write: NightWrite | null = null, lang: "en" | "he" = "en", withWrite = true) => {
  state.lang = lang;
  return renderToStaticMarkup(<ChallengeRunNow plan={planOf(doc)} now={NOW} lang={lang} write={write} onRecord={withWrite ? noop : undefined} onUndo={withWrite ? noop : undefined} />);
};
const write = (status: NightWrite["status"], kind: NightWrite["kind"] = "record"): NightWrite => ({ id: 1, planId: "plan-dropoff.c1", day: "2026-11-16", kind, status });

describe("V15 CC-04 — the today-first block reads the night from the plan", () => {
  it("two plans approved on different dates show different nights on the same clock", () => {
    const early = render(row(new Date(2026, 10, 8, 19)));  // 8 Nov → night 9
    const late = render(row(new Date(2026, 10, 15, 19)));  // 15 Nov → night 2
    expect(attr(early, "challenge-run-current", "data-night")).toBe("9");
    expect(attr(late, "challenge-run-current", "data-night")).toBe("2");
    expect(text(early)).toContain("Night 9 of 14");
    expect(text(late)).toContain("Night 2 of 14");
    expect(text(early)).toContain("Next: night 10,");
    expect(text(late)).toContain("Next: night 3,");
  });

  it("today's date, the plan's own first step and its time of day; the last night points to looking back", () => {
    const html = render(row(new Date(2026, 10, 8, 19)));
    expect(attr(html, "challenge-run-current", "data-day")).toBe("2026-11-16");
    expect(text(html)).toMatch(/^Today · Mon 16 Nov/);
    expect(text(html)).toContain("Every morning");
    const f = challengeRunFacts(planOf(row(new Date(2026, 10, 8, 19))), NOW, "en");
    expect(f.stepText && text(html)).toContain(f.stepText!);
    const last = challengeRunFacts(planOf(row(new Date(2026, 10, 3, 19))), NOW, "en"); // night 14 of 14
    expect(last.night).toBe(14);
    expect(last.next.kind).toBe("reflect");
  });

  it("a night already counted shows the count, not the control; with no write the block is read-only", () => {
    const counted = render(recordNight(row(new Date(2026, 10, 8, 19), { nights: ["2026-11-10"] }), NOW));
    expect(counted).not.toContain('data-testid="challenge-run-current-done"');
    expect(text(counted)).toContain("2 nights confirmed so far");
    const readOnly = render(row(new Date(2026, 10, 8, 19)), null, "en", false);
    expect(readOnly).not.toContain("<button");
  });
});

describe("V15 CC-04 — the receipt shows only after the write resolved", () => {
  it("trackNightWrite: pending at once, saved only after resolve, failed on reject", async () => {
    let current: NightWrite | null = null;
    const set = (next: (prev: NightWrite | null) => NightWrite | null) => { current = next(current); };
    let resolve!: () => void;
    const p = trackNightWrite({ id: 1, planId: "x", day: "2026-11-16", kind: "record" }, () => new Promise<void>((r) => { resolve = r; }), set);
    expect(current!.status).toBe("pending");
    await Promise.resolve();
    expect(current!.status).toBe("pending");
    resolve();
    await p;
    expect(current!.status).toBe("saved");

    const f = trackNightWrite({ id: 2, planId: "x", day: "2026-11-16", kind: "record" }, () => Promise.reject(new Error("offline")), set);
    expect(current!.status).toBe("pending");
    await f;
    expect(current!.status).toBe("failed");
  });

  it("pending: Saving… and the control disabled, no receipt; failed: the failure line, no receipt", () => {
    const doc = row(new Date(2026, 10, 8, 19));
    const pending = render(doc, write("pending"));
    expect(pending).toContain('data-testid="challenge-run-pending"');
    expect(pending).toMatch(/data-testid="challenge-run-current-done"[^>]*disabled/);
    expect(pending).not.toContain('data-testid="challenge-run-receipt"');
    const failed = render(doc, write("failed"));
    expect(failed).toContain('data-testid="challenge-run-failed"');
    expect(text(failed)).toContain(PLANS_COPY.en.run.failed);
    expect(failed).not.toContain('data-testid="challenge-run-receipt"');
  });

  it("saved (the row now holds tonight): the receipt and Undo; a write for another day draws nothing", () => {
    const doc = recordNight(row(new Date(2026, 10, 8, 19)), NOW);
    const saved = render(doc, write("saved"));
    expect(saved).toContain('data-testid="challenge-run-receipt"');
    expect(text(saved)).toContain("Counted for today · 1 night confirmed.");
    expect(saved).toContain('data-testid="challenge-run-undo"');
    const stale = render(doc, { ...write("saved"), day: "2026-11-15" });
    expect(stale).not.toContain('data-testid="challenge-run-receipt"');
    expect(stale).not.toContain('data-testid="challenge-run-undo"');
  });

  it("CC-03: a record that was a no-op (tonight already counted elsewhere) keeps the receipt but offers no Undo", async () => {
    const doc = recordNight(row(new Date(2026, 10, 8, 19)), NOW);
    const html = render(doc, { ...write("saved"), noop: true });
    expect(html).toContain('data-testid="challenge-run-receipt"');
    expect(html).not.toContain('data-testid="challenge-run-undo"');
    let current: NightWrite | null = null;
    await trackNightWrite({ id: 3, planId: "x", day: "2026-11-16", kind: "record" }, () => Promise.resolve("noop" as const), (next) => { current = next(current); });
    expect(current).toMatchObject({ status: "saved", noop: true });
  });

  it("the screen places the block above the plan's full page, only for a running plan with the write wired", () => {
    const props = { lang: "en" as const, childName: "Noa", gender: "f" as const, composable: authoredPatterns(), now: NOW, focus: null,
      onFocus: noop, onStart: noop, onOpenBook: noop, onChange: noop, onPrint: noop, onKeep: noop, onClose: noop, onNight: noop, onUndoNight: noop, onJournal: noop };
    state.lang = "en";
    for (const composition of ["desk", "phone"] as const) {
      const html = renderToStaticMarkup(<ChallengeScreen {...props} composition={composition} planRows={[row(new Date(2026, 10, 8, 19))]} writeNight={() => Promise.resolve()} />);
      const at = html.indexOf('data-testid="challenge-run-current"');
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(html.indexOf('data-module="plans-challenge-page"'));
      expect(html).toContain('data-testid="challenge-run-current-done"');
    }
    const review = renderToStaticMarkup(<ChallengeScreen {...props} composition="desk" planRows={[row(new Date(2026, 9, 1, 19))]} writeNight={() => Promise.resolve()} />);
    expect(review).not.toContain('data-testid="challenge-run-current"');
  });

  it("the write is the plan's existing one: recordNight / unrecordNight through the books upsert; the block itself writes nothing", () => {
    const tab = readFileSync(path.resolve(__dirname, "../../tabs/PlansTab.tsx"), "utf8");
    // V15 CC-03: the same owner, as a set against the row as stored (nightSet through books' transact).
    expect(tab).toContain('writeNight={(p, kind) => planRows.transact(p.doc.id, (stored) => nightSet(stored, kind, new Date()))}');
    expect(tab).not.toMatch(/planRows\.upsert\((?:un)?recordNight/);
    const own = readFileSync(path.resolve(__dirname, "./ChallengeRunNow.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(own).not.toMatch(/upsert|setDoc|useChildCollection|fetch\(/);
  });
});

describe("V15 CC-04 — EN and HE copy: counts, never verdicts", () => {
  const VERDICT_EN = /\b(great|good job|well done|behind|ahead|on track|off track|failing|excellent|poor|score|percent|percentile|delay|normal|abnormal|should|missed|streak)\b|%/i;
  const VERDICT_HE = /(מצוין|כל הכבוד|מפגר|מאחור|ציון|אחוז|תקין|לא תקין|עיכוב|צריך|פספס|רצף)/;
  const strings = (lang: "en" | "he") => Object.values(PLANS_COPY[lang].run).map((v) => (typeof v === "function" ? (v as (...a: unknown[]) => string)(3, "x") : v));
  it.each(["en", "he"] as const)("every run string exists and carries no verdict word (%s)", (lang) => {
    const all = strings(lang);
    expect(all.length).toBe(Object.keys(PLANS_COPY.en.run).length);
    for (const s of all) {
      expect(typeof s).toBe("string");
      expect(s.length).toBeGreaterThan(0);
      expect(s).not.toMatch(lang === "en" ? VERDICT_EN : VERDICT_HE);
    }
  });

  it("Hebrew renders the block in Hebrew", () => {
    const html = render(row(new Date(2026, 10, 8, 19)), null, "he");
    expect(text(html)).toContain("לילה 9 מתוך 14");
    expect(text(html)).toContain("הבא: לילה 10");
  });
});
