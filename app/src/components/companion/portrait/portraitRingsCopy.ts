/**
 * H15 / H16 / H25 (Arbor 2.0) — the words of the growth rings, the leaf's
 * source, the milestone map and My child on the phone, in English and Hebrew
 * (B-Portrait-D, AB-MyChild-Phone, AB-Hebrew-Phone). The parent is addressed
 * in the plural in Hebrew (gender-neutral); the child is named, never given a
 * pronoun the profile did not choose. Hebrew is a first pass for native review.
 * Templates use {name}, {area}, {n}, {date}, {age}, {place}, {words}.
 */
import { resolveHebrewSlash, type ChildGenderish } from "../../../lib/hebrewSlashGender";
import { genderedEn } from "../../../lib/today/fromRecord";

export interface PortraitRingsCopy {
  tabsLabel: string;
  tabPortrait: string;
  tabMilestones: string;
  kickerSince: string;
  kickerNew: string;
  titleSoFar: string;
  ringsLabel: string;
  centre: string;
  centreOne: string;
  centreNone: string;
  nothingYet: string;
  ringsHint: string;
  legendLeaf: string;
  legendHard: string;
  legendNone: string;
  labelCount: string;
  // The open area
  areaCrumb: string;
  thingsSeenOne: string;
  thingsSeenMany: string;
  first: string;
  latest: string;
  everyItem: string;
  noneTitle: string;
  noneBody: string;
  nextToNotice: string;
  learnTitle: string;
  learnSub: string;
  allMilestones: string;
  /** The learning-now tile's door (B-Portrait-D). */
  inMilestones: string;
  askAbout: string;
  openMoments: string;
  worriedTitle: string;
  worriedBody: string;
  openCare: string;
  hardMoment: string;
  // One leaf (H16)
  leafCrumb: string;
  back: string;
  older: string;
  pos: string;
  newer: string;
  inYourWords: string;
  teacherWords: string;
  fromSuggestion: string;
  noWords: string;
  when: string;
  where: string;
  how: string;
  notAdded: string;
  catalogueWhy: string;
  noteWhy: string;
  editWords: string;
  moveArea: string;
  moveTo: string;
  remove: string;
  editElsewhere: string;
  /** E05 (V15): the record's quiet door to the parent's conversation, prefilled, never sent. */
  askRecord: string;
  /** The draft the parent sees and can edit: {date} and {words} are the record's own. */
  askRecordDraft: string;
  removed: string;
  moved: string;
  answerRemoved: string;
  undo: string;
  cancel: string;
  failed: string;
  how_typed: string;
  how_voice: string;
  how_arbor: string;
  how_seen: string;
  how_hard: string;
  how_kept: string;
  how_word: string;
  how_note: string;
  how_coParent: string;
  kindSeen: string;
  kindMoment: string;
  kindHard: string;
  kindWord: string;
  kindKept: string;
  kindNote: string;
  places: Record<"Home" | "School" | "Transit" | "Public", string>;
  // The milestone map (H15)
  mapKicker: string;
  mapTitle: string;
  mapLabel: string;
  bandContext: string;
  bandNow: string;
  bandNext: string;
  today: string;
  ageYears: string;
  ageYearsMonths: string;
  stateSeen: string;
  stateNext: string;
  stateOpen: string;
  stateNotYet: string;
  stateNotSure: string;
  mapKeySeen: string;
  mapKeyNext: string;
  mapKeyOpen: string;
  mapSource: string;
  noAgeLine: string;
  contextNote: string;
  whatItLooksLike: string;
  openInPortrait: string;
  rowsTitle: string;
  notYetLine: string;
  seenLine: string;
  numbersNote: string;
  notSureLine: string;
  guideNever: string;
  // My child on the phone (H25)
  weeksTitle: string;
  weeksSub: string;
  weeksUnfiled: string;
  weeksUnfiledOne: string;
  weekOf: string;
  weekNone: string;
  weeksFoot: string;
  patternTitle: string;
  patternRecorded: string;
  patternReading: string;
  patternGuess: Record<"Home" | "School" | "Transit" | "Public", string>;
  patternAlso: string;
  soundsRight: string;
  notQuite: string;
  keptReading: string;
  droppedReading: string;
  patternFoot: string;
  patternNone: string;
  nextTitle: string;
  nextFrom: string;
  tryThis: string;
  minutes: string;
  nextWhy: string;
  makeRoutine: string;
  afterTry: string;
  nextFoot: string;
  // Polish 2 Dec (B-Portrait-D, AB-MyChild-Phone)
  helpIn: string;
  helpInAria: string;
  allSixWays: string;
  overTime: string;
  todayTick: string;
  colArea: string;
  colContext: string;
  colContextSub: string;
  colNow: string;
  colNowSub: string;
  colNext: string;
  colNextSub: string;
  todayChip: string;
  ctxEarlier: string;
  ctxHide: string;
  nothingListed: string;
  mapKeyCtx: string;
  bandCdc: string;
  nextNoticeK: string;
  remindAt: string;
  reminded: string;
  remindFailed: string;
  oneThing: string;
}

const EN: PortraitRingsCopy = {
  tabsLabel: "My child views",
  tabPortrait: "Portrait",
  tabMilestones: "Milestones",
  kickerSince: "My child · since {date}",
  kickerNew: "My child · a new record",
  titleSoFar: "{name}, so far",
  ringsLabel: "Growth rings for {name}: eight areas, each the same size. {area} is open.",
  centre: "{n} things · {k} areas",
  centreOne: "{n} things · 1 area",
  centreNone: "Nothing yet",
  nothingYet: "nothing yet",
  ringsHint: "Tap an area, or any leaf to see your own words. Each leaf is one thing you recorded, placed inside out by date. A rose heart is a hard moment: kept, never a step back. “Nothing yet” means no record, not a missing ability.",
  legendLeaf: "One thing you recorded",
  legendHard: "A hard moment",
  legendNone: "Nothing yet",
  labelCount: "{area} · {n}",
  areaCrumb: "{name} › {area}",
  thingsSeenOne: "thing seen",
  thingsSeenMany: "things seen",
  first: "First",
  latest: "Latest",
  everyItem: "Every item",
  noneTitle: "Nothing recorded here yet",
  noneBody: "A new record starts empty: nothing yet means no record, not a missing ability. Notice one thing when it comes up, or skip this area.",
  nextToNotice: "Arbor suggests · next to notice",
  learnTitle: "What {name} is learning now",
  learnSub: "One thing per area, from {name}’s age and your record",
  allMilestones: "All milestones ›",
  inMilestones: "In Milestones ›",
  askAbout: "Ask about {area}",
  openMoments: "Moments in {area}",
  worriedTitle: "Worried, or {name} stopped doing something they used to do?",
  worriedBody: "Talk to your paediatrician. Care helps you bring what you noticed, with dates.",
  openCare: "Open Care ›",
  hardMoment: "A hard moment",
  leafCrumb: "{name} › {area} › one thing",
  back: "Back to the rings",
  older: "Older",
  pos: "Thing {k} of {n} in {area}, oldest first",
  newer: "Newer",
  inYourWords: "In your words",
  teacherWords: "What you were told, in your words",
  fromSuggestion: "From Arbor’s suggestion",
  noWords: "No words kept yet. Add some any time.",
  when: "When",
  where: "Where",
  how: "How it got here",
  notAdded: "Not added",
  catalogueWhy: "Under {area} because it matches the catalogue row “{words}”, with its source. Your words are the record; the row is only a label.",
  noteWhy: "Under {area} because that is where you filed it. You can move it.",
  editWords: "Edit the words",
  moveArea: "Move to another area",
  moveTo: "Move it to",
  remove: "Remove",
  editElsewhere: "Edit or remove it where it lives",
  askRecord: "Ask Arbor about this",
  askRecordDraft: "About what we kept on {date}: “{words}”. What could help next?",
  removed: "Removed from {name}’s record.",
  moved: "Moved to {area}.",
  answerRemoved: "Seen it taken off. The row is back in Milestones.",
  undo: "Undo",
  cancel: "Cancel",
  failed: "That did not save. Try again.",
  how_typed: "You typed it",
  how_voice: "Your voice note",
  how_arbor: "Arbor asked; you said Seen it",
  how_seen: "You tapped Seen it",
  how_hard: "From a hard moment you kept",
  how_kept: "A first you kept",
  how_word: "A word you noted",
  how_note: "A note you kept",
  how_coParent: "Kept by the other parent",
  kindSeen: "Thing seen",
  kindMoment: "A moment",
  kindHard: "A hard moment",
  kindWord: "Something said",
  kindKept: "A first",
  kindNote: "A note",
  places: { Home: "Home", School: "Kindergarten or school", Transit: "On the way", Public: "Out and about" },
  mapKicker: "My child · {age} · CDC 2022",
  mapTitle: "{name}, at {age}",
  mapLabel: "Milestone map for {name}: three age rings over the eight areas, with a today line. {area} is open.",
  bandContext: "Around {age} · for context",
  bandNow: "By {age} · {name}’s year now",
  bandNext: "Around {age} · coming next",
  today: "Today · {age}",
  ageYears: "{y}",
  ageYearsMonths: "{y} years {m} months",
  stateSeen: "Seen · {date}",
  stateNext: "Next to notice",
  stateOpen: "Not noticed yet",
  stateNotYet: "Not yet · Arbor asks again later",
  stateNotSure: "Not sure · Arbor describes it again later",
  mapKeySeen: "You’ve seen it",
  mapKeyNext: "Next to notice",
  mapKeyOpen: "Not noticed yet",
  mapSource: "CDC 2022 · what most children do by each age · never a score",
  noAgeLine: "Body and Family have no age line in the guide. Their routines and context live in the Portrait.",
  contextNote: "Shown so you can see the path. Nothing here is marked unless you marked it, and nothing is missing.",
  whatItLooksLike: "What it looks like",
  openInPortrait: "Open it in the Portrait",
  rowsTitle: "{area} · by age",
  seenLine: "Seen it, today. A new leaf grew in the Portrait, dated today.",
  numbersNote: "The numbers on the map match the rows.",
  notYetLine: "Not yet. Arbor asks again in a few weeks, never as a reminder.",
  notSureLine: "Not sure. Arbor will describe it again another time.",
  guideNever: "a guide, never a test",
  weeksTitle: "{name}, week by week",
  weeksSub: "{n} things filed since {date}, in {k} of 8 areas.",
  weeksUnfiled: "{u} more waiting to be filed.",
  weeksUnfiledOne: "1 more waiting to be filed.",
  weekOf: "Week of {date}",
  weekNone: "nothing kept",
  weeksFoot: "What you kept, not how {name} is doing. An empty week is a busy week.",
  patternTitle: "Where {area} comes up",
  patternRecorded: "What you recorded · {n} moments",
  patternReading: "Arbor’s reading · a guess, not a finding",
  patternGuess: {
    Home: "{name} may show more of this at home, where there is time side by side.",
    School: "{name} may show more of this at kindergarten or school, around other children.",
    Transit: "{name} may show more of this on the way somewhere, side by side rather than face to face.",
    Public: "{name} may show more of this out and about, with new things to point at.",
  },
  patternAlso: "Could also be: these are simply the moments you had a hand free to note.",
  soundsRight: "Sounds right",
  notQuite: "Not quite",
  keptReading: "Kept as a note about {area}.",
  droppedReading: "Left out. Your moments stay as you wrote them.",
  patternFoot: "Never a measure of how {name} is doing. Kept only if you choose.",
  patternNone: "When three moments in one area carry a place, Arbor offers a reading here, apart from what you recorded.",
  nextTitle: "One thing for today",
  nextFrom: "From {name}’s age and what you kept.",
  tryThis: "Try this",
  minutes: "{n} min",
  nextWhy: "Why: next to notice in {area}, “{words}”. Source: {source}.",
  makeRoutine: "Make it a routine",
  afterTry: "After you try it",
  nextFoot: "Answers “{words}”. Nothing is compared and nothing is scored.",
  helpIn: "Help in {area}",
  helpInAria: "All about {area} · six ways to help",
  allSixWays: "All about {area}",
  overTime: "{area} over time, {date} to today",
  todayTick: "today",
  colArea: "Area",
  colContext: "Around {age}",
  colContextSub: "for context",
  colNow: "By {age}",
  colNowSub: "{name}’s year now",
  colNext: "Around {age}",
  colNextSub: "coming next",
  todayChip: "today {age}",
  ctxEarlier: "{n} earlier, for context ›",
  ctxHide: "Hide the earlier ones",
  nothingListed: "Nothing listed at {age}.",
  mapKeyCtx: "Context, not asked",
  bandCdc: "{band} · CDC 2022",
  nextNoticeK: "Next to notice · {area}",
  remindAt: "Remind me at {time}",
  reminded: "Sent to your calendar for {time}.",
  remindFailed: "That did not reach your calendar. Try again.",
  oneThing: "one thing",
};

const HE: PortraitRingsCopy = {
  tabsLabel: "תצוגות של הילד שלי",
  tabPortrait: "דיוקן",
  tabMilestones: "אבני דרך",
  kickerSince: "הילד שלי · מאז {date}",
  kickerNew: "הילד שלי · תיעוד חדש",
  titleSoFar: "{name}, עד עכשיו",
  ringsLabel: "טבעות הצמיחה של {name}: שמונה תחומים, כולם באותו גודל. {area} פתוח.",
  centre: "{n} דברים · {k} תחומים",
  centreOne: "{n} דברים · תחום אחד",
  centreNone: "עדיין לא תועד דבר",
  nothingYet: "עדיין אין",
  ringsHint: "הקישו על תחום, או על עלה כדי לראות את המילים שלכם. כל עלה הוא דבר אחד שתיעדתם, מבפנים החוצה לפי תאריך. לב ורוד הוא רגע קשה: נשמר, ואף פעם לא צעד אחורה. ״עדיין אין״ פירושו שאין תיעוד, לא שחסרה יכולת.",
  legendLeaf: "דבר אחד שתיעדתם",
  legendHard: "רגע קשה",
  legendNone: "עדיין אין",
  labelCount: "{area} · {n}",
  areaCrumb: "{name} › {area}",
  thingsSeenOne: "דבר שראיתם",
  thingsSeenMany: "דברים שראיתם",
  first: "ראשון",
  latest: "אחרון",
  everyItem: "כל הפריטים",
  noneTitle: "עדיין לא תועד כאן דבר",
  noneBody: "תיעוד חדש מתחיל ריק: ״עדיין אין״ פירושו שאין רשומה, לא שחסרה יכולת. שימו לב לדבר אחד כשהוא קורה, או דלגו על התחום הזה.",
  nextToNotice: "ארבור מציע · לשים לב בהמשך",
  learnTitle: "מה {name} לומד/ת עכשיו",
  learnSub: "דבר אחד בכל תחום, מתוך הגיל של {name} והתיעוד שלכם",
  allMilestones: "כל אבני הדרך ›",
  inMilestones: "באבני הדרך ›",
  askAbout: "לשאול על {area}",
  openMoments: "רגעים ב{area}",
  worriedTitle: "דואגים, או ש{name} הפסיק/ה לעשות משהו שעשה/תה קודם?",
  worriedBody: "דברו עם רופא/ת הילדים. ״טיפול״ עוזר להביא את מה ששמתם לב אליו, עם תאריכים.",
  openCare: "לפתוח את ״טיפול״ ›",
  hardMoment: "רגע קשה",
  leafCrumb: "{name} › {area} › דבר אחד",
  back: "חזרה לטבעות",
  older: "ישן יותר",
  pos: "דבר {k} מתוך {n} ב{area}, מהישן לחדש",
  newer: "חדש יותר",
  inYourWords: "במילים שלכם",
  teacherWords: "מה שסיפרו לכם, במילים שלכם",
  fromSuggestion: "מתוך ההצעה של ארבור",
  noWords: "עדיין לא נשמרו מילים. אפשר להוסיף בכל זמן.",
  when: "מתי",
  where: "איפה",
  how: "איך זה הגיע לכאן",
  notAdded: "לא נוסף",
  catalogueWhy: "תחת {area} כי זה מתאים לשורה בקטלוג ״{words}״, עם המקור שלה. המילים שלכם הן התיעוד; השורה היא רק תווית.",
  noteWhy: "תחת {area} כי שם תייקתם את זה. אפשר להעביר.",
  editWords: "לערוך את המילים",
  moveArea: "להעביר לתחום אחר",
  moveTo: "להעביר אל",
  remove: "להסיר",
  editElsewhere: "לערוך או להסיר במקום שבו זה נמצא",
  askRecord: "לשאול את ארבור על זה",
  askRecordDraft: "לגבי מה ששמרנו ב־{date}: \"{words}\". מה יכול לעזור בהמשך?",
  removed: "הוסר מהתיעוד של {name}.",
  moved: "הועבר אל {area}.",
  answerRemoved: "״ראיתי״ הוסר. השורה חזרה לאבני הדרך.",
  undo: "ביטול",
  cancel: "לא עכשיו",
  failed: "זה לא נשמר. נסו שוב.",
  how_typed: "הקלדתם",
  how_voice: "הקלטה קולית שלכם",
  how_arbor: "ארבור שאל; עניתם ״ראיתי״",
  how_seen: "הקשתם ״ראיתי״",
  how_hard: "מתוך רגע קשה ששמרתם",
  how_kept: "פעם ראשונה ששמרתם",
  how_word: "מילה שרשמתם",
  how_note: "הערה ששמרתם",
  how_coParent: "נשמר על ידי ההורה השני",
  kindSeen: "דבר שראיתם",
  kindMoment: "רגע",
  kindHard: "רגע קשה",
  kindWord: "משהו שנאמר",
  kindKept: "פעם ראשונה",
  kindNote: "הערה",
  places: { Home: "בבית", School: "בגן או בבית הספר", Transit: "בדרך", Public: "בחוץ" },
  mapKicker: "הילד שלי · {age} · CDC 2022",
  mapTitle: "{name}, בגיל {age}",
  mapLabel: "מפת אבני הדרך של {name}: שלוש טבעות גיל על שמונת התחומים, עם קו של היום. {area} פתוח.",
  bandContext: "בסביבות {age} · להקשר",
  bandNow: "עד {age} · השנה של {name} עכשיו",
  bandNext: "בסביבות {age} · מה שבא אחר כך",
  today: "היום · {age}",
  ageYears: "{y}",
  ageYearsMonths: "{y} שנים ו־{m} חודשים",
  stateSeen: "נראה · {date}",
  stateNext: "לשים לב בהמשך",
  stateOpen: "עדיין לא שמתם לב",
  stateNotYet: "עדיין לא · ארבור ישאל שוב בהמשך",
  stateNotSure: "לא בטוחים · ארבור יתאר שוב בהמשך",
  mapKeySeen: "ראיתם",
  mapKeyNext: "לשים לב בהמשך",
  mapKeyOpen: "עדיין לא שמתם לב",
  mapSource: "CDC 2022 · מה שרוב הילדים עושים עד כל גיל · אף פעם לא ציון",
  noAgeLine: "לגוף ולמשפחה אין קו גיל במדריך. השגרות וההקשר שלהם נמצאים בדיוקן.",
  contextNote: "מוצג כדי לראות את הדרך. שום דבר כאן לא מסומן אם לא סימנתם, ושום דבר לא חסר.",
  whatItLooksLike: "איך זה נראה",
  openInPortrait: "לפתוח בדיוקן",
  rowsTitle: "{area} · לפי גיל",
  seenLine: "ראיתם, היום. עלה חדש צמח בדיוקן, עם התאריך של היום.",
  numbersNote: "המספרים על המפה תואמים לשורות.",
  notYetLine: "עדיין לא. ארבור ישאל שוב בעוד כמה שבועות, אף פעם לא כתזכורת.",
  notSureLine: "לא בטוחים. ארבור יתאר את זה שוב בפעם אחרת.",
  guideNever: "מדריך, אף פעם לא מבחן",
  weeksTitle: "{name}, שבוע אחרי שבוע",
  weeksSub: "{n} דברים תויקו מאז {date}, ב־{k} מתוך 8 תחומים.",
  weeksUnfiled: "עוד {u} מחכים לתיוק.",
  weeksUnfiledOne: "עוד אחד מחכה לתיוק.",
  weekOf: "השבוע של {date}",
  weekNone: "לא נשמר דבר",
  weeksFoot: "מה ששמרתם, לא איך {name} מתפתח/ת. שבוע ריק הוא שבוע עמוס.",
  patternTitle: "איפה {area} עולה",
  patternRecorded: "מה שתיעדתם · {n} רגעים",
  patternReading: "הקריאה של ארבור · ניחוש, לא ממצא",
  patternGuess: {
    Home: "ייתכן ש{name} מראה יותר מזה בבית, כשיש זמן אחד ליד השני.",
    School: "ייתכן ש{name} מראה יותר מזה בגן או בבית הספר, ליד ילדים אחרים.",
    Transit: "ייתכן ש{name} מראה יותר מזה בדרך למקום כלשהו, זה לצד זה ולא פנים מול פנים.",
    Public: "ייתכן ש{name} מראה יותר מזה בחוץ, כשיש דברים חדשים להצביע עליהם.",
  },
  patternAlso: "ייתכן גם: אלה פשוט הרגעים שבהם הייתה לכם יד פנויה לרשום.",
  soundsRight: "נשמע נכון",
  notQuite: "לא בדיוק",
  keptReading: "נשמר כהערה על {area}.",
  droppedReading: "לא נשמר. הרגעים שלכם נשארים כפי שכתבתם.",
  patternFoot: "אף פעם לא מדד של איך {name} מתפתח/ת. נשמר רק אם תבחרו.",
  patternNone: "כששלושה רגעים בתחום אחד מסומנים במקום, ארבור מציע כאן קריאה, בנפרד ממה שתיעדתם.",
  nextTitle: "דבר אחד להיום",
  nextFrom: "מתוך הגיל של {name} ומה ששמרתם.",
  tryThis: "לנסות",
  minutes: "{n} דק׳",
  nextWhy: "למה: לשים לב בהמשך ב{area}, ״{words}״. מקור: {source}.",
  makeRoutine: "להפוך לשגרה",
  afterTry: "אחרי שניסיתם",
  nextFoot: "עונה על ״{words}״. שום דבר לא מושווה ושום דבר לא מקבל ציון.",
  helpIn: "עזרה ב{area}",
  helpInAria: "הכול על {area} · שש דרכים לעזור",
  allSixWays: "הכול על {area}",
  overTime: "{area} לאורך הזמן, מ־{date} עד היום",
  todayTick: "היום",
  colArea: "תחום",
  colContext: "בסביבות {age}",
  colContextSub: "להקשר",
  colNow: "עד {age}",
  colNowSub: "השנה של {name} עכשיו",
  colNext: "בסביבות {age}",
  colNextSub: "מה שבא אחר כך",
  todayChip: "היום {age}",
  ctxEarlier: "{n} מוקדמים יותר, להקשר ›",
  ctxHide: "להסתיר את המוקדמים",
  nothingListed: "לא רשום דבר בגיל {age}.",
  mapKeyCtx: "הקשר, בלי שאלה",
  bandCdc: "{band} · CDC 2022",
  nextNoticeK: "לשים לב בהמשך · {area}",
  remindAt: "להזכיר לי ב־{time}",
  reminded: "נשלח ליומן שלכם ל־{time}.",
  remindFailed: "זה לא הגיע ליומן. נסו שוב.",
  oneThing: "דבר אחד",
};

export const PORTRAIT_RINGS_COPY: Readonly<Record<"en" | "he", PortraitRingsCopy>> = { en: EN, he: HE };

export const portraitRingsCopy = (uiLang: string): PortraitRingsCopy => PORTRAIT_RINGS_COPY[uiLang === "he" ? "he" : "en"];

/** Fill a template's {slots}; a Hebrew slash form takes the child's profile
 *  gender (one form, never a slash on screen: lib/hebrewSlashGender), and an
 *  English "they/their/them" about the child reads she/he for a girl/boy
 *  (lib/today/fromRecord genderedEn, B-TODAY-28). Only the TEMPLATE is
 *  pronoun-resolved, before the slots are filled, so a parent's own words in a
 *  slot are never rewritten. Unknown/other/unspecified stay neutral in English.
 *  (V15 wave 3: "Mia stopped doing something they used to do" on a girl.) */
export function fill(template: string, vars: Record<string, string | number>, gender?: ChildGenderish): string {
  const en = gender === "girl" || gender === "boy" ? genderedEn(template, gender) : template;
  const out = en.replace(/\{(\w+)\}/g, (all, key: string) => (key in vars ? String(vars[key]) : all));
  return resolveHebrewSlash(out, gender);
}
