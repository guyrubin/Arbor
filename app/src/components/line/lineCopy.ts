/**
 * S2 (Arbor Design System 2030, A-System §5 and the place boards) — the Arbor Line's own
 * words: the prompt each place draws (AB-Family-D, AB-Family-Week, B-Portrait-D, AB-Child-D,
 * AB-Together-D) and the two in-bar states after the parent's words, "Arbor suggests" and
 * "Kept". English and Hebrew; Hebrew addresses the parents in the plural, as the rest of
 * the Line does. Area names come from the one domain registry (elev.domains.*.short),
 * never from here. No count, no score, no verdict: the suggestion names an AREA only.
 */
export type LineCopyKey =
  | "placeholder.family"
  | "placeholder.family.weeks"
  | "placeholder.child.area"
  | "placeholder.moments"
  | "placeholder.together.practice"
  | "placeholder.together.daily-play"
  | "placeholder.together.stories"
  | "placeholder.together.programs"
  // S2 (critic S2-C1-02, SHELL-05): the phone's own short prompts, so each fits at 390 px in
  // English and Hebrew (AB-Phone, AB-Hebrew-Phone draw the short line).
  | "placeholder.family.phone"
  | "placeholder.family.weeks.phone"
  | "placeholder.child.area.phone"
  | "placeholder.moments.phone"
  | "placeholder.together.practice.phone"
  | "placeholder.together.daily-play.phone"
  | "placeholder.together.stories.phone"
  | "placeholder.together.programs.phone"
  | "placeholder.week.phone"
  | "placeholder.care"
  | "placeholder.care.phone"
  | "topic.family"
  | "suggest.label"
  | "suggest.area"
  | "suggest.none"
  | "suggest.keep"
  | "suggest.keep-aria"
  | "suggest.edit"
  | "suggest.dismiss"
  | "kept.area"
  | "kept.none"
  | "kept.undo"
  | "kept.undo-aria"
  | "kept.undone"
  | "quick.hard";

const en: Record<LineCopyKey, string> = {
  "placeholder.family": "Paste a message, or ask who has what",
  "placeholder.family.weeks": "Ask who is free, or add a date by voice",
  "placeholder.child.area": "Ask about {area}, or keep something you saw",
  "placeholder.moments": "Ask about a moment, or keep a new one",
  "placeholder.together.practice": "Ask about a routine, or make a new one",
  "placeholder.together.daily-play": "Ask for a game for the car, the bath or a rainy day",
  "placeholder.together.stories": "Ask for a story about something coming up",
  "placeholder.together.programs": "Ask about a program, or what this week’s skill is for",
  "placeholder.family.phone": "Paste or ask who has what",
  "placeholder.family.weeks.phone": "Ask who is free…",
  "placeholder.child.area.phone": "Ask about {area}…",
  "placeholder.moments.phone": "Ask or keep a moment…",
  "placeholder.together.practice.phone": "Ask about a routine…",
  "placeholder.together.daily-play.phone": "Ask for a game…",
  "placeholder.together.stories.phone": "Ask for a story…",
  "placeholder.together.programs.phone": "Ask about a program…",
  "placeholder.week.phone": "Ask about your week…",
  "placeholder.care": "Ask about the next visit, or keep something for it",
  "placeholder.care.phone": "Ask about the next visit…",
  "topic.family": "the family",
  "suggest.label": "Arbor suggests",
  "suggest.area": "A moment for {area}",
  "suggest.none": "A moment to keep",
  "suggest.keep": "Keep",
  "suggest.keep-aria": "Keep: {what}",
  "suggest.edit": "Edit",
  "suggest.dismiss": "Not now",
  "kept.area": "Kept on {area}",
  "kept.none": "Kept in Moments",
  "kept.undo": "Undo",
  "kept.undo-aria": "Undo: {what}",
  "kept.undone": "Not kept. Your words are back in the Line.",
  "quick.hard": "A hard moment",
};

const he: Record<LineCopyKey, string> = {
  "placeholder.family": "להדביק הודעה, או לשאול מי לוקח מה",
  "placeholder.family.weeks": "לשאול מי פנוי, או להוסיף תאריך בקול",
  "placeholder.child.area": "לשאול על {area}, או לשמור משהו שראיתם",
  "placeholder.moments": "לשאול על רגע, או לשמור רגע חדש",
  "placeholder.together.practice": "לשאול על שגרה, או ליצור שגרה חדשה",
  "placeholder.together.daily-play": "לבקש משחק לאוטו, לאמבטיה או ליום גשום",
  "placeholder.together.stories": "לבקש סיפור על משהו שמחכה לכם",
  "placeholder.together.programs": "לשאול על תוכנית, או בשביל מה המיומנות של השבוע",
  "placeholder.family.phone": "להדביק או לשאול מי לוקח מה",
  "placeholder.family.weeks.phone": "לשאול מי פנוי…",
  "placeholder.child.area.phone": "לשאול על {area}…",
  "placeholder.moments.phone": "לשאול או לשמור רגע…",
  "placeholder.together.practice.phone": "לשאול על שגרה…",
  "placeholder.together.daily-play.phone": "לבקש משחק…",
  "placeholder.together.stories.phone": "לבקש סיפור…",
  "placeholder.together.programs.phone": "לשאול על תוכנית…",
  "placeholder.week.phone": "לשאול על השבוע…",
  "placeholder.care": "לשאול על הביקור הבא, או לשמור משהו בשבילו",
  "placeholder.care.phone": "לשאול על הביקור הבא…",
  "topic.family": "המשפחה",
  "suggest.label": "ארבור מציע",
  "suggest.area": "רגע בתחום {area}",
  "suggest.none": "רגע לשמירה",
  "suggest.keep": "לשמור",
  "suggest.keep-aria": "לשמור: {what}",
  "suggest.edit": "עריכה",
  "suggest.dismiss": "לא עכשיו",
  "kept.area": "נשמר בתחום {area}",
  "kept.none": "נשמר ברגעים",
  "kept.undo": "ביטול",
  "kept.undo-aria": "ביטול: {what}",
  "kept.undone": "לא נשמר. המילים שלכם חזרו לשורה.",
  "quick.hard": "רגע קשה",
};

export const LINE_COPY = { en, he } as const;

/** U+2068 FIRST STRONG ISOLATE … U+2069 POP DIRECTIONAL ISOLATE: a Latin name or area keeps
 *  its own order inside a Hebrew sentence (and a Hebrew one inside English). */
export const isolate = (words: string): string => (words ? `⁨${words}⁩` : words);

export function lineCopy(lang: "en" | "he", key: LineCopyKey, vars: Record<string, string> = {}): string {
  return LINE_COPY[lang][key].replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}
