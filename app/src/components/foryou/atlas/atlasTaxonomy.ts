/**
 * Arbor 3.0 V15 Lane A — the Knowledge map's editorial grouping (KN-01/KN-02).
 *
 * This file is NOT a research graph and NOT the V13 design catalogue: it is
 * the small set of names under which Arbor's own approved Learn reads are
 * grouped for navigation. Every node is filled ONLY from the eligible runtime
 * reads (liveLearnCards, which already drops a withdrawn or expired pilot
 * card); a group no eligible read falls into is never shown as content.
 *
 * Three layers, five resolutions:
 *   R1 the whole map + the person · R2 a domain · R3 a concept family ·
 *   R4 one read (a "mechanism") with its labelled connections · R5 what to do.
 *
 * Placement rules are declarative (atlasIndex.ts applies them):
 *   - `ids`: named reads (editorial placement), always OR-ed in;
 *   - `cats` / `concerns` / `fw`: shelf, concern tag and framework-domain
 *     constraints, all of the given ones must hold.
 * Inside one domain a read sits in the FIRST family whose rule matches, so a
 * read appears once per domain; it may appear in several domains (the same
 * canonical read, the same id, wherever it opens).
 *
 * Words: plain, observational, no score, no verdict, no diagnosis. EN and HE
 * travel together (atlasCopy.test-style parity is pinned in atlasIndex.test).
 */
import type { ContentConcern, LocalizedText } from "../../../content/governance";
import type { LearnCategoryId } from "../../../learn/learnLibrary";
import type { DomainId } from "../../../lib/domains/registry";

const L = (en: string, he: string): LocalizedText => ({ en, he });

export type AtlasLayerId = "self" | "family" | "child";
/** The five links of the person figure (each opens one Human psychology domain). */
export type FigureLinkId = "state" | "emotion" | "cognition" | "identity" | "relation";

export interface PlacementRule {
  ids?: readonly string[];
  cats?: readonly LearnCategoryId[];
  concerns?: readonly ContentConcern[];
  fw?: readonly string[];
}

export interface FamilyDef {
  /** Globally unique: `<domain>.<slug>`. */
  id: string;
  label: LocalizedText;
  blurb: LocalizedText;
  rule: PlacementRule;
}

export interface DomainDefA {
  id: string;
  layer: AtlasLayerId;
  /** Material Symbols ligature from the shipped subset. */
  icon: string;
  label: LocalizedText;
  blurb: LocalizedText;
  /** The plain question the domain helps with. */
  question: LocalizedText;
  families: readonly FamilyDef[];
  /** The developmental area this domain IS (child layer only): R2 links to My child. */
  area?: DomainId;
}

export interface LayerDef {
  id: AtlasLayerId;
  n: string;
  label: LocalizedText;
  blurb: LocalizedText;
}

export const ATLAS_LAYERS: readonly LayerDef[] = [
  { id: "self", n: "01", label: L("Human psychology", "פסיכולוגיה של האדם"), blurb: L("Body, feelings, thinking, self and connection: how any person works, you included.", "גוף, רגשות, חשיבה, עצמי וקשר: איך כל אדם פועל, גם אתם.") },
  { id: "family", n: "02", label: L("Family & relationships", "משפחה ויחסים"), blurb: L("The adults, the routines and the ways a family answers each other.", "המבוגרים, השגרות והדרכים שבהן משפחה עונה זה לזה.") },
  { id: "child", n: "03", label: L("Child development", "התפתחות הילד"), blurb: L("The eight areas of My child, with the reads that sit in each.", "שמונת התחומים של הילד/ה שלי, עם הקריאות שבכל אחד מהם.") },
];

const fam = (id: string, label: LocalizedText, blurb: LocalizedText, rule: PlacementRule): FamilyDef => ({ id, label, blurb, rule });

/** Layer 01 — the person. One domain per figure link, in figure order. */
const SELF: readonly DomainDefA[] = [
  {
    id: "state", layer: "self", icon: "spa",
    label: L("Body & state", "גוף ומצב"),
    blurb: L("Sleep, appetite, movement and load set the state everything else starts from.", "שינה, תיאבון, תנועה ועומס קובעים את המצב שממנו מתחיל כל השאר."),
    question: L("What is the body asking for right now?", "מה הגוף מבקש עכשיו?"),
    families: [
      fam("state.sleep", L("Sleep & rest", "שינה ומנוחה"), L("How sleep changes with age, and what helps nights.", "איך השינה משתנה עם הגיל, ומה עוזר ללילות."), { cats: ["sleep"] }),
      fam("state.eating", L("Appetite & eating", "תיאבון ואכילה"), L("Hunger, fullness and the long arc of eating.", "רעב, שובע והדרך הארוכה של האכילה."), { cats: ["eating"] }),
      fam("state.senses", L("Movement & the senses", "תנועה וחושים"), L("Moving, balancing and taking in the senses.", "תנועה, שיווי משקל וקליטה של החושים."), { cats: ["motion"] }),
      fam("state.load", L("Stress & load", "לחץ ועומס"), L("What carrying too much does to an adult, and what helps.", "מה עושה עומס רב מדי למבוגר, ומה עוזר."), { ids: ["parental-burnout", "mental-load", "asking-for-help"] }),
    ],
  },
  {
    id: "emotion", layer: "self", icon: "favorite",
    label: L("Emotion & regulation", "רגש וויסות"),
    blurb: L("Feelings carry information. Regulating them means noticing, choosing a response and trying it, with help at first.", "רגשות נושאים מידע. לווסת אותם פירושו לשים לב, לבחור תגובה ולנסות אותה, בהתחלה בעזרה."),
    question: L("What am I feeling, and what can I do with it?", "מה אני מרגיש/ה, ומה אפשר לעשות עם זה?"),
    families: [
      fam("emotion.calm", L("Your own calm", "השקט שלכם"), L("An adult's calm is borrowed before it is learned.", "את השקט של המבוגר שואלים לפני שלומדים אותו."), { ids: ["calm-contagious", "good-enough-parent"] }),
      fam("emotion.regulation", L("Regulating big feelings", "ויסות רגשות גדולים"), L("Tantrums, frustration and the slow growth of self-control.", "התפרצויות, תסכול והצמיחה האיטית של השליטה העצמית."), { concerns: ["regulation"], cats: ["feelings", "behavior", "motion", "play"] }),
      fam("emotion.fears", L("Fears & separations", "פחדים ופרידות"), L("Goodbyes, the dark and other fears, by age.", "פרידות, החושך ופחדים אחרים, לפי גיל."), { concerns: ["fears", "separation"], cats: ["feelings", "sleep"] }),
      fam("emotion.signals", L("Behaviour as a signal", "התנהגות כאות"), L("What hitting, lying or jealousy may be saying.", "מה מכות, שקרים או קנאה אולי אומרים."), { ids: ["hitting-biting", "why-kids-lie", "childhood-jealousy"] }),
    ],
  },
  {
    id: "cognition", layer: "self", icon: "psychology",
    label: L("Cognition & learning", "חשיבה ולמידה"),
    blurb: L("Attention, memory, language and play are how a mind takes in the world and learns from it.", "קשב, זיכרון, שפה ומשחק הם הדרכים שבהן מוח קולט את העולם ולומד ממנו."),
    question: L("How does a mind notice, remember and learn?", "איך מוח שם לב, זוכר ולומד?"),
    families: [
      fam("cognition.thinking", L("Attention, memory & thinking", "קשב, זיכרון וחשיבה"), L("Focus, flexible thinking and how memory builds.", "ריכוז, חשיבה גמישה ואיך הזיכרון נבנה."), { cats: ["minds"] }),
      fam("cognition.language", L("Language & conversation", "שפה ושיחה"), L("From gestures to stories, in every language at home.", "ממחוות ועד סיפורים, בכל שפה בבית."), { cats: ["language"] }),
      fam("cognition.play", L("Learning through play", "למידה דרך משחק"), L("Blocks, pretend and boredom as a learning engine.", "קוביות, דמיון ושעמום כמנוע של למידה."), { cats: ["play"], fw: ["cognition_executive_function"] }),
      fam("cognition.media", L("Thinking about media", "לחשוב על מדיה"), L("Making with screens and asking who made this.", "ליצור עם מסכים ולשאול מי יצר את זה."), { cats: ["screens"], fw: ["cognition_executive_function"] }),
    ],
  },
  {
    id: "identity", layer: "self", icon: "face",
    label: L("Self & identity", "עצמי וזהות"),
    blurb: L("Doing things alone, effort, an individual pace, and the adult's own sense of being a parent.", "לעשות דברים לבד, מאמץ, קצב אישי, והתחושה של המבוגר שהוא הורה."),
    question: L("Who am I becoming, and what can I do by myself?", "מי אני הופך/ת להיות, ומה אני יכול/ה לעשות לבד?"),
    families: [
      fam("identity.autonomy", L("Autonomy & competence", "עצמאות ומסוגלות"), L("Limits, jobs and risks that build a capable child.", "גבולות, משימות וסיכונים שבונים ילד/ה מסוגל/ת."), { cats: ["behavior", "motion", "play", "minds"], fw: ["independence_adaptive_skills"] }),
      fam("identity.effort", L("Effort & self-view", "מאמץ ותפיסה עצמית"), L("Praise for the process, and thinking about thinking.", "שבח לתהליך, וחשיבה על החשיבה."), { ids: ["growth-mindset", "metacognition-learning", "process-over-product"] }),
      fam("identity.pace", L("Individual pace & temperament", "קצב אישי ומזג"), L("Wide normal ranges and a watchful or quick temperament.", "טווחים רחבים של נורמלי, ומזג זהיר או מהיר."), { ids: ["shyness-vs-anxiety", "motor-range", "late-talker-ranges", "handedness"] }),
      fam("identity.parent", L("Being a parent", "להיות הורה"), L("Good enough, warm and structured: the adult's own role.", "טוב מספיק, חם ומובנה: התפקיד של המבוגר עצמו."), { ids: ["good-enough-parent", "parenting-styles"] }),
    ],
  },
  {
    id: "relation", layer: "self", icon: "group",
    label: L("Relationships & context", "יחסים והקשר"),
    blurb: L("Other people, back-and-forth talk, screens and places: what surrounds a person and shapes each moment.", "אנשים אחרים, שיחה הדדית, מסכים ומקומות: מה שמקיף אדם ומעצב כל רגע."),
    question: L("Who and what is around us, and how do we connect?", "מי ומה סביבנו, ואיך אנחנו מתחברים?"),
    families: [
      fam("relation.others", L("Understanding others", "להבין אחרים"), L("Empathy, turn-taking and seeing another view.", "אמפתיה, תורות וראיית נקודת מבט אחרת."), { fw: ["social_development"] }),
      fam("relation.talk", L("Back-and-forth connection", "קשר הדדי"), L("Serve and return, open questions and reading together.", "הגשה והחזרה, שאלות פתוחות וקריאה משותפת."), { ids: ["serve-and-return", "questions-that-open", "reading-aloud", "naming-feelings", "video-calls"] }),
      fam("relation.context", L("Screens & surroundings", "מסכים וסביבה"), L("The rooms, screens and outdoors a day happens in.", "החדרים, המסכים והחוץ שבהם קורה היום."), { cats: ["screens"], ids: ["outdoor-time", "nature-play"] }),
    ],
  },
];

/** Layer 02 — the family around the person. */
const FAMILY: readonly DomainDefA[] = [
  {
    id: "caregiver", layer: "family", icon: "self_improvement",
    label: L("Caregiver capacity", "היכולת של המטפלים"),
    blurb: L("The adults' load, support and calm: what lets a parent keep going.", "העומס, התמיכה והשקט של המבוגרים: מה שמאפשר להורה להמשיך."),
    question: L("What does the adult need, to keep going?", "מה המבוגר צריך כדי להמשיך?"),
    families: [
      fam("caregiver.load", L("Load & support", "עומס ותמיכה"), L("Burnout, the mental load and asking for help.", "שחיקה, העומס המנטלי ובקשת עזרה."), { ids: ["parental-burnout", "mental-load", "asking-for-help"] }),
      fam("caregiver.calm", L("Calm is shared", "שקט עובר הלאה"), L("Why imperfection and a steady adult are enough.", "למה חוסר שלמות ומבוגר יציב מספיקים."), { ids: ["calm-contagious", "good-enough-parent"] }),
      fam("caregiver.together", L("Parenting together", "הורות משותפת"), L("Two adults, two styles, one child.", "שני מבוגרים, שני סגנונות, ילד/ה אחד/ת."), { ids: ["parents-disagree", "parenting-styles"] }),
    ],
  },
  {
    id: "responsive", layer: "family", icon: "forum",
    label: L("Responsive connection", "קשר מגיב"),
    blurb: L("Noticing a signal and answering it: the back-and-forth that builds trust and language.", "לשים לב לאות ולענות עליו: ההדדיות שבונה אמון ושפה."),
    question: L("How do we answer each other?", "איך אנחנו עונים זה לזה?"),
    families: [
      fam("responsive.serve", L("Serve and return", "הגשה והחזרה"), L("Gestures, questions, stories and reading aloud.", "מחוות, שאלות, סיפורים וקריאה בקול."), { ids: ["serve-and-return", "questions-that-open", "reading-aloud", "gestures-before-words", "storytelling-development"] }),
      fam("responsive.feelings", L("Naming feelings together", "לתת שם לרגשות יחד"), L("Words for feelings, comfort and disappointment.", "מילים לרגשות, נחמה ואכזבה."), { ids: ["naming-feelings", "empathy-development", "handling-disappointment", "whining"] }),
      fam("responsive.screens", L("Sharing a screen well", "מסך משותף, טוב"), L("Watching together and video calls with family.", "לצפות יחד ושיחות וידאו עם המשפחה."), { ids: ["co-viewing", "video-calls"] }),
    ],
  },
  {
    id: "daily", layer: "family", icon: "home",
    label: L("Daily life & routines", "חיי יום-יום ושגרות"),
    blurb: L("Bedtimes, meals, jobs and transitions: the ordinary structure of a family day.", "שעות שינה, ארוחות, משימות ומעברים: המבנה הרגיל של יום משפחתי."),
    question: L("What makes ordinary days easier?", "מה הופך ימים רגילים לקלים יותר?"),
    families: [
      fam("daily.nights", L("Bedtimes & nights", "שעת שינה ולילות"), L("Routines, stalling and sleeping away from home.", "שגרות, התמהמהות ושינה מחוץ לבית."), { cats: ["sleep"], concerns: ["routines"] }),
      fam("daily.meals", L("Meals together", "ארוחות יחד"), L("Who decides what, and cooking side by side.", "מי מחליט על מה, ולבשל זה לצד זה."), { cats: ["eating"], concerns: ["routines"], ids: ["cooking-together"] }),
      fam("daily.jobs", L("Jobs, limits & transitions", "משימות, גבולות ומעברים"), L("Chores, consequences, warnings and ending screen time.", "מטלות, תוצאות, התראות וסיום זמן מסך."), { ids: ["chores-by-development", "logical-consequences", "transitions-warnings", "ending-screen-time"] }),
    ],
  },
  {
    id: "dynamics", layer: "family", icon: "diversity_3",
    label: L("Family dynamics", "הדינמיקה המשפחתית"),
    blurb: L("Siblings, jealousy, limits and cooperation: how the whole family fits together.", "אחים, קנאה, גבולות ושיתוף פעולה: איך כל המשפחה משתלבת."),
    question: L("How does the whole family fit together?", "איך כל המשפחה משתלבת יחד?"),
    families: [
      fam("dynamics.siblings", L("Siblings & jealousy", "אחים וקנאה"), L("A new baby and the feelings that come with sharing.", "תינוק חדש והרגשות שבאים עם השיתוף."), { ids: ["sibling-arrival", "childhood-jealousy"] }),
      fam("dynamics.limits", L("Limits & cooperation", "גבולות ושיתוף פעולה"), L("Power struggles, testing and rewards.", "מאבקי כוח, בדיקת גבולות ותגמולים."), { ids: ["power-struggles", "boundary-testing", "skill-not-will", "rewards-sticker-charts"] }),
    ],
  },
  {
    id: "media", layer: "family", icon: "devices",
    label: L("Screens at home", "מסכים בבית"),
    blurb: L("What the guidance says by age, and the habits a home builds around screens.", "מה ההנחיות אומרות לפי גיל, וההרגלים שבית בונה סביב מסכים."),
    question: L("What role do screens play in our home?", "איזה תפקיד יש למסכים בבית שלנו?"),
    families: [
      fam("media.guidance", L("Guidance by age", "הנחיות לפי גיל"), L("What WHO and the AAP say, content quality and privacy.", "מה אומרים ה-WHO וה-AAP, איכות התוכן ופרטיות."), { ids: ["screen-guidance", "quality-over-quantity", "autoplay-design", "child-digital-privacy"] }),
      fam("media.habits", L("Habits & modelling", "הרגלים ודוגמה אישית"), L("The adult's phone, the hour before bed and making, not only watching.", "הטלפון של המבוגר, השעה שלפני השינה, וליצור ולא רק לצפות."), { cats: ["screens"], ids: ["screens-before-bed"] }),
    ],
  },
];

/** Layer 03 — the eight registry areas; families are the Learn shelves the
 *  existing mapping (learn/courseAreas LEARN_SHELF_DOMAINS) places in each. */
export const CHILD_AREA_ORDER: readonly DomainId[] = ["talking", "moving", "hands", "thinking", "playing", "feelings", "body", "family"];

export const AUTHORED_DOMAINS: readonly DomainDefA[] = [...SELF, ...FAMILY];

/** Figure link → the Human psychology domain it opens (same id). */
export const FIGURE_LINKS: readonly FigureLinkId[] = ["state", "emotion", "cognition", "identity", "relation"];
