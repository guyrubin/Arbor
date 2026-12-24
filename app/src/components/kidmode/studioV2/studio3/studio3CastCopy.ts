/** Season v52 cast (Guy, 5 Dec): what Bebe, GobGob, Aya, Chock and Pep say when a child taps them
 *  in a room or the garage. Authored EN/HE, short, warm and about the room; no score, no verdict,
 *  no question that needs an answer. Kid Hebrew stays gender-free toward the child (plural "we"
 *  and infinitive forms); a character may speak about itself. */
import type { Studio3CastId, Studio3RoomId } from "../../../../lib/studio3Art";

type Lang = "en" | "he";
type Lines = Partial<Record<Studio3CastId, readonly string[]>>;

export interface Studio3CastCopy {
  names: Record<Studio3CastId, string>;
  rooms: Record<Studio3RoomId, Lines>;
  /** The garage's pit crew while building, and their cheer on a run's result. */
  garage: { build: Lines; cheer: Lines };
  /** On the home, out in the valley: one hello each. */
  valley: Record<"aya" | "chock" | "pep", string>;
  /** The accessible name of a tappable cast member: "Talk to Bebe". */
  talkTo: (name: string) => string;
}

const EN: Studio3CastCopy = {
  names: { bebe: "Bebe", gobgob: "GobGob", aya: "Aya", chock: "Chock", pep: "Pep" },
  rooms: {
    toybox: {
      gobgob: ["Blocks! Let's make the tallest tower ever!", "Wind the mouse and watch it zoom!", "The garage door is just over there. Vroom!"],
      pep: ["Woof! Throw the ball and I'll cheer!", "I sniffed every toy. They all smell like fun."],
    },
    story: {
      aya: ["Shh, the curtain is about to open.", "Every book here has a friend inside."],
      bebe: ["Pick a story and I'll sit right here and listen.", "The paper boat wants a pond adventure."],
    },
    sound: {
      gobgob: ["Boom boom! Drums are my favourite.", "Jump on a pad and it sings!"],
      aya: ["Tap the chimes softly. Hear them shimmer?", "Loud, then quiet. Music likes both."],
    },
    trail: {
      chock: ["I'm guarding the bridge. Brave explorers only!", "My nose says there's a clue nearby."],
      pep: ["Sniff, sniff... this way!", "I found the stone path. Follow me!"],
      bebe: ["Every mystery starts with one small clue.", "Let's look closely, like real detectives."],
    },
    cozy: {
      gobgob: ["This cushion is the comfiest one.", "Let's make this corner extra cosy."],
      aya: ["Slow breath in... and out. Nice and calm.", "Soft things, soft sounds. My favourite place."],
    },
  },
  garage: {
    build: {
      bebe: ["Bouncy wheels or big wheels? Let's try both!", "More winds means more zoom.", "Every good car needs a test drive."],
      gobgob: ["Make it go fast! Super fast!", "I want a flag on it!"],
    },
    cheer: {
      bebe: ["What a ride! Let's change one thing and go again."],
      gobgob: ["Again! Again!"],
    },
  },
  valley: { aya: "Hello! I love it here in the valley.", chock: "Woof! I know every path here.", pep: "Woof, woof! Which door shall we open?" },
  talkTo: (name) => `Talk to ${name}`,
};

const HE: Studio3CastCopy = {
  names: { bebe: "בבה", gobgob: "גובגוב", aya: "איה", chock: "צ'וק", pep: "פפ" },
  rooms: {
    toybox: {
      gobgob: ["קוביות! בונים את המגדל הכי גבוה!", "מסובבים את העכבר ורואים אותו טס!", "דלת המוסך ממש שם. ברררום!"],
      pep: ["הב! זורקים את הכדור ואני מריע!", "הרחתי כל צעצוע. כולם מריחים כמו כיף."],
    },
    story: {
      aya: ["ששש, המסך עוד רגע נפתח.", "בכל ספר כאן מחכה חבר."],
      bebe: ["בוחרים סיפור, ואני יושב כאן ומקשיב.", "סירת הנייר רוצה הרפתקה בבריכה."],
    },
    sound: {
      gobgob: ["בום בום! תופים זה הכי כיף.", "קופצים על כרית והיא שרה!"],
      aya: ["נוגעים בפעמונים בעדינות. שומעים איך הם מנצנצים?", "חזק, ואז בשקט. מוזיקה אוהבת את שניהם."],
    },
    trail: {
      chock: ["אני שומר על הגשר. רק לחוקרים אמיצים!", "האף שלי אומר שיש רמז קרוב."],
      pep: ["רחרוח, רחרוח... לכאן!", "מצאתי את שביל האבנים. בואו אחריי!"],
      bebe: ["כל תעלומה מתחילה ברמז קטן אחד.", "מסתכלים מקרוב, כמו בלשים אמיתיים."],
    },
    cozy: {
      gobgob: ["הכרית הזאת הכי נוחה.", "בואו נעשה את הפינה הזאת עוד יותר נעימה."],
      aya: ["נושמים לאט פנימה... והחוצה. רגוע ונעים.", "דברים רכים, צלילים רכים. המקום שהכי אהוב עליי."],
    },
  },
  garage: {
    build: {
      bebe: ["גלגלים קופצניים או גלגלים גדולים? מנסים את שניהם!", "יותר סיבובים, יותר מהירות.", "כל מכונית טובה צריכה נסיעת מבחן."],
      gobgob: ["שתיסע מהר! סופר מהר!", "אני רוצה דגל עליה!"],
    },
    cheer: {
      bebe: ["איזו נסיעה! משנים דבר אחד ויוצאים שוב."],
      gobgob: ["עוד פעם! עוד פעם!"],
    },
  },
  valley: { aya: "שלום! איזה כיף בעמק.", chock: "הב! אני מכיר כאן כל שביל.", pep: "הב הב! איזו דלת פותחים?" },
  talkTo: (name) => `לדבר עם ${name}`,
};

export function studio3CastCopy(lang: Lang): Studio3CastCopy { return lang === "he" ? HE : EN; }
