/**
 * Editorial brief for ages 9–12. Give an independent reader a mystery
 * worth discussing with a second reader. Open on an unfinished map.
 * Let the signal arrive before its source comes into view. Keep two
 * plausible explanations alive until the wind shifts.
 *
 * A compares the gaps in the two rhythms. B locates the apparent source
 * of the reply. C changes the signal while keeping the place fixed.
 * Carry the evidence into the drawing at the end. Leave the inference
 * to the reader. A pair of short marks and a long one carry the rhythm
 * even in silence. Shape and position distinguish the clues in greyscale.
 *
 * For family review, pause at the empty wall and invite a prediction.
 * Can a reader trace both legs of the trip with sound off? On a second
 * route, does the new evidence change their explanation? Check this in
 * both languages, including the direction of the arrows in Hebrew.
 *
 * The terrace is assembled from Studio's fox-trail sky, gardens, dome
 * and wall. The contour map, compass, chime, tracks and arrows are new.
 * Aya is the existing Studio host. The reader is her fellow mapmaker.
 */
import { makePlate, type LightRig, type PlateTable } from "../bookPlates";
import type { ArtState, Book, BookLabel, BookLine, Page, PageOverlay } from "../types";

const id = "echo-map";
const file = (name: string) => `/visuals/books/${id}/overlays/${name}.webp`;
const line = (en: string, he: string): BookLine => ({ en, he: { m: he, f: he } });
const phrase = "wood-1 wood-2 bell-d5";
const knock = "wood-3";
const plate = (key: string, light: LightRig = "night") => makePlate(id, key, light, {
  width: 1200, height: 800, textZone: "bottom",
  provenance: { childFree: true, textFree: true, reviewedBy: "Codex, full-size plate inspection, 2026-12-13" },
});
export const echoMapPlates: PlateTable = {
  PLcover: plate("PLcover"),
  PLgarden: plate("PLgarden", "dusk"),
  PLwall: plate("PLwall"),
  PLmap: plate("PLmap"),
};

const mark = (name: "signal" | "hollow-strip" | "response", x: number, y: number, scale = 0.1, extra: Partial<PageOverlay> = {}): PageOverlay =>
  ({ id: name, file: file(name), x, y, scale, aspect: 420 / 120, anchor: "center", ...extra });
const arrow = (name: "outward" | "return"): PageOverlay =>
  ({ id: name, file: file(name), x: 0.5, y: 0.8, scale: 0.6, aspect: 600 / 480, anchor: "center" });
const aya = (pose: "side" | "back" | "sitting", x: number, y: number, scale: number): PageOverlay => ({
  id: "aya", file: `/visuals/studio-v2/makers/kit-aya-${pose}.webp`, x, y, scale,
  aspect: { side: 373, back: 368, sitting: 452 }[pose] / 768, shadow: 0.58,
});
const reveal = (key: string, overlays: string[], sound: string, description: BookLabel): ArtState =>
  ({ id: key, overlays, sound, description, waitForTap: true, cue: "start", silentAfterMs: 0 });

const first = { en: "A solid gold pair of dots followed by a long line.", he: "שתי נקודות זהובות מלאות ואחריהן קו ארוך." };
const both = { en: "The second row repeats the two dots and the line in hollow shapes.", he: "בשורה השנייה מופיעות אותן שתי נקודות ואותו קו, הפעם בקווי מתאר בלבד." };
const route = { en: "A dashed arrow leads from the wall back to the dot on the path.", he: "חץ מקווקו מוביל מהקיר בחזרה לנקודה שעל השביל." };
const dot = { en: "A brass dot marks the end of a path facing a curved wall.", he: "נקודת פליז מסמנת את סוף השביל מול קיר מעוגל." };
const coverLine = { en: "A path to nowhere. A reply from nobody.", he: "שביל שלא מוביל לשום מקום. תשובה בלי מי שיענה." };

// Testing the timing: align two records in arrival order. Both remain visible.
const compare: Page = {
  id: "p4a", plateId: "PLmap", hero: null,
  text: line("Aya cut the two rhythms into strips. Stack them in the order they arrived.", "איה גזרה את שני המקצבים לרצועות. נסדר אותן זו מתחת לזו לפי סדר ההגעה."),
  description: { en: "The solid strip and the hollow strip lie apart on the map.", he: "הרצועה עם הסימנים המלאים נפרדת מזו עם הסימנים החלולים." },
  overlays: [
    mark("signal", 0.425, 0.46, 0.1, { showWhen: { item: "first", done: false } }),
    mark("hollow-strip", 0.575, 0.76, 0.1, { showWhen: { item: "second", done: false } }),
    mark("signal", 0.5, 0.435, 0.1, { id: "solid-aligned", motion: "settle", showWhen: { item: "first", done: true } }),
    mark("hollow-strip", 0.5, 0.56, 0.1, { id: "hollow-aligned", motion: "settle", showWhen: { item: "second", done: true } }),
  ],
  repair: {
    description: both,
    ordered: true,
    promptLabel: { en: "Line up the two rhythms", he: "ליישר את שני המקצבים" },
    items: [
      { id: "first", x: 0.425, y: 0.41, to: { x: 0.5, y: 0.385 }, label: { en: "Place the first sound", he: "להניח את הצליל הראשון" }, sound: phrase },
      { id: "second", x: 0.575, y: 0.71, to: { x: 0.5, y: 0.51 }, label: { en: "Place the reply", he: "להניח את התשובה" }, sound: phrase },
    ],
    textAfter: line("Even the gaps lined up. Who could copy a tune that closely?", "אפילו הרווחים התאימו. מי מסוגל לחקות מנגינה בדיוק כזה?"),
  },
};

const locate: Page = {
  id: "p4b", plateId: "PLmap", hero: null, description: dot,
  text: line("Aya stood on the brass dot and shut her eyes. The reply came from straight ahead. Tap to trace its route back to her.", "איה נעמדה על נקודת הפליז ועצמה עיניים. התשובה באה היישר מלפנים. בנגיעה נגלה את הדרך שעשתה בחזרה אליה."),
  overlays: [arrow("return"), mark("hollow-strip", 0.5, 0.44, 0.073)],
  artStates: [reveal("from-wall", ["return", "hollow-strip"], phrase, route)],
};

const experiment: Page = {
  id: "p4c", plateId: "PLwall", hero: null,
  text: line("“What if we change the tune?” Aya tried a single knock. Tap once for the knock, then again for the answer.", "״ואם נשנה את המנגינה?״ איה ניסתה נקישה אחת. נגיעה אחת לנקישה ועוד אחת לתשובה."),
  description: { en: "Aya faces a long wall lit by a thin blue stripe.", he: "איה פונה אל קיר ארוך שמואר בפס כחול דק." },
  overlays: [
    aya("back", 0.425, 0.91, 0.5),
    mark("response", 0.595, 0.72, 0.079, { motion: "ripple" }),
    mark("response", 0.535, 0.35, 0.062, { id: "reply-knock", motion: "ripple" }),
  ],
  artStates: [
    reveal("knock", ["response"], knock, { en: "A single dot appears beside Aya.", he: "נקודה בודדת מופיעה ליד איה." }),
    reveal("repeat", ["response", "reply-knock"], knock, { en: "One smaller dot appears above the wall.", he: "עוד נקודה קטנה יותר מופיעה מעל הקיר." }),
  ],
};

const memory = (x: number, y: number): PageOverlay[] => [
  mark("signal", x, y, 0.066, { forChoices: ["a"] }),
  mark("hollow-strip", x, y, 0.066, { forChoices: ["b"] }),
  mark("response", x, y, 0.066, { forChoices: ["c"] }),
];

export const echoMap: Book = {
  id, title: { en: "The Echo Map", he: "מפת ההד" }, coverLine,
  sourceRef: "Arbor Kids Studio original • The Echo Map",
  knowledge: "Two explanations can fit the same clue until someone changes the question.",
  childRole: "CAST — the reader tests a hypothesis and charts the route with Aya, outside the picture.",
  additions: ["The brass marker on the terrace", "A map for sound", "The wind chime"],
  ageBand: "9-12", ageBands: ["9-12y"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-13" },
  cover: {
    id: "cover", plateId: "PLcover", type: "spread", hero: null, text: line(coverLine.en, coverLine.he),
    description: { en: "A brass compass rests above two versions of the same signal.", he: "מצפן מפליז מונח מעל שתי גרסאות של אותו אות." },
  },
  pages: [
    {
      id: "p1", plateId: "PLgarden", hero: null,
      description: { en: "At dusk, Aya studies her compass on the garden terrace.", he: "בשעת הדמדומים איה בוחנת את המצפן ברחבת הגן." },
      text: line("Aya had mapped every path in the valley except one. It stopped at a brass dot on an empty terrace. No gate. No steps. Why build a path to nowhere?", "איה מיפתה את כל השבילים בעמק חוץ מאחד. הוא נגמר בנקודת פליז ברחבה ריקה. בלי שער. בלי מדרגות. למה לסלול שביל לשום מקום?"),
      overlays: [
        aya("side", 0.405, 0.89, 0.58),
        { id: "compass", file: file("compass"), x: 0.57, y: 0.878, scale: 0.23, aspect: 480 / 520, anchor: "center" },
      ],
    },
    {
      id: "p2", plateId: "PLgarden", hero: null,
      description: { en: "Aya turns her ears toward the far wall.", he: "איה מפנה את האוזניים אל הקיר הרחוק." },
      text: line("Tock, tock, tiiing. Two short knocks and a long, bright note. A pause. Then, from across the terrace, the same three sounds. Tap for the signal and again for the reply.", "טוק, טוק, טינג. שתי נקישות קצרות וצליל ארוך וצלול. הפוגה. ואז, מעבר לרחבה, אותם שלושה צלילים. נגיעה אחת לאות ועוד אחת לתשובה."),
      overlays: [aya("back", 0.42, 0.91, 0.495), mark("signal", 0.591, 0.748, 0.087), mark("hollow-strip", 0.535, 0.342, 0.072)],
      artStates: [reveal("call", ["signal"], phrase, first), reveal("answer", ["signal", "hollow-strip"], phrase, both)],
    },
    {
      id: "p3", plateId: "PLmap", hero: null, description: both,
      text: line("Aya drew the first rhythm in solid marks. She left the reply hollow. Two musicians trading a signal? Or one tune arriving twice? What could we test?", "איה ציירה את המקצב הראשון בסימנים מלאים. את התשובה השאירה חלולה. שני נגנים מחליפים אותות? או מנגינה אחת שמגיעה פעמיים? מה אפשר לבדוק?"),
      overlays: [mark("signal", 0.5, 0.43, 0.108), mark("hollow-strip", 0.5, 0.564, 0.108)],
    },
    {
      id: "p5", plateId: "PLwall", hero: null,
      description: { en: "Aya finds only the glowing curve of the garden wall.", he: "איה מוצאת רק את הקיר המעוגל והמואר של הגן." },
      text: line("Aya searched the curve of the wall. No musician. No instrument. Then a gust tugged at her ears.", "איה חיפשה לאורך הקיר המעוגל. אין נגן. אין כלי נגינה. פתאום משב רוח משך באוזניה."),
      echo: {
        a: line("The gaps still matched exactly.", "הרווחים עדיין התאימו בדיוק."),
        b: line("The reply had come from bare stone.", "התשובה באה מהאבן החשופה."),
        c: line("Even a single knock had found an answer.", "אפילו נקישה אחת קיבלה תשובה."),
      },
      overlays: [aya("back", 0.419, 0.885, 0.512), ...memory(0.584, 0.56)],
    },
    {
      id: "p6", plateId: "PLwall", hero: null,
      description: { en: "A bead hangs between two wooden strips beside a brass tube.", he: "חרוז תלוי בין שני פסי עץ לצד צינור פליז." },
      text: line("Above the brass dot hung a wind chime. Tap to let the wind catch its leaf. The bead struck wood twice, then brushed the brass tube.", "מעל נקודת הפליז היה תלוי פעמון רוח. בנגיעה נעיף את העלה שלו. החרוז הקיש פעמיים בעץ ואז נגע קלות בצינור הפליז."),
      overlays: [
        { id: "chime", motion: "swing", file: file("chime"), x: 0.5, y: 0.713, scale: 0.713, aspect: 360 / 640, anchor: "center" },
        mark("signal", 0.5, 0.85, 0.108, { motion: "ripple" }),
      ],
      artStates: [reveal("wind", ["signal"], phrase, first)],
    },
    {
      id: "p7", plateId: "PLmap", hero: null, description: dot,
      text: line("The path ended at the chime. Where did the sound go next? Tap to draw its outward journey. Tap again to bring it home.", "השביל נגמר בפעמון. לאן המשיך הצליל? בנגיעה נצייר את הדרך שעבר. בנגיעה נוספת נחזיר אותו הביתה."),
      overlays: [arrow("outward"), arrow("return"), mark("signal", 0.5, 0.419, 0.069), mark("hollow-strip", 0.5, 0.525, 0.069)],
      artStates: [
        reveal("out", ["outward", "signal"], phrase, { en: "The solid rhythm travels from the brass dot to the wall.", he: "המקצב בסימנים המלאים נע מנקודת הפליז אל הקיר." }),
        reveal("home", ["outward", "signal", "return", "hollow-strip"], phrase, { en: "The hollow rhythm returns to the dot, completing a loop.", he: "המקצב בסימנים החלולים חוזר לנקודה ומשלים מעגל." }),
      ],
    },
    {
      id: "p8", plateId: "PLmap", hero: null,
      description: { en: "The finished map shows the new loop beyond the end of the path.", he: "במפה המוכנה מופיע מעגל חדש מעבר לסוף השביל." },
      text: line("Aya added a loop to her map. A path for sound alone. She stood on the dot and called, “Who found it?”", "איה הוסיפה מעגל למפה. שביל לצלילים בלבד. היא עמדה על הנקודה וקראה, ״מי מצא את השביל?״"),
      echo: {
        a: line("She waited through the gap.", "היא חיכתה שתעבור ההפוגה."),
        b: line("She turned towards the wall.", "היא פנתה אל הקיר."),
        c: line("This time, no knock.", "הפעם לא הייתה נקישה."),
      },
      closing: line("“Who found it?” the wall called back.", "״מי מצא את השביל?״ קרא הקיר בחזרה."),
      overlays: [arrow("outward"), arrow("return"), ...memory(0.5, 0.493)],
    },
  ],
  decision: {
    pageId: "p3",
    choices: [
      { id: "a", type: "easy", label: { en: "Compare the rhythms", he: "להשוות את המקצבים" }, icon: "interests", sound: phrase, branch: [compare] },
      { id: "b", type: "hard", label: { en: "Trace the reply", he: "לעקוב אחרי התשובה" }, icon: "spa", sound: phrase, branch: [locate] },
      { id: "c", type: "third", label: { en: "Try a single knock", he: "לנסות נקישה אחת" }, icon: "auto_awesome", sound: knock, branch: [experiment] },
    ],
    choiceArt: { a: file("signal"), b: file("hollow-strip"), c: file("response") },
  },
  rejoinPageId: "p5",
  parent: {
    knows: { en: "A repeated pattern can suggest several causes. Change the pattern and see which explanations still fit.", he: "לדפוס חוזר יכולים להיות כמה הסברים. אפשר לשנות את הדפוס ולבחון אילו הסברים עדיין מתאימים." },
    whyNow: { en: "The mystery leaves room to make a prediction, challenge it and revise the map together.", he: "התעלומה משאירה מקום לנחש, לבחון את הניחוש ולעדכן את המפה יחד." },
    together: { en: "Pause before the gust of wind. Ask what evidence would change each of your minds.", he: "לפני משב הרוח אפשר לעצור ולשאול מה היה גורם לכל אחד מאיתנו לשנות את דעתו." },
    tomorrow: { en: "Draw a route for an ordinary sound at home. Try drawing it again from another room.", he: "אפשר לצייר מסלול של צליל מוכר בבית ולצייר אותו שוב מחדר אחר." },
    askAfter: line("What could you call out to check Aya’s map?", "מה אפשר לצעוק כדי לבדוק את המפה של איה?"),
    sourceNote: { en: "An original Arbor mystery. Editorial and native Hebrew review pending.", he: "תעלומה מקורית של ארבור. ממתינה לעריכה ולבדיקת עברית של דובר שפת אם." },
  },
};
