/**
 * H12 (board AB-Plus screen 3, "Calm, never a wall"): after the trial an
 * everyday question gets the calm card in the thread — no modal; Keep opens
 * a prefilled capture; the hard door opens the governed (static) guides;
 * Safety is one tap away. Synthetic text only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";
import { appendTrialEndedAsk, findTrialEndedAsk, markLastAnswerRightNow, removeTrialEndedAsk, trialAskLifted } from "../../lib/trialEndedAsk";
import type { EntitlementInfo } from "../../lib/api";
import type { ChatMessage } from "../../context/ArborContext";

const h = vi.hoisted(() => ({ locale: "en" as "en" | "he", kid: false, arbor: {} as Record<string, ReturnType<typeof vi.fn>> }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ uiLang: h.locale, t: (k: string, v?: Record<string, string | number>) => translate(h.locale, k, v) }),
}));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => h.arbor }));
vi.mock("../../lib/kidModeGate", () => ({ isKidModeActive: () => h.kid }));
vi.mock("../../lib/analytics", () => ({ track: vi.fn() }));
vi.mock("../ui/Icon", () => ({ default: ({ name }: { name: string }) => <i data-icon={name} /> }));
import TrialEndedAskCard from "./TrialEndedAskCard";

const QUESTION = "He's been waking at 5 every day this week. What can we try?";
const reset = () => {
  h.locale = "en"; h.kid = false;
  h.arbor = { openPaywall: vi.fn(), openCaptureSheet: vi.fn(), openHardMomentNow: vi.fn(), dismissTrialEndedAsk: vi.fn() };
};
/** Call the component as a function to reach its handlers (no hooks of its own beyond the mocked contexts). */
const tree = (question = QUESTION) => (TrialEndedAskCard as unknown as (p: { question: string; name: string }) => React.ReactElement)({ question, name: "Dylan" });
const all = (node: unknown): React.ReactElement<any>[] => {
  if (!React.isValidElement(node)) return Array.isArray(node) ? node.flatMap(all) : [];
  const el = node as React.ReactElement<any>;
  return [el, ...React.Children.toArray(el.props.children).flatMap(all)];
};
const byTestId = (id: string, question = QUESTION) => all(tree(question)).find((el) => el.props["data-testid"] === id)!;

describe("the after-trial ask card", () => {
  it.each(["en", "he"] as const)("%s: kept line, title, body; one filled button; the hard door and Safety", (lang) => {
    reset();
    h.locale = lang;
    const html = renderToStaticMarkup(<TrialEndedAskCard question={QUESTION} name="Dylan" />).replace(/&#x27;/g, "'");
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    for (const key of ["elev.plusMoment.ask.kept", "elev.plusMoment.ask.title", "elev.plusMoment.ask.plans", "elev.plusMoment.ask.keep", "elev.plusMoment.notNow", "elev.plusMoment.ask.hard"]) {
      expect(html, key).toContain(translate(lang, key));
    }
    expect(html.match(/companion-primary/g)?.length).toBe(1);
    expect(html).toContain('href="#/safety"');
    expect(html).not.toMatch(/[€₪]\s?\d|%/);
  });

  it("See plans opens the sheet only on the tap — rendering opens nothing", () => {
    reset();
    renderToStaticMarkup(<TrialEndedAskCard question={QUESTION} name="Dylan" />);
    expect(h.arbor.openPaywall).not.toHaveBeenCalled();
    byTestId("trial-ended-ask-plans").props.onClick();
    expect(h.arbor.openPaywall).toHaveBeenCalledWith("trial_ended", "plus");
  });

  it("Keep as a moment opens the capture prefilled with the question, saved by hand", () => {
    reset();
    byTestId("trial-ended-ask-keep").props.onClick();
    expect(h.arbor.openCaptureSheet).toHaveBeenCalledWith({ mode: "text", initialText: QUESTION, initialTextParentWritten: true });
    expect(h.arbor.dismissTrialEndedAsk).toHaveBeenCalled();
  });

  it("the hard door opens the governed hard-moment guides; Not now removes the card", () => {
    reset();
    byTestId("trial-ended-ask-hard").props.onClick();
    expect(h.arbor.openHardMomentNow).toHaveBeenCalledWith();
    byTestId("trial-ended-ask-dismiss").props.onClick();
    expect(h.arbor.dismissTrialEndedAsk).toHaveBeenCalled();
  });

  // H12 critic: a 402 at the voice START comes before a word is spoken — the
  // card never claims a question was kept, and never offers to keep an older one.
  it.each(["en", "he"] as const)("%s: voice start (no question) names voice and offers no Keep", (lang) => {
    reset();
    h.locale = lang;
    const html = renderToStaticMarkup(<TrialEndedAskCard question="" name="Dylan" />).replace(/&#x27;/g, "'");
    expect(html).toContain(translate(lang, "elev.plusMoment.ask.voice"));
    expect(html).not.toContain(translate(lang, "elev.plusMoment.ask.kept"));
    expect(html).not.toContain("trial-ended-ask-keep");
    expect(html).toContain("trial-ended-ask-plans");
    expect(html).toContain("trial-ended-ask-hard");
    expect(html.match(/companion-primary/g)?.length).toBe(1);
    expect(byTestId("trial-ended-ask-keep", "   ")).toBeUndefined();
  });

  it("nothing in kid mode", () => {
    reset();
    h.kid = true;
    expect(renderToStaticMarkup(<TrialEndedAskCard question={QUESTION} name="Dylan" />)).toBe("");
  });
});

describe("thread reducers", () => {
  const thread: ChatMessage[] = [{ sender: "user", text: QUESTION }];
  it("one card at a time; Not now removes it; the card carries no model text", () => {
    const once = appendTrialEndedAsk(thread, QUESTION);
    const twice = appendTrialEndedAsk(once, "Another question");
    expect(twice.filter((m) => m.kind === "trialEndedAsk")).toEqual([{ sender: "ai", text: "", kind: "trialEndedAsk", question: "Another question" }]);
    expect(removeTrialEndedAsk(twice)).toEqual(thread);
    expect(removeTrialEndedAsk(thread)).toBe(thread);
  });
  it("marks the last real answer as Right now, never the card", () => {
    const msgs: ChatMessage[] = [{ sender: "user", text: "q" }, { sender: "ai", text: "answer" }];
    expect(markLastAnswerRightNow(msgs)[1].answerKind).toBe("right_now");
    expect(markLastAnswerRightNow([{ sender: "user", text: "q" }])).toEqual([{ sender: "user", text: "q" }]);
  });
});

describe("the server's 402 is the authority (H12 critic)", () => {
  const ent = (over: Partial<EntitlementInfo>): EntitlementInfo => ({
    plan: "plus", limits: { coachMessagesPerDay: 10, maxChildren: 6, professionalReports: true, advancedPlans: true, coParentSeats: 2 },
    source: "trial", enforced: true, usage: { coachMessagesToday: 0 }, status: "active", ...over,
  } as EntitlementInfo);
  const trialRunning = ent({ source: "trial", accessEnded: false });

  it("the cached entitlement says the trial is running, a 402 trial_ended comes back: the card is still found", () => {
    const thread: ChatMessage[] = [{ sender: "user", text: QUESTION }];
    const after402 = appendTrialEndedAsk(thread, QUESTION);
    expect(findTrialEndedAsk(after402)).toEqual({ sender: "ai", text: "", kind: "trialEndedAsk", question: QUESTION });
    // The card renders from the thread alone: the same cached read never lifts it.
    expect(trialAskLifted(trialRunning, trialRunning)).toBe(false);
    expect(findTrialEndedAsk(thread)).toBeNull();
  });

  it("only a newer verified, non-trial, open entitlement lifts the card", () => {
    expect(trialAskLifted(ent({ source: "trial", accessEnded: true }), trialRunning)).toBe(false);
    expect(trialAskLifted(ent({ source: "trial", accessEnded: false }), trialRunning)).toBe(false);
    expect(trialAskLifted(ent({ plan: "free", source: "client_fallback" }), trialRunning)).toBe(false);
    expect(trialAskLifted(ent({ source: "stripe", accessEnded: false }), trialRunning)).toBe(true);
    expect(trialAskLifted(ent({ source: "stripe" }), trialRunning)).toBe(true);
  });
});

describe("wiring (source pins)", () => {
  const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
  const ctx = strip(readFileSync(path.join(SRC, "context/ArborContext.tsx"), "utf8"));
  const coach = strip(readFileSync(path.join(SRC, "components/tabs/CoachTab.tsx"), "utf8"));
  it("chat and council: trial_ended appends the card instead of opening the modal", () => {
    expect(ctx).toMatch(/errData\?\.upgrade\?\.feature === "trial_ended"\) \{\s*setChatMessages\(\(prev\) => appendTrialEndedAsk\(/);
    expect(ctx).toMatch(/err instanceof PaywallError && err\.feature === "trial_ended"\) \{\s*setChatMessages\(\(prev\) => appendTrialEndedAsk\(/);
  });
  it("every 402 trial_ended re-reads the plan; voice start keeps no question", () => {
    expect(ctx).toMatch(/appendTrialEndedAsk\(abortChatStream\(prev\), opts\?\.displayText \|\| promptValue\)\);\s*void refreshEntitlement\(\);/);
    expect(ctx).toMatch(/appendTrialEndedAsk\(abortChatStream\(prev\), promptValue\)\);\s*void refreshEntitlement\(\);/);
    expect(coach).toContain('if (err.feature === "trial_ended") { showTrialEndedAsk(""); void refreshEntitlement(); }');
    expect(coach).not.toContain("showTrialEndedAsk(lastUserText");
  });
  it("the card is never saved with the conversation", () => {
    expect(ctx).toContain('messages: chatMessages.filter((m) => m.kind !== "trialEndedAsk").slice(-30)');
  });
  // H12 critic: the card used to be drawn only while the cached entitlement
  // said accessEnded — a trial ending with the app open showed nothing. Now
  // the thread alone decides; a newer verified subscription lifts it.
  it("the thread draws the card whenever the 402 put it there, and the Right-now badge on a marked answer", () => {
    expect(coach).toContain("const trialAsk = findTrialEndedAsk(threadMessages);");
    expect(coach).not.toMatch(/accessEnded \? threadMessages/);
    expect(coach).toContain("if (trialAskLifted(planEntitlement, entitlementWithTrialAsk.current)) dismissTrialEndedAsk();");
    expect(coach).toContain('threadMessages.filter((m) => m.kind !== "trialEndedAsk")');
    expect(coach).toMatch(/\{trialAsk && \(/);
    expect(coach).toMatch(/msg\.answerKind === "right_now" && \(/);
    expect(ctx).toContain('res.headers.get("X-Arbor-Answer-Kind") === "right_now"');
  });
  it("the guide reference stays display-only: no seed reaches /chat (B-ASKJB-31 clinical veto; D3 seeded path is server-side only)", () => {
    expect(coach).not.toContain("buildHardMomentSeedPrompt");
    expect(coach).not.toContain("Parent follow-up:");
  });
});
