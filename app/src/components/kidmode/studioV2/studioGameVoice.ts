import type { StudioActivityId, StudioLanguage } from "./studioCatalog";
import { studioNextFlagOn } from "./studioNextFlag";
import type { Studio3FeltStep } from "../../../lib/studio3Art";
import { FIVE_FRIEND_SUN_COPY } from "./games/adventures/fiveFriendSunCopy";
import { WOBBLY_DELIVERY_COPY } from "./games/adventures/wobblyDeliveryCopy";
import { OOPS_BUTTON_COPY } from "./games/adventures/oopsButtonCopy";
import { ROVER_DELIVERY_COPY } from "./games/adventures/roverDeliveryCopy";
import { HERO_BAND_COPY } from "./games/adventures/heroBandCopy";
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

/** B-GAME-42: who introduces each game, what the child's hands will do, and what
 *  the finish names. Every line is checked against the game's own code (what is on
 *  screen, what is tapped, how a sitting ends), not against its tile.
 *
 *  Canon (Kids Studio film): Sprout and the child speak; Pep and Chock bark; Aya has
 *  her own sounds. So an animal guide never "says" a sentence: its bubble is the
 *  narrator, and the animal shows feeling with ears, tail and posture only, as in the
 *  Bop games. Sprout speaks in first person only in the games Sprout is in.
 *  Kid register: counts never, verdicts never, no "good job", gender-free Hebrew for
 *  the child (plural or impersonal forms; an animal's body part carries the verb). */
export type StudioGuideId = "sprout" | "pep" | "chock" | "aya";
interface VoiceLines { intro: string; beats: readonly string[]; finish: string; finishLine: string }
/** `pictures`: the felt picture of each beat, in the same order (what the hands or ears do). */
interface GameVoice { guide: StudioGuideId; pictures: readonly Studio3FeltStep[]; en: VoiceLines; he: VoiceLines }
export interface StudioGameVoice extends VoiceLines { guide: StudioGuideId; pictures: readonly Studio3FeltStep[]; name: string; beatsLabel: string; /** The game's own "try it for real" line, when it has one. */ transfer?: string }

const NAMES: Record<StudioGuideId, { en: string; he: string }> = {
  sprout: { en: "Sprout", he: "נבט" }, pep: { en: "Pep", he: "פפ" }, chock: { en: "Chock", he: "צ׳וק" }, aya: { en: "Aya", he: "איה" },
};
const BEATS_LABEL = { en: "How to play", he: "איך משחקים" } as const;
type Lines = Record<"en" | "he", { transfer?: string; finish?: string }>;
/** Each game's own carry-over line ("Away from the screen: …"), from its copy. */
const TRANSFER: Partial<Record<StudioActivityId, Lines>> = { pattern: FIVE_FRIEND_SUN_COPY, memory: WOBBLY_DELIVERY_COPY, puzzle: OOPS_BUTTON_COPY, "river-rescue": ROVER_DELIVERY_COPY, "rhythm-garden": HERO_BAND_COPY };
/** The makers open on their own shot and finish with their own line; the shell adds
 *  the crew member each maker's copy names as its host (world host where none is). */
const MAKERS: Partial<Record<StudioActivityId, { guide: StudioGuideId; copy: Lines }>> = {
  "mend-bowl": { guide: "chock", copy: MEND_BOWL_COPY }, "stitch-garden": { guide: "aya", copy: STITCH_GARDEN_COPY }, "paper-boat": { guide: "aya", copy: PAPER_BOAT_COPY },
  "season-dial": { guide: "aya", copy: SEASON_DIAL_COPY }, "crank-works": { guide: "chock", copy: CRANK_WORKS_COPY }, "windup-race": { guide: "pep", copy: WINDUP_RACE_COPY },
  "clay-theatre": { guide: "aya", copy: CLAY_THEATRE_COPY }, "bottle-lab": { guide: "aya", copy: BOTTLE_LAB_COPY }, "ice-age-friend": { guide: "pep", copy: ICE_AGE_FRIEND_COPY },
  "tiny-builders": { guide: "aya", copy: TINY_BUILDERS_COPY }, "fox-trail": { guide: "pep", copy: FOX_TRAIL_COPY }, "maker-desk": { guide: "chock", copy: MAKER_DESK_COPY },
};
/** Each maker's own last word: its host's body, reacting to that maker's own
 *  ending (ears, tail, posture; never a verdict). One line per maker, so no
 *  two unrelated games ever end on the same sentence. */
const MAKER_FINISH: Record<string, { en: string; he: string }> = {
  "mend-bowl": { en: "Chock sniffs along the gold seams, tail going slow.", he: "צ׳וק מרחרח לאורך תפרי הזהב, והזנב מכשכש לאט." },
  "crank-works": { en: "Chock's head bobs up and down with the crank.", he: "הראש של צ׳וק עולה ויורד יחד עם הארכובה." },
  "maker-desk": { en: "Chock stretches out under the desk, chin on paws.", he: "צ׳וק נמתח מתחת לשולחן, הסנטר על הכפות." },
  "stitch-garden": { en: "Aya's nose twitches at every stitched flower.", he: "האף של איה רוטט מול כל פרח רקום." },
  "paper-boat": { en: "Aya's ears droop sleepily as the book closes.", he: "האוזניים של איה נשמטות בעייפות כשהספר נסגר." },
  "season-dial": { en: "Aya's ears turn with the seasons, round and round.", he: "האוזניים של איה מסתובבות עם העונות, סביב סביב." },
  "clay-theatre": { en: "Aya thumps a back paw, like a round of applause.", he: "איה רוקעת ברגל האחורית, כמו מחיאות כפיים." },
  "bottle-lab": { en: "Aya peers through the glass, nose pressed close.", he: "איה מציצה דרך הזכוכית, האף צמוד אליה." },
  "tiny-builders": { en: "Aya sits up tall beside the tiny model.", he: "איה מזדקפת ליד הדגם הזעיר." },
  "windup-race": { en: "Pep runs a lap of the room, tail high.", he: "פפ רץ סיבוב בחדר, הזנב למעלה." },
  "ice-age-friend": { en: "Pep curls up in the snow, tail over nose.", he: "פפ מתכרבל בשלג, הזנב על האף." },
  "fox-trail": { en: "Pep sits by the glowing dome, tail sweeping the path.", he: "פפ יושב ליד הכיפה הזוהרת, הזנב מטאטא את השביל." },
};

/** The Bop games that the Next Studio switch puts on the host tiles. */
const NEXT: Partial<Record<StudioActivityId, GameVoice>> = {
  pattern: { guide: "sprout", pictures: ["turn", "tap", "star"],
    en: { intro: "Spin, hop and bring friends to the sun.", beats: ["Spin the wheel", "Count the dots and hop that far", "Bring Chock in"], finish: "Everyone is here!", finishLine: "Five friends in the circle, five petals lit. Every hop counted, all the way to ten." },
    he: { intro: "מסובבים, קופצים ומביאים חברים אל השמש.", beats: ["מסובבים את הגלגל", "סופרים את הנקודות וקופצים", "מביאים את צ׳וק"], finish: "כולם כאן!", finishLine: "חמישה חברים במעגל, חמישה עלי כותרת דולקים. כל קפיצה נספרה, עד עשר." } },
  memory: { guide: "aya", pictures: ["listen", "carry", "flag"],
    en: { intro: "Listen, then carry things in that order.", beats: ["Listen to the order", "Pick up each thing", "Carry them in that order"], finish: "Delivered!", finishLine: "Three rugs, everything on them in the order it was asked for." },
    he: { intro: "מקשיבים, ומביאים את הדברים לפי הסדר.", beats: ["מקשיבים לבקשה", "מרימים כל דבר", "מביאים לפי הסדר"], finish: "המשלוח הגיע!", finishLine: "שלושה שטיחים, ועליהם כל דבר לפי הסדר שבו ביקשו." } },
  puzzle: { guide: "chock", pictures: ["look", "tap", "turn"],
    en: { intro: "Watch the flower open, then copy it.", beats: ["Watch it open", "Copy the petals", "Jammed? Pause, put back, restart"], finish: "It bloomed!", finishLine: "When it jammed, the petals went back and it opened. Chock's tail is drumming the floor." },
    he: { intro: "מסתכלים איך הפרח נפתח, וחוזרים אחריו.", beats: ["מסתכלים איך הוא נפתח", "חוזרים על עלי הכותרת", "נתקע? עוצרים, מחזירים, מתחילים"], finish: "הפרח פורח!", finishLine: "כשהוא נתקע, עלי הכותרת חזרו למקום והוא נפתח. הזנב של צ׳וק מתופף על הרצפה." } },
  "river-rescue": { guide: "pep", pictures: ["turn", "tap", "flag"],
    en: { intro: "Turn the signs so the rover reaches Pep.", beats: ["Turn the signs", "Press Start", "Stuck? Change one sign"], finish: "The rover made it to Pep!", finishLine: "The rover rolled all the way to Pep. One sign at a time, the road opened up." },
    he: { intro: "מסובבים שלטים כדי שהרובר יגיע לפפ.", beats: ["מסובבים את השלטים", "יוצאים לדרך", "נתקע? משנים שלט אחד"], finish: "הרובר הגיע אל פפ!", finishLine: "הרובר נסע עד פפ. שלט אחרי שלט, הדרך נפתחה." } },
  "rhythm-garden": { guide: "sprout", pictures: ["look", "tap", "music"],
    en: { intro: "Watch the dance, then dance it back.", beats: ["Watch the dance", "Tap the move pads", "Dance it back"], finish: "A dance of its own", finishLine: "Two dances copied move by move, then one made up from scratch." },
    he: { intro: "מסתכלים בריקוד, ורוקדים אותו בחזרה.", beats: ["מסתכלים בריקוד", "נוגעים בכפתורי התנועה", "רוקדים אותו בחזרה"], finish: "ריקוד משלה", finishLine: "שני ריקודים, תנועה אחרי תנועה, ואחר כך אחד חדש לגמרי." } },
};

/** The games every child plays today. Each guide is the crew member on that game's own
 *  cover (memory: Pep; pattern: Aya; puzzle: Chock; sneak: Aya behind the fern), or the
 *  friend the game draws in play (KS3-I B4: the host belongs to the activity, not the room).
 *  KS3-I B2: each intro is ONE instruction line of eight words or fewer, read aloud with
 *  the beats when the opening shows. */
const BASE: Partial<Record<StudioActivityId, GameVoice>> = {
  "find-pep-chock": { guide: "sprout", pictures: ["look", "turn", "pair"],
    en: { intro: "Pep and Chock are playing hide-and-seek!", beats: ["Look at the picture", "Peek behind the toys", "Tap the matching pup"], finish: "Found them both!", finishLine: "Pep and Chock tumble out of their hiding places, tails wagging." },
    he: { intro: "פפ וצ'וק משחקים מחבואים!", beats: ["מסתכלים בתמונה", "מציצים מאחורי הצעצועים", "נוגעים בכלב המתאים"], finish: "מצאנו את שניהם!", finishLine: "פפ וצ'וק קופצים מהמחבואים ומכשכשים בזנב." } },
  "river-rescue": { guide: "sprout", pictures: ["tap", "carry", "flag"],
    en: { intro: "Build a water path to the dock.", beats: ["Tap water squares into a path", "Pass the parcels, go around rocks", "Set sail for the dock"], finish: "Three canals sailed", finishLine: "Three paths built, every parcel picked up, all the way to the dock." },
    he: { intro: "בונים מסלול מים עד המזח.", beats: ["נוגעים במשבצות מים ובונים מסלול", "עוברים בחבילות, עוקפים סלעים", "מפליגים אל המזח"], finish: "שלוש תעלות מאחורינו", finishLine: "שלושה מסלולים, כל החבילות נאספו, עד המזח." } },
  memory: { guide: "pep", pictures: ["tap", "pair", "star"],
    en: { intro: "Turn two cards and find the pairs.", beats: ["Turn over two cards", "Same picture? They stay up", "Find every pair"], finish: "All pairs found!", finishLine: "Every card is face up. Pep's tail thumps the floor." },
    he: { intro: "הופכים שני קלפים ומוצאים זוגות.", beats: ["הופכים שני קלפים", "אותה תמונה? נשארים גלויים", "מוצאים את כל הזוגות"], finish: "כל הזוגות נמצאו!", finishLine: "כל הקלפים גלויים. הזנב של פפ מתופף על הרצפה." } },
  pattern: { guide: "aya", pictures: ["look", "tap", "star"],
    en: { intro: "Find what comes next in the row.", beats: ["Look along the row", "Tap the one that comes next", "Six rows in a set"], finish: "Six patterns, finished", finishLine: "Six rows, every gap filled. Aya hops along the row once more." },
    he: { intro: "מוצאים מה בא אחר כך בשורה.", beats: ["מביטים לאורך השורה", "נוגעים במה שבא אחר כך", "שש שורות בסט"], finish: "שישה דפוסים, הושלמו", finishLine: "שש שורות, כל מקום ריק התמלא. איה קופצת לאורך השורה עוד פעם." } },
  puzzle: { guide: "chock", pictures: ["look", "tap", "star"],
    en: { intro: "Put every piece back in the picture.", beats: ["Pick a piece", "Tap where it belongs", "Fill the whole picture"], finish: "Your picture is complete!", finishLine: "Every piece found its place. The whole picture is back together." },
    he: { intro: "מחזירים כל חלק למקום שלו בתמונה.", beats: ["בוחרים חלק", "נוגעים במקום שלו", "משלימים את כל התמונה"], finish: "התמונה שלמה!", finishLine: "כל חלק מצא את המקום שלו. התמונה חזרה להיות שלמה." } },
  sneak: { guide: "aya", pictures: ["tap", "look", "flag"],
    en: { intro: "Tiptoe to the cat, freeze when it looks.", beats: ["Hold to tiptoe", "Let go to freeze", "Reach the cat three times"], finish: "Three tags!", finishLine: "Three times all the way to the cat, one tiptoe at a time." },
    he: { intro: "מתגנבים אל החתול, וקופאים כשהוא מסתכל.", beats: ["מחזיקים כדי להתגנב", "משחררים כדי לקפוא", "מגיעים לחתול שלוש פעמים"], finish: "שלוש נגיעות!", finishLine: "שלוש פעמים עד החתול, צעד שקט אחרי צעד." } },
  "feelings-forest": { guide: "sprout", pictures: ["listen", "heart", "star"],
    en: { intro: "Listen, name the feeling, then help.", beats: ["Listen to the story", "Name the feeling", "Choose a way to help"], finish: "You made room for feelings", finishLine: "Three stories, three feelings named, three ways to help." },
    he: { intro: "מקשיבים, נותנים שם לרגש, ועוזרים.", beats: ["מקשיבים לסיפור", "נותנים שם לרגש", "בוחרים איך לעזור"], finish: "פיניתם מקום לרגשות", finishLine: "שלושה סיפורים, שלושה רגשות עם שם, שלוש דרכים לעזור." } },
  "calm-builder": { guide: "aya", pictures: ["look", "cosy", "lamp"],
    en: { intro: "Fill an empty corner with things you like.", beats: ["Pick a place", "Put in things you like", "Choose the light"], finish: "A corner of your own", finishLine: "Aya settles in, ears soft. The corner is ready whenever you need it." },
    he: { intro: "ממלאים פינה ריקה בדברים שאוהבים.", beats: ["בוחרים מקום", "מכניסים דברים שאוהבים", "בוחרים תאורה"], finish: "פינה משלנו", finishLine: "איה מתיישבת, האוזניים רכות. הפינה מוכנה בכל פעם שצריך." } },
  // KS3-I B4: Chock is the friend this game draws (SoundExplorer's BopFriend), so Chock hosts it.
  "sound-explorer": { guide: "chock", pictures: ["listen", "look", "tap"],
    en: { intro: "Listen, then find what made the sound.", beats: ["Listen to the sound", "Look at the clue", "Tap what made it"], finish: "Every sound found its maker", finishLine: "Chock's ears twitch at every sound." },
    he: { intro: "מקשיבים, ומוצאים מה השמיע את הצליל.", beats: ["מקשיבים לצליל", "מסתכלים ברמז", "נוגעים במה שהשמיע אותו"], finish: "כל צליל מצא את מי שהשמיע אותו", finishLine: "האוזניים של צ׳וק רוטטות בכל צליל." } },
  "rhythm-garden": { guide: "sprout", pictures: ["listen", "tap", "music"],
    en: { intro: "Listen to the tune, then play it back.", beats: ["Listen to the pods", "Play the tune back", "Make a tune of your own"], finish: "Your orbit has its own song", finishLine: "Three tunes played back, then one of your own." },
    he: { intro: "מקשיבים למנגינה, ואז מנגנים אותה בחזרה.", beats: ["מקשיבים לכלי הצליל", "מנגנים את המנגינה בחזרה", "יוצרים מנגינה משלכם"], finish: "למסלול שלנו יש שיר משלו", finishLine: "שלוש מנגינות בחזרה, ואחר כך אחת משלכם." } },
};

/** A world's own host: the companion who stands in that world's door. */
const WORLD_GUIDE = { playbank: "pep", stories: "aya", studio: "chock", feelings: "aya" } as const;
const FALLBACK: Record<StudioGuideId, { en: VoiceLines; he: VoiceLines }> = {
  sprout: { en: { intro: "I'm right here if you want a hint.", beats: [], finish: "That's the whole game", finishLine: "Play it again, or pick another one." }, he: { intro: "אני כאן אם צריך רמז.", beats: [], finish: "זה כל המשחק", finishLine: "אפשר לשחק שוב, או לבחור משחק אחר." } },
  pep: { en: { intro: "Pep is up on all four paws, tail going.", beats: [], finish: "That's the whole game", finishLine: "Pep's tail hasn't stopped. Play it again, or pick another one." }, he: { intro: "הזנב של פפ כבר מכשכש.", beats: [], finish: "זה כל המשחק", finishLine: "הזנב של פפ לא מפסיק לכשכש. אפשר לשחק שוב, או לבחור משחק אחר." } },
  chock: { en: { intro: "Chock settles in close, ears up.", beats: [], finish: "That's the whole game", finishLine: "Chock rolls over, paws in the air. Play it again, or pick another one." }, he: { intro: "האוזניים של צ׳וק זקופות.", beats: [], finish: "זה כל המשחק", finishLine: "צ׳וק מתגלגל על הגב, הכפות באוויר. אפשר לשחק שוב, או לבחור משחק אחר." } },
  aya: { en: { intro: "Aya's ears turn your way.", beats: [], finish: "That's the whole game", finishLine: "Aya hops in a happy circle. Play it again, or pick another one." }, he: { intro: "האוזניים של איה פונות אליכם.", beats: [], finish: "זה כל המשחק", finishLine: "איה קופצת במעגל. אפשר לשחק שוב, או לבחור משחק אחר." } },
};

function voiceFor(id: StudioActivityId): GameVoice | null {
  if (studioNextFlagOn() && NEXT[id]) return NEXT[id]!;
  return BASE[id] ?? null;
}

/** `roomHost`: the host of the Kids Studio 3.0 room the game was opened from. It
 *  carries into a game that has no authored host of its own (before the world's
 *  host); an authored host always wins. Bebe and GobGob are never a host. */
export function studioGameVoice(id: StudioActivityId, lang: StudioLanguage, worldId?: keyof typeof WORLD_GUIDE, roomHost?: Exclude<StudioGuideId, "sprout">): StudioGameVoice {
  const key = lang === "he" ? "he" : "en";
  const shared = { beatsLabel: BEATS_LABEL[key] };
  const maker = MAKERS[id];
  if (maker) {
    const own = maker.copy[key];
    return { ...shared, guide: maker.guide, name: NAMES[maker.guide][key], intro: FALLBACK[maker.guide][key].intro, beats: [], pictures: [], finish: own.finish ?? FALLBACK[maker.guide][key].finish, finishLine: MAKER_FINISH[id]?.[key] ?? FALLBACK[maker.guide][key].finishLine, transfer: own.transfer };
  }
  const voice = voiceFor(id);
  const guide: StudioGuideId = voice?.guide ?? roomHost ?? (worldId ? WORLD_GUIDE[worldId] : "sprout");
  const lines = voice ? voice[key] : FALLBACK[guide][key];
  const transfer = voice && voice === NEXT[id] ? TRANSFER[id]?.[key].transfer : undefined;
  return { ...shared, guide, name: NAMES[guide][key], pictures: voice?.pictures ?? [], ...lines, transfer };
}

/** For tests: every authored game and its guide. */
export const STUDIO_GAME_VOICES = { next: NEXT, base: BASE, makerFinish: MAKER_FINISH } as const;
