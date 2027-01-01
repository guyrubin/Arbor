/**
 * A shared bedtime story, ages 3–5. Two equally quiet ways to look under
 * the quilt. The moon route uncovers Mouse's tail first and the star route
 * uncovers her nose first. Nothing needs to be read aloud to find her.
 *
 * The room, rug, lamp, cushion and felt mouse come from Studio's kids3 and
 * bop packs (cozy-room, rest-rug, item-lamp, item-cushion and toy-mouse).
 * The two quilt halves, eye stitching and tapping marks are original art.
 * GobGob stays a separate cast layer. The reader supplies the close button.
 */
import { makePlate, type BookPlate, type PlateTable } from "../bookPlates";
import type { Book, BookLine, Page, PageOverlay } from "../types";

const id = "last-little-sound";
const line = (en: string, he: string): BookLine => ({ en, he: { m: he, f: he } });
const art = `/visuals/books/${id}/overlays/`;

function plate(key: string, extra: Partial<BookPlate> = {}) {
  return makePlate(id, key, "night", {
    width: 1200, height: 800, textZone: "bottom",
    provenance: { childFree: true, textFree: true, reviewedBy: "Codex, full-size plate inspection, 2026-12-13" },
    ...extra,
  });
}

export const lastLittleSoundPlates: PlateTable = {
  PLcover: plate("PLcover"),
  PLroom: plate("PLroom"),
  PLhidden: plate("PLhidden", {
    focus: {
      a: { x: 0.32, y: 0.425, w: 0.18, h: 0.22 },
      b: { x: 0.50, y: 0.425, w: 0.18, h: 0.22 },
    },
  }),
  PLpeek: plate("PLpeek", { variantOf: "PLhidden" }),
  PLtoy: plate("PLtoy", { variantOf: "PLhidden" }),
  PLpillow: plate("PLpillow"),
  PLnight: plate("PLnight", { variantOf: "PLpillow" }),
};

function patch(name: "moon" | "star", x: number, y: number, scale: number): PageOverlay {
  return { id: name, file: art + name + ".webp", x, y, scale, aspect: 272 / 352, anchor: "center" };
}
const tap = (x: number, y: number): PageOverlay => ({
  id: "tap", file: art + "tap.webp", aspect: 144 / 108, x, y, scale: 0.105, anchor: "center", motion: "ripple",
});
const moonLabel = { en: "Lift the moon", he: "להרים את הירח" };
const starLabel = { en: "Lift the star", he: "להרים את הכוכב" };
const covered = { en: "A stitched moon and a star meet in the middle of the blanket.", he: "ירח וכוכב רקומים נפגשים באמצע השמיכה." };
const mouse = { en: "A felt mouse has a pink tail, wooden wheels and a brass key.", he: "לעכברת הלבד יש זנב ורוד, גלגלי עץ ומפתח מוזהב." };
const coverLine = { en: "Who’s still awake under the blanket?", he: "מי עוד ער מתחת לשמיכה?" };

const moonFirst: Page = {
  id: "p3a", plateId: "PLtoy", hero: null, description: covered,
  text: line("Up with the moon. What’s underneath?", "נרים את הירח. מה יש מתחתיו?"),
  // Same master-space positions as PLhidden. Each patch lifts independently.
  overlays: [
    { ...patch("moon", 0.39, 0.73, 0.44), showWhen: { item: "moon", done: false } },
    { ...patch("star", 0.61, 0.73, 0.44), showWhen: { item: "star", done: false } },
  ],
  repair: {
    description: mouse,
    ordered: true,
    promptLabel: { en: "Lift one corner at a time", he: "נרים פינה אחת בכל פעם" },
    items: [
      { id: "moon", label: moonLabel, x: 0.41, y: 0.525, sound: "pillow-1", line: line("A curly pink tail!", "זנב ורוד ומסולסל!") },
      { id: "star", label: starLabel, x: 0.59, y: 0.525, sound: "pillow-2 wood-1 wood-2", line: line("A little nose!", "אף קטנטן!") },
    ],
    textAfter: line("Hello, Mouse.", "שלום, עכברונת."),
  },
};
const starFirst: Page = {
  id: "p3b", plateId: "PLhidden", hero: null, description: covered,
  text: line("Tap to lift the star. A pink nose! One more tap for the moon.", "נגיעה בכוכב והוא מתרומם. אף ורוד! עוד נגיעה אחת בשביל הירח."),
  artStates: [
    {
      id: "nose", plateId: "PLpeek", overlays: [], waitForTap: true, sound: "pillow-2", cue: "start", silentAfterMs: 0,
      description: { en: "A little nose peeks out. The moon still covers a tail.", he: "אף קטן מציץ החוצה. הירח עדיין מכסה זנב." },
    },
    { id: "tail", plateId: "PLtoy", overlays: [], waitForTap: true, sound: "pillow-1 wood-1 wood-2", cue: "start", silentAfterMs: 0, description: mouse },
  ],
};

export const lastLittleSound: Book = {
  id, title: { en: "The Last Little Sound", he: "הצליל הקטן האחרון" }, coverLine,
  sourceRef: "Arbor Kids Studio original • The Last Little Sound",
  knowledge: "Finding the source of a tiny sound can be part of settling down.",
  childRole: "CAST — the reader lifts the blanket beside GobGob, off the page.",
  additions: ["The moon and star blanket", "Mouse and her winding key"],
  ageBand: "3-5", ageBands: ["36m", "48m", "60m"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-13" },
  cover: {
    id: "cover", plateId: "PLcover", type: "spread", hero: null,
    text: line(coverLine.en, coverLine.he),
    description: { en: "A wind-up mouse peeks out from a blue blanket.", he: "עכברונת צעצוע מציצה מתחת לשמיכה כחולה." },
  },
  pages: [
    {
      id: "p1", plateId: "PLroom", hero: null,
      description: { en: "GobGob turns toward a blanket in the last pool of lamplight.", he: "גובגוב פונה אל שמיכה באור המנורה." },
      text: line("GobGob whispered, “Goodnight, room.” Tap, tap. A tiny sound under the blanket.", "גובגוב לחש, ״לילה טוב, חדר.״ טק, טק. צליל קטנטן מתחת לשמיכה."),
      overlays: [
        { id: "gobgob", file: "/visuals/studio-v2/makers/kit-gobgob-side.webp", x: 0.38, y: 0.889, scale: 0.56, aspect: 265 / 768, shadow: 0.5 },
        patch("moon", 0.521, 0.905, 0.244), patch("star", 0.643, 0.905, 0.244), tap(0.583, 0.65),
      ],
      artStates: [{
        id: "tiny-tap", sound: "wood-1 wood-2", overlays: ["tap"], cue: { atFraction: 0.44 }, silentAfterMs: 1500,
        description: { en: "Two small curves tremble above the blanket.", he: "שתי קשתות קטנות רועדות מעל השמיכה." },
      }],
    },
    {
      id: "p2", plateId: "PLhidden", hero: null, description: covered,
      text: line("Two soft corners. Which shall we lift first?", "שתי פינות רכות. איזו פינה נרים קודם?"),
    },
    {
      id: "p4", plateId: "PLtoy", hero: null, description: mouse,
      text: line("Mouse was sleepy. Her little key was still turning.", "עכברונת הייתה עייפה. המפתח הקטן שלה עוד הסתובב."),
      echo: {
        a: line("Her tail curled up under the moon.", "הזנב שלה התעגל מתחת לירח."),
        b: line("Her nose nestled against the star.", "האף שלה נצמד לכוכב."),
      },
      overlays: [
        { ...patch("moon", 0.345, 0.66, 0.22), forChoices: ["a"] },
        { ...patch("star", 0.686, 0.69, 0.22), forChoices: ["b"] },
        tap(0.48, 0.35),
      ],
    },
    {
      id: "p5", plateId: "PLpillow", hero: null,
      description: { en: "Mouse closes her eye on a round yellow pillow.", he: "עכברונת עוצמת עין על כרית צהובה ועגולה." },
      text: line("Tap. One last little turn. Then the key stopped.", "טק. עוד סיבוב אחד קטן. והמפתח נעצר."),
    },
    {
      id: "p6", plateId: "PLnight", hero: null,
      description: { en: "The room grows dark. Mouse is tucked under the moon.", he: "החדר מחשיך. עכברונת מתכרבלת מתחת לירח." },
      text: line("“Goodnight, Mouse,” whispered GobGob.", "״לילה טוב, עכברונת,״ לחש גובגוב."),
      echo: { a: line("Goodnight, curly tail.", "לילה טוב, זנב מסולסל."), b: line("Goodnight, little nose.", "לילה טוב, אף קטן.") },
      closing: line("The room was quiet.", "שקט בחדר."),
    },
  ],
  decision: {
    pageId: "p2",
    choices: [
      { id: "a", type: "easy", label: { en: "Moon first", he: "קודם הירח" }, sound: "pillow-1", branch: [moonFirst] },
      { id: "b", type: "hard", label: { en: "Star first", he: "קודם הכוכב" }, sound: "pillow-2", branch: [starFirst] },
    ],
  },
  rejoinPageId: "p4",
  parent: {
    knows: { en: "A familiar toy can make an unfamiliar sound.", he: "גם צעצוע מוכר יכול להשמיע צליל לא מוכר." },
    whyNow: { en: "Two corners make it easy to choose by pointing, even when words feel like work.", he: "אפשר להצביע על אחת משתי הפינות גם כשכבר עייפים מכדי לדבר." },
    together: { en: "Tap the beat softly on your palm. Let the last tap fade before turning the page.", he: "אפשר להקיש בעדינות על כף היד ולתת לצליל האחרון לדעוך לפני שמדפדפים." },
    tomorrow: { en: "In daylight, hide a favourite toy under a cloth and let a tiny part peek out.", he: "באור יום אפשר להחביא צעצוע אהוב מתחת לבד ולהשאיר קצה קטן בחוץ." },
    askAfter: line("Can we make Mouse’s last little tap?", "איך נשמעת הנקישה הקטנה האחרונה של עכברונת?"),
    sourceNote: { en: "An original Arbor bedtime story. Editorial and native Hebrew review pending.", he: "סיפור מקורי של ארבור לפני השינה. ממתין לעריכה ולבדיקת עברית של דובר שפת אם." },
  },
};
