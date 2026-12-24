import { horizonCopy } from "./games/horizon/catalogue";
import type { StudioActivityId, StudioLanguage, StudioWorldId } from "./studioCatalog";
import { HERO_BAND_COPY } from "./games/adventures/heroBandCopy";
import { studioNextFlagOn } from "./studioNextFlag";
import { WOBBLY_DELIVERY_COPY } from "./games/adventures/wobblyDeliveryCopy";
import { FIVE_FRIEND_SUN_COPY } from "./games/adventures/fiveFriendSunCopy";
import { OOPS_BUTTON_COPY } from "./games/adventures/oopsButtonCopy";
import { ROVER_DELIVERY_COPY } from "./games/adventures/roverDeliveryCopy";
import { MEND_BOWL_COPY } from "./games/makers/mendBowl/mendBowlCopy";
import { STITCH_GARDEN_COPY } from "./games/makers/stitchGarden/stitchGardenCopy";
import { PAPER_BOAT_COPY } from "./games/makers/paperBoat/paperBoatCopy";
import { SEASON_DIAL_COPY } from "./games/makers/seasonDial/seasonDialCopy";
import { CRANK_WORKS_COPY } from "./games/makers/crankWorks/crankWorksCopy";
import { WINDUP_RACE_COPY } from "./games/makers/windupRace/windupRaceCopy";
import { CLAY_THEATRE_COPY } from "./games/makers/clayTheatre/clayTheatreCopy";
import { BOTTLE_LAB_COPY } from "./games/makers/bottleLab/bottleLabCopy";
import { ICE_AGE_FRIEND_COPY } from "./games/makers/iceAgeFriend/iceAgeFriendCopy";
import { TINY_BUILDERS_COPY } from "./games/makers/tinyBuilders/tinyBuildersCopy";
import { FOX_TRAIL_COPY } from "./games/makers/foxTrail/foxTrailCopy";
import { MAKER_DESK_COPY } from "./games/makers/makerDesk/makerDeskCopy";
interface ActivityCopy { title: string; description: string; instruction: string }
interface WorldCopy { title: string; description: string; headline: string; hint: string }
/** S1 (surfacing): a running Everyday Plan on the kid home — the bottom rail,
 *  Sprout's evening line and the book's ribbon. Kid register: first person,
 *  counts never, no "missed", no grown-up word. */
interface PlanCopy { kicker: string; tonight: (step: string) => string; open: string; tried: string; triedDone: string; triedSaving: string; triedRetry: string; triedError: string; triedUnavailable: string; bubble: (step: string) => string; read: string; ribbon: string }
/** KS3-I A7: the lines both homes (2.0 StudioHome and 3.0 Studio3Home) say, in one block.
 *  `sproutHello` is Sprout's own line to a child with no hero yet (3.0 terrace). */
interface StudioHomeCopy {
  hello: string; helloNoName: string; noHero: string; sproutHello: string; guide: string; takeMe: string;
  quest: string; questTitle: string; questContinue: string; questOpen: string; questLoading: string;
  plan: PlanCopy;
}
interface StudioCopy extends StudioHomeCopy {
  invitation: string;
  /** KS3-I A4: the ONE name of the creations page: the dock word, the bar title, the Back pill
   *  and the page heading all read this key. */
  collection: string; hero: string;
  books: string; allBooks: string; booksHint: string; activities: Record<StudioActivityId, ActivityCopy>; worlds: Record<StudioWorldId, WorldCopy>;
  play: string; kept: string; keepsake: string; keepsakeHint: string; empty: string; worldActivities: string;
}
/** The makers' tile lines live with each maker (its *Copy.ts). They are part
 * of the base copy: a maker is a new activity, not a renamed tile, and the
 * catalogue alone decides whether a child is offered it. */
const MAKER_COPY = { "mend-bowl": MEND_BOWL_COPY, "stitch-garden": STITCH_GARDEN_COPY, "paper-boat": PAPER_BOAT_COPY, "season-dial": SEASON_DIAL_COPY, "crank-works": CRANK_WORKS_COPY, "windup-race": WINDUP_RACE_COPY, "clay-theatre": CLAY_THEATRE_COPY, "bottle-lab": BOTTLE_LAB_COPY, "ice-age-friend": ICE_AGE_FRIEND_COPY, "tiny-builders": TINY_BUILDERS_COPY, "fox-trail": FOX_TRAIL_COPY, "maker-desk": MAKER_DESK_COPY } as const;
type MakerId = keyof typeof MAKER_COPY;
function makerLines(lang: "en" | "he"): Record<MakerId, ActivityCopy> {
  return Object.fromEntries((Object.keys(MAKER_COPY) as MakerId[]).map(id => { const { title, description, instruction } = MAKER_COPY[id][lang]; return [id, { title, description, instruction }]; })) as Record<MakerId, ActivityCopy>;
}
const HOME: Record<"en" | "he", StudioHomeCopy> = { en: {
  hello: "Hi", helloNoName: "Hi there!", noHero: "A place for your hero", sproutHello: "Hi! I’m Sprout. Let’s play!", guide: "Tap Sprout for a hint", takeMe: "Take me",
  quest: "MY COZY CORNER", questTitle: "A cozy corner", questContinue: "Keep going", questOpen: "Visit my corner", questLoading: "Opening your corner…",
  plan: { kicker: "MY PLAN", tonight: step => `Tonight: ${step}`, open: "Open my book", tried: "I tried!", triedDone: "I tried tonight!", triedSaving: "Keeping my try…", triedRetry: "Try keeping it again", triedError: "That did not save. We can try again.", triedUnavailable: "We can keep this when the book is ready.", bubble: step => `Tonight: ${step} Want to read our plan?`, read: "Read our plan", ribbon: "My plan" },
}, he: {
  hello: "היי", helloNoName: "היי!", noHero: "מקום לגיבור שלי", sproutHello: "היי! אני נבט. בואו נשחק!", guide: "נוגעים בנבט לקבלת רמז", takeMe: "בואו נלך",
  quest: "הפינה הנעימה שלי", questTitle: "פינה נעימה", questContinue: "ממשיכים", questOpen: "לפינה שלי", questLoading: "פותחים את הפינה…",
  plan: { kicker: "התוכנית שלי", tonight: step => `הלילה: ${step}`, open: "לפתוח את הספר שלי", tried: "ניסיתי!", triedDone: "ניסיתי הלילה!", triedSaving: "שומרים את הניסיון שלי…", triedRetry: "לנסות לשמור שוב", triedError: "לא הצלחנו לשמור. אפשר לנסות שוב.", triedUnavailable: "אפשר לשמור כשהספר יהיה מוכן.", bubble: step => `הלילה: ${step} רוצה לקרוא את התוכנית שלנו?`, read: "לקרוא את התוכנית", ribbon: "התוכנית שלי" },
} };
/** KS3-I A7: the shared home lines (both homes read the same words). */
export function studioHomeCopy(lang: StudioLanguage): StudioHomeCopy { return HOME[lang === "he" ? "he" : "en"]; }
const en: StudioCopy = {
  ...HOME.en,
  invitation: "Pick a world to play in.", collection: "My creations", hero: "Your hero",
  // The 2.0 Hero Stories shelf holds books AND the story makers, so it is not "My books".
  books: "Books and stories", allBooks: "Open my bookshelf", booksHint: "Pick a story to read.", play: "Play", kept: "Kept", keepsake: "A keepsake from your play", keepsakeHint: "Things you make and stories you finish stay in your collection.", empty: "More adventures are waiting as you grow.", worldActivities: "Pick something to play",
  worlds: {
    playbank: { title: "Playbank", description: "Find, match and discover", headline: "Hello, Playbank!", hint: "Which game would you like to try?" },
    stories: { title: "Hero Stories", description: "Your stories are waiting", headline: "Your story is waiting.", hint: "Pick a book. Let’s turn the pages." },
    feelings: { title: "Feelings", description: "Every feeling belongs", headline: "Hello, feelings!", hint: "Make a cozy corner of your own." },
    studio: { title: "Studio", description: "Listen, move and make", headline: "Welcome to the Studio!", hint: "Shall we make a little music?" },
  },
  activities: {
    "river-rescue": { title: "Canal Quest", description: "Plan a path. Sail your boat.", instruction: "Build a water path, collect the supplies, and sail to the dock." },
    "feelings-forest": { title: "Story Theater", description: "Little stories. Big feelings.", instruction: "Listen to Sprout’s story, name the feeling, and choose how to help." },
    "rhythm-garden": { title: "Sound Orbit", description: "Catch a rhythm. Make it yours.", instruction: "Play the sound pods, then make a tune of your own." },
    memory: { title: "Mind Vault", description: "Find the pairs", instruction: "Turn over two cards. The same picture? They stay face up." },
    feelings: { title: "Feelings Detective", description: "Every feeling has a story", instruction: "Listen to the story. Which feeling did they name?" },
    mimic: { title: "Mimic Studio", description: "Try a silly face", instruction: "Try the face or movement. You can pass whenever you like." },
    "sound-explorer": { title: "Sound Explorer", description: "Listen and match", instruction: "Listen to the sound, then choose what made it." },
    pattern: { title: "Pattern Power", description: "What comes next?", instruction: "Look at the row. Tap the picture that comes next." },
    "calm-builder": { title: "Calm Builder", description: "Make a place of your own", instruction: "Pick a place, fill your corner with things you like, and choose the light." },
    beat: { title: "Rhythm Hero", description: "Tap the beat", instruction: "Watch the beat and tap along." },
    "find-pep-chock": { title: "Find Pep & Chock", description: "Play hide-and-seek with the pups", instruction: "Check the picture, then tap the matching pup." },
    puzzle: { title: "Puzzle Planet", description: "Piece it together", instruction: "Choose a piece, then choose where it belongs." },
    sneak: { title: "Sneak & Freeze", description: "Move, then stand still", instruction: "Hold to tiptoe toward the cat. Let go to freeze when it looks back." },
    reading: { title: "Spell Forge", description: "Play with letters", instruction: "Choose letters and discover a word." },
    adventures: { title: "Story Quest", description: "Choose your adventure", instruction: "Listen to the story and choose what happens next." },
    pose: { title: "Hero Pose", description: "Move like your hero", instruction: "Look at the pose, then try it in your own way." },
    speech: { title: "Sound Lab", description: "Play with words and sounds", instruction: "Listen to the word and try saying it." },
    ...horizonCopy.en,
    ...makerLines("en"),
  },
};
const he: StudioCopy = {
  ...HOME.he,
  invitation: "בוחרים עולם לשחק בו.", collection: "היצירות שלי", hero: "הגיבור שלי",
  books: "ספרים וסיפורים", allBooks: "למדף הספרים שלי", booksHint: "בוחרים סיפור לקרוא.", play: "לשחק", kept: "נשמר", keepsake: "מזכרת מהמשחק שלי", keepsakeHint: "דברים שיצרנו וסיפורים שסיימנו נשארים באוסף שלי.", empty: "עוד הרפתקאות מחכות בהמשך.", worldActivities: "בוחרים במה לשחק",
  worlds: {
    playbank: { title: "עולם המשחקים", description: "מוצאים, מתאימים ומגלים", headline: "שלום, עולם המשחקים!", hint: "איזה משחק ננסה?" },
    stories: { title: "סיפורי גיבורים", description: "הסיפורים שלי מחכים", headline: "הסיפור שלנו מחכה.", hint: "בוחרים ספר. נדפדף יחד." },
    feelings: { title: "עולם הרגשות", description: "יש מקום לכל רגש", headline: "שלום, רגשות!", hint: "ניצור פינה נעימה משלנו." },
    studio: { title: "הסטודיו", description: "מקשיבים, זזים ויוצרים", headline: "ברוכים הבאים לסטודיו!", hint: "אולי ניצור קצת מוזיקה?" },
  },
  activities: {
    "river-rescue": { title: "מסע בתעלות", description: "מתכננים מסלול. משיטים סירה.", instruction: "בונים מסלול במים, אוספים את הציוד ושטים למזח." },
    "feelings-forest": { title: "תיאטרון הסיפורים", description: "סיפורים קטנים. רגשות גדולים.", instruction: "מקשיבים לסיפור של נבט, נותנים שם לרגש ובוחרים איך לעזור." },
    "rhythm-garden": { title: "מסלול הצלילים", description: "תופסים קצב. יוצרים מנגינה משלנו.", instruction: "מנגנים על כלי הצליל ויוצרים מנגינה משלנו." },
    memory: { title: "כספת הזיכרון", description: "מוצאים זוגות", instruction: "הופכים שני קלפים. אותה תמונה? הם נשארים גלויים." },
    feelings: { title: "בלשי הרגשות", description: "מאחורי כל רגש יש סיפור", instruction: "מקשיבים לסיפור. איזה רגש הדמות ציינה?" },
    mimic: { title: "סטודיו לחיקויים", description: "מנסים פרצוף מצחיק", instruction: "מנסים את הפרצוף או התנועה. אפשר לדלג מתי שרוצים." },
    "sound-explorer": { title: "מגלי הצלילים", description: "מקשיבים ומתאימים", instruction: "מקשיבים לצליל ובוחרים מה השמיע אותו." },
    pattern: { title: "כוח הדפוסים", description: "מה בא אחר כך?", instruction: "מביטים בשורה ונוגעים בתמונה שבאה אחר כך." },
    "calm-builder": { title: "בונים פינה נעימה", description: "יוצרים מקום משלנו", instruction: "בוחרים מקום, ממלאים את הפינה בדברים שאוהבים ובוחרים תאורה." },
    beat: { title: "גיבורי הקצב", description: "מקישים בקצב", instruction: "מביטים בפעימה ומקישים איתה." },
    "find-pep-chock": { title: "איפה פפ וצ'וק?", description: "משחקים מחבואים עם הכלבים", instruction: "מסתכלים בתמונה ונוגעים בכלב המתאים." },
    puzzle: { title: "עולם הפאזלים", description: "מחברים חלקים", instruction: "בוחרים חלק ואז בוחרים לאן הוא שייך." },
    sneak: { title: "דג מלוח", description: "זזים ועוצרים", instruction: "לוחצים ומחזיקים כדי להתגנב אל החתול. משחררים וקופאים כשהוא מסתובב." },
    reading: { title: "קסם האותיות", description: "משחקים באותיות", instruction: "בוחרים אותיות ומגלים מילה." },
    adventures: { title: "מסע הסיפורים", description: "בוחרים הרפתקה", instruction: "מקשיבים לסיפור ובוחרים מה יקרה בהמשך." },
    pose: { title: "תנוחת גיבור", description: "זזים כמו הגיבור שלי", instruction: "מביטים בתנוחה ומנסים אותה איך שרוצים." },
    speech: { title: "מעבדת הצלילים", description: "משחקים במילים ובצלילים", instruction: "מקשיבים למילה ומנסים לומר אותה." },
    ...horizonCopy.he,
    ...makerLines("he"),
  },
};
/** Next Studio games (studioNextFlag): each host tile takes the name and the
 * lines of the game it opens. The tile id, its world and its place stay. */
const NEXT_GAMES = { memory: WOBBLY_DELIVERY_COPY, pattern: FIVE_FRIEND_SUN_COPY, puzzle: OOPS_BUTTON_COPY, "river-rescue": ROVER_DELIVERY_COPY, "rhythm-garden": HERO_BAND_COPY } as const;
function withNextGames(base: StudioCopy, lang: "en" | "he"): StudioCopy {
  const activities = { ...base.activities };
  for (const id of Object.keys(NEXT_GAMES) as (keyof typeof NEXT_GAMES)[]) {
    const { title, description, instruction } = NEXT_GAMES[id][lang];
    activities[id] = { title, description, instruction };
  }
  return { ...base, activities };
}
const next = { en: withNextGames(en, "en"), he: withNextGames(he, "he") };
export function studioCopy(lang: StudioLanguage): StudioCopy {
  const key = lang === "he" ? "he" : "en";
  return studioNextFlagOn() ? next[key] : key === "he" ? he : en;
}
