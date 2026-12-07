/** B-SHELL-36 supersedes B-SHELL-08. All choices/cards are authored, on device.
 * B-SHELL-39 (Guy D3, 10 Oct): step 2's description opens the ONE guided
 * conversation — an injected service (no network code here). Follow-up
 * questions stay in step 2, one at a time; the readback is in step 3 before
 * the card. Nothing is written before "Keep these"; the raw words are never
 * stored when Arbor played them back (D2); Skip, a crisis line and a model
 * failure take today's path unchanged. */
import type { ChildProfile } from "../types";
import { ageMonthsFromBirthMonth, ageMonthsFromProfile, isoDateOf } from "./childAge";
import { domainName, isDomainId, type DomainId } from "./domains/registry";
import { translate, type UiLang } from "./i18n";
import { availableHardMomentCards } from "../content/selectCards";
import type { HardMomentCard } from "../content/hardMomentCards";
import { locText } from "../content/hardMomentSurface";
import { sayBackFor } from "./language/sayBack";
import { bandForAge, type PlayBand } from "../playbank/content";
import { fnv1a } from "./promptBank";
import { hasOnboardingNoticeReview } from "../content/onboardingNoticeRelease";
import { screenForImmediateEscalation } from "../safety/escalation";
import { DescribeSession, describedWorries, emptyDescribeState, type DescribeServices, type DescribeSessionState } from "./describeChild";
import type { FamilyPlanExtractItem } from "./familyPlan/draft";
import { trackTalkSignupKept } from "./arborEvents";

export type OnboardingChoice = DomainId | "hard-moment" | "nothing";
/** H11 (Arbor 2.0): the five first-week topics on the tap path's first screen. */
export const FIRST_TOPICS = ["mornings", "sleep", "words", "feelings", "know"] as const;
export type FirstTopic = typeof FIRST_TOPICS[number];
export const isFirstTopic = (value: unknown): value is FirstTopic => typeof value === "string" && (FIRST_TOPICS as readonly string[]).includes(value);
/** H10/H11: tap (pick a topic) or talk (tell Arbor, in your words). */
export type FirstRunMode = "tap" | "talk";
/** H09/H10: the two openings on the first screen (both open, Release 2). */
export type FirstRunOpening = "child" | "family";
/** H11: each topic reuses one existing reviewed card area, so old readers of
 *  `choice` (firstRunCard, onboardingChallenges) keep working unchanged. */
const TOPIC_CHOICE: Readonly<Record<FirstTopic, OnboardingChoice>> = {
  mornings: "feelings", sleep: "body", words: "talking", feelings: "hard-moment", know: "playing",
};
export function topicChoice(topic: FirstTopic): OnboardingChoice { return TOPIC_CHOICE[topic]; }
/** H11: what the parent kept from the first answer (in the draft only). */
export type FirstAnswerKept = "routine" | "card" | "none";
export interface OnboardingDraft {
  step: 2 | 3;
  /** H10/H11: the path this draft belongs to. Absent on drafts written before
   *  Arbor 2.0, which resume on the talk path (today's worry → card steps). */
  mode?: FirstRunMode;
  /** H11: the topic picked on the first screen (tap path). */
  topic?: FirstTopic;
  /** H11: the first answer's decision, so a reload resumes on the right card. */
  kept?: FirstAnswerKept;
  choice: OnboardingChoice;
  /** All selected topics. `choice` remains the first-card focus for old drafts. */
  choices?: OnboardingChoice[];
  words: string;
  quote: string;
  hardMomentId: string;
  /** H09 (Release 2): the family opening's path, kept on the child the moment
   *  it is created, so a reload resumes on the family path. */
  opening?: "family";
  /** H09 (Release 2): the rows the parent kept from the message, held until
   *  they are written to the first child's plan (a reload keeps them). */
  family?: FamilyHeld;
}
/** H09: the kept rows and when the message was read (stable row ids per read). */
export interface FamilyHeld { items: FamilyPlanExtractItem[]; readAt: number }
export interface FirstRunState {
  step: 1 | 2 | 3;
  childId: string | null;
  name: string;
  birthMonth: string;
  /** An existing exact birthday is preserved and is never inferred from a month. */
  exactBirthDate?: string;
  languages: string[];
  consent: boolean;
  worry: OnboardingDraft;
  busy: boolean;
  error: boolean;
  complete: boolean;
  /** B-SHELL-39: the describe readback (in memory only). */
  describe: DescribeSessionState;
  /** H10/H11: tap is the default child entry; talk is "Talk to Arbor". */
  mode: FirstRunMode;
  /** H09: which opening the parent chose (in memory only). */
  opening: FirstRunOpening;
}
const blankWorry = (): OnboardingDraft => ({ step: 2, choice: "nothing", words: "", quote: "", hardMomentId: "" });
export function initialFirstRunState(child?: ChildProfile | null): FirstRunState {
  const draft = child?.onboardingDraft;
  const worry = draft && (isDomainId(draft.choice) || draft.choice === "hard-moment" || draft.choice === "nothing")
    ? { ...blankWorry(), ...draft, step: draft.step === 3 ? 3 as const : 2 as const } : { ...blankWorry(), words: child?.challenges?.[0] ?? "" };
  const birthMonth = child?.birthDate?.slice(0, 7) || child?.birthMonth || "";
  // Resume compatibility: a draft from before Arbor 2.0 (no mode) or a child
  // created without a draft resumes on the talk path, which is today's
  // worry → card sequence; a tap draft needs its topic to resume as tap.
  const mode: FirstRunMode = draft?.mode === "tap" && isFirstTopic(draft.topic) ? "tap" : child ? "talk" : "tap";
  if (!isFirstTopic(worry.topic)) delete worry.topic;
  return { step: child && ageMonthsFromBirthMonth(birthMonth) !== null ? worry.step : 1,
    childId: child?.id ?? null, name: child?.name ?? "", birthMonth, exactBirthDate: child?.birthDate,
    languages: child?.languages ?? [], consent: !!child, worry, busy: false, error: false, complete: false, describe: emptyDescribeState(),
    mode, opening: child && draft?.opening === "family" ? "family" : "child" };
}
export function firstRunAgeMonths(state: Pick<FirstRunState, "birthMonth" | "exactBirthDate">, now = new Date()): number | null {
  return ageMonthsFromProfile({ age: Number.NaN, birthDate: state.exactBirthDate, birthMonth: state.birthMonth }, now);
}
export function validAbout(state: Pick<FirstRunState, "name" | "birthMonth" | "languages" | "consent"> & { mode?: FirstRunMode; worry?: Partial<OnboardingDraft> }, now = new Date()): boolean {
  const months = ageMonthsFromBirthMonth(state.birthMonth, now);
  // H11: the tap path asks for one topic as well (talk asks in words instead).
  if (state.mode === "tap" && !isFirstTopic(state.worry?.topic)) return false;
  return !!state.name.trim() && months !== null && months < 156 && state.languages.length > 0 && state.consent;
}
export function choiceName(choice: OnboardingChoice, lang: UiLang): string {
  return isDomainId(choice) ? domainName(choice, key => translate(lang, key)) : translate(lang, `ob.first.${choice}`);
}
export function onboardingChoices(worry: OnboardingDraft): OnboardingChoice[] {
  const choices = [...new Set((worry.choices ?? [worry.choice]).filter(value => isDomainId(value) || value === "hard-moment"))];
  return choices.length ? choices : ["nothing"];
}
export function toggleOnboardingChoice(worry: OnboardingDraft, choice: OnboardingChoice): Partial<OnboardingDraft> {
  const current = onboardingChoices(worry).filter(value => value !== "nothing");
  const selected = choice === "nothing" ? [] : current.includes(choice)
    ? current.filter(value => value !== choice) : [...current, choice];
  const choices: OnboardingChoice[] = selected.length ? selected : ["nothing"];
  return { choices, choice: choices.includes("hard-moment") ? "hard-moment" : choices[0],
    hardMomentId: choices.includes("hard-moment") ? worry.hardMomentId : "",
    quote: choices.includes("talking") ? worry.quote : "" };
}
export function onboardingChallenges(worry: OnboardingDraft, lang: UiLang): string[] {
  const text = worry.words.trim();
  // H11: a tap topic is kept in the parent's own label ("Mornings"), never the
  // card area it borrows; "Getting to know them" is not a challenge.
  if (worry.mode === "tap" && isFirstTopic(worry.topic)) return worry.topic === "know" ? [] : [translate(lang, `ob.topic.${worry.topic}`)];
  // Legacy single-topic drafts retain their original free-text semantics.
  if (!worry.choices && text) return [text];
  const topics = onboardingChoices(worry).filter(choice => choice !== "nothing").map(choice => choiceName(choice, lang));
  return [...new Set([...(text ? [text] : []), ...topics])];
}

/** Existing Journal questions, unchanged. The clinical review packet identifies
 * every reused line. No new developmental advice is activated by this feature. */
export const FIRST_NOTICE_PROMPTS: Readonly<Record<PlayBand, Record<DomainId, number>>> = {
  infant: { talking: 7, moving: 9, hands: 3, thinking: 4, playing: 5, feelings: 6, body: 8, family: 20 },
  toddler: { talking: 1, moving: 15, hands: 28, thinking: 19, playing: 24, feelings: 10, body: 13, family: 9 },
  preschool: { talking: 1, moving: 11, hands: 5, thinking: 17, playing: 3, feelings: 10, body: 28, family: 14 },
  "early-school": { talking: 15, moving: 19, hands: 13, thinking: 4, playing: 5, feelings: 12, body: 23, family: 17 },
};
export interface FirstRunCard {
  key: string;
  title: string;
  notice: string;
  recommendation: string;
  source: "onboarding" | "hard-moment";
  guide?: HardMomentCard;
  observation?: true;
  urgent?: true;
  sayBack?: { heading: string; line: string };
}
export function firstRunCard(state: FirstRunState, lang: UiLang, now = new Date()): FirstRunCard {
  const months = firstRunAgeMonths(state, now);
  if (months === null) throw new Error("A birth month is required");
  const tr = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  if (screenForImmediateEscalation({ message: state.worry.words, childQuote: state.worry.quote })) {
    const notice = `${tr("elev.safety.crisis.danger")} ${tr("screen.safetyNote")}`;
    return { key: "urgent-support", title: tr("elev.safety.header.title"), notice, recommendation: notice, source: "onboarding", urgent: true };
  }
  const choice = state.worry.choice;
  if (choice === "hard-moment") {
    const guide = availableHardMomentCards({ ageMonths: months, locale: lang, now }).find(card => card.id === state.worry.hardMomentId);
    if (guide) return { key: `guide:${guide.id}`, title: locText(guide.title, lang), notice: locText(guide.doNow, lang), recommendation: locText(guide.doNow, lang), source: "hard-moment", guide };
    // Expired (3 Dec), withdrawn, edited or age-mismatched: Feelings notice.
  }
  const area = choice === "hard-moment" ? "feelings" : isDomainId(choice) ? choice : null;
  const band = bandForAge(months / 12);
  const key = area ? `elev.prompt.${band}.${FIRST_NOTICE_PROMPTS[band][area]}` : "elev.journal.compose.ask";
  // The new surface's specific clinical gate stays closed. A neutral existing
  // day-0 observation question keeps setup useful while review is pending.
  const visibleKey = area && !hasOnboardingNoticeReview(key, now) ? "elev.journal.compose.ask" : key;
  const notice = tr(visibleKey, { name: state.name.trim() });
  const back = choice === "talking" && state.worry.quote.trim()
    ? sayBackFor({ text: state.worry.quote, languages: state.languages, months }) : null;
  const sayBack = back && back.lineKey && back.lineLocale ? {
    heading: tr(back.headKey, { said: back.said, kept: back.answerIn, name: state.name.trim() }),
    line: translate(back.lineLocale, back.lineKey, back.lineVars),
  } : undefined;
  return { key: `${key}:${visibleKey}`, title: area ? choiceName(area, lang) : tr("elev.prompt.lead"), notice,
    recommendation: sayBack ? `${notice}\n${sayBack.heading} ${sayBack.line}` : notice, source: "onboarding", observation: true, ...(sayBack ? { sayBack } : {}) };
}
/** B-TODAY-38: true on the local calendar day the first run ended on the urgent
 * notice. Reads the profile marker only (no ledger row, no model context);
 * from the next day on it is false and Now shows its ordinary lead. */
export function urgentSetupToday(profile: Pick<ChildProfile, "onboardingUrgentNoticeAt"> | null | undefined, now: Date): boolean {
  const at = profile?.onboardingUrgentNoticeAt;
  if (typeof at !== "string") return false;
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return false;
  return isoDateOf(when) === isoDateOf(now);
}
export function onboardingAcceptanceKey(childId: string, card: FirstRunCard): string {
  return `${card.urgent ? "onboarding-urgent" : "onboarding-v1"}.${childId}.${fnv1a(`${card.key}|${card.recommendation}`).toString(16)}`;
}

type FirstRunWriteOptions = { isCurrent?: () => boolean; onPersisted?: () => void };
interface FirstRunServices {
  /** Stable identity for one mounted owner session; omitted test services use object identity. */
  sessionKey?: object;
  isCurrent?: () => boolean;
  captureLifetime?: (childId: string | null) => () => boolean;
  addChild: (input: Omit<ChildProfile, "id">, options?: FirstRunWriteOptions) => Promise<ChildProfile>;
  updateChild: (id: string, patch: Partial<ChildProfile>, options?: FirstRunWriteOptions) => Promise<boolean>;
  accept: (childId: string, card: FirstRunCard, key: string, isCurrent?: () => boolean) => Promise<void>;
  lang: () => UiLang;
  now?: () => Date;
  onComplete?: () => void;
  /** B-SHELL-39: the describe readback's network and writes. Absent ⇒ today's path. */
  describe?: DescribeServices;
}
/** H10: "who" (name and birthday) + the opening + three follow-ups = five
 *  questions at most. Skip and Done still reach the readback at any point. */
export const ONBOARDING_FOLLOW_UPS = 3;
/** One synchronous in-flight latch covers double taps, Back during writes,
 * retry after failure and remount hydration. UI and offline tests use this exact controller. */
export class FirstRunController {
  private state: FirstRunState;
  private listeners = new Set<() => void>();
  /** B-SHELL-39: the words the current readback was drafted from. */
  private describedText = "";
  /** B-SHELL-39: one readback session; it calls the services current at call time. */
  readonly describe: DescribeSession;
  constructor(child: ChildProfile | null | undefined, public services: FirstRunServices) {
    this.state = initialFirstRunState(child);
    const describe = () => { if (!this.services.describe) throw new Error("Describe is not available"); return this.services.describe; };
    this.describe = new DescribeSession({
      draft: input => describe().draft(input),
      profile: () => this.services.describe?.profile() ?? null,
      commit: plan => describe().commit(plan),
      undo: receipt => describe().undo(receipt),
      now: () => this.services.now?.() ?? new Date(),
    }, { maxFollowUps: ONBOARDING_FOLLOW_UPS });
    this.describe.subscribe(() => {
      const previous = this.state.describe.status;
      const next = this.describe.snapshot();
      this.put({ describe: next });
      // A2-01: a Talk sign-up's readback landed ("Keep these" → kept), once per run.
      if (next.status === "kept" && previous !== "kept" && this.state.mode === "talk" && !this.talkKeptReported) {
        this.talkKeptReported = true;
        trackTalkSignupKept(this.state.opening);
      }
    });
  }
  /** A2-01: talk_signup_kept is reported once per sign-up run (an undo and re-keep is the same keep). */
  private talkKeptReported = false;
  /** D2: once Arbor played the words back, they are not stored as written. */
  private persistable(worry: OnboardingDraft): OnboardingDraft {
    const status = this.describe.snapshot().status;
    return this.describedText && (status === "ready" || status === "committing" || status === "kept") ? { ...worry, words: "" } : worry;
  }
  /** Today's one-worry line, plus any worry the parent kept from the readback. */
  private challengesFor(worry: OnboardingDraft, lang: UiLang): string[] {
    const base = onboardingChallenges(this.persistable(worry), lang);
    const kept = describedWorries(this.services.describe?.profile() ?? null);
    return [...base, ...kept.filter(words => !base.some(line => line.trim().toLocaleLowerCase() === words.trim().toLocaleLowerCase()))];
  }
  snapshot = () => this.state;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private put(next: Partial<FirstRunState>) { this.state = { ...this.state, ...next }; this.listeners.forEach(fn => fn()); }
  edit(next: Partial<Pick<FirstRunState, "name" | "birthMonth" | "languages" | "consent">>) {
    if (this.state.busy || this.state.complete) return;
    if (this.state.exactBirthDate && next.birthMonth !== undefined) delete next.birthMonth;
    this.put({ ...next, error: false });
  }
  /** H10/H11: tap ⇄ talk on the first screen (before a child exists). */
  setMode(mode: FirstRunMode) {
    if (this.state.busy || this.state.complete || this.state.step !== 1 || this.state.mode === mode) return;
    // Talk starts clean: the area a tap topic derived (Mornings → Feelings)
    // was never tapped on the talk screen, so it is not pre-selected there.
    const { words } = this.state.worry;
    this.put({ mode, worry: mode === "tap" ? this.state.worry : { ...blankWorry(), words }, error: false });
  }
  /** H09: the child or family opening (family only while its flag is on). */
  setOpening(opening: FirstRunOpening) {
    if (this.state.busy || this.state.complete || this.state.step !== 1 || this.state.childId) return;
    // Release 2 (critic): back on the child path, no held family rows ride along into the child's draft.
    if (opening === "child" && (this.state.worry.family || this.state.worry.opening)) {
      const { family: _f, opening: _o, ...worry } = this.state.worry;
      this.put({ opening, worry, error: false });
      return;
    }
    this.put({ opening, error: false });
  }
  /** H09: hold the kept family rows on the draft (written with the child, so a
   *  reload after the child exists keeps them); null drops them (Undo all). */
  holdFamily(held: FamilyHeld | null) {
    if (this.state.busy || this.state.complete || this.state.opening !== "family") return;
    const { family: _drop, ...worry } = this.state.worry;
    this.put({ worry: held ? { ...worry, opening: "family", family: held } : { ...worry, opening: "family" }, error: false });
  }
  /** H11: one topic; it also sets the reviewed card area that topic borrows. */
  setTopic(topic: FirstTopic) {
    if (this.state.busy || this.state.complete || this.state.step !== 1 || !isFirstTopic(topic)) return;
    const choice = topicChoice(topic);
    this.put({ worry: { ...this.state.worry, topic, choice, choices: [choice], hardMomentId: "", quote: "", kept: undefined }, error: false });
  }
  /** H11: the first answer's decision (step 2 → the three things to notice). */
  keepAnswer(kept: FirstAnswerKept): Promise<void> {
    if (this.state.busy || this.state.complete || this.state.step !== 2 || this.state.mode !== "tap") return Promise.resolve();
    this.put({ worry: { ...this.state.worry, kept } });
    return this.next();
  }
  worry(next: Partial<OnboardingDraft>) {
    if (!this.state.busy && !this.state.complete) this.put({ worry: { ...this.state.worry,
      ...(next.choice !== undefined && next.choices === undefined ? { choices: undefined } : {}), ...next }, error: false });
  }
  back() { if (!this.state.busy && !this.state.complete) this.put({ step: Math.max(1, this.state.step - 1) as FirstRunState["step"], error: false }); }
  /** Capture callbacks once. React may refresh callbacks within one session,
   * but an owner/lifetime change must stop every continuation after an await. */
  private operation(childId: string | null) {
    const original = this.services;
    const services = { ...original };
    const session = original.sessionKey ?? original;
    const captured = services.captureLifetime?.(childId) ?? (() => true);
    const lifetime = () => (this.services.sessionKey ?? this.services) === session
      && captured() && (services.isCurrent?.() ?? true);
    const current = (expectedChildId = childId) => lifetime() && this.state.childId === expectedChildId;
    return { services, current, lifetime };
  }
  async next() {
    if (this.state.busy || this.state.complete || this.state.step === 3) return;
    const state = this.state;
    const { services, current, lifetime } = this.operation(state.childId);
    const now = services.now?.() ?? new Date();
    if (!current() || !validAbout(state, now)) return;
    let targetId = state.childId;
    this.put({ busy: true, error: false });
    try {
      const step = (state.step + 1) as 2 | 3;
      let worry: OnboardingDraft = { ...state.worry, step, mode: state.mode };
      if (state.step === 1) {
        const ageMonths = firstRunAgeMonths(state, now)!;
        // H11: "Big feelings" opens on the first reviewed hard-moment guide for
        // this age (none → firstRunCard's existing Feelings fallback).
        if (state.mode === "tap" && worry.topic === "feelings") worry = { ...worry,
          hardMomentId: availableHardMomentCards({ ageMonths, locale: services.lang(), now })[0]?.id ?? "" };
        const about = { name: state.name.trim(), birthMonth: state.birthMonth, age: Math.floor(ageMonths / 12), ageMonths,
          ageMonthsAsOf: isoDateOf(now), languages: state.languages, onboardingDraft: worry };
        if (!current()) return;
        if (state.childId) {
          const saved = await services.updateChild(state.childId, about, { isCurrent: current });
          if (!current()) return;
          if (!saved) throw new Error("Profile was not saved");
        } else {
          const child = await services.addChild({ ...about, schoolContext: "", strengths: [], challenges: [], onboardingComplete: false }, { isCurrent: lifetime });
          if (!current()) return;
          targetId = child.id;
          this.put({ childId: child.id });
        }
      } else if (state.childId) {
        if (!current()) return;
        const words = worry.words.trim();
        if (words && services.describe && !screenForImmediateEscalation({ message: words, childQuote: worry.quote })) {
          const now = this.describe.snapshot().status;
          // Continue while a question is open is "Done": straight to the readback.
          if (now === "asking" && this.describedText === words) this.describe.done();
          else if (this.describedText !== words || (now !== "ready" && now !== "kept")) {
            this.describedText = words;
            const outcome = await this.describe.start(words);
            if (!current()) return;
            // One follow-up is open: the conversation stays in step 2.
            if (outcome === "asking") return;
            // A failure, a timeout or nothing to play back keeps today's path (no retry loop).
            if (outcome !== "ready") this.describedText = "";
          }
        } else if (this.describe.snapshot().status !== "kept") { this.describe.reset(); this.describedText = ""; }
        const saved = await services.updateChild(state.childId, { challenges: this.challengesFor(worry, services.lang()), onboardingDraft: this.persistable(worry) }, { isCurrent: current });
        if (!current()) return;
        if (!saved) throw new Error("Worry was not saved");
      }
      if (current(targetId)) this.put({ step, worry });
    } catch { if (current(targetId)) this.put({ error: true }); }
    finally { if (current(targetId)) this.put({ busy: false }); }
  }
  /** B-SHELL-39: the open follow-up's answer; when the conversation ends, step 3. */
  async describeAnswer(text: string): Promise<void> {
    if (this.state.busy || this.state.complete || this.state.step !== 2) return;
    if (await this.describe.answer(text) === "ready") await this.next();
  }
  /** Skip this question, or "Done": the readback (step 3). */
  describeFinish(): Promise<void> {
    if (this.state.busy || this.state.complete || this.state.step !== 2) return Promise.resolve();
    this.describe.done();
    return this.describe.snapshot().status === "ready" ? this.next() : Promise.resolve();
  }
  /** "Not now — keep nothing" on the step-3 readback: nothing is written and
   *  the words are dropped too (D2) — today's path for an empty description. */
  describeDiscard() {
    if (this.state.busy || this.state.complete || this.state.step !== 3) return;
    const status = this.describe.snapshot().status;
    if (status !== "ready") return;
    this.describe.reset(); this.describedText = "";
    this.put({ worry: { ...this.state.worry, words: "" }, error: false });
  }
  /** B-SHELL-39: Skip is one tap — the description is dropped and today's path runs. */
  skipDescribe(): Promise<void> {
    if (this.state.busy || this.state.complete || this.state.step !== 2) return Promise.resolve();
    this.describe.reset(); this.describedText = "";
    this.worry({ words: "" });
    return this.next();
  }
  /** H09: the family
   *  opening completes once its first child exists and the kept dates are
   *  written — no card and no action; the child's own first run is the
   *  describe door from the plan. */
  async finishFamily(): Promise<void> {
    if (this.state.busy || this.state.complete || this.state.opening !== "family" || !this.state.childId) return;
    const state = this.state;
    const { services, current } = this.operation(state.childId);
    if (!current()) return;
    const now = services.now?.() ?? new Date();
    this.put({ busy: true, error: false });
    try {
      const complete = () => { if (!current() || this.state.complete) return; this.put({ complete: true }); services.onComplete?.(); };
      const saved = await services.updateChild(state.childId!, { onboardingComplete: true, onboardingCompletedAt: now.toISOString(), onboardingDraft: undefined },
        { isCurrent: current, onPersisted: complete });
      if (!current()) return;
      if (!saved) throw new Error("Completion was not saved");
      complete();
    } catch { if (current()) this.put({ error: true }); }
    finally { if (current()) this.put({ busy: false }); }
  }
  /** `accept: false` completes without an action (H11 "Save it for later", a
   *  routine kept instead of the card, or an unticked H10 start). */
  async finish(renderedCard: FirstRunCard, options: { accept?: boolean } = {}): Promise<void> {
    if (this.state.busy || this.state.complete || this.state.step !== 3 || !this.state.childId) return;
    // The readback is answered first: Keep these, or "Not now — keep nothing".
    const describing = this.describe.snapshot().status;
    if (describing === "drafting" || describing === "committing" || describing === "ready") return;
    const state = this.state;
    const { services, current: stillCurrent } = this.operation(state.childId);
    if (!stillCurrent()) return;
    const now = services.now?.() ?? new Date();
    const lang = services.lang();
    const current = firstRunCard(state, lang, now);
    // Expiry between render and tap must show the fallback before it is accepted.
    if (current.key !== renderedCard.key || current.recommendation !== renderedCard.recommendation) { this.put({ error: true }); return; }
    this.put({ busy: true, error: false });
    try {
      // Explicit acceptance checkpoints the exact reviewed step-3 input. A
      // quote typed here was not part of step 2; a later completion failure
      // must never turn its retry into a different, neutral action.
      if (!stillCurrent()) return;
      const checkpointed = await services.updateChild(state.childId!, {
        onboardingDraft: { ...this.persistable(state.worry), step: 3 }, challenges: this.challengesFor(state.worry, lang),
      }, { isCurrent: stillCurrent });
      if (!stillCurrent()) return;
      if (!checkpointed) throw new Error("The reviewed draft was not saved");
      // The checkpoint may have crossed pilot expiry. Recheck before the action write.
      const afterCheckpoint = firstRunCard(state, lang, services.now?.() ?? new Date());
      if (afterCheckpoint.key !== current.key || afterCheckpoint.recommendation !== current.recommendation) throw new Error("The card changed");
      // The urgent card is a safety notice the parent has just read with every
      // help line, never a step to try: it is not written to the action ledger.
      if (!current.urgent && options.accept !== false) await services.accept(state.childId!, current, onboardingAcceptanceKey(state.childId!, current), stillCurrent);
      if (!stillCurrent()) return;
      const complete = () => {
        if (!stillCurrent() || this.state.complete) return;
        this.put({ complete: true });
        services.onComplete?.();
      };
      // B-TODAY-38: the urgent notice leaves one dated profile marker instead,
      // so Now can keep the help lines in view for the rest of that day.
      // JOURNEY-12: the tap path asks languages after the first answer, so the completion write carries them.
      const completed = await services.updateChild(state.childId!, { onboardingComplete: true, onboardingCompletedAt: now.toISOString(),
        ...(state.languages.length ? { languages: state.languages } : {}),
        ...(current.urgent ? { onboardingUrgentNoticeAt: now.toISOString() } : {}),
        challenges: this.challengesFor(state.worry, lang), onboardingDraft: undefined }, { isCurrent: stillCurrent, onPersisted: complete });
      if (!stillCurrent()) return;
      if (!completed) throw new Error("Completion was not saved");
      complete();
    } catch { if (stillCurrent()) this.put({ error: true }); }
    finally { if (stillCurrent()) this.put({ busy: false }); }
  }
}
