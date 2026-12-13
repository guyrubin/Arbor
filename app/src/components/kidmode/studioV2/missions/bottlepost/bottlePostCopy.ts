/** The Bottle Post copy, English and Hebrew (both first-class). Short, spoken, no score words.
 *  Kid Hebrew stays gender-free toward the child (plural "we", plural imperatives, infinitives,
 *  "my" for what the child owns); Bebe and Chock speak as themselves. */
import type { BottlePostNote } from "./bottlePostRules";

type Lang = "en" | "he";

export interface BottlePostCopy {
  title: string;
  /** The bottle on the canal bank (its accessible name), and the same once a bottle was made. */
  entry: string;
  entryWaiting: string;
  close: string;
  invite: { withBottle: string; noBottle: string; readyOnly: string; waiting: string };
  preview: string;
  ready: string;
  pick: string;
  picked: string;
  capped: string;
  float: { own: string; ready: string };
  finish: { own: string; ready: string };
  /** What each picture says (its button), and Bebe's answer when the bottle brings it. */
  notes: Record<BottlePostNote, string>;
  replies: Record<BottlePostNote, string>;
  buttons: { useMine: string; ready: string; make: string; makeNew: string; notNow: string; cap: string; send: string; next: string; again: string; better: string; leave: string };
  labels: { scene: string; floatOwn: string; floatReady: string; bottleOwn: string; bottleReady: string; inside: (note: string) => string };
}

const COPY: Record<Lang, BottlePostCopy> = {
  en: {
    title: "The Bottle Post",
    entry: "The Bottle Post: send a message down the canal",
    entryWaiting: "The Bottle Post: a bottle can carry the message",
    close: "Close the Bottle Post",
    invite: {
      withBottle: "Chock has a message for Bebe, who is far down the canal. A bottle can carry it! Use your bottle, or a ready-made one.",
      noBottle: "Chock has a message for Bebe, who is far down the canal. A bottle can carry it! Choose a ready-made bottle, or make one.",
      readyOnly: "Chock has a message for Bebe. Let’s float it down the canal in Aya’s bottle!",
      waiting: "When your bottle is kept, it can carry the message too.",
    },
    preview: "Your bottle! It can float the message to Bebe.",
    ready: "Aya lent us a ready-made bottle for the message.",
    pick: "Which picture goes in the bottle?",
    picked: "Now put the cap on, so the message stays dry.",
    capped: "Cap on! Ready for the water.",
    float: { own: "Off it floats! Your bottle carries the message down the canal.", ready: "Off it floats! The bottle carries the message down the canal." },
    finish: { own: "Your bottle carried the message all the way!", ready: "The bottle carried the message all the way!" },
    notes: { sun: "Come and play in the sun", heart: "A flower for Bebe", leaf: "Let's look for leaves", star: "Pep says hello", wave: "Chock is at the bridge", moon: "A show with Aya" },
    replies: {
      sun: "Bebe: Play in the sun? I'm coming over the bridge!",
      heart: "Bebe: A flower for me! I'll keep it by the water.",
      leaf: "Bebe: A leaf hunt! I'm on my way.",
      star: "Bebe: Hello, Pep! I'll wave back from here.",
      wave: "Bebe: Chock is at the bridge? I'm coming!",
      moon: "Bebe: A show with Aya? I'll save a seat by the stage.",
    },
    buttons: { useMine: "Use my bottle", ready: "Ready-made bottle", make: "Make a bottle", makeNew: "Make a new bottle", notNow: "Not now", cap: "Put the cap on", send: "Into the water!", next: "Next", again: "Send another", better: "Make my bottle better", leave: "Back to the trail" },
    labels: {
      scene: "The canal: Chock by the bridge and Bebe further down",
      floatOwn: "Your bottle floating to Bebe",
      floatReady: "A ready-made bottle floating to Bebe",
      bottleOwn: "Your bottle",
      bottleReady: "A ready-made sea-glass bottle",
      inside: (note) => `${note}, inside`,
    },
  },
  he: {
    title: "דואר הבקבוק",
    entry: "דואר הבקבוק: שולחים הודעה בתעלה",
    entryWaiting: "דואר הבקבוק: בקבוק יכול לשאת את ההודעה",
    close: "לסגור את דואר הבקבוק",
    invite: {
      withBottle: "לצ'וק יש הודעה לבבה, שנמצא רחוק במורד התעלה. בקבוק יכול לשאת אותה! אפשר להשתמש בבקבוק שלנו או בבקבוק מוכן.",
      noBottle: "לצ'וק יש הודעה לבבה, שנמצא רחוק במורד התעלה. בקבוק יכול לשאת אותה! אפשר לבחור בקבוק מוכן או להכין בקבוק.",
      readyOnly: "לצ׳וק יש הודעה לבבה. נשלח אותה בתעלה בבקבוק של איה!",
      waiting: "כשהבקבוק יישמר, גם הוא יוכל לשאת את ההודעה.",
    },
    preview: "הבקבוק שלנו! הוא יכול לצוף עם ההודעה עד בבה.",
    ready: "איה השאילה לנו בקבוק מוכן בשביל ההודעה.",
    pick: "איזו תמונה נכניס לבקבוק?",
    picked: "עכשיו סוגרים את הפקק, כדי שההודעה תישאר יבשה.",
    capped: "הפקק סגור! מוכנים למים.",
    float: { own: "הנה הוא צף! הבקבוק שלנו נושא את ההודעה במורד התעלה.", ready: "הנה הוא צף! הבקבוק נושא את ההודעה במורד התעלה." },
    finish: { own: "הבקבוק שלנו נשא את ההודעה כל הדרך!", ready: "הבקבוק נשא את ההודעה כל הדרך!" },
    notes: { sun: "בואו לשחק בשמש", heart: "פרח בשביל בבה", leaf: "בואו נחפש עלים", star: "פפ אומר שלום", wave: "צ'וק ליד הגשר", moon: "הצגה עם איה" },
    replies: {
      sun: "בבה: לשחק בשמש? אני בא דרך הגשר!",
      heart: "בבה: פרח בשבילי! אשמור אותו ליד המים.",
      leaf: "בבה: חיפוש עלים! אני כבר בדרך.",
      star: "בבה: שלום, פפ! אני מנופף בחזרה מכאן.",
      wave: "בבה: צ'וק ליד הגשר? אני בא!",
      moon: "בבה: הצגה עם איה? אשמור מקום ליד הבמה.",
    },
    buttons: { useMine: "להשתמש בבקבוק שלי", ready: "בקבוק מוכן", make: "להכין בקבוק", makeNew: "להכין בקבוק חדש", notNow: "לא עכשיו", cap: "לסגור את הפקק", send: "למים!", next: "הלאה", again: "לשלוח עוד הודעה", better: "לשפר את הבקבוק שלי", leave: "חזרה לשביל" },
    labels: {
      scene: "התעלה: צ'וק ליד הגשר ובבה במורד התעלה",
      floatOwn: "הבקבוק שלנו צף אל בבה",
      floatReady: "בקבוק מוכן צף אל בבה",
      bottleOwn: "הבקבוק שלנו",
      bottleReady: "בקבוק מוכן מזכוכית ים",
      inside: (note) => `${note}, בפנים`,
    },
  },
};

export function bottlePostCopy(lang: Lang): BottlePostCopy { return COPY[lang]; }
