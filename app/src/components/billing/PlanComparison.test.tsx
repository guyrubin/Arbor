/**
 * H12 — "What Arbor Plus adds": the comparison table's claim gate. Every row
 * is pinned to the code that makes it true; rows that do not ship yet
 * (routines that adjust, visit screens) stay off; marks are icon + sr-only
 * text, never colour alone; EN and HE render.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";
import { PLAN_LIMITS } from "../../server/entitlements.js";
import { DEFERRED_TRIAL_ROUTES } from "../../safety/gatePassThrough";

const h = vi.hoisted(() => ({ locale: "en" as "en" | "he" }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ uiLang: h.locale, t: (k: string, v?: Record<string, string | number>) => translate(h.locale, k, v) }),
}));
import PlanComparison, { COMPARISON_ROWS } from "./PlanComparison";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

describe("claim gate: every row maps to something that ships", () => {
  const createApp = read("server/createApp.ts");
  const modelRoutes = createApp.slice(createApp.indexOf("const modelRoutes = ["), createApp.indexOf("];", createApp.indexOf("const modelRoutes = [")));
  const aiQuota = read("server/aiQuota.ts");

  it("the rows, in order: five in both columns, then Plus only", () => {
    expect(COMPARISON_ROWS.map((r) => [r.key, r.free])).toEqual([
      ["elev.plusMoment.row.free.kept", true],
      ["elev.plusMoment.row.free.stories", true],
      ["elev.plusMoment.row.free.sharing", true],
      ["elev.plusMoment.row.free.byHand", true],
      ["elev.plusMoment.row.free.rightNow", true],
      ["elev.plusMoment.row.plus.answers", false],
      ["elev.plusMoment.row.plus.notice", false],
      ["elev.plan.plus.2", false],
      ["elev.plan.plus.3", false],
      ["elev.plan.plus.4", false],
    ]);
  });
  it("stories: /api/tts is not a trial-gated model route", () => {
    expect(modelRoutes).not.toContain('"/api/tts"');
    expect(createApp).toMatch(/app\.use\("\/api\/tts", createTtsQuota/);
  });
  it("sharing: the same co-parent seats on every plan", () => {
    expect(PLAN_LIMITS.free.coParentSeats).toBe(PLAN_LIMITS.plus.coParentSeats);
  });
  it("right now: the D3 exemption exists in the coach gate (crisis pass-through and the governed seed)", () => {
    expect(aiQuota).toMatch(/if \(deferTrialEnded\(req\)\) \{ next\(\); return; \}/);
    expect(aiQuota).toMatch(/route === "\/api\/chat" && rightNowSeed\(/);
    expect(DEFERRED_TRIAL_ROUTES).toContain("/api/chat");
  });
  it("answers and what to notice next: model routes behind the trial gate", () => {
    expect(modelRoutes).toContain('"/api/voice"');
    expect(modelRoutes).toContain('"/api/todays-focus"');
    expect(createApp).toMatch(/app\.use\(\["\/api\/chat", "\/api\/council"\], createCoachGate/);
  });
  it("school notes, plans, children: their Plus gates", () => {
    expect(createApp).toMatch(/"\/api\/generate-handoff", requirePlusFeature\(entitlementStore, "professionalReports"/);
    expect(createApp).toMatch(/"\/api\/generate-plan", requirePlusFeature\(entitlementStore, "advancedPlans"/);
    expect(PLAN_LIMITS.plus.maxChildren).toBeGreaterThan(PLAN_LIMITS.free.maxChildren);
  });
  it("no row claims what does not ship yet, or anything about heroes", () => {
    for (const lang of ["en", "he"] as const) {
      h.locale = lang;
      const html = renderToStaticMarkup(<PlanComparison name="Dylan" />);
      expect(html).not.toMatch(/Sunday|adjust|visit screen|hero|unlimited|ראשון|גיבור/i);
    }
  });
});

describe("render", () => {
  it.each(["en", "he"] as const)("%s: a table, marks are a dot or dash + sr-only text, ten rows", (lang) => {
    h.locale = lang;
    const html = renderToStaticMarkup(<PlanComparison name="Dylan" />);
    expect(html).toContain('role="table"');
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    expect(html.match(/role="row"/g)?.length).toBe(11);
    expect(html.match(/data-free="false"/g)?.length).toBe(5);
    expect(html).toContain(`<span class="sr-only">${translate(lang, "elev.plusMoment.sheet.notIncluded")}</span>`);
    expect(html.match(new RegExp(`<span class="sr-only">${translate(lang, "elev.plusMoment.sheet.included")}</span>`, "g"))?.length).toBe(15);
    expect(html).not.toMatch(/rtl:-scale-x-100/);
    // JOURNEY-08: the feature header stays in flow (its text sr-only inside it), so
    // FREE and PLUS sit over their own columns; never colour alone (dot vs dash).
    expect(html).not.toContain('role="columnheader" class="sr-only"');
    expect(html).toMatch(/role="columnheader" class="plan-compare-feature"><span class="sr-only">/);
    expect(html.match(/role="columnheader"/g)?.length).toBe(3);
    expect(html.match(/data-column="free" data-included|data-included="(true|false)" data-column="free"/g)?.length).toBe(10);
    expect(html.match(/data-included="true" data-column="plus"/g)?.length).toBe(10);
    expect(html).toContain(translate(lang, "elev.plusMoment.row.plus.answers", { name: "Dylan" }).replace(/[⁦-⁩]/g, "").slice(0, 6));
  });
});
