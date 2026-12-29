/** B-SHELL-36 supersedes the four-step summary / B-SHELL-08 model answer. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialFirstRunState, firstRunCard, FirstRunController } from "../../lib/onboardingFirstRun";
import { DOMAIN_IDS } from "../../lib/domains/registry";
import { translate } from "../../lib/i18n";
import { HARD_MOMENT_PILOT } from "../../content/pilotRelease";
const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", buttons: [] as Record<string, any>[], inputs: [] as Record<string, any>[] }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../context/ProfileContext", () => ({ useProfile: () => ({ profiles: [], isCurrentSession: () => true, addChild: vi.fn(), updateChild: vi.fn(), setActiveChild: vi.fn() }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "owner" } }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => { throw new Error("Pre-shell must not require ArborProvider"); } }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, error: false, upsert: vi.fn() }) }));
vi.mock("../../lib/analytics", () => ({ track: vi.fn() }));
vi.mock("../../lib/kpiEvents", () => ({ trackOnboardingCompleted: vi.fn() }));
vi.mock("../billing/LegalLinks", () => ({ LegalLinks: () => <span>Privacy · Terms · Support</span> }));
vi.mock("../ui/SpeakButton", () => ({ SpeakButton: () => null }));
vi.mock("../behaviors/HardMomentsSection", () => ({ HardMomentGuideContent: ({ card }: { card: { escalation: { en: string; he: string } } }) => <p>{card.escalation[state.lang]}</p> }));
const capture = vi.hoisted(() => (type: unknown, props: any) => {
  if (type === "button") state.buttons.push(props);
  if (type === "input" || type === "textarea" || type === "select") state.inputs.push(props);
});
vi.mock("react/jsx-runtime", async original => {
  const real = await original<typeof import("react/jsx-runtime")>();
  return { ...real, jsx: (...args: Parameters<typeof real.jsx>) => { capture(args[0], args[1]); return real.jsx(...args); }, jsxs: (...args: Parameters<typeof real.jsxs>) => { capture(args[0], args[1]); return real.jsxs(...args); } };
});
vi.mock("react/jsx-dev-runtime", async original => {
  const real = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...real, jsxDEV: (...args: Parameters<typeof real.jsxDEV>) => { capture(args[0], args[1]); return real.jsxDEV(...args); } };
});
import OnboardingFlow, { StepChild, StepDomains, StepReady, ONBOARDING_CHOICES } from "./OnboardingFlow";
import { SignInSituation, SituationExampleReview } from "./SituationFirst";
import { captureTrialEntry } from "../../lib/trialEntry";
import { UrgentSupport } from "../safety/UrgentSupport";
import { StepFirstAnswer } from "./StepFirstAnswer";
import { StepNotice } from "./StepNotice";
import { TalkProfilePanel } from "./TalkProfilePanel";
import { firstAnswer, firstNoticePicks } from "../../lib/onboardingFirstAnswer";
import { FIRST_TOPICS, topicChoice, type FirstTopic } from "../../lib/onboardingFirstRun";
const NOW = new Date("2026-10-09T12:00:00Z");
// Arbor 2.0 H10: these cases pin the talk path (worry → readback → starts);
// the tap path (H11) has its own cases below.
const base = () => ({ ...initialFirstRunState(), mode: "talk" as const, name: "Noa", birthMonth: "2022-04", languages: ["English"], consent: true });
const nothing = () => {};
const escapedText = (text: string) => renderToStaticMarkup(<span>{text}</span>).slice(6, -7);
function expectCompleteUrgentAlert(html: string, lang: "en" | "he") {
  expect(html.match(/role="alert"/g)).toHaveLength(1);
  const alert = html.match(/<(div|aside)\b[^>]*role="alert"[^>]*>([\s\S]*?)<\/\1>/)?.[2];
  expect(alert).toBeDefined();
  for (const key of ["elev.safety.crisis.danger", "screen.safetyNote"]) {
    expect(alert!.split(escapedText(translate(lang, key))).length - 1).toBe(1);
  }
  expect([...alert!.matchAll(/href="(tel:[^"]+)"/g)].map(match => match[1])).toEqual(["tel:1201", "tel:101", "tel:100", "tel:118"]);
}
const flow = readFileSync(new URL("./OnboardingFlow.tsx", import.meta.url), "utf8");
beforeEach(() => { state.lang = "en"; state.buttons = []; state.inputs = []; vi.useFakeTimers(); vi.setSystemTime(NOW); vi.stubGlobal("fetch", vi.fn(() => { throw new Error("First run must stay local"); })); });
afterEach(() => { expect(globalThis.fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("three-step authored first run", () => {
  it("a landing moment opens on that situation, before the child’s name", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    captureTrialEntry("?entry=landing&start=trial&lang=en&moment=bedtime&kept=1", NOW.getTime());
    const html = renderToStaticMarkup(<OnboardingFlow />);
    expect(html).toContain('data-testid="onboarding-situation"');
    expect(html).toContain("Let them choose the last chapter.");
    expect(html).toContain("Which story shall we read before our goodnight hug?");
    expect(html).toContain("An illustration, not something your child did.");
    expect(html).not.toContain('data-testid="onboarding-about"');
    expect(html).toContain('aria-valuemax="4"');
    state.lang = "he";
    const hebrew = renderToStaticMarkup(<OnboardingFlow />);
    expect(hebrew).toContain("תנו להם לבחור את הסיפור האחרון.");
    expect(hebrew).toContain("זו המחשה");
  });
  it("sign-in names the chosen moment, and the example review uses the memory register", () => {
    const signIn = renderToStaticMarkup(<SignInSituation moment="feelings" kept />);
    expect(signIn).toContain('data-testid="signin-situation"');
    expect(signIn).toContain("You’re signing in to start with a big feeling.");
    expect(signIn).toContain("not a record of your child");
    const review = renderToStaticMarkup(<SituationExampleReview name="Noa" moment="play" phase="pending" busy={false} onRemember={nothing} onLeave={nothing} onContinue={nothing} />);
    expect(review).toContain('data-testid="onboarding-example-review"');
    expect(review).toContain("invented a rhythm");
    expect(review).toContain(">Remember<");
    expect(review).toContain(">Not this<");
    expect(review).toContain("Noa");
  });
  it("a fresh signed-in root starts About, four progress dots, no welcome/tool tour", () => {
    const html = renderToStaticMarkup(<OnboardingFlow />);
    expect(html).toContain('data-testid="onboarding-about"'); expect(html).toContain('aria-valuemax="4"');
    expect(html).not.toContain("onboarding-promise-card"); // The step bar's own label ("Step 1 of 4") is not the old tour's counter.
    expect(html.replace(translate("en", "ob.progress.step", { step: 1, total: 4 }), "")).not.toMatch(/First steps|1 of 4|Create.*comic|demo/i);
    expect(state.inputs.find(input => input["data-testid"] === "onboarding-name")?.value).toBe("");
    expect(html).not.toContain("onboarding-birth-year");
  });
  it.each(["en", "he"] as const)("Continue is disabled until a birth month is supplied (%s)", lang => {
    state.lang = lang; const s = { ...base(), birthMonth: "" };
    const html = renderToStaticMarkup(<StepChild state={s} onEdit={nothing} onNext={nothing} />);
    expect(html).toContain('inputMode="numeric"'); expect(html).toContain('onboarding-birth-month'); expect(html).not.toContain('type="range"');
    expect(state.buttons.find(button => button.className === "first-run-primary")?.disabled).toBe(true);
    state.buttons = []; renderToStaticMarkup(<StepChild state={base()} onEdit={nothing} onNext={nothing} />);
    expect(state.buttons.find(button => button.className === "first-run-primary")?.disabled).toBe(false);
  });
  it("actual month, languages and consent controls call the supplied editor", () => {
    const edit = vi.fn(); renderToStaticMarkup(<StepChild state={{ ...base(), languages: [] }} onEdit={edit} onNext={nothing} />);
    state.inputs.find(input => input["data-testid"] === "onboarding-birth-year")!.onChange({ target: { value: "2023" } });
    state.buttons.find(button => button["data-language"] === "Hebrew")!.onClick();
    state.inputs.find(input => input.type === "checkbox")!.onChange({ target: { checked: true } });
    expect(edit.mock.calls).toEqual([[{ birthMonth: "2023-04" }], [{ languages: ["Hebrew"] }], [{ consent: true }]]);
  });
  it.each(["en", "he"] as const)("the worry screen has ten registry-backed multi-select tiles (%s)", lang => {
    state.lang = lang; const edit = vi.fn(); const html = renderToStaticMarkup(<StepDomains state={base()} onWorry={edit} onNext={nothing} />);
    expect(ONBOARDING_CHOICES).toEqual([...DOMAIN_IDS, "hard-moment", "nothing"]);
    expect((html.match(/data-choice=/g) ?? [])).toHaveLength(10); expect(html).not.toContain("elev.domains.");
    expect((html.match(/aria-pressed="true"/g) ?? [])).toHaveLength(1);
    state.buttons.find(button => button["data-choice"] === "talking")!.onClick();
    expect(edit).toHaveBeenCalledWith({ choice: "talking", choices: ["talking"], hardMomentId: "", quote: "" });
    // B-SHELL-39: the describe field (2,000 characters) replaced the one-line field.
    state.inputs.find(input => input.maxLength === 2000)!.onChange({ target: { value: "My words" } }); expect(edit).toHaveBeenLastCalledWith({ words: "My words" });
  });
  it.each(["en", "he"] as const)("an area card has one primary accept, with no replay or model answer (%s)", lang => {
    state.lang = lang; const s = base(); s.worry.choice = "thinking"; const submit = vi.fn();
    const html = renderToStaticMarkup(<StepReady state={s} card={firstRunCard(s, lang, NOW)} onWorry={nothing} onSubmit={submit} ready />);
    // Arbor 2.0 H10: the card is one of the pre-ticked starts (card + portrait
    // here, no routine for Thinking); still exactly one filled primary.
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
    expect(html).toContain(translate(lang, "ob.starts.go", { n: 2 }));
    expect(state.buttons.filter(button => button["aria-pressed"] !== undefined)).toHaveLength(2);
    expect(state.buttons.every(button => button["aria-pressed"] === undefined || button["aria-pressed"] === true)).toBe(true);
    state.buttons.find(button => button.className === "first-run-primary")!.onClick(); expect(submit).toHaveBeenCalledOnce();
    expect(html).not.toMatch(/demo|AI-powered|1 of 4/i);
  });
  it.each(["en", "he"] as const)("selection has a visible check as well as aria-pressed (%s)", lang => {
    state.lang = lang;
    // Arbor 2.0 H11: the tap screen's pressed topic carries the same check.
    const tap = { ...base(), mode: "tap" as const, worry: { ...base().worry, topic: "sleep" as const } };
    for (const view of [<StepChild state={tap} onEdit={nothing} onNext={nothing} />, <StepDomains state={base()} onWorry={nothing} onNext={nothing} />]) {
      const html = renderToStaticMarkup(view);
      const selected = html.match(/<button[^>]*aria-pressed="true"[^>]*>[\s\S]*?<\/button>/g) ?? [];
      expect(selected).toHaveLength(1);
      expect(selected[0]).toContain('data-selection-check=""');
      expect(selected[0]).toContain('aria-hidden="true"');
      expect(selected[0]).toContain('>check</span>');
    }
  });
  it("hard-moment preview keeps pilot disclosure and escalation verbatim; expiry becomes Feelings", () => {
    const s = base(); s.worry = { ...s.worry, choice: "hard-moment", hardMomentId: "tantrum" };
    const card = firstRunCard(s, "en", NOW); const html = renderToStaticMarkup(<StepReady state={s} card={card} onWorry={nothing} onSubmit={nothing} ready />);
    expect(html).toContain("not had individual clinical review"); expect(html).toContain('data-testid="onboarding-escalation"');
    expect(html).toContain(card.guide!.escalation.en.replace(/'/g, "&#x27;"));
    const expired = firstRunCard(s, "en", new Date(HARD_MOMENT_PILOT.expiresAt));
    const fallback = renderToStaticMarkup(<StepReady state={s} card={expired} onWorry={nothing} onSubmit={nothing} ready />);
    expect(fallback).toContain("Feelings &amp; behaviour"); expect(fallback).not.toContain("Pilot guide");
  });
  it("urgent language shows immediate human support before advancing, with no delayed 'try today' CTA", () => {
    const s = base(); s.worry.words = "he wants to hurt himself";
    expect(renderToStaticMarkup(<StepDomains state={s} onWorry={nothing} onNext={nothing} />)).toContain('href="tel:101"');
    state.buttons = []; const html = renderToStaticMarkup(<StepReady state={s} card={firstRunCard(s, "en", NOW)} onWorry={nothing} onSubmit={nothing} ready />);
    expect(html).not.toContain("I'll try it today"); expect(html).toContain("emergency services");
  });
  it.each(["en", "he"] as const)("urgent instructions appear once with every existing help target (%s)", lang => {
    state.lang = lang; const s = base(); s.worry.words = "he wants to hurt himself";
    const card = firstRunCard(s, lang, NOW);
    expect(card.urgent).toBe(true);
    const escape = (text: string) => renderToStaticMarkup(<span>{text}</span>).slice(6, -7);
    const ready = renderToStaticMarkup(<StepReady state={s} card={card} onWorry={nothing} onSubmit={nothing} ready />);
    expect(ready).toContain(`<p class="first-run-notice" dir="auto">${escape(card.notice)}</p>`);
    // The worry screen and shared default (including Now) must retain their own instructions.
    for (const html of [ready, renderToStaticMarkup(<StepDomains state={s} onWorry={nothing} onNext={nothing} />), renderToStaticMarkup(<UrgentSupport />)]) {
      expectCompleteUrgentAlert(html, lang);
      for (const key of ["elev.safety.crisis.danger", "screen.safetyNote"]) {
        expect(html.split(escape(translate(lang, key))).length - 1).toBe(1);
      }
      expect([...html.matchAll(/href="(tel:[^"]+)"/g)].map(match => match[1])).toEqual(["tel:1201", "tel:101", "tel:100", "tel:118"]);
      for (const [id, number] of [["il_eran", "1201"], ["il_mda", "101"], ["il_police", "100"], ["il_welfare", "118"]]) {
        expect(html).toContain(`${escape(translate(lang, `elev.safety.helpline.${id}`))} · ${number}</a>`);
      }
    }
  });
  it.each(["en", "he"] as const)("an in-place step-3 Talking quote edit introduces one complete urgent alert (%s)", async lang => {
    state.lang = lang;
    const c = new FirstRunController(null, { addChild: async input => ({ ...input, id: "new" }), updateChild: async () => true, accept: async () => {}, lang: () => lang, now: () => NOW }); c.setMode("talk");
    c.edit({ name: "Noa", birthMonth: "2022-04", languages: ["English"], consent: true });
    await c.next(); c.worry({ choice: "talking", quote: "ball" }); await c.next();
    const render = () => {
      state.inputs = [];
      return renderToStaticMarkup(<StepReady state={c.snapshot()} card={firstRunCard(c.snapshot(), lang, NOW)} onWorry={patch => c.worry(patch)} onSubmit={nothing} ready />);
    };
    expect(c.snapshot().step).toBe(3);
    expect(render()).not.toContain('role="alert"');
    state.inputs.find(input => input.maxLength === 160)!.onChange({ target: { value: "I want to hurt myself" } });
    expect(c.snapshot().step).toBe(3);
    const urgent = render(); expectCompleteUrgentAlert(urgent, lang);
    for (const key of ["elev.safety.crisis.danger", "screen.safetyNote"]) {
      expect(urgent.split(escapedText(translate(lang, key))).length - 1).toBe(1);
    }
    state.inputs.find(input => input.maxLength === 160)!.onChange({ target: { value: "ball" } });
    expect(render()).not.toContain('role="alert"'); expect(c.snapshot().step).toBe(3);
  });
  it("a cold/erroring action collection keeps acceptance disabled", () => {
    const s = base(); renderToStaticMarkup(<StepReady state={s} card={firstRunCard(s, "en", NOW)} onWorry={nothing} onSubmit={nothing} ready={false} />);
    expect(state.buttons[0].disabled).toBe(true);
  });
  it.each(["en", "he"] as const)("a dangerous Talking quote replaces ordinary say-back and helper copy (%s)", lang => {
    state.lang = lang; const s = base(); s.worry.choice = "talking"; s.worry.quote = "I want to hurt myself";
    const html = renderToStaticMarkup(<StepReady state={s} card={firstRunCard(s, lang, NOW)} onWorry={nothing} onSubmit={nothing} ready />);
    expect(html).toContain('data-testid="onboarding-urgent-support"'); expect(html).toContain('href="tel:101"');
    expect(html).not.toContain(translate(lang, "ob.first.whyQuote"));
    expect(state.buttons[0].children).toBe(translate(lang, "ob.step.continue"));
  });
  it("source guard: no first-run API, coach seed, comic generation or journey mutation", () => {
    expect(flow).not.toMatch(/import.*(?:lib\/api|firstComic|onboardingJourney)|prewarmFirstComic\(|markWowPending\(|setCoachSeed\(/);
    expect(readFileSync(new URL("../../lib/onboardingFirstRun.ts", import.meta.url), "utf8")).not.toMatch(/fetch\(|api\.|\/chat/);
    const wow = readFileSync(new URL("../onboarding/WowOnboarding.tsx", import.meta.url), "utf8");
    expect(wow).toContain("export function WowOnboarding() { return null; }");
    const shell = readFileSync(new URL("../layout/Shell.tsx", import.meta.url), "utf8"); expect(shell).toContain("<WowOnboarding />");
    const now = readFileSync(new URL("../companion/NowView.tsx", import.meta.url), "utf8"); expect(now).not.toContain("FirstStepsRail");
    const modules = readFileSync(new URL("../overview/todayModules.ts", import.meta.url), "utf8"); expect(modules).not.toMatch(/rail\??\s*:/);
  });
  it("controller callbacks behind the actual fields retain edits while going backward", async () => {
    const c = new FirstRunController(null, { addChild: async input => ({ ...input, id: "new" }), updateChild: async () => true, accept: async () => {}, lang: () => "en", now: () => NOW }); c.setMode("talk");
    c.edit({ name: "Noa", birthMonth: "2022-04", languages: ["English"], consent: true });
    renderToStaticMarkup(<StepChild state={c.snapshot()} onEdit={patch => c.edit(patch)} onNext={() => c.next()} />);
    await state.buttons.find(button => button.className === "first-run-primary")!.onClick();
    state.buttons = []; renderToStaticMarkup(<StepDomains state={c.snapshot()} onWorry={patch => c.worry(patch)} onNext={() => c.next()} />);
    state.buttons.find(button => button["data-choice"] === "body")!.onClick(); await state.buttons.find(button => button.className === "first-run-primary")!.onClick();
    expect(c.snapshot().step).toBe(3); c.back(); expect(c.snapshot().worry.choice).toBe("body"); c.back(); expect(c.snapshot().birthMonth).toBe("2022-04");
  });
});

describe("Arbor 2.0 sign-up screens (H10/H11)", () => {
  const tapState = (topic?: FirstTopic) => ({ ...base(), mode: "tap" as const, name: "Dylan",
    worry: { ...base().worry, ...(topic ? { topic, choice: topicChoice(topic), choices: [topicChoice(topic)] } : {}) } });
  it.each(["en", "he"] as const)("H11 first screen: five topics, a name, one filled button, a door to talk (%s)", lang => {
    state.lang = lang; const onMode = vi.fn(), onNext = vi.fn(), onPart = vi.fn();
    const html = renderToStaticMarkup(<StepChild state={tapState()} onEdit={nothing} onNext={onNext} onPart={onPart} onTopic={nothing} onMode={onMode} />);
    expect((html.match(/data-topic=/g) ?? [])).toHaveLength(FIRST_TOPICS.length);
    expect(html).toContain(escapedText(translate(lang, "ob.tap.title"))); expect(html).toContain('data-testid="onboarding-name"');
    // 29 Dec 2026: the birthday and consent wait for the second screen.
    for (const later of ["onboarding-birthday", "onboarding-consent"]) expect(html).not.toContain(`data-testid="${later}`);
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
    expect(state.buttons.find(button => button.className === "first-run-primary")?.disabled).toBe(true);
    state.buttons.find(button => button["data-testid"] === "onboarding-mode-talk")!.onClick(); expect(onMode).toHaveBeenCalledWith("talk");
    state.buttons = []; renderToStaticMarkup(<StepChild state={{ ...tapState("sleep"), name: "  " }} onEdit={nothing} onNext={onNext} onPart={onPart} />);
    expect(state.buttons.find(button => button.className === "first-run-primary")?.disabled).toBe(true);
    // Topic and name are enough to continue; consent is not asked yet and nothing is created here.
    state.buttons = []; renderToStaticMarkup(<StepChild state={{ ...tapState("sleep"), birthMonth: "", consent: false }} onEdit={nothing} onNext={onNext} onPart={onPart} />);
    const go = state.buttons.find(button => button.className === "first-run-primary")!;
    expect(go.disabled).toBe(false); go.onClick(); expect(onPart).toHaveBeenCalledWith("birthday"); expect(onNext).not.toHaveBeenCalled();
  });
  it.each(["en", "he"] as const)("H11 second screen: the birthday and consent, one filled button (%s)", lang => {
    state.lang = lang;
    const html = renderToStaticMarkup(<StepChild state={tapState("sleep")} part="birthday" onEdit={nothing} onNext={nothing} />);
    expect(html).toContain(escapedText(translate(lang, "ob.tap.birthdayTitle", { name: "Dylan" }))); expect(html).toContain(escapedText(translate(lang, "ob.tap.allWeAsk")));
    expect(html).not.toContain("data-topic="); expect(html).not.toContain('data-testid="onboarding-name"');
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
    // JOURNEY-12 ("two fields, one tap"): one Birthday field, languages deferred to after
    // the first answer, and consent one affirmative line by the button (still a checkbox, never pre-ticked).
    expect(html).not.toContain('data-testid="onboarding-languages-line"'); expect(html).not.toContain("data-language=");
    expect((html.match(/data-testid="onboarding-birthday"/g) ?? [])).toHaveLength(1);
    expect(html).toContain(escapedText(translate(lang, "ob.first.birthday")));
    expect(html).not.toContain('class="first-run-hint">' + escapedText(translate(lang, "ob.first.birthHint")));
    expect(html).toContain('data-testid="onboarding-consent-line"');
    expect(html).toContain(escapedText(translate(lang, "ob.consent.short", { name: "Dylan" })));
    expect(html).not.toContain(escapedText(translate(lang, "ob.consent.controller")));
    const consentBox = state.inputs.find(input => input["data-testid"] === "onboarding-consent");
    expect(consentBox?.type).toBe("checkbox"); expect(consentBox?.checked).toBe(true);
    expect(state.buttons.find(button => button.className === "first-run-primary")?.disabled).toBe(false);
  });
  it("JOURNEY-12: the tap path's one-line consent still gates Continue and records the tick", () => {
    const edit = vi.fn();
    renderToStaticMarkup(<StepChild state={{ ...tapState("mornings"), consent: false }} part="birthday" onEdit={edit} onNext={nothing} />);
    expect(state.buttons.find(button => button.className === "first-run-primary")?.disabled).toBe(true);
    const box = state.inputs.find(input => input["data-testid"] === "onboarding-consent")!;
    expect(box.checked).toBe(false);
    box.onChange({ target: { checked: true } }); expect(edit).toHaveBeenLastCalledWith({ consent: true });
    state.inputs.find(input => input["data-testid"] === "onboarding-birth-month")!.onChange({ target: { value: "03" } });
    expect(edit).toHaveBeenLastCalledWith({ birthMonth: "2022-03" });
  });
  it.each(["en", "he"] as const)("H10 hello: Arbor's words, Talk or Type, the who turn, no topic needed (%s)", lang => {
    state.lang = lang; const onVoice = vi.fn();
    const html = renderToStaticMarkup(<StepChild state={base()} onEdit={nothing} onNext={nothing} voice onVoice={onVoice} />);
    expect(html).toContain('data-testid="onboarding-talk"'); expect(html).toContain(escapedText(translate(lang, "ob.talk.who")));
    expect(html).not.toContain("data-topic=");
    state.buttons.find(button => button["data-testid"] === "onboarding-talk-type")!.onClick(); expect(onVoice).toHaveBeenCalledWith(false);
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
  });
  it.each(["en", "he"] as const)("H11 first answer: one filled button and Save it for later, for every topic (%s)", lang => {
    state.lang = lang;
    for (const topic of FIRST_TOPICS) {
      state.buttons = []; const onKeep = vi.fn(), s = { ...tapState(topic), step: 2 as const };
      const answer = firstAnswer(s, lang, NOW);
      const html = renderToStaticMarkup(<StepFirstAnswer state={s} answer={answer} onKeep={onKeep} ready />);
      expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
      expect(html).toContain(escapedText(translate(lang, "ob.answer.general", { name: "Dylan" })));
      expect(html).not.toMatch(/\bPlus\b|פלוס/);
      state.buttons.find(button => button.className === "first-run-primary")!.onClick(); expect(onKeep).toHaveBeenLastCalledWith(answer.kept);
      state.buttons.find(button => button["data-testid"] === "onboarding-answer-later")!.onClick(); expect(onKeep).toHaveBeenLastCalledWith("none");
    }
  });
  it.each(["en", "he"] as const)("JOURNEY-02 first answer anatomy: eyebrow, going-on headline, violet Try this (first filled), no card box (%s)", lang => {
    state.lang = lang;
    const s = { ...tapState("mornings"), step: 2 as const };
    const answer = firstAnswer(s, lang, NOW);
    const html = renderToStaticMarkup(<StepFirstAnswer state={s} answer={answer} onKeep={nothing} ready />);
    expect(html).not.toContain("first-run-authored-card");
    expect(html).toContain('data-testid="onboarding-answer-eyebrow"');
    expect(html).toMatch(/<h2 class="first-run-hd" data-tone="going">/);
    expect(html).toMatch(new RegExp(`<h1 class="first-run-going"[^>]*>${escapedText(answer.going!).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</h1>`));
    expect(html).toMatch(/<h2 class="first-run-hd" data-tone="try">/);
    expect((html.match(/data-first="true"/g) ?? [])).toHaveLength(1);
    // Feelings carries a reviewed say line: the teal Say this panel.
    const f = { ...tapState("feelings"), step: 2 as const };
    const feel = firstAnswer(f, lang, NOW);
    const feelHtml = renderToStaticMarkup(<StepFirstAnswer state={f} answer={feel} onKeep={nothing} ready />);
    if (feel.say) { expect(feelHtml).toMatch(/data-tone="say"/); expect(feelHtml).toContain('data-testid="onboarding-answer-say"'); }
    expect(feelHtml).not.toMatch(/%|percentile|score|ציון/i);
  });
  it.each(["en", "he"] as const)("JOURNEY-03 the portrait opens: '{name}'s portrait · day 1', the ring with the name and one pencil leaf per pick, read-only (%s)", lang => {
    state.lang = lang; const s = { ...tapState("words"), step: 3 as const }; s.worry.kept = "card";
    const picks = firstNoticePicks("words", 40);
    const html = renderToStaticMarkup(<StepNotice state={s} picks={picks} receipt={translate(lang, "ob.kept.card")} onDone={nothing} ready extra={<p data-testid="extra-line" />} />);
    expect(html).toContain(escapedText(translate(lang, "ob.notice.portrait", { name: "Dylan" })));
    const portrait = html.slice(html.indexOf('data-testid="onboarding-portrait"'), html.indexOf("</figure>"));
    expect(portrait).toContain(">Dylan</text>");
    expect((portrait.match(/<path [^>]*data-domain=/g) ?? [])).toHaveLength(picks.length);
    expect(portrait).not.toMatch(/<button|%|\d+\s*\/\s*\d+/);
    expect(html).toContain('data-testid="extra-line"');
  });
  it.each(["en", "he"] as const)("H11 notice: three pencil leaves, the receipt with Undo, Done for today (%s)", lang => {
    state.lang = lang; const s = { ...tapState("words"), step: 3 as const }; s.worry.kept = "card";
    const undo = vi.fn(), done = vi.fn();
    const html = renderToStaticMarkup(<StepNotice state={s} picks={firstNoticePicks("words", 40)} receipt={translate(lang, "ob.kept.card")} onUndo={undo} onDone={done} ready />);
    expect((html.match(/class="ds-pencil"/g) ?? [])).toHaveLength(3);
    expect(html).not.toMatch(/%|percentile|אחוזון|behind|מאחור/);
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
    state.buttons.find(button => button["data-testid"] === "onboarding-kept-undo")!.onClick(); expect(undo).toHaveBeenCalledOnce();
    state.buttons.find(button => button.className === "first-run-primary")!.onClick(); expect(done).toHaveBeenCalledOnce();
  });
});

describe("Arbor 2.0 H10: the profile building beside the talk", () => {
  const rows = [
    { id: "r0-a", kind: "interest" as const, text: "Trains", quote: "loves trains", op: "add" as const, keep: true, round: 0 },
    { id: "r0-b", kind: "worry" as const, text: "Hard mornings", quote: "mornings are hard", op: "add" as const, keep: false, round: 0 },
  ];
  it.each(["en", "he"] as const)("drafted rows are pencil; once kept, only the kept rows show, counted (%s)", lang => {
    state.lang = lang;
    const drafting = { ...base(), describe: { ...base().describe, status: "ready" as const, items: rows } };
    const pencil = renderToStaticMarkup(<TalkProfilePanel state={drafting} />);
    expect((pencil.match(/class="ds-pencil"/g) ?? [])).toHaveLength(2);
    expect(pencil).toContain(escapedText(translate(lang, "ob.talk.profile", { name: "Noa", n: 0 })));
    const kept = renderToStaticMarkup(<TalkProfilePanel state={{ ...drafting, describe: { ...drafting.describe, status: "kept" } }} />);
    expect(kept).not.toContain("ds-pencil"); expect(kept).toContain("Trains"); expect(kept).not.toContain("Hard mornings");
    expect(kept).toContain(escapedText(translate(lang, "ob.talk.profile", { name: "Noa", n: 1 })));
    expect(kept).not.toMatch(/People|Care|אנשים|טיפול/);
  });
});
