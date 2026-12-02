/** H11 (Arbor 2.0): the tap path's first answer, built only from content that
 * is already reviewed — the routine boards (lib/routines.ts), the hard-moment
 * guides with their pilot status, and the first-run card (firstRunCard, whose
 * clinical notice gate stays closed until ONBOARDING_NOTICE_REVIEWS lists it).
 *
 * The board's new per-topic "What's often going on" lines are clinical copy
 * (G-CLIN): one ships only when its key is listed in FIRST_ANSWER_REVIEWS,
 * which is empty, so no new sentence reaches a parent from this file.
 *
 * Pure: no network, no model, no writes. The age words reuse lib/childAge. */
import { ageLabelForMonths } from "./childAge";
import { translate, type UiLang } from "./i18n";
import { localized, routineById, routinesForAge, type Routine } from "./routines";
import { firstRunAgeMonths, firstRunCard, isFirstTopic, type FirstAnswerKept, type FirstRunCard, type FirstRunState, type FirstTopic } from "./onboardingFirstRun";
import { renderSayThis } from "../content/hardMomentCards";
import { escalationText, locText } from "../content/hardMomentSurface";
import { hardMomentPublication } from "../content/pilotRelease";
import { hardMomentPilotText } from "../content/hardMomentPilotText";
import { hasFirstAnswerReview } from "../content/onboardingNoticeRelease";
import { ALL_MILESTONES } from "./milestoneData";
import { nextNoticeIds, shelfOfMilestone } from "./milestones/selectByShelf";
import { shelfDef } from "./shelves/registry";
import type { DomainId } from "./domains/registry";
import type { Milestone } from "../types";

/** Mornings and Sleep open on an existing routine board. */
export const TOPIC_ROUTINE: Readonly<Partial<Record<FirstTopic, string>>> = { mornings: "morning", sleep: "bedtime" };

/** The one filled button per topic. */
export const TOPIC_PRIMARY: Readonly<Record<FirstTopic, string>> = {
  mornings: "ob.answer.routine", sleep: "ob.answer.routine", words: "ob.answer.watch", feelings: "ob.answer.before", know: "ob.answer.portrait",
};

export interface FirstAnswer {
  topic: FirstTopic;
  /** "Arbor · at 3 years · Mornings" — the child's age and the topic, no verdict. */
  eyebrow: string;
  title: string;
  /** "What's often going on": only a reviewed line (G-CLIN); absent today. */
  going?: string;
  /** "Try this": the routine's steps, or the guide's do-now, or the question. */
  steps: string[];
  /** "Say this": a hard-moment guide's reviewed line. */
  say?: string;
  /** The routine's existing "why it works" line. */
  why?: string;
  /** The guide's escalation line and its pilot status, shown as authored. */
  escalation?: string;
  pilot?: string;
  /** The primary's i18n key and what it keeps. */
  primaryKey: string;
  kept: Exclude<FirstAnswerKept, "none">;
  routine?: Routine;
  /** The authored card a "card" keep accepts through finish(). */
  card: FirstRunCard;
  /** The urgent card replaces the answer entirely (crisis words). */
  urgent?: true;
}

/** The "What's often going on" key for a topic (dark until reviewed). */
export const goingKey = (topic: FirstTopic): string => `ob.answer.going.${topic}`;

export function firstAnswer(state: FirstRunState, lang: UiLang, now = new Date()): FirstAnswer {
  const topic = state.worry.topic;
  if (!isFirstTopic(topic)) throw new Error("A topic is required");
  const months = firstRunAgeMonths(state, now);
  if (months === null) throw new Error("A birth month is required");
  const tr = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const name = state.name.trim();
  const card = firstRunCard(state, lang, now);
  const eyebrow = tr("ob.answer.eyebrow", { age: ageLabelForMonths(months, (key, vars) => tr(key, vars)), topic: tr(`ob.topic.${topic}`, { name }) });
  const going = hasFirstAnswerReview(goingKey(topic), now) ? tr(goingKey(topic), { name }) : undefined;
  const base = { topic, eyebrow, card, ...(going ? { going } : {}) };
  if (card.urgent) return { ...base, title: card.title, steps: [card.notice], primaryKey: "ob.step.continue", kept: "card", urgent: true };
  const routineId = TOPIC_ROUTINE[topic];
  const routine = routineId && routinesForAge(months).some(r => r.id === routineId) ? routineById(routineId) : undefined;
  if (routine) {
    return { ...base, title: localized(routine.title, lang), steps: routine.steps.map(step => localized(step.label, lang)),
      why: localized(routine.why, lang).replace(/\{name\}/g, name), primaryKey: TOPIC_PRIMARY[topic], kept: "routine", routine };
  }
  if (card.guide) {
    const pilot = hardMomentPublication(card.guide, { ageMonths: months, locale: lang, now }) === "editorial-pilot";
    const text = hardMomentPilotText(lang);
    return { ...base, title: locText(card.guide.title, lang), steps: [locText(card.guide.doNow, lang)],
      say: locText(renderSayThis(card.guide, name), lang), escalation: escalationText(card.guide, lang),
      ...(pilot ? { pilot: `${text.status}: ${text.explanation}` } : {}), primaryKey: TOPIC_PRIMARY[topic], kept: "card" };
  }
  // Words, Know, and any topic whose reviewed content is unavailable at this
  // age: the first-run card's question (neutral until its notice is reviewed).
  const title = topic === "know" ? tr("elev.lifecycle.loves.title", { name }) : tr(`ob.topic.${topic}`, { name });
  return { ...base, title, steps: [card.notice], primaryKey: routineId ? "ob.answer.watch" : TOPIC_PRIMARY[topic], kept: "card" };
}

/** H11 step 3: the area each topic leads with among the three things to notice. */
export const TOPIC_DOMAIN: Readonly<Record<FirstTopic, DomainId>> = {
  mornings: "feelings", sleep: "body", words: "talking", feelings: "feelings", know: "playing",
};
export interface FirstNoticePick { milestone: Milestone; domain: DomainId }
/** Three things to notice this week: the catalogue's next items for this age
 * (the same selector NoticeNext uses on My child: current band, never ahead of
 * band, one per shelf), with the topic's area first. Never invented per family,
 * never a model call, nothing written. Absorbs B-AI-09 by reusing the
 * catalogue's plain parent words (milestoneText). */
export function firstNoticePicks(topic: FirstTopic | undefined, months: number, milestones: readonly Milestone[] = ALL_MILESTONES, limit = 3): FirstNoticePick[] {
  const lead = topic ? TOPIC_DOMAIN[topic] : null;
  const picks = nextNoticeIds(milestones, months, Number.MAX_SAFE_INTEGER).flatMap(id => {
    const milestone = milestones.find(item => item.id === id);
    const shelf = milestone ? shelfOfMilestone(milestone) : null;
    return milestone && shelf ? [{ milestone, domain: shelfDef(shelf).domain }] : [];
  });
  const ordered = [...picks.filter(pick => pick.domain === lead), ...picks.filter(pick => pick.domain !== lead)];
  const out: FirstNoticePick[] = [];
  for (const pick of ordered) {
    if (out.length >= limit) break;
    if (!out.some(row => row.domain === pick.domain)) out.push(pick);
  }
  return out;
}

/** Words that name a routine board (EN and HE), matched as written. */
const ROUTINE_WORDS = { morning: ["morning", "בוקר", "בקרים"], bedtime: ["bedtime", "sleep", "שינה", "לישון"] } as const;
/** H10 "Where shall we start?": the routine start, from deterministic sources
 * only — the areas the parent tapped and the domains of the readback rows they
 * kept (worry and focus), or their words naming a routine board. Body → the
 * bedtime board; Feelings or Family → the morning board. No model call. */
export function talkRoutine(state: Pick<FirstRunState, "worry" | "birthMonth" | "exactBirthDate">,
  items: readonly { kind: string; text: string; domainId?: string; keep?: boolean }[], now = new Date()): Routine | null {
  const months = firstRunAgeMonths(state, now);
  const kept = items.filter(item => item.keep !== false && (item.kind === "worry" || item.kind === "focus"));
  const domains = new Set<string>([...(state.worry.choices ?? [state.worry.choice]), ...kept.flatMap(item => item.domainId ? [item.domainId] : [])]);
  const words = [state.worry.words, ...kept.map(item => item.text)].join(" ").toLocaleLowerCase();
  const offered = routinesForAge(months);
  const pick = (id: string) => offered.find(routine => routine.id === id) ?? null;
  const named = (Object.keys(ROUTINE_WORDS) as (keyof typeof ROUTINE_WORDS)[]).find(id => ROUTINE_WORDS[id].some(word => words.includes(word)));
  if (domains.has("body")) return pick("bedtime");
  if (domains.has("feelings") || domains.has("family")) return pick("morning");
  return named ? pick(named) : null;
}
