import type { ActionLoopEntry } from "../../../actionLoop/model";
import { PRACTICES } from "../../../content/practices";
import { practiceRenderable } from "../../../content/pilotRenderable";
import { learnCardById } from "../../../learn/learnCards";
import { ageYearsOf, comparisonMonthsOf, fitsYears } from "../../../lib/age/forChild";
import { practiceCandidates, recentPracticeIds, todayDose } from "../../../lib/practice/choosePractice";
import { activeProgramWeek } from "../../../lib/programs/enrolment";
import type { ChildProfile, Milestone } from "../../../types";

// Explicit editorial links only. The idea in Learn and the related practice
// keep their own wording, identities and outcomes.
const LINKS: Readonly<Record<string, readonly string[]>> = {
  "outdoor-time": ["pr-cdc-48m-13","pr-cdc-60m-13"],
  "early-number-sense": ["pr-cdc-60m-8","pr-cdc-60m-9"],
  "travel-sleep": ["pr-sleep-21"],
  "chores-by-development": ["pr-family-02","pr-cdc-48m-5","pr-cdc-60m-2"],
  "naming-feelings": ["pr-cdc-9m-1"],
  "family-meals": ["pr-family-04"],
  "picky-eating-arc": ["pr-asha-feed-24m"],
  "attention-spans": ["pr-cdc-60m-10"],
  "serve-and-return": ["pr-cdc-2m-3", "pr-cdc-4m-3", "pr-cdc-6m-3", "pr-cdc-9m-4", "pr-cdc-24m-3", "pr-cdc-36m-3"],
  "gestures-before-words": ["pr-cdc-15m-4", "pr-cdc-18m-2"],
  "language-explosion": ["pr-cdc-15m-4", "pr-cdc-24m-3", "pr-cdc-30m-4"],
  "questions-that-open": ["pr-cdc-36m-6", "pr-cdc-48m-6", "pr-cdc-48m-8", "pr-cdc-60m-6"],
  "reading-aloud": ["pr-words-01", "pr-words-02", "pr-words-03", "pr-words-04", "pr-words-05", "pr-words-06",
    "pr-cdc-24m-4", "pr-cdc-30m-5", "pr-cdc-48m-15", "pr-cdc-60m-5"],
  "storytelling-development": ["pr-words-06", "pr-cdc-60m-4"],
  "phonological-awareness": ["pr-cdc-48m-7", "pr-cdc-60m-7"],
  "pretend-play": ["pr-cdc-48m-1"],
  "separation-anxiety": ["pr-cdc-9m-2", "pr-cdc-36m-1"],
  "bedtime-routine": ["pr-sleep-07", "pr-sleep-08", "pr-sleep-06"],
  "board-games-learning": ["pr-cdc-60m-1"],
};

export const hasPracticeLink = (cardId: string) => Object.hasOwn(LINKS, cardId);

/** A pin bypasses the normal chooser. Run the chooser's eligibility pass
 * first, narrowed to the linked practices and any active program week. */
export function relatedPractice(cardId: string, child: ChildProfile, milestones: Milestone[],
  rows: readonly ActionLoopEntry[], programs: readonly unknown[], now: Date) {
  const card = learnCardById(cardId, now);
  if (!card || !hasPracticeLink(cardId) || !child.id || todayDose(rows, child.id, now)
    || !fitsYears(ageYearsOf(child, now), card.ageMin, card.ageMax)) return;
  const week = activeProgramWeek(programs, now)?.content;
  const recent = recentPracticeIds(rows, child.id, now);
  return practiceCandidates({
    childId: child.id, milestones, comparisonMonths: comparisonMonthsOf(child, now),
    coverage: {}, today: now, recentPracticeIds: recent, practices: PRACTICES,
    candidateFilter: p => LINKS[cardId].includes(p.id) && (!week || week.practices.includes(p.id))
      && !recent.includes(p.id) && practiceRenderable(p, now),
  }, 1)[0]?.practice;
}
