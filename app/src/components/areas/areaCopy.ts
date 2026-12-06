/**
 * H17 · H37 (Arbor 2.0, board CAP-Areas) — the words of an area page. Both
 * parent languages travel together; their shapes are pinned equal
 * (areaCopy.test.ts). Hebrew addresses the parent in the plural and never
 * genders the child; a child's or area's name is isolated by the caller.
 * No score, no percent, no verdict token; "Most children by" appears only as
 * the explanation of the source's own age line.
 */
type Fn1 = (a: string) => string;
type Fn2 = (a: string, b: string) => string;

export interface AreaCopy {
  back: Fn1;
  areasNav: string;
  kept: Fn1;
  nothingYet: string;
  keptHere: Fn1;
  nothingHere: string;
  keptWord: string;
  keptIn: Fn1;
  today: string;
  keptBetween: (area: string, n: string, from: string) => string;
  subAreas: string;
  lane: { notice: string; doToday: string; play: string; program: string; ai: string; others: string };
  heard: {
    label: string; keptLabel: string; skippedLabel: string;
    thinks: Fn1; keep: string; another: string; notThis: string; pick: string;
    kept: Fn1; skipped: string; undo: string; failed: string;
  };
  notice: {
    head: string; headAt: Fn1; headNothing: string; headListen: Fn1; listenNote: string; ageNote: string; routineNote: string;
    keepWords: string; emptyNoAge: Fn1; emptyNone: string; emptyFamily: Fn1; keptToday: string; undo: string; source: string; mostBy: Fn1;
    after: Fn1;
  };
  doToday: { below: string; minutes: Fn1; empty: string };
  play: { where: string; open: string; storiesTitle: string; storiesLine: string; storiesOpen: string; storiesWhere: string; empty: string; emptyFamily: Fn1; details: string };
  program: {
    week: Fn2; paused: Fn2; open: string; planDay: Fn2; planOpen: string; startWeeks: Fn1; startOpen: string;
    noneTitle: string; noneLine: Fn1; noneFamilyTitle: string; noneFamilyLine: string; olderTitle: Fn1; olderLine: string;
    /** A program this child already finished, with the real finish date (never a static week). */
    finished: Fn1;
  };
  /** Arbor 3.0 V15 slice A — no approved match in Do today, Play it or Program: said once, plainly. */
  noMatch: { title: Fn1; line: string };
  ai: { foot: Fn1 };
  full: {
    title: string; steps: string; say: string; why: string; ageLine: string; ageFrom: Fn1; need: string; change: string; notice: string; source: string;
    easier: Fn1; harder: Fn1; noWhy: string; noChange: string; noSource: string; next: string; noNext: string;
    needNothing: string; needLine: Fn2; lastHarder: string; lastEasier: string; openSource: Fn1;
  };
  tried: {
    question: string; did: string; easier: string; same: string; harder: string;
    idle: string; noteHarder: string; noteEasier: string; noteKept: string; undo: string; failed: string;
  };
  door: string;
  phone: { helpIn: Fn1; heard: string; noticeAt: Fn1; noticeHint: string; kept: Fn1; nothingYet: string; doTitle: Fn2; open: string; close: string };
  /** Arbor 3.0 V15 slice A — the area's own record, shown before the help. */
  record: {
    title: string; note: Fn1; all: string; filter: string; empty: string; emptySub: Fn1; showAll: Fn1; showFewer: string;
    open: Fn2; helpBelow: string;
  };
}

export const AREA_COPY: { en: AreaCopy; he: AreaCopy } = {
  en: {
    back: (name) => `${name}’s portrait`,
    areasNav: "Areas",
    kept: (n) => `${n} kept`,
    nothingYet: "nothing yet",
    keptHere: (n) => `${n} kept here`,
    nothingHere: "Nothing kept here yet",
    keptWord: "kept here",
    keptIn: (area) => `kept in ${area}`,
    today: "today",
    keptBetween: (area, n, from) => `${area}: ${n} kept between ${from} and today`,
    subAreas: "What this area covers",
    lane: { notice: "1 · Notice", doToday: "2 · Do today", play: "3 · Play it", program: "4 · Program", ai: "5 · Arbor’s AI here", others: "6 · With others" },
    heard: {
      label: "Arbor heard, from your words this week",
      keptLabel: "Kept from your words",
      skippedLabel: "Left out",
      thinks: (area) => `Arbor thinks this is ${area}.`,
      keep: "Keep here",
      another: "Another area",
      notThis: "Not this",
      pick: "Which area?",
      kept: (area) => `Kept under ${area}, with its date and your words.`,
      skipped: "Arbor won’t suggest this moment again; it stays in your journal as you wrote it.",
      undo: "Undo",
      failed: "Not saved. Try again.",
    },
    notice: {
      head: "Three to notice now",
      headAt: (age) => `Three to notice at ${age}`,
      headNothing: "Nothing yet. Three to start with",
      headListen: (age) => `Things to listen for at ${age}`,
      listenNote: "From six, Arbor listens for stories in your words instead of milestones, so nothing here has an age line.",
      ageNote: "“Most children by” is the age about three in four children reach it: the source’s line, never a status.",
      routineNote: "No age line here: these are routines to notice, not milestones.",
      keepWords: "Keep it in your words",
      emptyNoAge: (name) => `Add ${name}’s birthday in About, and the items for this age appear here.`,
      emptyNone: "Nothing in the catalogue here for this age. Keep what you notice, in your words.",
      emptyFamily: (name) => `Not milestones: the world around ${name}. Keep what changes, in your words.`,
      keptToday: "Kept today",
      undo: "Undo",
      source: "Source",
      mostBy: (age) => `most children by ${age}`,
      after: (area) => `Kept in ${area}, with today’s date.`,
    },
    doToday: { below: "The full activity is below ↓", minutes: (n) => `${n} min`, empty: "Nothing to do here for this age yet." },
    play: {
      where: "Together › Play",
      open: "Open Play",
      storiesTitle: "A bedtime story read aloud",
      storiesLine: "Calm, short, in your language. Read by you or in Arbor’s voice.",
      storiesOpen: "Open Stories",
      storiesWhere: "Together › Stories",
      empty: "No game for this area yet.",
      emptyFamily: (name) => `No game here: family is the people around ${name}, not something to practise.`,
      details: "What it is, in full",
    },
    program: {
      week: (n, m) => `Week ${n} of ${m}`,
      paused: (n, m) => `Paused at week ${n} of ${m}`,
      open: "Open the program",
      planDay: (n, m) => `Day ${n} of ${m}`,
      planOpen: "Open the plan",
      startWeeks: (n) => `${n} weeks · five minutes a day, for you`,
      startOpen: "See the program",
      noneTitle: "No program yet",
      noneLine: (n) => `${n} practices in this area, offered one at a time.`,
      noneFamilyTitle: "No program here",
      noneFamilyLine: "Context makes the other areas’ answers fit your family.",
      olderTitle: (age) => `Programs for ${age}: not written yet`,
      olderLine: "Talk Together and Steady Nights are for younger children. This lane says so instead of disappearing.",
      finished: (date) => `You finished it on ${date}. You can start it again.`,
    },
    noMatch: {
      title: (area) => `No ready-made idea for ${area} yet`,
      line: "There is no activity, game or program written for this area at this age, and Arbor does not make one up. You can ask about it, or bring a worry to Care.",
    },
    ai: {
      foot: (name) => `It works from what you kept and tell it. It never reads ${name} and never compares areas.`,
    },
    full: {
      title: "2 · Do today, in full",
      steps: "Steps",
      say: "Say",
      why: "Purpose",
      ageLine: "Age",
      ageFrom: (n) => `From ${n} months`,
      need: "Time and things",
      change: "Change it",
      notice: "Notice",
      source: "Source",
      easier: (x) => `Easier: ${x}`,
      harder: (x) => `Harder: ${x}`,
      noWhy: "No purpose written for this one yet.",
      noChange: "No easier or harder version written yet.",
      noSource: "No source on this activity yet.",
      next: "Next:",
      noNext: "Nothing after this one yet.",
      needNothing: "nothing needed",
      needLine: (min, things) => `${min} · ${things}`,
      lastHarder: "Last time felt harder, so the easier version comes first.",
      lastEasier: "Last time felt easier, so the harder version comes first.",
      openSource: (label) => `Open the source: ${label}`,
    },
    tried: {
      question: "How did it go?",
      did: "Did it",
      easier: "Easier",
      same: "Same",
      harder: "Harder",
      idle: "One tap. It decides what Arbor offers next.",
      noteHarder: "Noted. Next time Arbor offers the easier version first.",
      noteEasier: "Noted. Next time Arbor offers the harder version.",
      noteKept: "Kept, with today’s date.",
      undo: "Undo",
      failed: "Not saved. Try again.",
    },
    door: "Six ways to help",
    phone: {
      helpIn: (area) => `Help in ${area}`,
      heard: "Arbor heard",
      noticeAt: (age) => `Notice at ${age}`,
      noticeHint: "tap for Seen it, Not yet, Not sure",
      kept: (subs) => (subs ? `kept · ${subs}` : "kept"),
      nothingYet: "nothing yet",
      doTitle: (title, min) => `${title} · ${min}`,
      open: "Show the full activity",
      close: "Hide the full activity",
    },
    record: {
      title: "Recorded moments",
      note: (name) => `A record of what you kept, not a measure of ${name}.`,
      all: "All",
      filter: "Show records for",
      empty: "No observations recorded for this area yet.",
      emptySub: (sub) => `No record names ${sub} directly. Records kept for the whole area are under All.`,
      showAll: (n) => `Show all ${n}`,
      showFewer: "Show fewer",
      open: (date, what) => `Open the record from ${date}: ${what}`,
      helpBelow: "Ideas for this area are below.",
    },
  },
  he: {
    back: (name) => `הדיוקן של ${name}`,
    areasNav: "תחומים",
    kept: (n) => `${n} נשמרו`,
    nothingYet: "עוד אין",
    keptHere: (n) => `${n} נשמרו כאן`,
    nothingHere: "עוד לא נשמר כאן דבר",
    keptWord: "נשמרו כאן",
    keptIn: (area) => `נשמרו ב${area}`,
    today: "היום",
    keptBetween: (area, n, from) => `${area}: ${n} נשמרו בין ${from} להיום`,
    subAreas: "מה התחום הזה כולל",
    lane: { notice: "1 · לשים לב", doToday: "2 · לעשות היום", play: "3 · לשחק", program: "4 · תוכנית", ai: "5 · הבינה של ארבור כאן", others: "6 · עם אחרים" },
    heard: {
      label: "ארבור שמעה, מהמילים שלכם השבוע",
      keptLabel: "נשמר מהמילים שלכם",
      skippedLabel: "הושאר בחוץ",
      thinks: (area) => `לדעת ארבור זה שייך לתחום: ${area}.`,
      keep: "לשמור כאן",
      another: "תחום אחר",
      notThis: "לא זה",
      pick: "לאיזה תחום?",
      kept: (area) => `נשמר תחת ${area}, עם התאריך והמילים שלכם.`,
      skipped: "ארבור לא תציע את הרגע הזה שוב; הוא נשאר ביומן כמו שכתבתם.",
      undo: "ביטול",
      failed: "לא נשמר. נסו שוב.",
    },
    notice: {
      head: "שלושה דברים לשים לב אליהם עכשיו",
      headAt: (age) => `שלושה דברים לשים לב אליהם בגיל ${age}`,
      headNothing: "עוד אין. שלושה להתחלה",
      headListen: (age) => `דברים להקשיב להם בגיל ${age}`,
      listenNote: "מגיל שש ארבור מקשיבה לסיפורים במילים שלכם במקום לאבני דרך, ולכן אין כאן קו גיל.",
      ageNote: "“רוב הילדים עד” הוא הגיל שבו בערך שלושה מכל ארבעה ילדים מגיעים לזה: השורה של המקור, אף פעם לא מצב.",
      routineNote: "אין כאן קו גיל: אלה שגרות לשים לב אליהן, לא אבני דרך.",
      keepWords: "לשמור במילים שלכם",
      emptyNoAge: (name) => `הוסיפו את יום ההולדת של ${name} ב״אודות״, והפריטים לגיל הזה יופיעו כאן.`,
      emptyNone: "אין כאן פריטים מהקטלוג לגיל הזה. שמרו את מה שאתם שמים לב אליו, במילים שלכם.",
      emptyFamily: (name) => `לא אבני דרך: העולם שסביב ${name}. שמרו את מה שמשתנה, במילים שלכם.`,
      keptToday: "נשמר היום",
      undo: "ביטול",
      source: "מקור",
      mostBy: (age) => `רוב הילדים עד גיל ${age}`,
      after: (area) => `נשמר ב${area}, עם התאריך של היום.`,
    },
    doToday: { below: "הפעילות המלאה למטה ↓", minutes: (n) => `${n} דק׳`, empty: "עוד אין כאן מה לעשות לגיל הזה." },
    play: {
      where: "ביחד › משחק",
      open: "לפתוח את המשחק",
      storiesTitle: "סיפור לפני השינה, בקול",
      storiesLine: "רגוע, קצר, בשפה שלכם. בקול שלכם או בקול של ארבור.",
      storiesOpen: "לפתוח את הסיפורים",
      storiesWhere: "ביחד › סיפורים",
      empty: "עוד אין משחק לתחום הזה.",
      emptyFamily: (name) => `אין כאן משחק: משפחה היא האנשים שסביב ${name}, לא משהו לתרגל.`,
      details: "הפרטים המלאים",
    },
    program: {
      week: (n, m) => `שבוע ${n} מתוך ${m}`,
      paused: (n, m) => `מושהה בשבוע ${n} מתוך ${m}`,
      open: "לפתוח את התוכנית",
      planDay: (n, m) => `יום ${n} מתוך ${m}`,
      planOpen: "לפתוח את התוכנית",
      startWeeks: (n) => `${n} שבועות · חמש דקות ביום, בשבילכם`,
      startOpen: "לראות את התוכנית",
      noneTitle: "עוד אין תוכנית",
      noneLine: (n) => `${n} תרגולים בתחום הזה, אחד בכל פעם.`,
      noneFamilyTitle: "אין כאן תוכנית",
      noneFamilyLine: "ההקשר עוזר לתשובות בתחומים האחרים להתאים למשפחה שלכם.",
      olderTitle: (age) => `תוכניות לגילאי ${age}: עוד לא נכתבו`,
      olderLine: "מדברים ביחד ולילות רגועים נועדו לילדים צעירים יותר. השורה הזאת אומרת זאת במקום להיעלם.",
      finished: (date) => `סיימתם אותה ב־${date}. אפשר להתחיל אותה שוב.`,
    },
    noMatch: {
      title: (area) => `עוד אין רעיון מוכן לתחום ${area}`,
      line: "אין פעילות, משחק או תוכנית שנכתבו לתחום הזה בגיל הזה, וארבור לא ממציאה אחד. אפשר לשאול עליו, או להביא דאגה ל״טיפול״.",
    },
    ai: {
      foot: (name) => `היא עובדת ממה ששמרתם וסיפרתם. היא אף פעם לא מעריכה את ${name} ולא משווה בין תחומים.`,
    },
    full: {
      title: "2 · לעשות היום, במלואו",
      steps: "שלבים",
      say: "לומר",
      why: "מטרה",
      ageLine: "גיל",
      ageFrom: (n) => `מגיל ${n} חודשים`,
      need: "זמן ודברים",
      change: "לשנות",
      notice: "לשים לב",
      source: "מקור",
      easier: (x) => `קל יותר: ${x}`,
      harder: (x) => `מאתגר יותר: ${x}`,
      noWhy: "עוד לא נכתבה מטרה לפעילות הזאת.",
      noChange: "עוד לא נכתבה גרסה קלה או מאתגרת יותר.",
      noSource: "עוד אין מקור לפעילות הזאת.",
      next: "הבא:",
      noNext: "עוד אין משהו אחרי זה.",
      needNothing: "לא צריך כלום",
      needLine: (min, things) => `${min} · ${things}`,
      lastHarder: "בפעם הקודמת היה קשה יותר, אז הגרסה הקלה באה קודם.",
      lastEasier: "בפעם הקודמת היה קל יותר, אז הגרסה המאתגרת באה קודם.",
      openSource: (label) => `לפתוח את המקור: ${label}`,
    },
    tried: {
      question: "איך היה?",
      did: "עשינו",
      easier: "קל יותר",
      same: "אותו דבר",
      harder: "קשה יותר",
      idle: "הקשה אחת. היא קובעת מה ארבור תציע בפעם הבאה.",
      noteHarder: "נרשם. בפעם הבאה ארבור תציע קודם את הגרסה הקלה.",
      noteEasier: "נרשם. בפעם הבאה ארבור תציע את הגרסה המאתגרת.",
      noteKept: "נשמר, עם התאריך של היום.",
      undo: "ביטול",
      failed: "לא נשמר. נסו שוב.",
    },
    door: "שש דרכים לעזור",
    phone: {
      helpIn: (area) => `עזרה ב${area}`,
      heard: "ארבור שמעה",
      noticeAt: (age) => `לשים לב בגיל ${age}`,
      noticeHint: "הקישו: ראיתי, עוד לא, לא בטוחים",
      kept: (subs) => (subs ? `נשמרו · ${subs}` : "נשמרו"),
      nothingYet: "עוד אין",
      doTitle: (title, min) => `${title} · ${min}`,
      open: "להציג את הפעילות המלאה",
      close: "להסתיר את הפעילות המלאה",
    },
    record: {
      title: "רגעים שתיעדתם",
      note: (name) => `תיעוד של מה ששמרתם, לא מדד של ${name}.`,
      all: "הכול",
      filter: "להציג תיעוד עבור",
      empty: "עדיין לא תועדו תצפיות בתחום הזה.",
      emptySub: (sub) => `אין תיעוד שמציין ישירות את ${sub}. מה שנשמר לתחום כולו מופיע תחת הכול.`,
      showAll: (n) => `להציג את כל ${n}`,
      showFewer: "להציג פחות",
      open: (date, what) => `לפתוח את התיעוד מ־${date}: ${what}`,
      helpBelow: "רעיונות לתחום הזה מופיעים למטה.",
    },
  },
};

/** CAP-Areas "Three to notice at three": the child's age in whole years, as a word (1–5); null = say "now". */
const AGE_WORD = { en: ["", "one", "two", "three", "four", "five"], he: ["", "שנה", "שנתיים", "שלוש", "ארבע", "חמש"] } as const;
export function ageInWords(lang: "en" | "he", months: number | null): string | null {
  if (months === null || !Number.isFinite(months) || months < 12) return null;
  return AGE_WORD[lang][Math.floor(months / 12)] || null;
}

export const areaCopy = (lang: string): AreaCopy => (lang === "he" ? AREA_COPY.he : AREA_COPY.en);
