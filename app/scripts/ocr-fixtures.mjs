/**
 * H05 S6 (ADR 0008): synthetic school notes for the offline OCR eval
 * (scripts/eval-ocr.mts). Invented schools, people and numbers only; the
 * images are drawn from these lines in the browser at run time and are never
 * written to disk.
 *
 * eventTokens: the dates and times the parent needs (must survive, and not
 *              only inside a "[sent …]" chat-stamp marker);
 * stampTokens: chat message timestamps (reported apart from event times);
 * keywords:    a few words the extract step relies on.
 * style: light (screenshot) · dark (dark-mode screenshot) · chat (bubbles
 * with timestamps) · paper (printed note, slightly skewed, warm paper).
 * lang: the note's main language (its direction and the normaliser's);
 * ui: the interface language the parent reads it in (default: lang). The
 * eval reads each note with the languages the app picks for `ui`
 * (src/lib/noteOcr/language.ts ocrLangsFor), so an English interface with a
 * Hebrew or mixed note is exercised (the "mix-" items, also in --quick).
 *
 * @typedef {{ id: string, lang: "en" | "he", ui?: "en" | "he", style: "light" | "dark" | "chat" | "paper", lines: string[], stamps?: string[], eventTokens: string[], stampTokens?: string[], keywords: string[] }} OcrFixture
 */

/** @type {readonly OcrFixture[]} */
export const OCR_NOTE_FIXTURES = Object.freeze([
  { id: "en-trip-light", lang: "en", style: "light",
    lines: ["Dear parents of Class 2B,", "Our trip to the Maple Farm is on 14/03/2026.", "The bus leaves at 08:15 and returns at 15:30.", "Please bring a packed lunch and a raincoat."],
    eventTokens: ["14/03/2026", "08:15", "15:30"], keywords: ["trip", "bus", "lunch", "raincoat"] },
  { id: "en-sports-dark", lang: "en", style: "dark",
    lines: ["Sports day: Friday 20 March", "Start 09:00 on the field behind the hall", "Wear the house colour t-shirt", "Parents welcome from 10:30"],
    eventTokens: ["20 March", "09:00", "10:30"], keywords: ["Sports", "field", "t-shirt", "Parents"] },
  { id: "en-chat", lang: "en", style: "chat",
    lines: ["Reminder: swimming moves to Tuesday 17:00", "Forms due back by 12.03.2026", "Bring goggles and a towel"],
    stamps: ["18:42", "18:43", "18:45"],
    eventTokens: ["17:00", "12.03.2026"], stampTokens: ["18:42", "18:43", "18:45"], keywords: ["swimming", "Forms", "goggles"] },
  { id: "en-paper", lang: "en", style: "paper",
    lines: ["Greenfield Primary School", "Parent evening on Wednesday 25/03", "Appointments from 16:00 to 19:00", "Pay 5 for the class photo by Monday"],
    eventTokens: ["25/03", "16:00", "19:00"], keywords: ["Parent", "evening", "Appointments", "photo"] },
  { id: "en-play-light", lang: "en", style: "light",
    lines: ["School play rehearsal", "Thursday 2 April at 13:45 in the hall", "Costumes need to be in school by 01/04"],
    eventTokens: ["2 April", "13:45", "01/04"], keywords: ["play", "rehearsal", "Costumes"] },
  { id: "en-dentist-dark", lang: "en", style: "dark",
    lines: ["Class dentist visit on 07/05/2026", "Consent form back by 30/04", "No food after 11:00 that day"],
    eventTokens: ["07/05/2026", "30/04", "11:00"], keywords: ["dentist", "Consent", "food"] },
  // A same-day logistics message: the pickup time wraps to the end of a line, a stamp lands within ten minutes of it.
  // (A lone dotted stamp with minutes up to 12, "13.04", reads the same as a date and cannot be told apart.)
  { id: "en-chat-wrapped", lang: "en", style: "chat",
    lines: ["Early dismissal today, pickup is at 13:10", "because of the staff meeting"],
    stamps: ["", "13:17"],
    eventTokens: ["13:10"], stampTokens: ["13:17"], keywords: ["dismissal", "pickup", "staff"] },
  { id: "he-trip-light", lang: "he", style: "light",
    lines: ["הורים יקרים של כיתה ב׳2,", "הטיול השנתי ביום חמישי 14.03", "יציאה בשעה 08:15 וחזרה ב-15:30", "נא להביא כובע ובקבוק מים"],
    eventTokens: ["14.03", "08:15", "15:30"], keywords: ["הטיול", "יציאה", "כובע", "מים"] },
  { id: "he-meeting-dark", lang: "he", style: "dark",
    lines: ["אסיפת הורים ביום שני 23.03", "בשעה 18:00 בכיתה", "נא לאשר הגעה עד 20.03"],
    eventTokens: ["23.03", "18:00", "20.03"], keywords: ["אסיפת", "הורים", "בכיתה", "לאשר"] },
  { id: "he-chat", lang: "he", style: "chat",
    lines: ["תזכורת: חוג שחייה עובר ליום שלישי 17:00", "טופס הסכמה עד 12.03", "להביא מגבת ומשקפת"],
    stamps: ["19:02", "19:05", "19:07"],
    eventTokens: ["17:00", "12.03"], stampTokens: ["19:02", "19:05", "19:07"], keywords: ["שחייה", "טופס", "מגבת"] },
  { id: "he-paper", lang: "he", style: "paper",
    lines: ["בית ספר האלון", "מסיבת סוף שנה ביום רביעי 24.06", "מתחילים בשעה 17:30 בחצר", "תשלום של 30 ש״ח עד 15.06"],
    eventTokens: ["24.06", "17:30", "15.06"], keywords: ["מסיבת", "בחצר", "תשלום"] },
  { id: "he-show-light", lang: "he", style: "light",
    lines: ["הצגת כיתה ביום ראשון 05.04", "בשעה 10:00 באולם", "תלבושת לבנה"],
    eventTokens: ["05.04", "10:00"], keywords: ["הצגת", "באולם", "תלבושת"] },
  { id: "he-vaccine-dark", lang: "he", style: "dark",
    lines: ["ביקור אחות בית הספר 11.05", "החזירו את הטופס עד 04.05", "התחלה בשעה 09:30"],
    eventTokens: ["11.05", "04.05", "09:30"], keywords: ["אחות", "הטופס", "התחלה"] },
  { id: "he-chat-wrapped", lang: "he", style: "chat",
    lines: ["יציאה מוקדמת היום, האיסוף בשעה 13:10", "בגלל ישיבת צוות"],
    stamps: ["", "13:04"],
    eventTokens: ["13:10"], stampTokens: ["13:04"], keywords: ["מוקדמת", "האיסוף", "צוות"] },
  // An English interface (an English-speaking parent in Israel): a Hebrew note,
  // an English note with one Hebrew line, and a Hebrew note with one English line.
  { id: "mix-he-note-en-ui", lang: "he", ui: "en", style: "light",
    lines: ["אסיפת הורים ביום שני 23.03", "בשעה 18:00 בכיתה", "נא לאשר הגעה עד 20.03"],
    eventTokens: ["23.03", "18:00", "20.03"], keywords: ["אסיפת", "הורים", "בכיתה", "לאשר"] },
  { id: "mix-en-note-he-line", lang: "en", ui: "en", style: "light",
    lines: ["Dear parents of Class 3A,", "The class party is on 18/06 at 16:00.", "מסיבת כיתה בחצר בית הספר", "Please bring a snack to share."],
    eventTokens: ["18/06", "16:00"], keywords: ["party", "מסיבת", "בחצר", "snack"] },
  { id: "mix-he-note-en-line", lang: "he", ui: "en", style: "dark",
    lines: ["אסיפת הורים ביום שלישי 24.03", "Zoom link in the class group", "בשעה 19:30, נא לאשר עד 22.03"],
    eventTokens: ["24.03", "19:30", "22.03"], keywords: ["אסיפת", "Zoom", "לאשר"] },
]);
