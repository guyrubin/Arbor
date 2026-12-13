/**
 * H17 (Arbor 2.0, board CAP-Areas) — the authored words of the eight areas'
 * six ways to help, over the ONE registry (lib/domains/registry.ts: 8 areas,
 * 42 sub-areas). Area NAMES stay in lib/i18nElevation/domains.ts; this file
 * holds what the page adds: each area's one-line definition, the 42 sub-area
 * names, what Arbor's AI does here (only capabilities the app ships), who else
 * can help (a Care handoff the parent prepares), and the lanes for a child
 * past the catalogue (6–8 and 9–12: things to listen for in the parent's own
 * words, never an age line).
 *
 * Rules (areaContent.test.ts): EN and HE for every line; no score, percent,
 * norm or verdict word; Hebrew addresses the parent in the plural and keeps
 * the child in slash forms (resolved by the caller); no profession is a
 * judgement — "With others" prepares what the parent chooses to share.
 */
import type { LocalizedText } from "./governance";
import type { DomainId } from "../lib/domains/registry";
import type { PracticeSource } from "./practices";
import type { IntakeProfession } from "../consult/packet";

const L = (en: string, he: string): LocalizedText => ({ en, he });

/** One line that says what the area is. */
export const AREA_DEFINITION: Readonly<Record<DomainId, LocalizedText>> = {
  talking: L("Understanding words, saying them, joining them, being understood, and keeping a conversation going, in every language your child hears.", "להבין מילים, לומר אותן, לחבר ביניהן, להיות מובנים ולנהל שיחה, בכל שפה שהילד/ה שומע/ת."),
  moving: L("Big movements: balance, running, climbing, jumping, kicking, throwing and catching.", "תנועות גדולות: שיווי משקל, ריצה, טיפוס, קפיצה, בעיטה, זריקה ותפיסה."),
  hands: L("Careful hand work and doing things alone: threading, drawing, dressing and eating.", "עבודת ידיים מדויקת ועשייה לבד: השחלה, ציור, התלבשות ואכילה."),
  thinking: L("Solving small problems, following steps, colours and shapes, and understanding cause and danger.", "פתרון בעיות קטנות, מעקב אחרי שלבים, צבעים וצורות, והבנה של סיבה ותוצאה וסכנה."),
  playing: L("Pretend play, taking turns, and joining other children, from playing beside them to playing with them.", "משחק דמיון, תורות, והצטרפות לילדים אחרים, ממשחק לצידם ועד משחק איתם."),
  feelings: L("Naming and handling feelings, separations and routines, and starting to notice how others feel.", "לתת שם לרגשות ולהתמודד איתם, פרידות ושגרות, ולהתחיל לשים לב למה שאחרים מרגישים."),
  body: L("Sleep, eating and the toilet: routines to notice, not milestones to reach. Health questions go to your child's doctor.", "שינה, אכילה ושירותים: שגרות לשים לב אליהן, לא אבני דרך להגיע אליהן. שאלות בריאות הולכות לרופא/ת הילדים."),
  family: L("The people, places, languages and changes around your child: context for every other area, never assessed.", "האנשים, המקומות, השפות והשינויים סביב הילד/ה: הקשר לכל תחום אחר, אף פעם לא הערכה."),
};

/** The 42 sub-areas of the registry, in parent words (metadata ids → names). */
export const SUB_AREA_NAME: Readonly<Record<string, LocalizedText>> = {
  // talking (7)
  receptive: L("Understanding", "הבנה"),
  expressive: L("Words", "מילים"),
  speech_sounds: L("Speech sounds", "הגיית צלילים"),
  social_communication: L("Conversation", "שיחה"),
  bilingual_exposure: L("Two languages", "שתי שפות"),
  hearing_history: L("Hearing", "שמיעה"),
  stuttering: L("Smooth speech", "שטף דיבור"),
  // moving (4)
  gross_motor: L("Running and climbing", "ריצה וטיפוס"),
  posture: L("Balance", "שיווי משקל"),
  coordination: L("Ball play", "משחקי כדור"),
  physical_activity: L("Active play", "משחק פעיל"),
  // hands (4)
  fine_motor: L("Threading and building", "השחלה ובנייה"),
  drawing_writing: L("Drawing and grip", "ציור ואחיזה"),
  sensory_responses: L("Senses", "חושים"),
  self_care_skills: L("Dressing and eating", "התלבשות ואכילה"),
  // thinking (6)
  problem_solving: L("Problem-solving", "פתרון בעיות"),
  attention: L("Attention", "קשב"),
  executive_function: L("Following steps", "מעקב אחרי שלבים"),
  pre_academic: L("Colours, shapes and numbers", "צבעים, צורות ומספרים"),
  academic: L("School learning", "למידה בבית הספר"),
  memory: L("Memory", "זיכרון"),
  // playing (4)
  joint_attention: L("Looking together", "מבט משותף"),
  play_stages: L("Pretend play", "משחק דמיון"),
  peer_relations: L("Playing with others", "משחק עם ילדים"),
  empathy: L("Caring for others", "אכפתיות לאחרים"),
  // feelings (6)
  regulation: L("Calming down", "להירגע"),
  attachment: L("Closeness", "קרבה"),
  anxiety: L("Worries", "דאגות"),
  behaviour_types: L("Hard moments", "רגעים קשים"),
  transitions: L("Separations and changes", "פרידות ומעברים"),
  sibling_conflict: L("Siblings", "אחים"),
  // body (6)
  growth_measurements: L("Growth", "גדילה"),
  sleep: L("Sleep", "שינה"),
  feeding_nutrition: L("Eating", "אכילה"),
  illness: L("When unwell", "כשלא מרגישים טוב"),
  vision_hearing_checks: L("Eye and ear checks", "בדיקות ראייה ושמיעה"),
  preterm_correction: L("Born early", "לידה מוקדמת"),
  // family (5)
  parental_stress: L("Your own load", "העומס שלכם"),
  routines: L("Routines", "שגרות"),
  school_context: L("Kindergarten and school", "גן ובית ספר"),
  life_events: L("Changes", "שינויים"),
  screen_time: L("Screens", "מסכים"),
};

/** Which help row an AI line sits inside on the phone (CAP-Phone: "Arbor's AI
 *  sits inside each item, not as its own block"). */
export type AiLane = "do" | "program" | "play" | "others";
export interface AreaAiLine { lane: AiLane; text: LocalizedText }

/** 5 · Arbor's AI here: what it does in this area, from what the parent kept.
 *  Only capabilities the app ships (the Line's answers and keeps, the capture
 *  sheet's filing, stories from kept moments, the visit packet, Family plan). */
export const AREA_AI: Readonly<Record<DomainId, readonly AreaAiLine[]>> = {
  talking: [
    { lane: "do", text: L("Keeps a new word you tell it, filed here with today's date, for you to check", "שומרת מילה חדשה שמספרים לה, מתויקת כאן עם התאריך, כדי שתבדקו") },
    { lane: "others", text: L("Turns what you kept into what to bring to the next speech visit", "הופכת את מה ששמרתם למה שמביאים לביקור הבא אצל קלינאי/ת התקשורת") },
  ],
  moving: [
    { lane: "do", text: L("Keeps a climb or a jump you tell it, filed here, for you to check", "שומרת טיפוס או קפיצה שמספרים לה, מתויקים כאן, כדי שתבדקו") },
    { lane: "program", text: L("Picks the next practice here from what you kept", "בוחרת את התרגול הבא כאן ממה ששמרתם") },
  ],
  hands: [
    { lane: "do", text: L("Keeps a zip, a button or a drawing you tell it, filed here", "שומרת רוכסן, כפתור או ציור שמספרים לה, מתויקים כאן") },
    { lane: "program", text: L("Turns “won't put shoes on” into one practice to try", "הופכת ״לא מוכן/ה לנעול נעליים״ לתרגול אחד לנסות") },
  ],
  thinking: [
    { lane: "do", text: L("Answers a “why” question in words your child can follow", "עונה על שאלת ״למה״ במילים שהילד/ה יכול/ה לעקוב אחריהן") },
    { lane: "program", text: L("Picks the next practice here from what you kept", "בוחרת את התרגול הבא כאן ממה ששמרתם") },
  ],
  playing: [
    { lane: "do", text: L("Keeps who your child played with, filed here", "שומרת עם מי הילד/ה שיחק/ה, מתויק כאן") },
    { lane: "play", text: L("Gives you three lines to keep a pretend game going", "נותנת לכם שלושה משפטים כדי שמשחק הדמיון ימשיך") },
  ],
  feelings: [
    { lane: "do", text: L("Gives you words for a hard moment, right now", "נותנת לכם מילים לרגע קשה, עכשיו") },
    { lane: "play", text: L("Writes a bedtime story with your child as the hero, from moments you kept", "כותבת סיפור לפני השינה שהילד/ה הגיבור/ה שלו, מרגעים ששמרתם") },
  ],
  body: [
    { lane: "do", text: L("Keeps a bedtime or a new food you tell it, filed here", "שומרת שעת שינה או מאכל חדש שמספרים לה, מתויקים כאן") },
    { lane: "others", text: L("Says plainly when a question belongs with your child's doctor", "אומרת בפשטות כששאלה שייכת לרופא/ת הילדים") },
  ],
  family: [
    { lane: "do", text: L("Turns a school message into dates and who takes them, in Family", "הופכת הודעה מבית הספר לתאריכים ולמי שלוקח אותם, במשפחה") },
    { lane: "others", text: L("Keeps the context you tell it private, unless you choose", "שומרת את ההקשר שמספרים לה בפרטיות, אלא אם תבחרו אחרת") },
  ],
};

/** 6 · With others: who else can help, and the door that prepares it. */
export type OthersDoor =
  | { kind: "pro"; for: IntakeProfession }
  | { kind: "school" }
  | { kind: "people" };

export interface AreaOthers {
  who: LocalizedText;
  what: LocalizedText;
  button: LocalizedText;
  door: OthersDoor;
}

export const AREA_OTHERS: Readonly<Record<DomainId, AreaOthers>> = {
  talking: {
    who: L("Speech therapist, if you see one", "קלינאי/ת תקשורת, אם אתם בקשר"),
    what: L("You choose what goes: practice days, new words, the moments you pick.", "אתם בוחרים מה עובר: ימי תרגול, מילים חדשות, הרגעים שתבחרו."),
    button: L("Prepare the next visit", "להכין את הביקור הבא"),
    door: { kind: "pro", for: "slp" },
  },
  moving: {
    who: L("Physiotherapist or kindergarten teacher", "פיזיותרפיסט/ית או גננת"),
    what: L("Shares only what you noticed, with dates.", "משתפים רק את מה ששמתם לב אליו, עם תאריכים."),
    button: L("Prepare a note", "להכין פתק"),
    door: { kind: "pro", for: "pt" },
  },
  hands: {
    who: L("Occupational therapist, if you have one", "מרפא/ה בעיסוק, אם יש לכם"),
    what: L("Shares only what you noticed, with dates.", "משתפים רק את מה ששמתם לב אליו, עם תאריכים."),
    button: L("Prepare a note", "להכין פתק"),
    door: { kind: "pro", for: "ot" },
  },
  thinking: {
    who: L("Kindergarten or school teacher", "גננת או מורה"),
    what: L("Ask what your child enjoys there; keep the answer here, in your words.", "שאלו מה הילד/ה אוהב/ת שם; שמרו את התשובה כאן, במילים שלכם."),
    button: L("Prepare the school brief", "להכין את הדף לגן"),
    door: { kind: "school" },
  },
  playing: {
    who: L("Kindergarten or school teacher", "גננת או מורה"),
    what: L("Who does your child play with? Ask, and keep the answer here.", "עם מי הילד/ה משחק/ת? שאלו, ושמרו את התשובה כאן."),
    button: L("Prepare the school brief", "להכין את הדף לגן"),
    door: { kind: "school" },
  },
  feelings: {
    who: L("Psychologist or counsellor, if you choose", "פסיכולוג/ית או יועץ/ת, אם תבחרו"),
    what: L("A dated list of what happened and what helped; nothing is a judgement.", "רשימה מתוארכת של מה שקרה ומה שעזר; שום דבר אינו שיפוט."),
    button: L("Prepare a note", "להכין פתק"),
    door: { kind: "pro", for: "psychology" },
  },
  body: {
    who: L("Paediatrician or child-health nurse", "רופא/ת ילדים או אחות טיפת חלב"),
    what: L("Sleep and eating as dates and times. Urgent symptoms go straight to care.", "שינה ואכילה כתאריכים ושעות. תסמינים דחופים הולכים ישר לטיפול."),
    button: L("Prepare a note", "להכין פתק"),
    door: { kind: "pro", for: "pediatrician" },
  },
  family: {
    who: L("Nobody, unless you choose", "אף אחד, אלא אם תבחרו"),
    what: L("Family context stays private. It is never in a shared packet by default.", "ההקשר המשפחתי נשאר פרטי. הוא אף פעם לא נכלל בחבילה משותפת כברירת מחדל."),
    button: L("Who can see this", "מי יכול לראות"),
    door: { kind: "people" },
  },
};

/** Past the catalogue (it ends at 66 months): the two school-age bands. */
export type OlderBand = "6-8" | "9-12";

/** 1 · Notice past the catalogue: things to listen for, kept in the parent's words. */
export const AREA_LISTEN_FOR: Readonly<Record<DomainId, Readonly<Record<OlderBand, readonly LocalizedText[]>>>> = {
  talking: {
    "6-8": [L("A story your child told about the day", "סיפור שהילד/ה סיפר/ה על היום"), L("A word your child asked the meaning of", "מילה שהילד/ה שאל/ה מה פירושה"), L("A joke or rhyme your child made up", "בדיחה או חרוז שהילד/ה המציא/ה")],
    "9-12": [L("Something your child explained to you", "משהו שהילד/ה הסביר/ה לכם"), L("A book or show your child has an opinion about", "ספר או סדרה שיש לילד/ה דעה עליהם"), L("A phrase your child used in the other language", "ביטוי שהילד/ה השתמש/ה בו בשפה השנייה")],
  },
  moving: {
    "6-8": [L("A new skill your child practised: a bike, a swim, a climb", "מיומנות חדשה שהילד/ה תרגל/ה: אופניים, שחייה, טיפוס"), L("A game your child invented outside", "משחק שהילד/ה המציא/ה בחוץ"), L("How your child moved when excited", "איך הילד/ה זז/ה כשהתרגש/ה")],
    "9-12": [L("A sport or move your child is working on", "ספורט או תנועה שהילד/ה עובד/ת עליהם"), L("How your child felt after a match or class", "איך הילד/ה הרגיש/ה אחרי משחק או חוג"), L("Something physical your child wants to try", "משהו גופני שהילד/ה רוצה לנסות")],
  },
  hands: {
    "6-8": [L("Something your child made and kept", "משהו שהילד/ה הכין/ה ושמר/ה"), L("A knot, button or lace your child did", "קשר, כפתור או שרוך שהילד/ה עשה/תה"), L("A drawing your child explained", "ציור שהילד/ה הסביר/ה")],
    "9-12": [L("A recipe step your child did alone", "שלב במתכון שהילד/ה עשה/תה לבד"), L("Something your child fixed or built", "משהו שהילד/ה תיקן/ה או בנה/תה"), L("A craft your child keeps coming back to", "מלאכה שהילד/ה חוזר/ת אליה שוב ושוב")],
  },
  thinking: {
    "6-8": [L("A why question your child asked", "שאלת למה שהילד/ה שאל/ה"), L("A pattern your child spotted", "דפוס שהילד/ה זיהה/תה"), L("A rule your child made for a game", "חוק שהילד/ה קבע/ה למשחק")],
    "9-12": [L("A problem your child solved in their own way", "בעיה שהילד/ה פתר/ה בדרך משלו/ה"), L("Something your child wants to understand", "משהו שהילד/ה רוצה להבין"), L("A plan your child made", "תוכנית שהילד/ה הכין/ה")],
  },
  playing: {
    "6-8": [L("Who your child played with today", "עם מי הילד/ה שיחק/ה היום"), L("A game where your child waited for a turn", "משחק שבו הילד/ה חיכה/תה לתור"), L("A friend your child mentioned twice", "חבר או חברה שהילד/ה הזכיר/ה פעמיים")],
    "9-12": [L("A friend your child talks about", "חבר או חברה שהילד/ה מדבר/ת עליהם"), L("A group game your child organised", "משחק קבוצתי שהילד/ה ארגן/ה"), L("A falling-out and how it ended", "ריב ואיך הוא נגמר")],
  },
  feelings: {
    "6-8": [L("A feeling your child named, and why", "רגש שהילד/ה נתן/ה לו שם, ולמה"), L("Something that worried your child at school", "משהו שהדאיג את הילד/ה בבית הספר"), L("How your child calmed down", "איך הילד/ה נרגע/ה")],
    "9-12": [L("Something unfair your child noticed", "משהו לא הוגן שהילד/ה שם/ה לב אליו"), L("A feeling your child kept for later", "רגש שהילד/ה שמר/ה לאחר כך"), L("Someone your child helped", "מישהו שהילד/ה עזר/ה לו")],
  },
  body: {
    "6-8": [L("How long falling asleep took", "כמה זמן לקח להירדם"), L("A food your child tried at school", "מאכל שהילד/ה טעם/ה בבית הספר"), L("How your child felt after a long day", "איך הילד/ה הרגיש/ה אחרי יום ארוך")],
    "9-12": [L("When screens went off, and sleep", "מתי המסכים נכבו, והשינה"), L("Breakfast on school days", "ארוחת בוקר בימי לימודים"), L("Your child's energy after sport", "האנרגיה של הילד/ה אחרי ספורט")],
  },
  family: {
    "6-8": [L("Who your child spent time with this week", "עם מי הילד/ה בילה/תה השבוע"), L("A family story your child asked about", "סיפור משפחתי שהילד/ה שאל/ה עליו"), L("A change coming up", "שינוי שמתקרב")],
    "9-12": [L("A family tradition your child cares about", "מסורת משפחתית שחשובה לילד/ה"), L("Who your child goes to with a problem", "למי הילד/ה פונה עם בעיה"), L("A change coming up", "שינוי שמתקרב")],
  },
};

/** 2 · Do today past the catalogue, where Daily Play has no school-age activity
 *  for the area (Body and Family): authored in full (H37 fields). */
export interface OlderActivity {
  id: string;
  title: LocalizedText;
  line: LocalizedText;
  minutes: number;
  need: LocalizedText;
  purpose: LocalizedText;
  steps: readonly LocalizedText[];
  easier: LocalizedText;
  harder: LocalizedText;
  notice: LocalizedText;
  source: PracticeSource;
}

const AAP_SLEEP: PracticeSource = { org: "AAP", title: "HealthyChildren.org — Sleep (section hub; cited 2026)", url: "https://www.healthychildren.org/English/healthy-living/sleep/Pages/default.aspx", year: 2026 };
const CDC_PARENTING: PracticeSource = { org: "CDC", title: "Positive Parenting Tips (web pages by age, undated; cited 2026)", year: 2026 };

export const OLDER_ACTIVITIES: Readonly<Partial<Record<DomainId, Readonly<Record<OlderBand, OlderActivity>>>>> = {
  body: {
    "6-8": {
      id: "older-body-6", title: L("Their three steps", "שלושת השלבים שלהם"), line: L("Wind-down steps your child chooses, same order, lights low.", "שלבי רגיעה שהילד/ה בוחר/ת, באותו סדר, אור עמום."),
      minutes: 20, need: L("Nothing", "שום דבר"),
      purpose: L("A body that knows what comes next, with your child choosing the steps.", "גוף שיודע מה בא אחר כך, והילד/ה בוחר/ת את השלבים."),
      steps: [L("Ask your child to pick three calm steps before sleep.", "בקשו מהילד/ה לבחור שלושה שלבים רגועים לפני השינה."), L("Do them in the same order tonight, lights low.", "עשו אותם הערב באותו סדר, באור עמום."), L("Keep the same order tomorrow.", "שמרו על אותו סדר גם מחר.")],
      easier: L("Two steps only.", "רק שני שלבים."), harder: L("Your child runs the steps and tells you when it is lights out.", "הילד/ה מוביל/ה את השלבים ואומר/ת מתי מכבים את האור."),
      notice: L("How long falling asleep took, in your words.", "כמה זמן לקח להירדם, במילים שלכם."), source: AAP_SLEEP,
    },
    "9-12": {
      id: "older-body-10", title: L("Their evening plan", "תוכנית הערב שלהם"), line: L("Your child sets the evening plan; you agree the end time.", "הילד/ה קובע/ת את תוכנית הערב; אתם מסכימים על שעת הסיום."),
      minutes: 10, need: L("A piece of paper", "דף נייר"),
      purpose: L("Your child plans the evening and owns the end of it.", "הילד/ה מתכנן/ת את הערב ואחראי/ת על סופו."),
      steps: [L("Sit together and list the evening: homework, screens, wind-down.", "שבו יחד ורשמו את הערב: שיעורים, מסכים, רגיעה."), L("Agree one end time for screens.", "הסכימו על שעת סיום אחת למסכים."), L("Look at the plan again on Sunday.", "הסתכלו שוב על התוכנית ביום ראשון.")],
      easier: L("Plan one evening only.", "תכננו ערב אחד בלבד."), harder: L("Plan the school week together.", "תכננו יחד את שבוע הלימודים."),
      notice: L("When screens went off, and sleep.", "מתי המסכים נכבו, והשינה."), source: AAP_SLEEP,
    },
  },
  family: {
    "6-8": {
      id: "older-family-6", title: L("Their call to family", "השיחה שלהם למשפחה"), line: L("A call your child leads, with three questions your child picks.", "שיחה שהילד/ה מוביל/ה, עם שלוש שאלות שהילד/ה בוחר/ת."),
      minutes: 10, need: L("A phone", "טלפון"),
      purpose: L("Another adult who adds to your child's story, with your child leading.", "מבוגר נוסף שמוסיף לסיפור של הילד/ה, והילד/ה מוביל/ה."),
      steps: [L("Pick a grandparent or relative to call.", "בחרו סבא, סבתא או קרוב משפחה להתקשר אליו."), L("Your child chooses three questions to ask.", "הילד/ה בוחר/ת שלוש שאלות לשאול."), L("Let your child lead the call; you stay close.", "תנו לילד/ה להוביל את השיחה; אתם נשארים קרוב.")],
      easier: L("One question, and you start the call.", "שאלה אחת, ואתם פותחים את השיחה."), harder: L("Your child tells one thing from the week too.", "הילד/ה מספר/ת גם דבר אחד מהשבוע."),
      notice: L("Which question your child picked first.", "איזו שאלה הילד/ה בחר/ה ראשונה."), source: CDC_PARENTING,
    },
    "9-12": {
      id: "older-family-10", title: L("Their tradition", "המסורת שלהם"), line: L("Plan one family tradition together this month.", "תכננו יחד מסורת משפחתית אחת החודש."),
      minutes: 20, need: L("Nothing", "שום דבר"),
      purpose: L("A tradition your child helps shape, so it is theirs too.", "מסורת שהילד/ה עוזר/ת לעצב, כך שהיא שלו/ה גם."),
      steps: [L("Ask which family tradition your child cares about.", "שאלו איזו מסורת משפחתית חשובה לילד/ה."), L("Plan one together: when, who, what to bring.", "תכננו אחת יחד: מתי, מי, מה להביא."), L("Put the date in the family plan.", "רשמו את התאריך בתוכנית המשפחתית.")],
      easier: L("Choose an old tradition and keep it as it is.", "בחרו מסורת ישנה ושמרו עליה כמו שהיא."), harder: L("Your child invites someone new to join.", "הילד/ה מזמין/ה מישהו חדש להצטרף."),
      notice: L("Who your child wanted there.", "את מי הילד/ה רצה/תה שם."), source: CDC_PARENTING,
    },
  },
};
