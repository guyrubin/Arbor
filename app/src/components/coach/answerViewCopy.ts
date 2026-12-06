/**
 * S6 (T-Answer-D, T-Answer-System §2, T-Answer-States §4) — the copy the
 * answer view owns: the top row over a settled answer, its side column ("What
 * Arbor used", "What each button makes"), the quiet "More from this answer"
 * link under the card, the two
 * suggested follow-ups that replace the card's old disclosures, and the
 * follow-up Line. Both parent languages travel together; Hebrew addresses the
 * parents in the plural, as the rest of Arbor does, and Arbor in the
 * masculine (ארבור הוא, ארבור משתמש). Arbor never says "I". The Knows chip and
 * the AI line reuse the canonical keys rather than restating them.
 */
import { translate } from "../../lib/i18n";

/** The canonical AI disclosure's first sentence ("Arbor is an AI companion,
 *  not a doctor."), without the composer's note about attached files. */
function aiDisclosure(lang: "en" | "he"): string {
  const foot = translate(lang, "companion.input.foot");
  return foot.slice(0, foot.indexOf(".") + 1);
}

export const ANSWER_VIEW_COPY = {
  en: {
    eyebrow: "Arbor's answer",
    back: (place: string) => `Back to ${place}`,
    usedTitle: "What Arbor used",
    makesTitle: "What each button makes",
    makesNote: "Each opens a short form filled in from the answer. Nothing is sent to anyone.",
    makesNoteMixed: "Nothing happens until you tap, and nothing is sent to anyone.",
    moreTitle: "More from this answer",
    listedBeside: "listed on the right",
    sheetTitle: "What Arbor used",
    followWhy: "Why might this be happening?",
    followMore: "What else could we try?",
    linePlaceholder: (name: string) => (name ? `Ask a follow-up about ${name}` : "Ask a follow-up"),
    knows: (name: string) => translate("en", "companion.line.knows", { scope: name }),
    knowsAria: (name: string) => translate("en", "companion.line.knows-aria", { scope: name }),
    aiLine: aiDisclosure("en"),
  },
  he: {
    eyebrow: "התשובה של ארבור",
    back: (place: string) => `חזרה אל ${place}`,
    usedTitle: "במה ארבור השתמש",
    makesTitle: "מה כל כפתור עושה",
    makesNote: "כל כפתור פותח טופס קצר שממולא מתוך התשובה. שום דבר לא נשלח לאף אחד.",
    makesNoteMixed: "שום דבר לא קורה עד שתגעו, ושום דבר לא נשלח לאף אחד.",
    moreTitle: "עוד מהתשובה הזו",
    listedBeside: "ברשימה שבצד",
    sheetTitle: "במה ארבור השתמש",
    followWhy: "למה זה אולי קורה?",
    followMore: "מה עוד אפשר לנסות?",
    linePlaceholder: (name: string) => (name ? `שאלת המשך על ${name}` : "שאלת המשך"),
    knows: (name: string) => translate("he", "companion.line.knows", { scope: name }),
    knowsAria: (name: string) => translate("he", "companion.line.knows-aria", { scope: name }),
    aiLine: aiDisclosure("he"),
  },
} as const;

export type AnswerViewCopy = (typeof ANSWER_VIEW_COPY)["en"];
export const answerViewCopy = (lang: string): AnswerViewCopy =>
  (lang === "he" ? ANSWER_VIEW_COPY.he : ANSWER_VIEW_COPY.en) as AnswerViewCopy;

/** The two prompts the follow-ups send. The model replies in the parent's
 *  language (getAiLanguage), so the prompt stays English like FOLLOW_UPS. */
export const ANSWER_FOLLOW_PROMPTS = {
  why: "Why might this be happening?",
  more: "What else could we try, and what should we notice?",
} as const;
