/** H11 (Arbor 2.0): the close on Now the evening sign-up ends (AB-Onboard step 4). */
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", entitlement: null as any }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) };
});
vi.mock("../../hooks/useEntitlement", () => ({ cachedEntitlement: () => h.entitlement }));
import { NowFirstEvening, firstEveningKept, firstEveningTrial } from "./NowFirstEvening";
import { translate } from "../../lib/i18n";

const DONE = new Date(2026, 9, 8, 19, 30).toISOString();
const NOW = new Date(2026, 9, 8, 20, 0);
const routineId = (ms: number) => `plan-routine-morning-${ms}`;
const plans = [{ id: "plan-other-1", title: "Something else" }, { id: routineId(new Date(2026, 9, 8, 19, 29).getTime()), title: "Calm morning" }];

describe("H11 first evening on Now", () => {
  it("names the routine kept the same day, never an older one or another plan", () => {
    expect(firstEveningKept(plans, DONE)).toBe("Calm morning");
    expect(firstEveningKept([{ id: routineId(new Date(2026, 9, 1).getTime()), title: "Old" }], DONE)).toBeNull();
    expect(firstEveningKept(plans, null)).toBeNull();
  });
  it("says 'no card' only while the account's own trial runs", () => {
    expect(firstEveningTrial({ source: "trial", accessEnded: false })).toBe(true);
    expect(firstEveningTrial({ source: "store", accessEnded: false })).toBe(false);
    expect(firstEveningTrial({ source: "trial", accessEnded: true })).toBe(false);
    expect(firstEveningTrial(null)).toBe(false);
  });
  it.each(["en", "he"] as const)("%s: kept, notice, trial, next and end lines; no control and no number about the child", lang => {
    h.lang = lang; h.entitlement = { source: "trial", accessEnded: false };
    const html = renderToStaticMarkup(<NowFirstEvening name="Noa" plans={plans} completedAt={DONE} now={NOW} />).replace(/&#x27;/g, "'");
    expect(html).toContain(translate(lang, "elev.lifecycle.day.kept", { item: "Calm morning" }));
    expect(html).toContain(translate(lang, "elev.lifecycle.day.notice", { name: "Noa" }));
    expect(html).toContain(translate(lang, "elev.lifecycle.day.trial"));
    expect(html).toContain(translate(lang, "elev.lifecycle.day.end"));
    const tomorrow = new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2026, 9, 9));
    expect(html).toContain(translate(lang, "elev.lifecycle.day.next", { when: tomorrow }));
    expect(html).not.toMatch(/<button|<a /);
    expect(html).not.toMatch(/%|\bscore\b|\bplus\b|פלוס/i);
  });
  it("without a trial or a kept routine the close still reads whole", () => {
    h.lang = "en"; h.entitlement = null;
    const html = renderToStaticMarkup(<NowFirstEvening name="Noa" plans={[]} completedAt={DONE} now={NOW} />);
    expect(html).not.toContain('data-line="kept"'); expect(html).not.toContain('data-line="trial"');
    expect(html).toContain('data-line="end"');
  });
  it("Now maps the first evening to its note and renders the close under it", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const now = readFileSync(path.join(here, "NowView.tsx"), "utf8");
    expect(now).toContain('"first-evening": "elev.lifecycle.day.title"');
    // H11 r2: the close does not depend on the proactive slot, and marks itself seen when drawn.
    // JOURNEY-04 (AB-FirstWeek Day 1): on day 0 the close LEADS Now (not a note under another lead).
    expect(now).toContain("const firstEveningLead = firstEvening && lead !== \"urgent\";");
    expect(now).toMatch(/firstEveningLead \? <NowFirstEvening[^>]*onShown=\{lifecycle\.markShown\}/);
    expect(now).toMatch(/\(firstEvening \|\| todayOffer\.offer\?\.kind === "what-changed"\)/);
  });
});
