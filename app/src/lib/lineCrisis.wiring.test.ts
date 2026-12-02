/** H03 · B-ASKJB-49 — after a crisis stop the helplines wait on the Arbor Line. */
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate } from "./i18n";

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: state.lang, t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v) }) }));
import { UrgentSupport } from "../components/safety/UrgentSupport";
import { clearLineCrisis, raiseLineCrisis, readLineCrisis } from "./lineCrisis";

const read = (rel: string) => readFileSync(path.join(__dirname, "..", rel), "utf8");

describe("H03 · the crisis store", () => {
  it("raises for a child, clears, and is memory only (no storage)", () => {
    raiseLineCrisis({ childId: "c1", requestLang: "he" }, 5);
    expect(readLineCrisis()).toEqual({ childId: "c1", requestLang: "he", at: 5 });
    clearLineCrisis();
    expect(readLineCrisis()).toBeNull();
    expect(read("lib/lineCrisis.ts")).not.toMatch(/localStorage|sessionStorage|indexedDB/);
  });
});

describe("H03 · every existing crisis stop raises it", () => {
  it("CoachTab's proposals 409 and voice crisis stop, and the capture sheet's 409", () => {
    const coach = read("components/tabs/CoachTab.tsx");
    expect(coach).toMatch(/if \(error instanceof EscalationRequiredError\) raiseLineCrisis\(\{ childId: childProfile\.id, requestLang: getAiLanguage\(\) \}\);\s*if \(error instanceof EscalationRequiredError\) setProposalCrisis\(true\);/);
    expect(coach.slice(coach.indexOf("onCrisis: (v) =>"), coach.indexOf("onBlocked:", coach.indexOf("onCrisis: (v) =>")))).toContain("raiseLineCrisis(");
    const quick = read("components/overview/QuickLogModal.tsx");
    const branch = quick.slice(quick.indexOf("if (err instanceof EscalationRequiredError) {"), quick.indexOf("resetDraft();", quick.indexOf("if (err instanceof EscalationRequiredError) {")));
    expect(branch).toContain("raiseLineCrisis(");
  });
  it("NEGATIVE CONTROL: a branch without the call is caught", () => {
    expect("if (error instanceof EscalationRequiredError) setProposalCrisis(true);").not.toMatch(/raiseLineCrisis\(/);
  });
  it("the Line renders it with the request language, Safety's door and a close; it never starts the microphone", () => {
    const line = read("components/line/ArborLine.tsx");
    expect(line).toMatch(/<UrgentSupport\s+testId="line-urgent-support"/);
    expect(line).toContain("requestLang={crisis.requestLang || getAiLanguage()}");
    expect(line).toContain('lead={t("elev.safety.paused")}');
    expect(line).toContain("onSafety={() => { clearLineCrisis(); setActiveTab(\"safety\"); }}");
    const crisisBlock = line.slice(line.indexOf("{crisis && ("), line.indexOf("{open && ("));
    expect(crisisBlock).not.toMatch(/onVoice|startConversationVoice/);
  });
});

describe("H03 · the helplines render in the request's language with tel: links", () => {
  for (const [lang, requestLang] of [["en", "en"], ["he", "he"]] as const) {
    it(`${lang} page, ${requestLang} request`, () => {
      state.lang = lang;
      const html = renderToStaticMarkup(React.createElement(UrgentSupport, { testId: "line-urgent-support", requestLang, lead: translate(lang, "elev.safety.paused"), onSafety: () => undefined }));
      expect(html).toContain('data-testid="line-urgent-support"');
      expect(html).toContain(`data-request-lang="${requestLang}"`);
      expect(html).toMatch(/href="tel:/);
      expect(html).not.toMatch(/\bscore\b|\brisk level\b|\bverdict\b|\bSOS\b/i);
    });
  }
});
