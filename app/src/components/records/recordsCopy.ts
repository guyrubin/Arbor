/**
 * Arbor 3.0 V15 visual completion · Lane B1 — the words of the My child record
 * objects: an area's LANDSCAPE, the record TIMELINE and the two-record
 * COMPARISON. Both parent languages travel together; their shapes are pinned
 * equal (recordsCopy.test.ts). Hebrew addresses the parent in the plural and
 * never genders the child; a child's or area's name is isolated by the caller.
 *
 * FIREWALL: counts and dates only. No score, percent, rank, trend, cause,
 * pattern or verdict. Unknowns are said as unknown ("Not recorded",
 * "Not established"); a plan is never called an observation.
 */
import type { LocalizedText } from "../../content/governance";

type Fn1 = (a: string) => string;
type Fn2 = (a: string, b: string) => string;

/** The record types the timeline can show (a plan is listed, never as an observation). */
export type RecordType = "moment" | "word" | "seen" | "hard" | "step" | "plan";
export const RECORD_TYPES: readonly RecordType[] = ["moment", "word", "seen", "hard", "step", "plan"];

export interface RecordsCopy {
  landscape: {
    title: Fn1; lead: Fn1; regionsLabel: Fn1; count: Fn1; none: string; last: Fn1;
    areaLevel: string; areaLevelLine: Fn1; wholeArea: Fn1; wholeAreaLine: string;
    compact: string; expand: string; collapse: string; withRecords: Fn2;
    selected: string; whatItIs: string; recorded: string; recordedN: Fn1; recordedNone: string;
    notReassigned: string; connected: string; editorial: string; noReads: string; areaReads: Fn1;
    showRecords: Fn1; clear: string; ask: Fn1; askDraft: Fn2; pick: string;
  };
  timeline: {
    open: string; openLine: string; kicker: string; title: string; lead: string; back: Fn1; close: string;
    areaFilter: string; typeFilter: string; allAreas: string; allTypes: string;
    count: Fn1; countOne: string; empty: string; emptyFiltered: string; listLabel: string;
    openRecord: string; openRecordAria: Fn1; select: string; selected: string; selectAria: Fn1; full: string;
    details: string; hideDetails: string; noArea: string; areaLevel: string;
    trayTitle: string; trayNone: string; trayOne: string; compare: string; clearPicks: string; remove: Fn1;
    planNote: string; noInference: string;
    stepFrom: Fn1; stepAnswer: Fn2; stepNoAnswer: string; planStatus: string; acceptedOn: Fn1;
    where: string; kept: string; practice: string; practiceHow: string; showAll: Fn1; showFewer: string;
  };
  types: Record<RecordType, string>;
  typePlural: Record<RecordType, string>;
  known: Record<RecordType, string>;
  stepSources: Record<string, string>;
  outcomes: Record<string, string>;
  compare: {
    kicker: string; title: string; lead: string; back: string; close: string; tableLabel: string;
    rowLabel: string; record: Fn1;
    when: string; type: string; area: string; words: string; known: string; how: string;
    before: string; after: string; interpretation: string;
    notRecorded: string; notEstablished: string; noWords: string; yourWords: Fn1; areaLevel: string; noArea: string;
    apart: Fn1; apartOne: string; sameDay: string;
    open: Fn1; connected: string; editorial: string; noReads: string;
    foot: string; ask: string; askDraft: (name: string, a: string, b: string) => string;
    needTwo: string; pickMore: string; stepWords: Fn1;
  };
}

const EN: RecordsCopy = {
  landscape: {
    title: (area) => `${area}, part by part`,
    lead: (area) => `${area} holds several parts. Choose one to see what it is and what you have recorded for it. Counts are of records, not a measure.`,
    regionsLabel: (area) => `Parts of ${area}`,
    count: (n) => (n === "1" ? "1 record" : `${n} records`),
    none: "No records",
    last: (d) => `Last: ${d}`,
    areaLevel: "Area-level",
    areaLevelLine: (n) => (n === "1" ? "1 record kept for the whole area" : `${n} records kept for the whole area`),
    wholeArea: (area) => `${area} as a whole`,
    wholeAreaLine: "This area has no separate parts in Arbor. Everything recorded here belongs to the whole area.",
    compact: "Parts of this area",
    expand: "Show the parts",
    collapse: "Hide the parts",
    withRecords: (n, total) => `${n} of ${total} parts have records`,
    selected: "Selected part",
    whatItIs: "What it is",
    recorded: "What is recorded",
    recordedN: (n) => (n === "1" ? "1 record filed to this part directly." : `${n} records filed to this part directly.`),
    recordedNone: "No record names this part yet.",
    notReassigned: "Area-level records are not reassigned to a part.",
    connected: "Worth reading",
    editorial: "Editorial navigation · not a claim about your child",
    noReads: "No approved read is connected to this part yet.",
    areaReads: (area) => `Reads for ${area} as a whole`,
    showRecords: (sub) => `Show records for ${sub}`,
    clear: "Back to the whole area",
    ask: (sub) => `Ask Arbor about ${sub}`,
    askDraft: (sub, area) => `What does "${sub}" cover in ${area}, and what could I notice at home?`,
    pick: "Choose a part to see it here.",
  },
  timeline: {
    open: "Over time",
    openLine: "Everything you recorded, by date",
    kicker: "Timeline",
    title: "What happened, over time?",
    lead: "Your records by date, across types. A plan is not an observation of an event. No pattern or cause is inferred.",
    back: (area) => `Back to ${area}`,
    close: "Close the timeline",
    areaFilter: "Area",
    typeFilter: "Record type",
    allAreas: "All areas",
    allTypes: "All records",
    count: (n) => `${n} records`,
    countOne: "1 record",
    empty: "Nothing recorded yet. What you keep from Now, the Line or this page appears here by date.",
    emptyFiltered: "No records match these filters.",
    listLabel: "Records by date, newest first",
    openRecord: "Open record",
    openRecordAria: (what) => `Open the record: ${what}`,
    select: "Compare",
    selected: "Selected",
    selectAria: (what) => `Select to compare: ${what}`,
    full: "Two selected. Remove one to choose another.",
    details: "Details",
    hideDetails: "Hide details",
    noArea: "No area recorded",
    areaLevel: "Area-level",
    trayTitle: "Compare two records",
    trayNone: "Choose two records with Compare.",
    trayOne: "Choose one more record.",
    compare: "Compare these two",
    clearPicks: "Clear",
    remove: (what) => `Remove from comparison: ${what}`,
    planNote: "A plan, not an observation",
    noInference: "Dates and record types only. No score, trend or cause.",
    stepFrom: (src) => `From ${src}`,
    stepAnswer: (answer, day) => `Your answer afterwards: ${answer} (${day})`,
    stepNoAnswer: "No answer recorded afterwards.",
    planStatus: "Planned. Not marked as tried.",
    acceptedOn: (day) => `Chosen ${day}`,
    where: "Where it is kept",
    kept: "Your steps (Now)",
    practice: "A practice you did",
    practiceHow: "A practice you logged",
    showAll: (n) => `Show all ${n}`,
    showFewer: "Show fewer",
  },
  types: { moment: "Moment", word: "Word", seen: "Seen it", hard: "Hard moment", step: "Step tried", plan: "Plan" },
  typePlural: { moment: "Moments", word: "Words", seen: "Seen it", hard: "Hard moments", step: "Steps tried", plan: "Plans" },
  known: {
    moment: "A moment you kept, in your words. Not an assessment.",
    word: "A word or phrase you noted.",
    seen: "Something you marked as seen.",
    hard: "A hard moment you described. Not an assessment.",
    step: "A step you chose to try.",
    plan: "A step you planned. A plan is not an observation of an event.",
  },
  stepSources: {
    onboarding: "setting up", "today-guidance": "Now", digest: "the week", "learn-read": "a read", "family-ritual": "Family",
    coach: "a conversation", plan: "a plan", vision: "a photo", "hard-moment": "a hard-moment guide", other: "Arbor",
  },
  outcomes: { did_not_help: "Tried, didn’t help", not_attempted: "Didn’t try", helped: "Helped", somewhat: "Somewhat", not_today: "Not today" },
  compare: {
    kicker: "Comparison",
    title: "Compare two records",
    lead: "Side by side, as recorded. These two records do not establish a pattern, a cause or a change in ability.",
    back: "Back to the timeline",
    close: "Close the comparison",
    tableLabel: "Two records side by side",
    rowLabel: "Compare",
    record: (n) => `Record ${n}`,
    when: "Date and time",
    type: "Type",
    area: "Area",
    words: "Recorded words",
    known: "What is known",
    how: "How it was recorded",
    before: "What came before",
    after: "What followed",
    interpretation: "Interpretation",
    notRecorded: "Not recorded",
    notEstablished: "Not established",
    noWords: "No words recorded",
    yourWords: (w) => `“${w}” (your words, not a cause)`,
    areaLevel: "area-level",
    noArea: "No area recorded",
    apart: (n) => `${n} days apart`,
    apartOne: "1 day apart",
    sameDay: "Same day",
    open: (n) => `Open record ${n}`,
    connected: "Connected reading",
    editorial: "Editorial navigation · not a causal claim",
    noReads: "No approved read is connected to these areas yet.",
    foot: "Compares only records you confirmed, with their dates, source and missing context. No ranking, cause or clinical conclusion.",
    ask: "Ask Arbor about these two",
    askDraft: (name, a, b) => `I recorded two things about ${name}: ${a}; and ${b}. What would be useful to notice or record next time?`,
    needTwo: "Choose two records on the timeline to compare them.",
    pickMore: "Choose records",
    stepWords: (w) => `The step: ${w}`,
  },
};

const HE: RecordsCopy = {
  landscape: {
    title: (area) => `${area}, חלק אחר חלק`,
    lead: (area) => `${area} כולל כמה חלקים. בחרו חלק כדי לראות מהו ומה תיעדתם עבורו. המספרים סופרים רשומות, לא מודדים.`,
    regionsLabel: (area) => `החלקים של ${area}`,
    count: (n) => (n === "1" ? "רשומה אחת" : `${n} רשומות`),
    none: "אין רשומות",
    last: (d) => `אחרונה: ${d}`,
    areaLevel: "ברמת התחום",
    areaLevelLine: (n) => (n === "1" ? "רשומה אחת שנשמרה לתחום כולו" : `${n} רשומות שנשמרו לתחום כולו`),
    wholeArea: (area) => `${area} כתחום אחד`,
    wholeAreaLine: "לתחום הזה אין חלקים נפרדים בארבור. כל מה שתועד כאן שייך לתחום כולו.",
    compact: "החלקים של התחום",
    expand: "הצגת החלקים",
    collapse: "הסתרת החלקים",
    withRecords: (n, total) => `ל־${n} מתוך ${total} חלקים יש רשומות`,
    selected: "החלק שנבחר",
    whatItIs: "מה זה",
    recorded: "מה תועד",
    recordedN: (n) => (n === "1" ? "רשומה אחת שתויקה ישירות לחלק הזה." : `${n} רשומות שתויקו ישירות לחלק הזה.`),
    recordedNone: "עדיין אין רשומה שמציינת את החלק הזה.",
    notReassigned: "רשומות ברמת התחום לא משויכות מחדש לחלק.",
    connected: "שווה לקרוא",
    editorial: "ניווט עריכתי · לא טענה על הילד או הילדה שלכם",
    noReads: "עדיין אין קריאה מאושרת שמחוברת לחלק הזה.",
    areaReads: (area) => `קריאות על ${area} כולו`,
    showRecords: (sub) => `הצגת הרשומות של ${sub}`,
    clear: "חזרה לתחום כולו",
    ask: (sub) => `לשאול את ארבור על ${sub}`,
    askDraft: (sub, area) => `מה כולל "${sub}" בתחום ${area}, ומה אפשר לשים לב אליו בבית?`,
    pick: "בחרו חלק כדי לראות אותו כאן.",
  },
  timeline: {
    open: "לאורך זמן",
    openLine: "כל מה שתיעדתם, לפי תאריך",
    kicker: "ציר זמן",
    title: "מה קרה, לאורך זמן?",
    lead: "הרשומות שלכם לפי תאריך, מכל הסוגים. תוכנית אינה תצפית על אירוע. לא מוסק דפוס או סיבה.",
    back: (area) => `חזרה אל ${area}`,
    close: "סגירת ציר הזמן",
    areaFilter: "תחום",
    typeFilter: "סוג רשומה",
    allAreas: "כל התחומים",
    allTypes: "כל הרשומות",
    count: (n) => `${n} רשומות`,
    countOne: "רשומה אחת",
    empty: "עדיין לא תועד דבר. מה שתשמרו מעכשיו, מהשיחה או מהעמוד הזה יופיע כאן לפי תאריך.",
    emptyFiltered: "אין רשומות שמתאימות לסינון הזה.",
    listLabel: "רשומות לפי תאריך, החדשה ראשונה",
    openRecord: "פתיחת הרשומה",
    openRecordAria: (what) => `פתיחת הרשומה: ${what}`,
    select: "השוואה",
    selected: "נבחרה",
    selectAria: (what) => `בחירה להשוואה: ${what}`,
    full: "נבחרו שתיים. הסירו אחת כדי לבחור אחרת.",
    details: "פרטים",
    hideDetails: "הסתרת הפרטים",
    noArea: "לא תועד תחום",
    areaLevel: "ברמת התחום",
    trayTitle: "השוואה בין שתי רשומות",
    trayNone: "בחרו שתי רשומות בעזרת ״השוואה״.",
    trayOne: "בחרו עוד רשומה אחת.",
    compare: "להשוות בין השתיים",
    clearPicks: "ניקוי",
    remove: (what) => `הסרה מההשוואה: ${what}`,
    planNote: "תוכנית, לא תצפית",
    noInference: "תאריכים וסוגי רשומות בלבד. בלי ציון, מגמה או סיבה.",
    stepFrom: (src) => `מתוך ${src}`,
    stepAnswer: (answer, day) => `התשובה שלכם אחר כך: ${answer} (${day})`,
    stepNoAnswer: "לא תועדה תשובה אחר כך.",
    planStatus: "מתוכנן. עדיין לא סומן שנוסה.",
    acceptedOn: (day) => `נבחר ${day}`,
    where: "איפה זה שמור",
    kept: "הצעדים שלכם (עכשיו)",
    practice: "תרגול שעשיתם",
    practiceHow: "תרגול שרשמתם",
    showAll: (n) => `להציג את כל ה־${n}`,
    showFewer: "להציג פחות",
  },
  types: { moment: "רגע", word: "מילה", seen: "ראינו", hard: "רגע קשה", step: "צעד שניסיתם", plan: "תוכנית" },
  typePlural: { moment: "רגעים", word: "מילים", seen: "ראינו", hard: "רגעים קשים", step: "צעדים שניסיתם", plan: "תוכניות" },
  known: {
    moment: "רגע ששמרתם, במילים שלכם. לא הערכה.",
    word: "מילה או משפט שרשמתם.",
    seen: "משהו שסימנתם שראיתם.",
    hard: "רגע קשה שתיארתם. לא הערכה.",
    step: "צעד שבחרתם לנסות.",
    plan: "צעד שתכננתם. תוכנית אינה תצפית על אירוע.",
  },
  stepSources: {
    onboarding: "ההרשמה", "today-guidance": "עכשיו", digest: "סיכום השבוע", "learn-read": "קריאה", "family-ritual": "משפחה",
    coach: "שיחה", plan: "תוכנית", vision: "תמונה", "hard-moment": "מדריך לרגע קשה", other: "ארבור",
  },
  outcomes: { did_not_help: "ניסינו ולא עזר", not_attempted: "לא ניסינו", helped: "עזר", somewhat: "קצת", not_today: "לא היום" },
  compare: {
    kicker: "השוואה",
    title: "השוואה בין שתי רשומות",
    lead: "זו לצד זו, כפי שתועדו. שתי הרשומות האלה לא מבססות דפוס, סיבה או שינוי ביכולת.",
    back: "חזרה לציר הזמן",
    close: "סגירת ההשוואה",
    tableLabel: "שתי רשומות זו לצד זו",
    rowLabel: "השוואה",
    record: (n) => `רשומה ${n}`,
    when: "תאריך ושעה",
    type: "סוג",
    area: "תחום",
    words: "המילים שתועדו",
    known: "מה ידוע",
    how: "איך זה תועד",
    before: "מה קרה קודם",
    after: "מה קרה אחר כך",
    interpretation: "פרשנות",
    notRecorded: "לא תועד",
    notEstablished: "לא בוסס",
    noWords: "לא תועדו מילים",
    yourWords: (w) => `״${w}״ (המילים שלכם, לא סיבה)`,
    areaLevel: "ברמת התחום",
    noArea: "לא תועד תחום",
    apart: (n) => `${n} ימים ביניהן`,
    apartOne: "יום אחד ביניהן",
    sameDay: "באותו יום",
    open: (n) => `פתיחת רשומה ${n}`,
    connected: "קריאה מחוברת",
    editorial: "ניווט עריכתי · לא טענה סיבתית",
    noReads: "עדיין אין קריאה מאושרת שמחוברת לתחומים האלה.",
    foot: "משווה רק רשומות שאישרתם, עם התאריכים, המקור וההקשר החסר. בלי דירוג, סיבה או מסקנה קלינית.",
    ask: "לשאול את ארבור על השתיים",
    askDraft: (name, a, b) => `תיעדתי שני דברים על ${name}: ${a}; וגם ${b}. למה כדאי לשים לב או מה לתעד בפעם הבאה?`,
    needTwo: "בחרו שתי רשומות בציר הזמן כדי להשוות ביניהן.",
    pickMore: "בחירת רשומות",
    stepWords: (w) => `הצעד: ${w}`,
  },
};

export const RECORDS_COPY: Readonly<Record<"en" | "he", RecordsCopy>> = { en: EN, he: HE };
export const recordsCopy = (lang: string): RecordsCopy => (lang === "he" ? HE : EN);

const L = (en: string, he: string): LocalizedText => ({ en, he });

/**
 * What each registry sub-area covers, in one short plain line (the landscape
 * tile and the inspector's "What it is"). Descriptive of the topic only, never
 * of the child; no norms, no ages, no thresholds.
 */
export const SUB_AREA_LINE: Readonly<Record<string, LocalizedText>> = {
  // talking
  receptive: L("Following words, questions and simple directions.", "הבנת מילים, שאלות והוראות פשוטות."),
  expressive: L("The words and phrases used to say things.", "המילים והמשפטים שבהם משתמשים כדי לומר דברים."),
  speech_sounds: L("How speech sounds are made and put together.", "איך נוצרים צלילי הדיבור ואיך הם מתחברים."),
  social_communication: L("Taking turns, pointing, showing and keeping a chat going.", "תורות, הצבעה, הראייה ושמירה על שיחה."),
  bilingual_exposure: L("Which languages are heard and used, and where.", "אילו שפות שומעים ומשתמשים בהן, ואיפה."),
  hearing_history: L("Ear infections, hearing checks and what was found.", "דלקות אוזניים, בדיקות שמיעה ומה נמצא."),
  stuttering: L("Repeats, stretches and pauses in the flow of speech.", "חזרות, מתיחות ועצירות ברצף הדיבור."),
  // moving
  gross_motor: L("Big movements: walking, running, climbing.", "תנועות גדולות: הליכה, ריצה, טיפוס."),
  posture: L("Staying steady while standing, sitting and moving.", "יציבות בעמידה, בישיבה ובתנועה."),
  coordination: L("Throwing, catching and kicking a ball.", "זריקה, תפיסה ובעיטה בכדור."),
  physical_activity: L("Time spent in active, moving play.", "זמן של משחק פעיל ותנועתי."),
  // hands
  fine_motor: L("Small hand work: threading, stacking, building.", "עבודת ידיים עדינה: השחלה, ערימה, בנייה."),
  drawing_writing: L("Holding crayons and pencils, making marks.", "אחיזת צבעים ועפרונות, שרבוט וציור."),
  sensory_responses: L("How touch, sound, light and movement are taken in.", "איך מגע, צליל, אור ותנועה נקלטים."),
  self_care_skills: L("Dressing, eating and washing with growing independence.", "התלבשות, אכילה ורחצה בעצמאות הולכת וגדלה."),
  // thinking
  problem_solving: L("Working things out: puzzles, tries and retries.", "לפתור דברים: פאזלים, ניסיון ועוד ניסיון."),
  attention: L("Staying with an activity, and shifting between them.", "להישאר עם פעילות, ולעבור בין פעילויות."),
  executive_function: L("Following steps, waiting and changing plans.", "מעקב אחרי שלבים, המתנה ושינוי תוכניות."),
  pre_academic: L("Colours, shapes, numbers and letters in play.", "צבעים, צורות, מספרים ואותיות במשחק."),
  academic: L("Learning in kindergarten or school.", "למידה בגן או בבית הספר."),
  memory: L("Remembering people, places, routines and stories.", "זיכרון של אנשים, מקומות, שגרות וסיפורים."),
  // playing
  joint_attention: L("Looking at the same thing together, and sharing it.", "להסתכל יחד על אותו דבר ולשתף בו."),
  play_stages: L("Pretend play and how play is organised.", "משחק דמיון ואיך המשחק מתארגן."),
  peer_relations: L("Playing alongside and with other children.", "משחק לצד ילדים אחרים ויחד איתם."),
  empathy: L("Noticing and responding to how others feel.", "לשים לב לרגשות של אחרים ולהגיב להם."),
  // feelings
  regulation: L("Calming down after big feelings, with or without help.", "להירגע אחרי רגשות גדולים, עם עזרה או בלעדיה."),
  attachment: L("Seeking closeness and comfort from trusted adults.", "חיפוש קרבה ונחמה אצל מבוגרים קרובים."),
  anxiety: L("Fears and worries, and what eases them.", "פחדים ודאגות, ומה מקל עליהם."),
  behaviour_types: L("Tantrums, hitting and other hard moments.", "התקפי זעם, מכות ורגעים קשים אחרים."),
  transitions: L("Goodbyes, changes and moving between activities.", "פרידות, שינויים ומעבר בין פעילויות."),
  sibling_conflict: L("Life with brothers and sisters.", "החיים עם אחים ואחיות."),
  // body
  growth_measurements: L("Height, weight and head size, as measured.", "גובה, משקל והיקף ראש, כפי שנמדדו."),
  sleep: L("Naps, nights and getting to sleep.", "תנומות, לילות והירדמות."),
  feeding_nutrition: L("Meals, foods and eating together.", "ארוחות, מאכלים ואכילה משותפת."),
  illness: L("Times of being unwell, and recovery.", "תקופות של מחלה והחלמה."),
  vision_hearing_checks: L("Eye and ear checks and their dates.", "בדיקות עיניים ואוזניים ומועדיהן."),
  preterm_correction: L("Being born early, and corrected age.", "לידה מוקדמת וגיל מתוקן."),
  // family
  parental_stress: L("Your own load and support.", "העומס שלכם והתמיכה בכם."),
  routines: L("Daily rhythms: mornings, meals, bedtime.", "קצב היום: בקרים, ארוחות, שינה."),
  school_context: L("Kindergarten, school and the people there.", "הגן, בית הספר והאנשים שם."),
  life_events: L("Moves, new siblings and other changes.", "מעברים, אח או אחות חדשים ושינויים אחרים."),
  screen_time: L("Screens at home, and how they are used.", "מסכים בבית, ואיך משתמשים בהם."),
};

/**
 * Editorial navigation: approved Learn reads that sit next to a sub-area.
 * Ids only; each is resolved at render through `learnCardById`, which re-checks
 * the pilot window, so a withdrawn or expired read never shows. A read listed
 * here is a topic neighbour, never evidence about the child.
 */
export const SUB_AREA_READS: Readonly<Record<string, readonly string[]>> = {
  receptive: ["gestures-before-words", "serve-and-return"],
  expressive: ["language-explosion", "late-talker-ranges"],
  speech_sounds: ["phonological-awareness"],
  social_communication: ["serve-and-return", "questions-that-open"],
  bilingual_exposure: ["bilingual-mixing"],
  stuttering: ["childhood-disfluency"],
  gross_motor: ["motor-range", "risky-play"],
  posture: ["tummy-time"],
  coordination: ["crossing-midline"],
  physical_activity: ["outdoor-time", "rough-and-tumble-play"],
  fine_motor: ["fine-motor-writing"],
  drawing_writing: ["fine-motor-writing", "handedness"],
  sensory_responses: ["sensory-movement"],
  self_care_skills: ["chores-by-development"],
  problem_solving: ["block-play-math"],
  attention: ["attention-spans"],
  executive_function: ["executive-function", "cognitive-flexibility"],
  pre_academic: ["early-number-sense", "phonological-awareness"],
  academic: ["growth-mindset"],
  memory: ["memory-development"],
  joint_attention: ["gestures-before-words", "serve-and-return"],
  play_stages: ["play-stages", "pretend-play"],
  peer_relations: ["board-games-learning"],
  empathy: ["empathy-development"],
  regulation: ["naming-feelings", "regulation-ladder"],
  attachment: ["separation-anxiety"],
  anxiety: ["fears-by-age", "shyness-vs-anxiety"],
  behaviour_types: ["tantrums-development", "hitting-biting"],
  transitions: ["transitions-warnings"],
  sibling_conflict: ["childhood-jealousy", "sibling-arrival"],
  sleep: ["sleep-needs-by-age", "bedtime-routine"],
  feeding_nutrition: ["picky-eating-arc", "division-of-responsibility"],
  parental_stress: ["parental-burnout", "mental-load"],
  routines: ["bedtime-routine", "transitions-warnings"],
  school_context: ["separation-anxiety"],
  life_events: ["sibling-arrival"],
  screen_time: ["screen-guidance", "co-viewing"],
};
