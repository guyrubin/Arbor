/**
 * AB-Child-D / B-Portrait-D / AB-MyChild-Phone (design system 2030) — the
 * words of Moments as one dated journal, its rail (Waiting for you, Arbor
 * noticed), Portrait's look-back and the phone's My child screens, in English
 * and Hebrew. The parent is addressed in the plural in Hebrew; the child is
 * named, never given a pronoun the profile did not choose.
 *
 * CLINICAL FIREWALL: every line here is a count of what the parent kept, the
 * parent's own words, or where and when something was kept. Nothing reads how
 * the child is doing, and a reading is always marked a reading.
 */
export type JournalCopy = {
  kicker: (since: string) => string;
  kickerNew: string;
  title: string;
  /** The ask card. */
  askPlaceholder: string;
  askLabel: string;
  askSend: string;
  keepNew: string;
  asks: (name: string) => string[];
  /** The 14-day strip. */
  twoWeeks: string;
  dayHint: string;
  dayClear: string;
  dayAria: (day: string, n: number) => string;
  /** The area chips. */
  filtersLabel: string;
  all: string;
  hard: string;
  hardOne: string;
  waitingArea: string;
  weekOf: (date: string) => string;
  details: string;
  nothingHere: string;
  nothingDay: string;
  /** Who kept it (the record's provenance, never a guess at a name). */
  by: { you: string; voice: string; coParent: string; confirmed: string; professional: string; document: string; other: string };
  /** Waiting for you. */
  waiting: string;
  waitingWords: string;
  toFile: (n: number) => string;
  thinks: string;
  /** An unfiled moment Arbor's word list has no guess for: the parent picks the area. */
  whichArea: string;
  pickArea: string;
  keep: string;
  notThis: string;
  keptUnder: (area: string) => string;
  leftOut: string;
  undo: string;
  failed: string;
  waitingNone: string;
  /** Arbor noticed. */
  noticed: string;
  momentsN: (n: number) => string;
  keepNote: string;
  notUseful: string;
  keptNote: string;
  dropped: string;
  noticedFoot: (name: string) => string;
  noticedNone: string;
  placeReading: (area: string, places: string) => string;
  weekendReading: (n: number, area: string) => string;
  eveningReading: (n: number, area: string) => string;
  morningReading: (n: number, area: string) => string;
  /** Places as a reading names them, lower-case in a sentence. */
  placesInline: Record<"Home" | "School" | "Transit" | "Public", string>;
  list: (items: string[]) => string;
  reassure: string;
  /** Portrait's look-back. */
  lookBack: (week: string) => string;
  lookBackLede: (n: number, areas: string, total: number, since: string) => string;
  lookBackNone: (total: number, since: string) => string;
  lookBackReading: (area: string, places: string, n: number) => string;
  /** The phone screens of My child (each its own screen). */
  phone: { time: string; pattern: string; next: string; portrait: string; newest: (area: string, day: string) => string; patternDoor: string; nextDoor: string; back: string; nextNone: string };
  areaLabel: string;
};

const listEn = (items: string[]) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const listHe = (items: string[]) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ו${items[items.length - 1]}`;

const EN: JournalCopy = {
  kicker: (since) => `My child · your record since ${since}`,
  kickerNew: "My child · your record",
  title: "Moments, in your words",
  askPlaceholder: "Ask your moments, or tell Arbor a new one…",
  askLabel: "Ask your moments",
  askSend: "Ask",
  keepNew: "Keep a new moment",
  asks: (name) => ["What helps at drop-off?", `Where does ${name} talk most?`, "What happened this week?"],
  twoWeeks: "Two weeks, by day",
  dayHint: "Tap a day to see only its moments",
  dayClear: "Show every day",
  dayAria: (day, n) => (n === 1 ? `${day}, 1 moment` : `${day}, ${n} moments`),
  filtersLabel: "Which moments",
  all: "All",
  hard: "Hard moments",
  hardOne: "Hard moment",
  waitingArea: "Not filed yet",
  weekOf: (date) => `Week of ${date}`,
  details: "Details",
  nothingHere: "No moments kept here yet.",
  nothingDay: "No moment kept on this day.",
  by: { you: "You", voice: "Your voice note", coParent: "Your co-parent", confirmed: "You confirmed it", professional: "A professional", document: "From a document", other: "Kept" },
  waiting: "Waiting for you",
  waitingWords: "From your words · waiting",
  toFile: (n) => `${n} to file`,
  thinks: "Arbor thinks:",
  whichArea: "Which area?",
  pickArea: "Choose an area",
  keep: "Keep",
  notThis: "Not this",
  keptUnder: (area) => `Kept under ${area}`,
  leftOut: "Left as you wrote it",
  undo: "Undo",
  failed: "Not saved. Try again.",
  waitingNone: "Nothing waiting. Every moment you kept is filed.",
  noticed: "Arbor noticed",
  momentsN: (n) => (n === 1 ? "1 moment" : `${n} moments`),
  keepNote: "Keep as a note",
  notUseful: "Not useful",
  keptNote: "Kept as a note on this device.",
  dropped: "Left out. Arbor won’t show it again.",
  noticedFoot: (name) => `About when and where things happen, never about how ${name} is doing.`,
  noticedNone: "Nothing to notice yet. Arbor reads where and when once a few moments share a place.",
  placeReading: (area, places) => `${area} moments came ${places}.`,
  weekendReading: (n, area) => (n === 2 ? `Both ${area} moments were at the weekend.` : `All ${n} ${area} moments were at the weekend.`),
  eveningReading: (n, area) => (n === 2 ? `Both ${area} moments came in the evening.` : `All ${n} ${area} moments came in the evening.`),
  morningReading: (n, area) => (n === 2 ? `Both ${area} moments came in the morning.` : `All ${n} ${area} moments came in the morning.`),
  placesInline: { Home: "at home", School: "at kindergarten", Transit: "on the way", Public: "out and about" },
  list: listEn,
  reassure: "Every moment stays in your words and can be edited or removed. Hard moments carry a rose dot; they are never hidden and never count as a step back.",
  lookBack: (week) => `Arbor’s look-back · week of ${week}`,
  lookBackLede: (n, areas, total, since) => `${n === 1 ? "1 new thing" : `${n} new things`} this week, in ${areas}. ${total} kept in areas since ${since}.`,
  lookBackNone: (total, since) => `Nothing new kept this week. ${total} kept in areas since ${since}.`,
  lookBackReading: (area, places, n) => `${n === 2 ? "Both" : `All ${n}`} ${area} moments came ${places}. A reading of ${n} moments, not a finding.`,
  phone: {
    time: "My child · time", pattern: "My child · a pattern", next: "My child · next step", portrait: "My child › Portrait",
    newest: (area, day) => `Newest · ${area} · ${day}`,
    patternDoor: "Where things happen", nextDoor: "One thing for today", back: "Back to the portrait",
    nextNone: "Nothing picked for today yet. Arbor picks one thing once a few moments are kept.",
  },
  areaLabel: "Area",
};

const HE: JournalCopy = {
  kicker: (since) => `הילד שלי · התיעוד שלכם מאז ${since}`,
  kickerNew: "הילד שלי · התיעוד שלכם",
  title: "רגעים, במילים שלכם",
  askPlaceholder: "שאלו את הרגעים שלכם, או ספרו לארבור רגע חדש…",
  askLabel: "שאלו את הרגעים שלכם",
  askSend: "לשאול",
  keepNew: "לשמור רגע חדש",
  asks: (name) => ["מה עוזר בפרידה בבוקר?", `איפה ${name} מדבר/ת הכי הרבה?`, "מה קרה השבוע?"],
  twoWeeks: "שבועיים, יום אחרי יום",
  dayHint: "הקישו על יום כדי לראות רק את הרגעים שלו",
  dayClear: "להציג את כל הימים",
  dayAria: (day, n) => (n === 1 ? `${day}, רגע אחד` : `${day}, ${n} רגעים`),
  filtersLabel: "אילו רגעים",
  all: "הכול",
  hard: "רגעים קשים",
  hardOne: "רגע קשה",
  waitingArea: "עוד לא תויק",
  weekOf: (date) => `השבוע של ${date}`,
  details: "פרטים",
  nothingHere: "עוד לא נשמרו כאן רגעים.",
  nothingDay: "לא נשמר רגע ביום הזה.",
  by: { you: "אתם", voice: "הקלטה שלכם", coParent: "ההורה השני", confirmed: "אישרתם", professional: "איש מקצוע", document: "ממסמך", other: "נשמר" },
  waiting: "מחכה לכם",
  waitingWords: "מהמילים שלכם · מחכה",
  toFile: (n) => (n === 1 ? "אחד לתיוק" : `${n} לתיוק`),
  thinks: "ארבור חושבת:",
  whichArea: "לאיזה תחום?",
  pickArea: "בחרו תחום",
  keep: "לשמור",
  notThis: "לא זה",
  keptUnder: (area) => `נשמר תחת ${area}`,
  leftOut: "נשאר כמו שכתבתם",
  undo: "ביטול",
  failed: "לא נשמר. נסו שוב.",
  waitingNone: "שום דבר לא מחכה. כל רגע ששמרתם מתויק.",
  noticed: "ארבור שמה לב",
  momentsN: (n) => (n === 1 ? "רגע אחד" : `${n} רגעים`),
  keepNote: "לשמור כהערה",
  notUseful: "לא מועיל",
  keptNote: "נשמר כהערה במכשיר הזה.",
  dropped: "הוסר. ארבור לא תציג את זה שוב.",
  noticedFoot: (name) => `על מתי ואיפה דברים קורים, אף פעם לא על איך ${name} מסתדר/ת.`,
  noticedNone: "עוד אין מה לשים לב. ארבור קוראת איפה ומתי כשכמה רגעים חולקים מקום.",
  placeReading: (area, places) => `רגעי ה${area} קרו ${places}.`,
  weekendReading: (n, area) => (n === 2 ? `שני רגעי ה${area} היו בסוף השבוע.` : `כל ${n} רגעי ה${area} היו בסוף השבוע.`),
  eveningReading: (n, area) => (n === 2 ? `שני רגעי ה${area} היו בערב.` : `כל ${n} רגעי ה${area} היו בערב.`),
  morningReading: (n, area) => (n === 2 ? `שני רגעי ה${area} היו בבוקר.` : `כל ${n} רגעי ה${area} היו בבוקר.`),
  placesInline: { Home: "בבית", School: "בגן", Transit: "בדרך", Public: "בחוץ" },
  list: listHe,
  reassure: "כל רגע נשאר במילים שלכם ואפשר לערוך או למחוק אותו. לרגעים קשים יש נקודה ורודה; הם אף פעם לא מוסתרים ואף פעם לא נחשבים צעד אחורה.",
  lookBack: (week) => `המבט לאחור של ארבור · השבוע של ${week}`,
  lookBackLede: (n, areas, total, since) => `${n === 1 ? "דבר חדש אחד" : `${n} דברים חדשים`} השבוע, ב${areas}. ${total} שמורים בתחומים מאז ${since}.`,
  lookBackNone: (total, since) => `השבוע לא נשמר משהו חדש. ${total} שמורים בתחומים מאז ${since}.`,
  lookBackReading: (area, places, n) => `${n === 2 ? "שני" : `כל ${n}`} רגעי ה${area} קרו ${places}. קריאה של ${n} רגעים, לא ממצא.`,
  phone: {
    time: "הילד שלי · זמן", pattern: "הילד שלי · דפוס", next: "הילד שלי · הצעד הבא", portrait: "הילד שלי › דיוקן",
    newest: (area, day) => `הכי חדש · ${area} · ${day}`,
    patternDoor: "איפה דברים קורים", nextDoor: "דבר אחד להיום", back: "חזרה לדיוקן",
    nextNone: "עוד לא נבחר משהו להיום. ארבור בוחרת דבר אחד אחרי שנשמרים כמה רגעים.",
  },
  areaLabel: "תחום",
};

export const JOURNAL_COPY: Readonly<Record<"en" | "he", JournalCopy>> = { en: EN, he: HE };
export const journalCopy = (uiLang: string): JournalCopy => JOURNAL_COPY[uiLang === "he" ? "he" : "en"];
