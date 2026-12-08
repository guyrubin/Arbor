/** The Lost Tune copy, English and Hebrew (both first-class). Short, spoken, no score words; kid
 *  Hebrew stays gender-free toward the child (plural "we", plural verbs and infinitives, "my"). */
import type { BandLayer, BandTune } from "./bandRules";

type Lang = "en" | "he";

export interface BandCopy {
  title: string;
  /** The music box in the Sound Workshop (its accessible name and its Play pill). */
  entry: string;
  /** The guide's line on the first touch of the music box. */
  entryLine: string;
  close: string;
  invite: string;
  /** `again`: a mix brought back from earlier in this app session (memory only; never called saved). */
  build: { start: string; ready: string; remix: string; rest: string; again: string };
  /** What each piece says when it comes back. */
  back: Record<BandLayer, string>;
  show: string;
  finish: string;
  layers: Record<BandLayer, string>;
  tunes: Record<BandTune, string>;
  buttons: { go: string; notNow: string; perform: string; again: string; remix: string; leave: string; tune: string };
  /** Sound off: the band still plays, in pictures. */
  soundOff: string;
  /** The beat dots' name for a screen reader, and the show's picture. */
  clock: string;
  stage: string;
}

const COPY: Record<Lang, BandCopy> = {
  en: {
    title: "The Lost Tune",
    entry: "The Lost Tune: help the valley band",
    entryLine: "The valley band lost its tune! Want to help put it back together?",
    close: "Close the lost tune",
    invite: "Oh no! The valley band lost its tune. Only little pieces are left in the music box. Can we put them back together?",
    build: {
      start: "Tap a piece to bring it back. Every piece joins the same beat.",
      ready: "The tune is back together! Shall we take it to the band?",
      remix: "Mix it a new way: turn pieces on and off, or change the tune.",
      rest: "That piece is resting now.",
      again: "Your mix from before is still here. Take it to the band, or change it.",
    },
    back: {
      beat: "Boom, boom! The beat is back.",
      bass: "Low and deep: the bass is back.",
      melody: "La, la! The melody is back.",
      sparkle: "Ting! The sparkles are back.",
    },
    show: "The band is playing the tune!",
    finish: "The valley band has its tune again. Everyone is dancing!",
    layers: { beat: "Beat", bass: "Bass", melody: "Melody", sparkle: "Sparkles" },
    tunes: { valley: "Valley tune", hop: "Hopping tune", mine: "My Sound Orbit tune" },
    buttons: { go: "Let's fix it", notNow: "Not now", perform: "Take it to the band", again: "Play it again", remix: "Mix it differently", leave: "Back to the room", tune: "Change the tune" },
    soundOff: "Sound is off. The band plays with pictures.",
    clock: "The beat",
    stage: "The band in the Sound Workshop",
  },
  he: {
    title: "המנגינה האבודה",
    entry: "המנגינה האבודה: עוזרים ללהקת העמק",
    entryLine: "להקת העמק איבדה את המנגינה! רוצים לעזור להרכיב אותה מחדש?",
    close: "לסגור את המנגינה האבודה",
    invite: "אוי! להקת העמק איבדה את המנגינה. בתיבת הנגינה נשארו רק חלקים קטנים. נרכיב אותם מחדש?",
    build: {
      start: "נוגעים בחלק כדי להחזיר אותו. כל חלק מצטרף לאותו קצב.",
      ready: "המנגינה שוב שלמה! מביאים אותה ללהקה?",
      remix: "מערבבים מחדש: מדליקים ומכבים חלקים, או מחליפים מנגינה.",
      rest: "החלק הזה נח עכשיו.",
      again: "המיקס שלנו מקודם עדיין כאן. מביאים אותו ללהקה או משנים?",
    },
    back: {
      beat: "בום, בום! הקצב חזר.",
      bass: "נמוך ועמוק: הבס חזר.",
      melody: "לה, לה! המנגינה חזרה.",
      sparkle: "טינג! הנצנצים חזרו.",
    },
    show: "הלהקה מנגנת את המנגינה!",
    finish: "ללהקת העמק יש שוב מנגינה. כולם רוקדים!",
    layers: { beat: "קצב", bass: "בס", melody: "מנגינה", sparkle: "נצנצים" },
    tunes: { valley: "מנגינת העמק", hop: "מנגינה קופצנית", mine: "המנגינה שלי ממסלול הצלילים" },
    buttons: { go: "בואו נתקן", notNow: "לא עכשיו", perform: "להביא ללהקה", again: "לנגן שוב", remix: "לערבב אחרת", leave: "חזרה לחדר", tune: "להחליף מנגינה" },
    soundOff: "הצליל כבוי. הלהקה מנגנת בתמונות.",
    clock: "הקצב",
    stage: "הלהקה בסדנת הצלילים",
  },
};

export function bandCopy(lang: Lang): BandCopy { return COPY[lang]; }
