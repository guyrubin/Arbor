import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useProfile } from "../../context/ProfileContext";
import { useLanguage } from "../../context/LanguageContext";
import { useAuth } from "../../context/AuthContext";
import { findIncompleteOnboardingChild } from "../../lib/onboardingGate";
import { clearVerifySent, subscribeVerifySent, verifySentPending } from "../../lib/signupNotice";
import { ageMonthsFromBirthMonth, isoDateOf } from "../../lib/childAge";
import { DOMAIN_IDS } from "../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../lib/domains/icons";
import { useChildCollection } from "../../hooks/useChildCollection";
import { acceptTodayAction } from "../../actionLoop/accept";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { choiceName, onboardingChoices, toggleOnboardingChoice, firstRunCard, firstRunAgeMonths, FirstRunController, validAbout, FIRST_TOPICS, isFirstTopic, type FirstAnswerKept, type FirstRunOpening, type FirstRunState, type FirstRunCard, type OnboardingChoice, type FirstTopic, type FirstRunMode } from "../../lib/onboardingFirstRun";
import { availableHardMomentCards } from "../../content/selectCards";
import { locText, escalationText } from "../../content/hardMomentSurface";
import { renderSayThis } from "../../content/hardMomentCards";
import { hardMomentPilotText } from "../../content/hardMomentPilotText";
import { hardMomentPublication } from "../../content/pilotRelease";
import { HardMomentGuideContent } from "../behaviors/HardMomentsSection";
import { trackOnboardingCompleted } from "../../lib/kpiEvents";
import { LegalLinks } from "../billing/LegalLinks";
import { readTrialEntry, clearSituationKept, type SituationMoment } from "../../lib/trialEntry";
import { decideLandingExample, proposeLandingExample } from "../../lib/situationExample";
import { SituationExampleReview, SituationFirst, createSituationShell } from "./SituationFirst";
import { Icon } from "../ui/Icon";
import { ArborMark } from "../ui/ArborMark";
import { languageName } from "../../lib/languageName";
import { localized, type Routine } from "../../lib/routines";
import { routineIdOfPlan, routineToPlan } from "../../lib/routineTemplates";
import { firstAnswer, firstNoticePicks, talkRoutine } from "../../lib/onboardingFirstAnswer";
import { StepFirstAnswer } from "./StepFirstAnswer";
import { StepNotice } from "./StepNotice";
import { TalkProfilePanel } from "./TalkProfilePanel";
import { FamilyOpening, FAMILY_PHASE_STEP, type FamilyPhase } from "./FamilyOpening";
import { familyFirstEnabled } from "../../lib/familyFirst";
import type { ActionPlan } from "../../types";
import "./onboardingFirstRun.css";
import { DoorArt } from "./DoorArt";
import { screenForImmediateEscalation } from "../../safety/escalation";
import { speechSupported } from "../../lib/speech";

import { UrgentSupport } from "../safety/UrgentSupport";
import DescribeChild from "../describe/DescribeChild";
import DescribeReadback from "../describe/DescribeReadback";
import DescribeThread from "../describe/DescribeThread";
import { describeServices, primeQuestionVoice, type QuestionVoice } from "../../lib/describeChildClient";
import type { DescribeSession } from "../../lib/describeChild";
import type { ChildProfile } from "../../types";

const LANGUAGES = ["Hebrew", "English", "Arabic", "Russian", "French", "Other"];
export const ONBOARDING_CHOICES: readonly OnboardingChoice[] = [...DOMAIN_IDS, "hard-moment", "nothing"];


/** H09/H10: the two openings on the first screen (AB-Onboard-Family: "chosen
 * on the same first screen as the child one"). The family opening is released
 * (familyFirstEnabled, Release 2); closed again, there is nothing to choose. */
export function OnboardingOpening({ opening, onOpening, disabled }: { opening: FirstRunOpening; onOpening: (opening: FirstRunOpening) => void; disabled?: boolean }) {
  const { t } = useLanguage();
  if (!familyFirstEnabled()) return null;
  return <div className="first-run-segmented first-run-segmented-open" role="group" aria-label={t("ob.open.label")} data-testid="onboarding-opening">
    {(["child", "family"] as const).map(value => <button type="button" key={value} aria-pressed={opening === value} disabled={disabled}
      onClick={() => onOpening(value)} data-opening={value}><Icon name={value === "child" ? "child_care" : "groups"} size={18} /><span>{t(`ob.open.${value}`)}</span></button>)}
  </div>;
}

/** Which of the tap path's two opening screens shows. Nothing is written before the second one is agreed. */
export type AboutPart = "topic" | "birthday";

/** Flow-only UI state outside React state (the flow's tests drive it as a
 * plain function): talk/type, the ticked starts and the routine written. */
interface FlowUi { familyPhase: FamilyPhase;
  /** The tap path's first step is two screens (29 Dec 2026): topic and name, then birthday and consent. */
  aboutPart: AboutPart; voice: boolean; starts: TalkStarts;
  /** The one routine plan this session wrote, and the routine board it came
   *  from: a different routine, a Back or another keep removes it first. */
  routinePlanId: string | null; routineId: string | null; routineTitle: string; failed: boolean; prefilled: boolean }
function createFlowUi() {
  // H10: "Talk to Arbor" leads with the mic where the device can listen;
  // without device speech it opens on "Type instead".
  let value: FlowUi = { familyPhase: "share", aboutPart: "topic", voice: speechSupported(), starts: { routine: true, card: true, portrait: true }, routinePlanId: null, routineId: null, routineTitle: "", failed: false, prefilled: false };
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    patch: (next: Partial<FlowUi>) => { value = { ...value, ...next }; listeners.forEach(fn => fn()); },
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}

/** The epoch a routine plan's id ends with (`plan-routine-<id>-<ms>`); newest first. */
const routineWrittenAt = (plan: Pick<ActionPlan, "id">) => Number(plan.id.slice(plan.id.lastIndexOf("-") + 1)) || 0;

const uiLanguage = (uiLang: string) => uiLang === "he" ? "Hebrew" : "English";

/** Name, birth month and year, languages and consent: the same fields on the
 * tap and talk paths. H11: languages collapse to one line, prefilled from the
 * screen's language; "Change" opens the existing chips in place (a bilingual
 * family adds the second language in one tap).
 *
 * JOURNEY-12 (AB-Onboard step 1, "two fields, one tap"): `compact` (the tap
 * path and the family opening) shows one "Birthday" field (month and year in
 * one box), defers languages (prefilled from the screen's language; the tap
 * path changes them after the first answer) and keeps guardian consent as one
 * affirmative, recorded line by the button: the checkbox still gates Continue
 * (validAbout), it is never pre-ticked and never dropped. */
export function AboutFields({ state, onEdit, nameLabel, compact = false, only }: { state: FirstRunState; onEdit: FirstRunController["edit"]; nameLabel: string; compact?: boolean;
  /** Compact only: one of the two fields, for the tap path's two screens. */ only?: "name" | "birthday" }) {
  const { t, uiLang } = useLanguage();
  const [year = "", month = ""] = state.birthMonth.split("-");
  const age = ageMonthsFromBirthMonth(state.birthMonth);
  const invalidBirth = year.length === 4 && !!month && (age === null || age >= 156);
  const birth = <>
    <label className="first-run-field"><span className="sr-only">{t("ob.first.month")}</span><select value={month} required data-testid="onboarding-birth-month"
      onChange={e => onEdit({ birthMonth: `${year}-${e.target.value}` })}>
      <option value="">{compact ? t("ob.first.monthShort") : t("ob.first.chooseMonth")}</option>
      {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>
        {new Intl.DateTimeFormat(uiLang, { month: "long" }).format(new Date(2020, i, 1))}
      </option>)}
    </select></label>
    <label className="first-run-field"><span className="sr-only">{t("ob.first.year")}</span><input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
      value={year} placeholder={t("ob.first.yearPlaceholder")} required data-testid="onboarding-birth-year" aria-invalid={invalidBirth}
      onChange={e => onEdit({ birthMonth: `${e.target.value.replace(/\D/g, "").slice(0, 4)}-${month}` })} /></label>
  </>;
  if (compact) return <>
    {only !== "birthday" && <label className="first-run-field">{nameLabel}<input autoComplete="off" value={state.name} maxLength={80}
      onChange={e => onEdit({ name: e.target.value })} disabled={state.busy} required data-testid="onboarding-name" /></label>}
    {only !== "name" && <><fieldset className="first-run-birthday" disabled={state.busy || !!state.exactBirthDate} aria-describedby="birth-hint" data-testid="onboarding-birthday">
      <legend>{t("ob.first.birthday")}</legend>
      <div className="first-run-birthday-box">{birth}</div>
      <p id="birth-hint" className="sr-only">{t("ob.first.birthHint")}</p>
    </fieldset>
    {invalidBirth && <p role="alert" className="first-run-error">{t("ob.first.birthInvalid")}</p>}</>}
  </>;
  return <>
    <label className="first-run-field">{nameLabel}<input autoFocus={state.mode === "tap" ? undefined : true} autoComplete="off" value={state.name} maxLength={80}
      onChange={e => onEdit({ name: e.target.value })} disabled={state.busy} required data-testid="onboarding-name" /></label>
    <fieldset disabled={state.busy || !!state.exactBirthDate} aria-describedby="birth-hint">
      <legend>{t("ob.first.birthMonth")}</legend>
      <div className="first-run-birth-fields">{birth}</div>
    </fieldset>
    <p id="birth-hint" className="first-run-hint">{t("ob.first.birthHint")}</p>
    {invalidBirth && <p role="alert" className="first-run-error">{t("ob.first.birthInvalid")}</p>}
    <LanguagesLine state={state} onEdit={onEdit} />
    <div className="first-run-consent"><label><input type="checkbox" checked={state.consent} disabled={state.busy}
      onChange={e => onEdit({ consent: e.target.checked })} /><span>{t("ob.consent.controller")}</span></label><LegalLinks /></div>
  </>;
}

/** JOURNEY-12: the one-line guardian consent by the button (compact openings).
 * Affirmative and recorded: the box is never pre-ticked and gates Continue. */
export function ConsentLine({ state, onEdit }: { state: FirstRunState; onEdit: FirstRunController["edit"] }) {
  const { t } = useLanguage();
  const name = state.name.trim();
  return <div className="first-run-consent first-run-consent-line" data-testid="onboarding-consent-line">
    <label><input type="checkbox" checked={state.consent} disabled={state.busy} required data-testid="onboarding-consent"
      onChange={e => onEdit({ consent: e.target.checked })} /><span>{name ? t("ob.consent.short", { name }) : t("ob.consent.shortPlain")}</span></label>
    <LegalLinks />
  </div>;
}

/** Languages at home, collapsed to one line ("English · Change"); the chips open in place. */
export function LanguagesLine({ state, onEdit }: { state: FirstRunState; onEdit: FirstRunController["edit"] }) {
  const { t } = useLanguage();
  const [opened, setLanguagesOpen] = useState(false);
  // Collapsed once a language is chosen (prefilled from the screen's language).
  const languagesOpen = opened || state.languages.length === 0;
  const list = state.languages.map(language => language === "Other" ? t("ob.lang.other") : languageName(language, t)).join(" · ");
  return <>
    {!languagesOpen && <p className="first-run-lang-line" data-testid="onboarding-languages-line">
      <span>{state.languages.length ? t("ob.tap.langLine", { list }) : t("ob.tap.langNone")}</span>
      <button type="button" className="first-run-link" onClick={() => setLanguagesOpen(true)} disabled={state.busy} data-testid="onboarding-languages-change">{t("ob.tap.langChange")}</button>
    </p>}
    {languagesOpen && <fieldset disabled={state.busy}><legend>{t("ob.first.languages")}</legend><div className="first-run-languages">
      {LANGUAGES.map(language => <button type="button" key={language} data-language={language} aria-pressed={state.languages.includes(language)}
        onClick={() => onEdit({ languages: state.languages.includes(language) ? state.languages.filter(value => value !== language) : [...state.languages, language] })}>
        {state.languages.includes(language) && <span data-selection-check="" aria-hidden="true"><Icon name="check" size={16} /></span>}
        <span>{language === "Other" ? t("ob.lang.other") : languageName(language, t)}</span>
      </button>)}
    </div>
      <button type="button" className="first-run-link" onClick={() => setLanguagesOpen(false)} disabled={state.languages.length === 0} data-testid="onboarding-languages-done">{t("ob.tap.langDone")}</button>
    </fieldset>}
  </>;
}

/** Step 1. H11 tap (the default child entry), two screens: "What brings you
 * here?" (one of five topics and a first name), then the birthday and consent. H10 talk: Arbor's hello and one
 * deterministic "who" turn (question 1 of at most five). Sign-in stays first
 * (the gated safe default); nothing here calls a model. */
export function StepChild({ state, part = "topic", onPart, onEdit, onNext, onTopic, onMode, voice, onVoice }: {
  state: FirstRunState; onEdit: FirstRunController["edit"]; onNext: () => void;
  /** Tap path: topic and name, then birthday and consent. */
  part?: AboutPart; onPart?: (part: AboutPart) => void;
  onTopic?: (topic: FirstTopic) => void; onMode?: (mode: FirstRunMode) => void;
  /** H10: "Talk" or "Type instead" for the conversation that follows. */
  voice?: boolean; onVoice?: (voice: boolean) => void;
}) {
  const { t } = useLanguage();
  const name = state.name.trim();
  if (state.mode === "talk") return <section className="first-run-step" data-testid="onboarding-about" data-mode="talk">
    <div className="first-run-hello" data-testid="onboarding-talk">
      <ArborMark size={36} />
      <div><h1 className="first-run-bubble">{t("ob.talk.hi")}</h1><p className="first-run-hint">{t("ob.talk.sub")}</p></div>
    </div>
    {onVoice && <div className="first-run-segmented" role="group" aria-label={t("ob.talk.how")}>
      <button type="button" aria-pressed={!!voice} onClick={() => onVoice(true)} data-testid="onboarding-talk-voice"><Icon name="mic" size={18} /><span>{t("ob.talk.talk")}</span></button>
      <button type="button" aria-pressed={!voice} onClick={() => onVoice(false)} data-testid="onboarding-talk-type"><Icon name="keyboard" size={18} /><span>{t("ob.talk.type")}</span></button>
    </div>}
    <p className="first-run-question">{t("ob.talk.who")}</p>
    <AboutFields state={state} onEdit={onEdit} nameLabel={t("ob.name")} />
    <p className="first-run-hint">{t("ob.talk.questions")}</p>
    {onMode && !state.childId && <button type="button" className="first-run-link" onClick={() => onMode("tap")} data-testid="onboarding-mode-tap">{t("ob.open.ratherTap")}</button>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" onClick={onNext} disabled={state.busy || !validAbout(state)} aria-busy={state.busy}>
      {state.busy ? t("ob.settingUp") : t("ob.step.continue")}
    </button></div>
  </section>;
  if (part === "birthday") return <section key="birthday" className="first-run-step" data-testid="onboarding-about" data-mode="tap" data-part="birthday">
    <h1 tabIndex={-1}>{t("ob.tap.birthdayTitle", { name })}</h1>
    <AboutFields state={state} onEdit={onEdit} nameLabel={t("ob.tap.name")} compact only="birthday" />
    <p className="first-run-hint first-run-allweask">{t("ob.tap.allWeAsk")}</p>
    <ConsentLine state={state} onEdit={onEdit} />
    <div className="first-run-footer"><button type="button" className="first-run-primary" onClick={onNext} disabled={state.busy || !validAbout(state)} aria-busy={state.busy}>
      {state.busy ? t("ob.settingUp") : t("ob.tap.show")}
    </button></div>
  </section>;
  return <section key="topic" className="first-run-step" data-testid="onboarding-about" data-mode="tap" data-part="topic">
    <h1 tabIndex={-1}>{t("ob.tap.title")}</h1>
    <p className="first-run-hint" id="onboarding-topic-hint">{t("ob.tap.pick")}</p>
    <div className="first-run-choices first-run-topics" role="group" aria-label={t("ob.tap.title")} aria-describedby="onboarding-topic-hint">
      {FIRST_TOPICS.map(topic => {
        const on = state.worry.topic === topic;
        return <button type="button" key={topic} data-topic={topic} aria-pressed={on} disabled={state.busy} onClick={() => onTopic?.(topic)}>
          {/* Polish 2 Dec (AB-Onboard): topics are pills with no glyph; the pressed one
              keeps its visible check beside the navy fill (never colour alone). */}
          {on && <span data-selection-check="" aria-hidden="true"><Icon name="check" size={18} /></span>}
          <span>{topic === "know" ? (name ? t("ob.topic.know", { name }) : t("ob.topic.knowPlain")) : t(`ob.topic.${topic}`)}</span>
        </button>;
      })}
    </div>
    <AboutFields state={state} onEdit={onEdit} nameLabel={t("ob.tap.name")} compact only="name" />
    {onMode && !state.childId && <button type="button" className="first-run-link first-run-ratherTalk" onClick={() => onMode("talk")} data-testid="onboarding-mode-talk">{t("ob.open.ratherTalk")}</button>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" onClick={() => onPart?.("birthday")} disabled={state.busy || !name || !isFirstTopic(state.worry.topic)}>
      {t("ob.step.continue")}
    </button></div>
  </section>;
}

/** Step 2 on the talk path (H10): "What's taking most of your energy?" in the
 * parent's words, by voice or typing, with the existing one-tap areas beside
 * it; the guided conversation follows (at most five questions in all). */
export function StepDomains({ state, onWorry, onNext, onSkip, describe, onAnswer, onFinish, voice = false }: {
  state: FirstRunState; onWorry: FirstRunController["worry"]; onNext: () => void | Promise<void>;
  /** B-SHELL-39: one tap drops the description and takes today's path. */
  onSkip?: () => void;
  /** B-SHELL-39: the guided conversation (onboarding's controller owns it). */
  describe?: DescribeSession; onAnswer?: (text: string) => Promise<void>; onFinish?: () => Promise<void>;
  /** H10: the parent chose "Talk" on the hello: the mic comes first. */
  voice?: boolean;
}) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const [viaMic, setViaMic] = useState(false);
  const primed = useRef<QuestionVoice | null>(null);
  const conversing = !!describe && (state.describe.status === "asking" || (state.describe.status === "drafting" && state.describe.thread.length > 1));
  const proceed = async () => {
    // Inside the tap: a mic answer primes the voice for the first question.
    primed.current?.cancel();
    primed.current = viaMic && state.worry.words.trim() ? primeQuestionVoice() : null;
    await onNext();
    if (describe?.snapshot().status !== "asking") { primed.current?.cancel(); primed.current = null; }
  };
  const guides = availableHardMomentCards({ ageMonths: firstRunAgeMonths(state), locale: lang });
  const selectedChoices = onboardingChoices(state.worry);
  return <section className="first-run-step" data-testid="onboarding-worry">
    <h1>{t("ob.talk.energy", { name: state.name.trim() })}</h1>
    {!conversing && <DescribeChild name={state.name.trim()} lang={lang} value={state.worry.words} disabled={state.busy} onChange={words => onWorry({ words })} onVoiceText={() => setViaMic(true)} voice={voice} />}
    {conversing && <DescribeThread name={state.name.trim()} lang={lang} session={describe!} onAnswer={onAnswer} onSkip={onFinish} onDone={onFinish} primedVoice={primed} />}
    {screenForImmediateEscalation({ message: state.worry.words, childQuote: state.worry.quote }) && <UrgentSupport />}
    <p className="first-run-hint">{t("ob.talk.orTap")}</p>
    <div className="first-run-choices" role="group" aria-label={t("ob.talk.energy", { name: state.name.trim() })}>
      {ONBOARDING_CHOICES.map(choice => <button type="button" key={choice} data-choice={choice} disabled={state.busy}
        aria-pressed={selectedChoices.includes(choice)} onClick={() => onWorry(toggleOnboardingChoice(state.worry, choice))}>
        <span data-selection-check={selectedChoices.includes(choice) ? "" : undefined} aria-hidden="true"><Icon name={selectedChoices.includes(choice) ? "check" : choice === "hard-moment" ? "volunteer_activism" : choice === "nothing" ? "wb_sunny" : DOMAIN_ICONS[choice]} size={20} /></span>
        <span>{choiceName(choice, lang)}</span>
      </button>)}
    </div>
    {selectedChoices.length > 1 && <p className="first-run-hint" role="status">{t("ob.first.startWith", { topic: choiceName(state.worry.choice, lang) })}</p>}
    {state.worry.choice === "hard-moment" && guides.length > 0 && <label className="first-run-field">{t("ob.first.pickMoment")}
      <select value={state.worry.hardMomentId} onChange={e => onWorry({ hardMomentId: e.target.value })} disabled={state.busy}>
        <option value="">{t("ob.first.pickMoment")}</option>{guides.map(card => <option key={card.id} value={card.id}>{locText(card.title, lang)}</option>)}
      </select>
    </label>}
    <div className="first-run-footer">
      {onSkip && !!state.worry.words.trim() && <button type="button" className="first-run-skip" onClick={onSkip} disabled={state.busy || state.describe.status === "drafting"} data-testid="onboarding-describe-skip">{t("elev.describe.skip")}</button>}
      {!conversing && <button type="button" className="first-run-primary" onClick={() => void proceed()} disabled={state.busy || (state.worry.choice === "hard-moment" && guides.length > 0 && !state.worry.hardMomentId)} aria-busy={state.busy}>
      {state.describe.status === "drafting" ? t("elev.describe.drafting") : state.busy ? t("ob.settingUp") : t("ob.step.continue")}
    </button>}</div>
  </section>;
}

/** H10: the pre-ticked starts after "Here's what I heard". Each is easy to
 * untick; unticking all of them still completes. */
export interface TalkStarts { routine: boolean; card: boolean; portrait: boolean }
export const ALL_STARTS: TalkStarts = { routine: true, card: true, portrait: true };
export function startCount(starts: TalkStarts, routine: Routine | null, card: FirstRunCard): number {
  return (routine && starts.routine ? 1 : 0) + (!card.urgent && starts.card ? 1 : 0) + (starts.portrait ? 1 : 0);
}

function StartToggle({ on, onToggle, title, sub, testId, children }: {
  on: boolean; onToggle: () => void; title: string; sub?: string; testId: string; children?: React.ReactNode;
}) {
  return <li className="first-run-start" data-on={on}>
    <button type="button" aria-pressed={on} onClick={onToggle} data-testid={testId} className="first-run-start-toggle">
      <span data-selection-check={on ? "" : undefined} aria-hidden="true" className="first-run-start-box">{on && <Icon name="check" size={18} />}</span>
      <span className="first-run-start-text"><span className="first-run-start-title" dir="auto">{title}</span>{sub && <span className="first-run-hint">{sub}</span>}</span>
    </button>
    {children}
  </li>;
}

/** Step 3 on the talk path (H10): "Here's what I heard" (keep, or fix one row),
 * then "Where shall we start?" with up to three pre-ticked starts: a routine
 * board, today's authored card, and the portrait's three things to notice. */
export function StepReady({ state, card, onWorry, onSubmit, ready, describe, profile, onDiscard, starts = ALL_STARTS, onStarts, routine = null }: {
  state: FirstRunState; card: FirstRunCard; onWorry: FirstRunController["worry"]; onSubmit: () => void; ready: boolean;
  /** B-SHELL-39: the readback session (onboarding's controller owns it). */
  describe?: DescribeSession; profile?: Partial<ChildProfile> | null; onDiscard?: () => void;
  starts?: TalkStarts; onStarts?: (starts: TalkStarts) => void;
  /** H10: the routine start, when what the parent said points at one. */
  routine?: Routine | null;
}) {
  const { t, uiLang } = useLanguage();
  const locale: "en" | "he" = uiLang === "he" ? "he" : "en";
  const context = { ageMonths: firstRunAgeMonths(state), locale };
  const pilot = card.guide && hardMomentPublication(card.guide, context) === "editorial-pilot";
  const readback = !!describe && ["ready", "committing", "kept"].includes(state.describe.status);
  // The starts wait until the readback is answered (keep it, or Not now).
  const pending = readback && state.describe.status !== "kept";
  const name = state.name.trim();
  const n = startCount(starts, routine, card);
  const toggle = (key: keyof TalkStarts) => onStarts?.({ ...starts, [key]: !starts[key] });
  const authored = <div className="first-run-authored-card">
    {card.urgent ? <div role="alert" className="flex flex-col gap-3.5">
      <p className="first-run-notice" dir="auto">{card.notice}</p>
      <UrgentSupport showInstructions={false} />
    </div> : <p className="first-run-notice" dir="auto">{card.notice}</p>}
    {card.guide && <><p className="first-run-say" dir="auto">{locText(renderSayThis(card.guide, name), locale)}</p>
      {pilot && <p className="first-run-hint">{hardMomentPilotText(locale).status}: {hardMomentPilotText(locale).explanation}</p>}
      <p className="first-run-hint" data-testid="onboarding-escalation">{escalationText(card.guide, locale)}</p>
      <details><summary>{t("ob.first.details")}</summary><HardMomentGuideContent card={card.guide} context={context} childName={name} t={t} /></details>
    </>}
    {state.worry.choice === "talking" && <><label className="first-run-field">{t("ob.first.quote")}<input value={state.worry.quote} maxLength={160} onChange={e => onWorry({ quote: e.target.value })} disabled={state.busy} /></label>
      {!card.urgent && (card.sayBack ? <div className="first-run-say"><p>{card.sayBack.heading}</p><p dir="auto">{card.sayBack.line}</p></div> : <p className="first-run-hint">{t("ob.first.whyQuote")}</p>)}
    </>}
  </div>;
  return <section className="first-run-step" data-testid="onboarding-card">
    {readback && <DescribeReadback name={name} lang={locale} session={describe!} profile={profile ?? null} onDiscard={onDiscard} heard />}
    {!card.urgent && state.describe.status === "failed" && state.describe.error === "model" && <p className="first-run-hint" role="status">{t("elev.describe.failedKept")}</p>}
    {card.urgent ? <><p className="first-run-hint">{t("ob.first.card")}</p><h1>{card.title}</h1>{authored}</> : !pending && <>
      <h1>{t("ob.starts.title")}</h1>
      <ul className="first-run-starts" data-testid="onboarding-starts">
        {routine && <StartToggle on={starts.routine} onToggle={() => toggle("routine")} testId="onboarding-start-routine"
          title={t("ob.starts.routine", { title: localized(routine.title, locale), n: routine.steps.length })} sub={t("ob.starts.routineSub")} />}
        <StartToggle on={starts.card} onToggle={() => toggle("card")} testId="onboarding-start-card" title={t("ob.starts.card", { title: card.title })}>{authored}</StartToggle>
        <StartToggle on={starts.portrait} onToggle={() => toggle("portrait")} testId="onboarding-start-portrait"
          title={t("ob.starts.portrait", { name })} sub={t("ob.starts.portraitSub")} />
      </ul>
    </>}
    {!pending && <div className="first-run-footer"><button type="button" className="first-run-primary" onClick={onSubmit} disabled={state.busy || !ready} aria-busy={state.busy}>
      {state.busy ? t("ob.settingUp") : card.urgent ? t("ob.step.continue") : n ? t("ob.starts.go", { n }) : t("ob.starts.none")}
    </button></div>}
  </section>;
}

/** Signed-in → about → one worry + "Tell Arbor about {name}" → readback and the
 * authored card → the accepted step in Now. The ONE model request is the
 * parent-initiated describe readback (B-SHELL-39, an injected service); no
 * coach seed, comic prewarm or journey mutation belongs here. */
export default function OnboardingFlow() {
  const { profiles, addChild, updateChild, setActiveChild, isCurrentSession, captureOnboardingLifetime } = useProfile();
  const { user } = useAuth();
  const { t, uiLang } = useLanguage();
  const owner = user?.uid;
  const controllerRef = useRef<FirstRunController | null>(null);
  const originalOwner = useRef(owner);
  const sessionKey = useRef({}).current;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  if (!controllerRef.current) controllerRef.current = new FirstRunController(findIncompleteOnboardingChild(profiles), {
    addChild, updateChild, lang: () => uiLang === "he" ? "he" : "en", accept: async () => { throw new Error("Collection not ready"); },
  });
  const controller = controllerRef.current;
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot, controller.snapshot);
  const actions = useChildCollection<ActionLoopEntry>(state.childId ?? "", "actionLoops");
  // H10/H11: a routine start writes through the same seam RoutineTemplates
  // uses (actionPlans), with this flow's owner and lifetime checks.
  const plans = useChildCollection<ActionPlan>(state.childId ?? "", "actionPlans");
  const collection = useRef({ actions, plans, childId: state.childId, owner });
  collection.current = { actions, plans, childId: state.childId, owner };
  // Flow-only UI (no child data): talk/type, the ticked starts, the routine
  // this session wrote (for Undo and a retry that must not write it twice).
  const uiRef = useRef<ReturnType<typeof createFlowUi> | null>(null);
  if (!uiRef.current) {
    uiRef.current = createFlowUi();
    // H09 (Release 2): a reload after the family path created its child resumes
    // on "Who are these for?" with the kept rows the draft holds.
    const resumed = controller.snapshot();
    if (resumed.opening === "family" && resumed.childId) uiRef.current.patch({ familyPhase: resumed.worry.family?.items.length ? "names" : "share" });
  }
  const uiStore = uiRef.current;
  const ui = useSyncExternalStore(uiStore.subscribe, uiStore.get, uiStore.get);
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  // H11: languages are prefilled from the screen's language, once.
  useEffect(() => {
    if (state.step === 1 && !state.childId && state.languages.length === 0 && !uiStore.get().prefilled) {
      uiStore.patch({ prefilled: true }); controller.edit({ languages: [uiLanguage(uiLang)] });
    }
  }, [state.step, state.childId, uiLang]);
  const accepted = useRef<ActionLoopEntry | null>(null);
  controller.services = { sessionKey, captureLifetime: captureOnboardingLifetime, isCurrent: () => mounted.current && collection.current.owner === originalOwner.current && isCurrentSession(), addChild, updateChild, lang: () => uiLang === "he" ? "he" : "en",
    accept: async (childId, card, acceptanceKey, operationCurrent) => {
      const current = collection.current;
      if (!mounted.current || current.owner !== originalOwner.current || current.childId !== childId || !current.actions.loaded || current.actions.error) throw new Error("Child record is not ready");
      const prior = accepted.current?.acceptanceKey === acceptanceKey && !current.actions.items.some(item => item.id === accepted.current!.id) ? [accepted.current] : [];
      const assertCurrent = () => {
        if (operationCurrent?.() === false || !mounted.current || !isCurrentSession() || collection.current.owner !== originalOwner.current || collection.current.childId !== childId) throw new Error("The profile session changed");
      };
      const entry = await acceptTodayAction({ childId, items: [...current.actions.items, ...prior],
        upsert: item => { assertCurrent(); return current.actions.upsert(item, { requireAcknowledgement: true }); }, confirmExisting: true,
        recommendation: card.recommendation, source: card.source, capacity: "tiny", acceptanceKey, ...(card.observation ? { observation: true as const } : {}) });
      assertCurrent();
      accepted.current = entry;
    },
    // B-SHELL-39: the readback's request and writes (nothing before "Keep these").
    describe: describeServices({
      profile: () => profiles.find(child => child.id === collection.current.childId) ?? null,
      language: () => uiLang === "he" ? "he" : "en",
      updateChild: (id, patch) => updateChild(id, patch, { isCurrent: () => mounted.current && collection.current.owner === originalOwner.current && isCurrentSession() }),
    }),
    onComplete: () => {
      if (state.childId) setActiveChild(state.childId);
      // H10: a talk sign-up with its portrait start opens on My child.
      const done = controller.snapshot();
      // JOURNEY-06: the family opening lands on Family › Next two weeks (AB-Onboard-Family screen 4).
      window.location.hash = done.opening === "family" ? "#/family-plan?view=weeks&arrival=family" : done.mode === "talk" && uiStore.get().starts.portrait && !(done.step === 3 && firstRunCard(done, lang).urgent) ? "#/my-child" : "#/overview";
      trackOnboardingCompleted({ domainCount: onboardingChoices(state.worry).filter(choice => DOMAIN_IDS.includes(choice as typeof DOMAIN_IDS[number])).length, hasAvatar: false,
        opening: state.opening, mode: state.mode, topic: state.worry.topic });
    },
  };
  /** H10/H11 (critic r2): the routine plans a first run wrote for its child.
   *  `routinePlanId` lives only in this mount's FlowUi, so a reload mid-run
   *  forgets it; the plans themselves are server state. The child is the
   *  flow's own until it completes, so every routine plan on it is one this
   *  flow wrote. Plans this mount already removed are excluded while the
   *  collection's snapshot catches up. */
  const removedRoutines = useRef(new Set<string>());
  const writtenRoutines = (): ActionPlan[] => {
    const current = collection.current;
    if (!state.childId || current.childId !== state.childId || !current.plans.loaded || current.plans.error) return [];
    return current.plans.items.filter(plan => routineIdOfPlan(plan) !== null && !removedRoutines.current.has(plan.id))
      .sort((a, b) => routineWrittenAt(b) - routineWrittenAt(a));
  };
  /** H10/H11: removes the routine plan this session wrote (Back, another
   *  topic, another keep, or an unticked start), and any a reload forgot.
   *  True when none is left. */
  const dropRoutine = async (): Promise<boolean> => {
    const current = collection.current, known = uiStore.get().routinePlanId;
    if (current.childId !== state.childId) return !known;
    // Before the child's plans have loaded, a forgotten routine cannot be seen: wait.
    if (state.childId && !current.plans.loaded && !current.plans.error) return false;
    const ids = [...new Set([known, ...writtenRoutines().map(plan => plan.id)].filter((id): id is string => !!id))];
    if (!ids.length) return true;
    try {
      for (const id of ids) { await current.plans.remove(id); removedRoutines.current.add(id); }
      uiStore.patch({ routinePlanId: null, routineId: null, routineTitle: "", failed: false }); return true;
    } catch { uiStore.patch({ failed: true }); return false; }
  };
  /** One routine plan per session, tied to its routine board: the same board
   *  reuses it (a reload adopts the one it wrote); a different board replaces
   *  it (never two, never the wrong one). */
  const startRoutine = async (routine: Routine): Promise<boolean> => {
    const current = collection.current, childId = state.childId;
    const written = uiStore.get();
    if (written.routinePlanId && written.routineId === routine.id) return true;
    if (!written.routinePlanId) {
      const left = writtenRoutines();
      if (left.length === 1 && routineIdOfPlan(left[0]) === routine.id) {
        uiStore.patch({ routinePlanId: left[0].id, routineId: routine.id, routineTitle: left[0].title, failed: false });
        return true;
      }
    }
    if (!(await dropRoutine())) return false;
    if (!childId || !mounted.current || current.owner !== originalOwner.current || current.childId !== childId || !current.plans.loaded || current.plans.error || !isCurrentSession()) return false;
    const plan = routineToPlan(routine, lang, state.name.trim(), Date.now());
    try {
      await current.plans.upsert(plan);
      if (!mounted.current || collection.current.childId !== childId) return false;
      uiStore.patch({ routinePlanId: plan.id, routineId: routine.id, routineTitle: plan.title, failed: false });
      return true;
    } catch { uiStore.patch({ failed: true }); return false; }
  };
  const undoRoutine = async () => {
    if (!uiStore.get().routinePlanId && !writtenRoutines().length) return;
    if (await dropRoutine()) controller.worry({ kept: "none" });
  };
  /** Back never leaves a routine behind that the next step would not name. */
  const goBack = async () => {
    // H09 (Release 2): on the family path Back walks the family phases.
    if (familyBack) { familyBack(); return; }
    if (onBirthday) { uiStore.patch({ aboutPart: "topic" }); return; }
    if (state.busy || !(await dropRoutine())) return;
    // Back from the first answer opens the screen just before it.
    if (state.mode === "tap" && state.step === 2) uiStore.patch({ aboutPart: "birthday" });
    controller.back();
  };
  // B-RESID-05: a new e-mail account lands here (the login screen is gone), so
  // the confirmation-link line is said here, on the first step only.
  const verifySent = useSyncExternalStore(subscribeVerifySent, verifySentPending, () => false);
  useEffect(() => { if (state.step > 1) clearVerifySent(); }, [state.step]);
  const situationRef = useRef<ReturnType<typeof createSituationShell> | null>(null);
  if (!situationRef.current) situationRef.current = createSituationShell(!readTrialEntry()?.moment || !!controller.snapshot().name.trim());
  const situation = useSyncExternalStore(situationRef.current.subscribe, situationRef.current.get, situationRef.current.get);
  const trial = readTrialEntry();
  const showSituation = state.step === 1 && !situation.pastSituation && !!trial?.moment;
  const onBirthday = state.step === 1 && !showSituation && state.opening === "child" && state.mode === "tap" && ui.aboutPart === "birthday";
  const showExample = state.step === 2 && !situation.exampleSettled && !!trial?.kept && !!trial.moment && !!state.childId;
  useEffect(() => {
    if (!showExample || !trial?.moment || !state.childId) return;
    let cancel = false;
    const moment: SituationMoment = trial.moment;
    const childId = state.childId;
    const shell = situationRef.current;
    shell?.patch({ phase: "loading", memoryId: null, busy: false });
    void proposeLandingExample(childId, moment, uiLang === "he" ? "he" : "en").then(result => {
      if (cancel) return;
      if (result.status === "pending") shell?.patch({ memoryId: result.memoryId, phase: "pending" });
      else if (result.status === "settled") shell?.patch({ exampleSettled: true });
      else shell?.patch({ phase: "unavailable" });
    }).catch(() => { if (!cancel) shell?.patch({ phase: "unavailable" }); });
    return () => { cancel = true; };
  }, [showExample, state.childId, trial?.moment, uiLang]);
  const settleExample = (ok: boolean) => {
    if (ok) { clearSituationKept(); situationRef.current?.patch({ exampleSettled: true, busy: false }); }
    else situationRef.current?.patch({ phase: "unavailable", busy: false });
  };
  // H09: the family opening has its own four-step bar.
  const family = state.opening === "family" && familyFirstEnabled();
  // H09 (Release 2): Back on the family path walks its own phases (names → the
  // kept rows, which stay held; review → the message). Saving has no Back.
  const familyBack = family && (ui.familyPhase === "names" || ui.familyPhase === "review")
    ? () => uiStore.patch({ familyPhase: ui.familyPhase === "names" ? "review" : "share" }) : null;
  const progress = family ? { step: FAMILY_PHASE_STEP[ui.familyPhase], total: 4 } : state.mode === "tap" ? { step: state.step === 1 && !onBirthday ? 1 : state.step + 1, total: 4 } : { step: state.step, total: 3 };
  const tap = state.mode === "tap";
  const card = state.step === 3 || (tap && state.step === 2) ? firstRunCard(state, lang) : null;
  const answer = tap && state.step >= 2 && isFirstTopic(state.worry.topic) ? firstAnswer(state, lang) : null;
  const months = state.step >= 2 ? firstRunAgeMonths(state) : null;
  const picks = tap && state.step === 3 && months !== null ? firstNoticePicks(state.worry.topic, months) : [];
  const routine = !tap && state.step === 3 ? talkRoutine(state, state.describe.items) : null;
  const collectionsReady = actions.loaded && !actions.error && plans.loaded && !plans.error;
  const keepAnswer = async (kept: FirstAnswerKept) => {
    if (kept === "routine" && answer?.routine ? !(await startRoutine(answer.routine)) : !(await dropRoutine())) return;
    await controller.keepAnswer(kept);
  };
  // After a reload the routine this run wrote is read back from the plans (critic r2).
  const shownRoutine = ui.routinePlanId ? null : state.worry.kept === "routine" ? writtenRoutines()[0] ?? null : null;
  const receipt = state.worry.kept === "routine" ? t("ob.kept.routine", { title: ui.routineTitle || shownRoutine?.title || (answer?.title ?? "") })
    : state.worry.kept === "card" ? t("ob.kept.card") : t("ob.kept.later");
  const canUndo = state.worry.kept === "card" || (state.worry.kept === "routine" && (!!ui.routinePlanId || !!shownRoutine));
  const finishTalk = async (rendered: FirstRunCard) => {
    const wantRoutine = !rendered.urgent && routine && ui.starts.routine;
    if (wantRoutine && routine ? !(await startRoutine(routine)) : !(await dropRoutine())) return;
    await controller.finish(rendered, { accept: ui.starts.card });
  };
  // Each step opens at its own top, on the sheet and on the page.
  const sheetRef = useRef<HTMLDivElement>(null);
  const place = `${state.step}:${state.mode}:${ui.familyPhase}:${onBirthday}`, shownPlace = useRef(place);
  useEffect(() => {
    if (shownPlace.current === place) return;
    shownPlace.current = place;
    sheetRef.current?.scrollTo?.({ top: 0 });
    sheetRef.current?.closest("main")?.scrollIntoView?.({ block: "start" });
    // The button that was pressed is gone, so a keyboard or screen reader starts at the new question.
    if (state.step === 1 && state.mode === "tap") sheetRef.current?.querySelector<HTMLElement>("h1[tabindex]")?.focus({ preventScroll: true });
  }, [place]);
  return <main className="arbor-app door first-run" data-ground="child" dir={uiLang === "he" ? "rtl" : "ltr"}>
    <DoorArt scene="child" />
    <div className="first-run-shell" data-later={state.step > 1 || (family && ui.familyPhase !== "share") ? "" : undefined}><header className="first-run-header">
      {(family ? !!familyBack : state.step > 1 || onBirthday) ? <button type="button" className="touch-target" onClick={() => void goBack()} disabled={state.busy} aria-label={t("ob.step.back")} data-testid="onboarding-back"><Icon name="chevron_left" size={24} style={uiLang === "he" ? { transform: "scaleX(-1)" } : undefined} /></button> : <ArborMark size={40} />}
      <div role="progressbar" aria-valuemin={1} aria-valuemax={progress.total} aria-valuenow={progress.step} aria-label={t("ob.progress.step", progress)} className="first-run-progress">
        {Array.from({ length: progress.total }, (_, i) => i + 1).map(step => <span key={step} data-active={step === progress.step} />)}
      </div>
    </header>
    <div className="first-run-sheet" ref={sheetRef}>
      {verifySent && state.step === 1 && !onBirthday && <p role="status" className="first-run-hint first-run-sent" data-testid="onboarding-verify-sent">{t("elev.auth.signup.verifySent")}</p>}
      {state.step === 1 && !onBirthday && !showSituation && trial && !trial.moment && <p className="first-run-hint" data-testid="trial-setup-context">{t("elev.auth.trial.setup")}</p>}
      {state.step === 1 && !onBirthday && !showSituation && trial?.moment && <p className="first-run-hint" data-testid="trial-setup-context">{t(trial.kept ? "elev.situation.setup.kept" : "elev.situation.setup.moment")}</p>}
      {showSituation && trial?.moment && <SituationFirst moment={trial.moment} kept={!!trial.kept} onContinue={() => situationRef.current?.patch({ pastSituation: true })} />}
      {state.step === 1 && !onBirthday && !showSituation && !state.childId && !(family && ui.familyPhase !== "share") && <OnboardingOpening opening={state.opening} disabled={state.busy}
        onOpening={opening => { controller.setOpening(opening); controller.setMode(opening === "family" ? "talk" : "tap"); uiStore.patch({ familyPhase: "share", aboutPart: "topic" }); }} />}
      {family && <FamilyOpening state={state} controller={controller} uid={owner ?? ""} phase={ui.familyPhase} onPhase={familyPhase => uiStore.patch({ familyPhase })}
        fields={<AboutFields state={state} onEdit={edit => controller.edit(edit)} nameLabel={t("ob.tap.name")} compact />}
        consent={<ConsentLine state={state} onEdit={edit => controller.edit(edit)} />}
        initial={(user?.displayName || user?.email || "").trim().slice(0, 1).toLocaleUpperCase() || undefined}
        onAddChild={async child => {
          // JOURNEY-10: a further child is a name and a birth month; its own portrait starts when the parent tells Arbor about them.
          const now = new Date(), ageMonths = ageMonthsFromBirthMonth(child.birthMonth, now) ?? 0;
          await addChild({ name: child.name, birthMonth: child.birthMonth, age: Math.floor(ageMonths / 12), ageMonths, ageMonthsAsOf: isoDateOf(now), languages: child.languages,
            schoolContext: "", strengths: [], challenges: [], onboardingComplete: true, onboardingCompletedAt: now.toISOString() },
            { isCurrent: () => mounted.current && collection.current.owner === originalOwner.current && isCurrentSession() });
        }} />}
      {!family && state.step === 1 && !showSituation && <StepChild state={state} part={ui.aboutPart} onPart={aboutPart => uiStore.patch({ aboutPart })} onEdit={edit => controller.edit(edit)} onNext={() => void controller.next()}
        onTopic={topic => controller.setTopic(topic)} onMode={mode => { uiStore.patch({ aboutPart: "topic" }); controller.setMode(mode); }} voice={ui.voice} onVoice={voice => uiStore.patch({ voice })} />}
      {showExample && trial?.moment && <SituationExampleReview name={state.name} moment={trial.moment} phase={situation.memoryId ? situation.phase : situation.phase === "pending" ? "loading" : situation.phase} busy={situation.busy}
        onRemember={() => { if (!situation.memoryId) return; situationRef.current?.patch({ busy: true }); void decideLandingExample(situation.memoryId, "approved").then(settleExample); }}
        onLeave={() => { if (!situation.memoryId) return; situationRef.current?.patch({ busy: true }); void decideLandingExample(situation.memoryId, "rejected").then(settleExample); }}
        onContinue={() => { clearSituationKept(); situationRef.current?.patch({ exampleSettled: true }); }} />}
      {!family && state.step === 2 && !showExample && tap && answer && <StepFirstAnswer state={state} answer={answer} ready={collectionsReady} onKeep={kept => void keepAnswer(kept)} />}
      {!family && state.step === 2 && !showExample && !tap && <StepDomains state={state} onWorry={worry => controller.worry(worry)} onNext={() => controller.next()} onSkip={() => void controller.skipDescribe()}
        describe={controller.describe} onAnswer={text => controller.describeAnswer(text)} onFinish={() => controller.describeFinish()} voice={ui.voice} />}
      {!family && state.step === 3 && tap && card && <StepNotice state={state} picks={picks} receipt={receipt} ready={collectionsReady}
        onUndo={canUndo ? () => { if (state.worry.kept === "routine") void undoRoutine(); else controller.worry({ kept: "none" }); } : undefined}
        onDone={() => void controller.finish(card, { accept: state.worry.kept === "card" })}
        extra={<LanguagesLine state={state} onEdit={edit => controller.edit(edit)} />} />}
      {!family && state.step === 3 && !tap && card && <StepReady state={state} card={card} onWorry={worry => controller.worry(worry)} onSubmit={() => void finishTalk(card)} ready={collectionsReady}
        describe={controller.describe} profile={profiles.find(child => child.id === state.childId) ?? null} onDiscard={() => controller.describeDiscard()}
        starts={ui.starts} onStarts={starts => uiStore.patch({ starts })} routine={routine} />}
      {!family && !tap && state.step >= 2 && state.describe.items.length > 0 && <TalkProfilePanel state={state} />}
      {(state.error || ui.failed) && <p role="alert" className="first-run-error">{t("ob.fail")}</p>}
    </div>
    </div>
  </main>;
}
