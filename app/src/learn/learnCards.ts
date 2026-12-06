/**
 * Learn Library — assembled seed catalogue (P1: 20 cards, 2 per shelf).
 * Batches stay separate files so authoring waves land as additive diffs.
 */
import type { LearnCard } from "./learnLibrary";
import { LEARN_CARDS_CORE } from "./learnCardsCore";
import { LEARN_CARDS_MORE } from "./learnCardsMore";
import { LEARN_CARDS_BATCH2A } from "./learnCardsBatch2a";
import { LEARN_CARDS_BATCH2B } from "./learnCardsBatch2b";
import { LEARN_CARDS_BATCH2C } from "./learnCardsBatch2c";
import { LEARN_CARDS_BATCH3A } from "./learnCardsBatch3a";
import { LEARN_CARDS_BATCH3B } from "./learnCardsBatch3b";
import { LEARN_CARDS_BATCH3C } from "./learnCardsBatch3c";
import { LEARN_CARDS_BATCH4A } from "./learnCardsBatch4a";
import { LEARN_CARDS_BATCH4B } from "./learnCardsBatch4b";
import { isLearnPilotCard, isLearnPilotPublishable, publishedLearnPilotCards } from "./learnPilotRelease";

/**
 * Batch 4 ships under the editorial pilot, so it is assembled THROUGH the
 * release contract rather than spread in directly. Every Learn consumer reads
 * this one registry, so a card that fails the contract — withdrawn, expired,
 * edited away from its pinned digest, or missing Hebrew — is unreachable
 * everywhere at once, with no second code path to disagree.
 *
 * The window is evaluated when this module is first imported. That is the
 * intended granularity for a months-long pilot: a running session keeps the
 * catalogue it started with, and the next load re-evaluates.
 */
const LEARN_CARDS_PILOT = publishedLearnPilotCards([...LEARN_CARDS_BATCH4A, ...LEARN_CARDS_BATCH4B]);

export const LEARN_CARDS: LearnCard[] = [
  ...LEARN_CARDS_CORE,
  ...LEARN_CARDS_MORE,
  ...LEARN_CARDS_BATCH2A,
  ...LEARN_CARDS_BATCH2B,
  ...LEARN_CARDS_BATCH2C,
  ...LEARN_CARDS_BATCH3A,
  ...LEARN_CARDS_BATCH3B,
  ...LEARN_CARDS_BATCH3C,
  ...LEARN_CARDS_PILOT,
];

/**
 * V15 KN-03 / KB-02: a pilot card reached by DIRECT id (deep link, saved
 * bookmark, program lesson) or from the catalogue cached at module load is
 * re-checked against the clock at call time, so a session that loaded before
 * the pilot expired (or a withdrawn card) never renders it, and an unreadable
 * clock renders no pilot card.
 */
const liveAt = (card: LearnCard, now: Date): boolean => !isLearnPilotCard(card.id) || isLearnPilotPublishable(card, now);

export const learnCardById = (id: string, now: Date = new Date()): LearnCard | undefined => {
  const card = LEARN_CARDS.find((c) => c.id === id);
  return card && liveAt(card, now) ? card : undefined;
};

/** The catalogue as it stands at `now` (the module-load list minus any pilot card that has since closed). */
export const liveLearnCards = (now: Date = new Date()): LearnCard[] => LEARN_CARDS.filter((card) => liveAt(card, now));
