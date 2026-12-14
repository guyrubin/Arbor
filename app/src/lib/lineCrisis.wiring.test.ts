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
import { clearLineCrisis, raiseLineCrisis, raiseLineCrisisForPayload, readLineCrisis } from "./lineCrisis";
import { handleVoiceDone } from "./voiceSafetyEvents";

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
    const proposals = coach.slice(coach.indexOf("const deriveConversationProposals"), coach.indexOf("// AI-V8: probe"));
    expect(proposals).toContain("const requestLang = getAiLanguage();");
    expect(proposals).toContain("transcript, childProfile, language: requestLang,");
    expect(proposals).toMatch(/if \(error instanceof EscalationRequiredError\) \{[^}]*if \(attempt.isCurrent\(\)\) stopVoice\(false\);\s*raiseLineCrisis\(\{ childId: childProfile\.id, requestLang \}\);\s*setProposalCrisis\(true\);/);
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

// Critic r1: four more crisis stops raise the card, and it clears on child switch, account
// change and any arrival at Safety. Each site runs the SAME check against the real source and
// against a copy with the call removed (the negative control must fail it).
const between = (src: string, from: string, to: string) => {
  const i = src.indexOf(from);
  return i < 0 ? "" : src.slice(i, src.indexOf(to, i + from.length));
};
const SITES: Array<{ name: string; file: string; from: string; to: string; call: RegExp }> = [
  { name: "/voice fallback loop: handleVoiceDone's escalation hook (CoachTab)", file: "components/tabs/CoachTab.tsx", from: "handleVoiceDone(data, {", to: "});", call: /onEscalation: \(\) => raiseLineCrisis\(\{ childId: childProfile\.id, requestLang \}\)/ },
  { name: "handleVoiceDone calls the hook in its escalation branch", file: "lib/voiceSafetyEvents.ts", from: "if (typeof data.escalation === \"string\" && data.escalation) {", to: "if (data.outputBlocked", call: /hooks\.onEscalation\?\.\(\);/ },
  { name: "/chat in-band crisis answer (ArborContext)", file: "context/ArborContext.tsx", from: "const data = await readChatPayload(res, isCurrent);", to: "track(\"coach_message\"", call: /raiseLineCrisisForPayload\(data, childProfile\.id, getAiLanguage\(\)\);/ },
  { name: "/council in-band crisis answer (ArborContext)", file: "context/ArborContext.tsx", from: "const data = await streamCouncil(", to: "track(\"coach_council\"", call: /raiseLineCrisisForPayload\(data, childProfile\.id, getAiLanguage\(\)\);/ },
  { name: "explainer 409 (ArborContext explainViaApi)", file: "context/ArborContext.tsx", from: "if (res.status === 409) {", to: "throw new EscalationRequiredError", call: /raiseLineCrisis\(\{ childId: childProfile\.id, requestLang: getAiLanguage\(\) \}\);/ },
  { name: "behaviors / plans 409 crisis card (ArborContext setEscalatedSurface)", file: "context/ArborContext.tsx", from: "const setEscalatedSurface = (surface", to: "setEscalation(surface ?", call: /if \(surface\) raiseLineCrisis\(/ },
  { name: "clear on child switch (CompanionWorkspace)", file: "components/companion/CompanionWorkspace.tsx", from: "previousChild.current = childProfile.id;", to: "}, [childProfile.id]);", call: /clearLineCrisis\(\);/ },
  { name: "clear on any arrival at Safety (CompanionWorkspace)", file: "components/companion/CompanionWorkspace.tsx", from: "useEffect(() => { if (activeTab === \"safety\")", to: "}, [activeTab]);", call: /clearLineCrisis\(\)/ },
  { name: "clear on any account change (AuthContext onAuthStateChanged)", file: "context/AuthContext.tsx", from: "onAuthStateChanged(auth, (u) => {", to: "setEntitlementOwner(", call: /clearLineCrisis\(\);/ },
  { name: "clear on sign-out (AuthContext signOut)", file: "context/AuthContext.tsx", from: "const signOut = async () => {", to: "purgeAllComicPages", call: /clearLineCrisis\(\);/ },
];

describe("H03 · critic r1: every crisis stop raises the card; every exit clears it", () => {
  it.each(SITES.map(site => [site.name, site] as const))("%s", (_name, site) => {
    const src = read(site.file);
    const check = (source: string) => site.call.test(between(source, site.from, site.to));
    expect(between(src, site.from, site.to)).not.toBe("");
    expect(check(src)).toBe(true);
    // NEGATIVE CONTROL: the same check on a copy with the call removed fails.
    const slice = between(src, site.from, site.to);
    const mutated = src.replace(slice, slice.replace(site.call, "/* removed */"));
    expect(check(mutated)).toBe(false);
  });

  it("the Live path's server stop_crisis verdict and the lexical VC-8 hit both reach onCrisis (one wired site)", () => {
    const guard = read("lib/liveTurnGuard.ts");
    expect((guard.match(/verdict\.action === "stop_crisis"\) \{\s*stopWith\(\(\) => deps\.onCrisis\?\.\(verdict\)\);/g) || []).length).toBe(2);
    expect(guard).toMatch(/lexical\.category === "crisis"[\s\S]{0,200}deps\.onCrisis\?\.\(/);
  });

  it("handleVoiceDone runs the hook on an escalation only, never on a calm or blocked turn", () => {
    let raised = 0;
    const hooks = { stopLoop: () => undefined, appendMarkdown: () => undefined, onEscalation: () => { raised += 1; } };
    handleVoiceDone({ escalation: "caregiver_distress", resourcesMarkdown: "Call 112" }, hooks);
    expect(raised).toBe(1);
    handleVoiceDone({}, hooks);
    handleVoiceDone({ outputBlocked: true, blockedMarkdown: "Blocked" }, hooks);
    expect(raised).toBe(1);
  });

  it("an in-band crisis payload raises it for that child and language; a calm one does not", () => {
    clearLineCrisis();
    expect(raiseLineCrisisForPayload({ text: "calm", riskLevel: "low" }, "c1", "en")).toBe(false);
    expect(readLineCrisis()).toBeNull();
    expect(raiseLineCrisisForPayload({ text: "help", riskLevel: "urgent", escalationCategory: "self_harm" }, "c1", "he")).toBe(true);
    expect(readLineCrisis()).toMatchObject({ childId: "c1", requestLang: "he" });
    clearLineCrisis();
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
