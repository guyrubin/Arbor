import { en, he } from "../lib/i18nElevation/journal";
import { fnv1a } from "../lib/promptBank";

/** B-SHELL-36 requires review of each area's first notice. Existing Journal
 * publication is not evidence of approval for this new first-run use. Entries
 * stay empty until a named reviewer signs the exact bilingual copy. No env
 * flag, date, user preference or client record can manufacture that approval. */
export interface OnboardingNoticeReview {
  key: string;
  digest: string;
  reviewedBy: string;
  reviewedAt: string;
  reviewDueAt: string;
}
export const ONBOARDING_NOTICE_REVIEWS: readonly OnboardingNoticeReview[] = Object.freeze([]);
export function onboardingNoticeDigest(key: string): string {
  return `fnv1a32:${fnv1a(JSON.stringify(["onboarding-notice-v1", key, en[key], he[key]])).toString(16)}`;
}
export function hasOnboardingNoticeReview(key: string, now = new Date()): boolean {
  const review = ONBOARDING_NOTICE_REVIEWS.find(entry => entry.key === key);
  return !!review && !!en[key]?.trim() && !!he[key]?.trim() && !!review.reviewedBy.trim()
    && Number.isFinite(now.getTime()) && Date.parse(review.reviewedAt) <= now.getTime()
    && Date.parse(review.reviewDueAt) > now.getTime() && review.digest === onboardingNoticeDigest(key);
}

/** H11 (Arbor 2.0): the board's per-topic "What's often going on" lines on the
 * tap path's first answer are new clinical copy (G-CLIN, B-SHELL-36). A key
 * ships only once a named reviewer lists it here; until then the first answer
 * is built from existing reviewed content alone. Empty on purpose. */
export const FIRST_ANSWER_REVIEWS: ReadonlySet<string> = Object.freeze(new Set<string>());
export function hasFirstAnswerReview(key: string, _now = new Date()): boolean {
  return FIRST_ANSWER_REVIEWS.has(key);
}
