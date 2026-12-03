/** Kids Studio 3.0 copy, English and Hebrew (both first-class). Short, spoken, no score words. */
import type { Studio3RoomId } from "../../../../lib/studio3Art";
import type { GarageAddon, GarageOutcome, GarageWheels } from "./garageRules";

type Lang = "en" | "he";

export interface Studio3Copy {
  hello: (name: string | null) => string;
  invite: string;
  rooms: Record<Studio3RoomId, { title: string; host: string }>;
  dock: { play: string; make: string; read: string; mine: string; all: string; allTitle: string; close: string };
  whereTo: string;
  playThis: (title: string) => string;
  toyLines: string[];
  spotNames: Record<string, string>;
  /** B-KID-180: each toy's own line (the Sound Workshop instruments name their note). */
  toySays: Record<string, string>;
  look: { left: string; right: string };
  garage: {
    title: string; door: string; wheels: string; wind: string; addon: string; undo: string; testDrive: string; go: string; ready: string;
    mission: string; missionDone: string; tryAgain: string; backToRoom: string; carAlt: string;
    wheelNames: Record<GarageWheels, string>; addonNames: Record<GarageAddon, string>;
    tip: Record<GarageOutcome, string>; result: Record<GarageOutcome, { title: string; line: string }>;
    secret: string; keepLater: string;
  };
}

const EN: Studio3Copy = {
  hello: (name) => (name ? `Hi ${name}!` : "Hi there!"),
  invite: "Where shall we go?",
  rooms: {
    toybox: { title: "Toybox Mayhem", host: "Everything here moves. Try it!" },
    story: { title: "Story Stage", host: "Pick a story and put on a show!" },
    sound: { title: "Sound Workshop", host: "Tap the pads, then play the drum!" },
    trail: { title: "Mystery Trail", host: "Something is hiding. Shall we look?" },
    cozy: { title: "Cozy World", host: "Let’s make this room yours." },
  },
  dock: { play: "Let’s play", make: "Let’s make", read: "Read", mine: "My creations", all: "All games", allTitle: "All games", close: "Close" },
  whereTo: "Where shall we go?",
  playThis: (title) => `Play ${title}`,
  toyLines: ["Boing! Again?", "Surprise!", "Crash! Stack it again?", "Zoom!", "Hear the gears?"],
  spotNames: { ball: "Ball", "pad-amber": "Amber pad", "pad-blue": "Blue pad", "pad-violet": "Violet pad", xylophone: "Xylophone", flapbook: "Flappy book", rockboat: "Rocking boat", feltCrown: "Crown", drumtoy: "Little drum", chimes: "Chimes", maracas: "Maracas", butterfly: "Butterfly", sailboat: "Sailboat", magnifier: "Magnifying glass", cloud: "Cloud", horse: "Rocking horse", teacup: "Teacup" },
  toySays: {
    ball: "Boing! Again?", "pad-amber": "Boom! A low note.", "pad-blue": "Bam! A middle note.", "pad-violet": "Bing! A high note.",
    xylophone: "Ding! Tap again and it climbs.", drumtoy: "Rat-a-tat!", chimes: "Ting-a-ling!", maracas: "Shake, shake, shake!",
    flapbook: "Flap, flap! What’s inside?", rockboat: "The boat rocks to and fro.", feltCrown: "A crown for the show!",
    butterfly: "Flutter, flutter!", sailboat: "Wind in the sail!", magnifier: "Look closer… a clue?",
    cloud: "So soft and puffy.", horse: "Giddy-up!", teacup: "Tea for two?",
  },
  look: { left: "Look left", right: "Look right" },
  garage: {
    title: "Chaos Garage", door: "Chaos Garage", wheels: "Wheels", wind: "Wind it", addon: "Add-on", undo: "Undo", testDrive: "Test drive!", go: "Go!", ready: "Ready?",
    mission: "Mission: fly over the water", missionDone: "You flew over the water!", tryAgain: "Try again", backToRoom: "Back to the toybox", carAlt: "Your rover",
    wheelNames: { big: "Big wheels", small: "Small wheels", bouncy: "Bouncy wheels" },
    addonNames: { wing: "Wing", bumper: "Bumper", flag: "Flag" },
    tip: { short: "Wind it more, or try big wheels!", boing: "The bumper bounces off the ramp!", jump: "That one could fly!", splash: "No wing… splash?", loop: "Something secret might happen…" },
    result: {
      short: { title: "Needs more wind!", line: "Wind it three times, or pick big wheels." },
      boing: { title: "Boing!", line: "The bumper bounced off the ramp. A wing can fly over the water." },
      jump: { title: "Over the water!", line: "There’s one more secret. What do bouncy wheels do?" },
      splash: { title: "Splash!", line: "Into the water! A wing, or more wind, would help." },
      loop: { title: "Secret loop!", line: "You found the Garage secret." },
    },
    secret: "Secret! The ball bounced into the garage.",
    keepLater: "Keeping cars comes later.",
  },
};

const HE: Studio3Copy = {
  hello: (name) => (name ? `היי ${name}!` : "היי!"),
  invite: "לאן נלך?",
  rooms: {
    toybox: { title: "בלגן בארגז הצעצועים", host: "הכול כאן זז. נסו!" },
    story: { title: "במת הסיפור", host: "בחרו סיפור ותעלו הצגה!" },
    sound: { title: "סדנת הצלילים", host: "הקישו על הכריות, ואז על התוף!" },
    trail: { title: "שביל התעלומה", host: "משהו מסתתר. נחפש?" },
    cozy: { title: "העולם הנעים", host: "בואו נעשה את החדר הזה שלך." },
  },
  dock: { play: "בואו נשחק", make: "בואו ניצור", read: "לקרוא", mine: "היצירות שלי", all: "כל המשחקים", allTitle: "כל המשחקים", close: "סגירה" },
  whereTo: "לאן נלך?",
  playThis: (title) => `לשחק ב${title}`,
  toyLines: ["בוינג! עוד פעם?", "הפתעה!", "בום! לבנות שוב?", "זום!", "שומעים את הגלגלים?"],
  spotNames: { ball: "כדור", "pad-amber": "כרית כתומה", "pad-blue": "כרית כחולה", "pad-violet": "כרית סגולה", xylophone: "קסילופון", flapbook: "ספר מתנפנף", rockboat: "סירה מתנדנדת", feltCrown: "כתר", drumtoy: "תוף קטן", chimes: "פעמונים", maracas: "מרקות", butterfly: "פרפר", sailboat: "סירת מפרש", magnifier: "זכוכית מגדלת", cloud: "ענן", horse: "סוס נדנדה", teacup: "ספל תה" },
  toySays: {
    ball: "בוינג! עוד פעם?", "pad-amber": "בום! צליל נמוך.", "pad-blue": "בם! צליל באמצע.", "pad-violet": "בים! צליל גבוה.",
    xylophone: "דינג! עוד הקשה, והצליל עולה.", drumtoy: "טרם-טם-טם!", chimes: "טין-טין-טין!", maracas: "מנערים, מנערים!",
    flapbook: "פלאפ, פלאפ! מה יש בפנים?", rockboat: "הסירה מתנדנדת הלוך ושוב.", feltCrown: "כתר בשביל ההצגה!",
    butterfly: "הפרפר עף!", sailboat: "רוח במפרש!", magnifier: "מסתכלים מקרוב… רמז?",
    cloud: "ענן רך ונפוח.", horse: "דהרו, סוסון!", teacup: "תה לשניים?",
  },
  look: { left: "להסתכל שמאלה", right: "להסתכל ימינה" },
  garage: {
    title: "מוסך הבלגן", door: "מוסך הבלגן", wheels: "גלגלים", wind: "למתוח", addon: "תוספת", undo: "ביטול", testDrive: "נסיעת מבחן!", go: "סע!", ready: "מוכנים?",
    mission: "משימה: לעוף מעל המים", missionDone: "עפת מעל המים!", tryAgain: "עוד פעם", backToRoom: "חזרה לארגז הצעצועים", carAlt: "הרובר שלך",
    wheelNames: { big: "גלגלים גדולים", small: "גלגלים קטנים", bouncy: "גלגלים קופצניים" },
    addonNames: { wing: "כנף", bumper: "פגוש", flag: "דגל" },
    tip: { short: "עוד מתיחה, או גלגלים גדולים!", boing: "הפגוש קופץ מהרמפה!", jump: "זה יעוף!", splash: "בלי כנף… פלאש?", loop: "משהו סודי קורה…" },
    result: {
      short: { title: "צריך עוד מתיחה!", line: "נסו למתוח שלוש פעמים, או לבחור גלגלים גדולים." },
      boing: { title: "בוינג!", line: "הפגוש קפץ מהרמפה. כנף יכולה לעוף מעל המים." },
      jump: { title: "מעל המים!", line: "יש עוד סוד. מה עושים גלגלים קופצניים?" },
      splash: { title: "פלאש!", line: "הרובר צלל למים. כנף או עוד מתיחה יעזרו." },
      loop: { title: "לולאה סודית!", line: "מצאת את הסוד של המוסך." },
    },
    secret: "סוד! הכדור קפץ למוסך.",
    keepLater: "שמירת מכוניות תגיע בהמשך.",
  },
};

export function studio3Copy(lang: Lang): Studio3Copy {
  return lang === "he" ? HE : EN;
}
