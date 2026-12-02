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
import { appendTrialEndedAsk, markLastAnswerRightNow, removeTrialEndedAsk } from "../../lib/trialEndedAsk";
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
const tree = () => (TrialEndedAskCard as unknown as (p: { question: string; name: string }) => React.ReactElement)({ question: QUESTION, name: "Dylan" });
const all = (node: unknown): React.ReactElement<any>[] => {
  if (!React.isValidElement(node)) return Array.isArray(node) ? node.flatMap(all) : [];
  const el = node as React.ReactElement<any>;
  return [el, ...React.Children.toArray(el.props.children).flatMap(all)];
};
const byTestId = (id: string) => all(tree()).find((el) => el.props["data-testid"] === id)!;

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

describe("wiring (source pins)", () => {
  const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
  const ctx = strip(readFileSync(path.join(SRC, "context/ArborContext.tsx"), "utf8"));
  const coach = strip(readFileSync(path.join(SRC, "components/tabs/CoachTab.tsx"), "utf8"));
  it("chat and council: trial_ended appends the card instead of opening the modal", () => {
    expect(ctx).toMatch(/errData\?\.upgrade\?\.feature === "trial_ended"\) \{\s*setChatMessages\(\(prev\) => appendTrialEndedAsk\(/);
    expect(ctx).toMatch(/err instanceof PaywallError && err\.feature === "trial_ended"\) \{\s*setChatMessages\(\(prev\) => appendTrialEndedAsk\(/);
  });
  it("the card is never saved with the conversation", () => {
    expect(ctx).toContain('messages: chatMessages.filter((m) => m.kind !== "trialEndedAsk").slice(-30)');
  });
  it("the thread draws the card only while access has ended, and the Right-now badge on a marked answer", () => {
    expect(coach).toContain('const trialAsk = accessEnded ? threadMessages.find((m) => m.kind === "trialEndedAsk") ?? null : null;');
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
