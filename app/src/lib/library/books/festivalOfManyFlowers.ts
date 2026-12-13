/**
 * "The Festival of Many Flowers" — the valley's own book (ROS proposal 2026-12-06 kids play depth
 * §6 "Festival book→maker→stage proof"; missions pack `valley-missions.research.json`,
 * readingProof.originalBookToPlayProof). The pack's eight beats, as data, in the existing reader:
 *
 * Three designs on one cloth. All three are tried on the same hoop, made by the reader
 * and carried into the show. Only the optional, non-bedtime hand-off opens the mission.
 *
 * The child is an unseen guest. No names or gendered child address in either shared script.
 * The pending text review below is separate from the existing art provenance.
 *
 * Art: every plate is a 3:2 CROP of an already approved, shipped Kids Studio picture (no new
 * generation); the cast and the felt props are the shipped cut-outs, drawn as page overlays from
 * their own public files. Plate → source (all under public/visuals/studio-v2/):
 *   PLstage  kids3/story-stage-v30.webp       (the v30 toy theatre, flower garlands, open curtain)
 *   PLroom   kids3/rooms-v2/story-room.webp   (the Story room: felt puppet theatre, clay table)
 *   PLcloth  bop/scene-table.webp             (Stitch Garden's round linen in its hoop, top-down)
 *   PLcrew   film/s52-room-story-crew.webp    (the season crew watching a shadow-puppet show)
 */
import { makePlate, type BookPlate, type LightRig, type PlateTable } from "../bookPlates";
import type { Book, BookLine, Page, PageOverlay } from "../types";

export const FESTIVAL_BOOK_ID = "festival-of-many-flowers";
const BOOK_ID = FESTIVAL_BOOK_ID;

/** Only the book’s three picture designs may travel into the show. */
export function festivalMotifFor(choiceId: string | null) {
  switch (choiceId) {
    case "a": return "flowers" as const;
    case "b": return "rings" as const;
    case "c": return "both" as const;
    default: return undefined;
  }
}
export type FestivalMotif = NonNullable<ReturnType<typeof festivalMotifFor>>;

/** Same words for both Hebrew forms: the child is never gendered. */
const line = (en: string, he: string): BookLine => ({ en, he: { m: he, f: he } });

/** Viewed full size by the builder on 7 Dec 2026; the SOURCE files carry Guy's art and rights
 *  sign-off (docs/design/kids-studio-3-art.json: kids3 pack 4 Dec, season v52 5 Dec). */
const REVIEWED = { childFree: true, textFree: true, reviewedBy: "claude-cowork (7 Dec 2026): crop of Guy-approved Kids Studio art" } as const;

function plate(id: string, light: LightRig, size: { width: number; height: number }, extra: Partial<BookPlate> = {}): BookPlate {
  return makePlate(BOOK_ID, id, light, { ...size, provenance: { ...REVIEWED }, ...extra });
}

export const festivalOfManyFlowersPlates: PlateTable = {
  PLstage: plate("PLstage", "day", { width: 1358, height: 905 }, { window: { cx: 0.5 }, textZone: "bottom" }),
  PLroom: plate("PLroom", "day", { width: 1340, height: 893 }, { window: { cx: 0.5 } }),
  PLcloth: plate("PLcloth", "day", { width: 1024, height: 683 }, { window: { cx: 0.5 } }),
  PLcrew: plate("PLcrew", "dusk", { width: 1304, height: 869 }, { window: { cx: 0.6 } }),
};

// ── the shipped cut-outs (public files, child-free; the cast as Kids Studio already shows it) ──
const CAST = "/visuals/studio-v2/film/";
const BOP = "/visuals/studio-v2/bop/";
const AYA = { file: `${CAST}s52-cast-aya.webp`, aspect: 367 / 720 };
const BEBE = { file: `${CAST}s52-cast-bebe.webp`, aspect: 237 / 720 };
const GOBGOB = { file: `${CAST}s52-cast-gobgob.webp`, aspect: 298 / 720 };
const PEP = { file: `${CAST}s52-cast-pep.webp`, aspect: 624 / 720 };
const FLAG = { file: "/visuals/studio-v2/kids3/toy-addon-flag.webp", aspect: 206 / 334 };
const BLOOM = { file: `${BOP}rover-bloom-open.webp`, aspect: 280 / 254 };
const LINEN = { file: `${BOP}pad-cream.webp`, aspect: 248 / 220 };
const FOLDED = { file: `${BOP}rover-bloom-folded.webp`, aspect: 125 / 122 };
const RINGS = { file: `${BOP}rover-rug.webp`, aspect: 260 / 259 };

const stand = (id: string, art: { file: string; aspect: number }, x: number, y: number, scale: number, extra: Partial<PageOverlay> = {}): PageOverlay =>
  ({ id, file: art.file, aspect: art.aspect, x, y, scale, anchor: "center", shadow: 0.5, ...extra });
/** A flat felt piece lying on the cloth (top-down plate): centred on (cx, cy). */
const lay = (id: string, art: { file: string; aspect: number }, cx: number, cy: number, scale: number, extra: Partial<PageOverlay> = {}): PageOverlay =>
  ({ id, file: art.file, aspect: art.aspect, x: cx, y: cy + scale / 2, scale, anchor: "center", ...extra });

// The same unit circle is projected onto the 3:2 page and the mission's square hoop.
// Its centre is (0, 0), positive x always points right, including in the Hebrew edition.
interface FeltPiece {
  id: string;
  showId: string;
  art: typeof BLOOM;
  x: number;
  y: number;
  height: number;
}

export const FESTIVAL_PATTERN: Record<FestivalMotif, readonly FeltPiece[]> = {
  flowers: [
    { id: "flower-1-sewn", showId: "bloom-start", art: BLOOM, x: -0.39, y: -0.27, height: 0.6 },
    { id: "flower-2-sewn", showId: "bloom-end", art: BLOOM, x: 0.39, y: -0.21, height: 0.6 },
    { id: "flower-3-sewn", showId: "bloom-middle", art: BLOOM, x: -0.03, y: 0.41, height: 0.6 },
  ],
  rings: [
    { id: "rings", showId: "ring-middle", art: RINGS, x: 0, y: 0, height: 1.56 },
  ],
  both: [
    { id: "ring", showId: "ring-centre", art: RINGS, x: 0, y: 0, height: 0.78 },
    { id: "flower-top", showId: "bloom-top", art: BLOOM, x: 0, y: -0.67, height: 0.45 },
    { id: "flower-start", showId: "bloom-left", art: BLOOM, x: -0.67, y: 0, height: 0.45 },
    { id: "flower-end", showId: "bloom-right", art: BLOOM, x: 0.67, y: 0, height: 0.45 },
    { id: "flower-bottom", showId: "bloom-bottom", art: BLOOM, x: 0, y: 0.67, height: 0.45 },
  ],
};

function pattern(motif: FestivalMotif, cx = 0.5, cy = 0.5, radius = 0.4, hanging = false): PageOverlay[] {
  return FESTIVAL_PATTERN[motif].map(({ id, showId, art, x, y, height }) =>
    lay(hanging ? showId : id, art, cx + x * radius / 1.5, cy + y * radius, height * radius,
      hanging ? { motion: art === RINGS ? "ripple" : "swing" } : {})
  );
}
const flowers = pattern("flowers");
const rings = pattern("rings");
const both = pattern("both");
const selected = (choiceId: string, pieces: PageOverlay[]) =>
  pieces.map((piece) => ({ ...piece, forChoices: [choiceId] }));
function garland(x: number, y: number, radius: number) {
  return [
    lay("festival-cloth", LINEN, x, y, radius * 2.15, { forChoices: ["a", "b", "c"] }),
    ...selected("a", pattern("flowers", x, y, radius, true)),
    ...selected("b", pattern("rings", x, y, radius, true)),
    ...selected("c", pattern("both", x, y, radius, true)),
  ];
}

const COVER_LINE = line(
  "A tiny voice. A very big room. Tap, tap, tap.",
  "קול קטן. אולם גדול. טק, טק, טק.",
);
const cover: Page = {
  id: "cover", plateId: "PLstage", type: "spread", phoneCrop: 0.5, hero: null, text: COVER_LINE,
  description: { en: "Pep watches a bright felt flower swing over the stage.", he: "פפ מביט בפרח לבד צבעוני שמתנדנד מעל הבמה." },
  overlays: [
    lay("cloth", LINEN, 0.5, 0.368, 0.39),
    lay("first-petal", BLOOM, 0.5, 0.352, 0.305, { motion: "swing" }),
    stand("pep", PEP, 0.535, 0.795, 0.225),
  ],
};

const p1: Page = {
  id: "p1",
  plateId: "PLroom",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "Aya peeks out. A little dog looks up from the back row.", he: "איה מציצה החוצה. כלב קטן מביט למעלה מהשורה האחרונה." },
  text: line(
    "Tap, tap, tap. Aya lifted a corner of the curtain. A tiny voice called from the very back. “Where’s the stage?”",
    "טק, טק, טק. איה הרימה קצה של הווילון. קול קטן קרא מהשורה האחרונה. ״איפה הבמה?״",
  ),
  overlays: [
    stand("aya", AYA, 0.5, 0.64, 0.3),
    stand("gobgob", GOBGOB, 0.3, 0.83, 0.42),
    stand("bebe", BEBE, 0.65, 0.835, 0.45),
    stand("pep", PEP, 0.46, 0.865, 0.195),
  ],
};

const p2: Page = {
  id: "p2",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "A wooden hoop holds a round cloth ready for a design.", he: "בד עגול מתוח בתוך חישוק עץ ומחכה לקישוט." },
  text: line(
    "GobGob found a round cloth. “Let’s hang it up high!” What will they see from the back row?",
    "גובגוב מצא בד עגול. ״נתלה אותו גבוה!״ מה יראו מהשורה האחרונה?",
  ),
  overlays: [...selected("a", flowers), ...selected("b", rings), ...selected("c", both)],
};

// The answer is a change in the picture and a soft sound. Any order works.
const looseFlowers = [
  { id: "flower-1", x: 0.33, y: 0.86, note: "pillow-1" },
  { id: "flower-2", x: 0.5, y: 0.9, note: "pillow-2" },
  { id: "flower-3", x: 0.67, y: 0.86, note: "pillow-3" },
];
const edgeFlowers = [
  { id: "petal-top", x: 0.36, y: 0.25, note: "marimba-g4" },
  { id: "petal-left", x: 0.36, y: 0.75, note: "glass-a4-1" },
  { id: "petal-right", x: 0.64, y: 0.25, note: "marimba-c5" },
  { id: "petal-bottom", x: 0.64, y: 0.75, note: "harp-e5-1" },
];
function flowerAction(spots: typeof looseFlowers, pieces: PageOverlay[], label: { en: string; he: string }, waitingArt = BLOOM) {
  const overlays = spots.flatMap(({ id, x, y }, i) => [
    lay(`${id}-waiting`, waitingArt, x, y, 0.15, { rotate: i % 2 ? 18 : -16, showWhen: { item: id, done: false } }),
    { ...pieces[i], motion: "settle" as const, showWhen: { item: id, done: true } },
  ]);
  const items = spots.map(({ id, x, y, note }, i) => ({
    id, x, y, label, sound: note, to: { x: pieces[i].x, y: pieces[i].y - pieces[i].scale / 2 },
  }));
  return { overlays, items };
}

const smooth = flowerAction(looseFlowers, flowers, { en: "Smooth a flower", he: "ליישר פרח" }, FOLDED);
const p3a: Page = {
  id: "p3a",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "Three small felt flowers lie along the bottom of the hoop.", he: "שלושה פרחי לבד קטנים מונחים בתחתית החישוק." },
  text: line("Whoosh! The wind curled three felt flowers. Tap each flower to smooth its petals.", "וווש! הרוח קיפלה שלושה פרחי לבד. נוגעים בכל פרח כדי ליישר את עלי הכותרת."),
  overlays: smooth.overlays,
  repair: {
    promptLabel: { en: "Smooth the flowers", he: "ליישר את הפרחים" },
    items: smooth.items,
    description: { en: "Three flowers lie open on the cloth, two above and one below.", he: "שלושה פרחים נפרשו על הבד, שניים למעלה ואחד למטה." },
    textAfter: line("Two lay flat. One little petal still waved.", "שניים נפרשו לגמרי. עלה כותרת קטן עוד נופף לשלום."),
  },
};

// One tap brings the wandering ring home. No deadline or precision target.
const p3b: Page = {
  id: "p3b",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "A ring has rolled to the edge of the cloth.", he: "עיגול התגלגל לשולי הבד." },
  text: line(
    "Roll, roll, wobble! One ring rolled away. Tap the cloth to send it home.",
    "סיבוב ועוד סיבוב! עיגול אחד התגלגל הצידה. נוגעים בבד כדי להחזיר אותו למקום.",
  ),
  overlays: [lay("wandering-ring", RINGS, 0.35, 0.67, 0.24, { rotate: -25 }), { ...rings[0], motion: "ripple" }],
  artStates: [
    { id: "wander", overlays: ["wandering-ring"], cue: "start", silentAfterMs: 0 },
    { id: "home", overlays: ["rings"], cue: "audioEnd", silentAfterMs: 0, waitForTap: true, sound: "marimba-c5",
      description: { en: "The ring nestles inside the others in the middle.", he: "העיגול נח במרכז, בתוך שאר העיגולים." } },
  ],
};

const tuck = flowerAction(edgeFlowers, both.slice(1), { en: "Tuck in a flower", he: "לשבץ פרח" });
const p3c: Page = {
  id: "p3c",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "Four loose flowers surround a ring. Each has a place along the rim.", he: "ארבעה פרחים מסביב לעיגול. לכל אחד יש מקום בשוליים." },
  text: line(
    "The ring filled the middle. Was there room for four flowers? Tap each one to tuck it in.",
    "העיגול מילא את האמצע. נשאר מקום לארבעה פרחים? נוגעים בכל פרח כדי לשבץ אותו.",
  ),
  overlays: [both[0], ...tuck.overlays],
  repair: {
    promptLabel: { en: "Tuck in the flowers", he: "לשבץ את הפרחים" },
    items: tuck.items,
    description: { en: "One flower sits above the ring, one below and one on each side.", he: "פרח מעל העיגול, פרח מתחתיו ופרח בכל צד." },
    textAfter: line("A flower above, one below, one on each side.", "פרח למעלה, פרח למטה, ופרח בכל צד."),
  },
};

const p4: Page = {
  id: "p4",
  plateId: "PLroom",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "The friends hold their design against the closed curtain.", he: "החברים מצמידים את הקישוט לווילון הסגור." },
  text: line("Bebe held up the cloth. “Higher!” called the tiny voice.", "בבה הרים את הבד. ״יותר גבוה!״ קרא הקול הקטן."),
  echo: {
    a: line("Three flowers bobbed above his ears.", "שלושה פרחים התנדנדו מעל האוזניים שלו."),
    b: line("The rings nestled together, one inside the next.", "העיגולים נחו יחד, זה בתוך זה."),
    c: line("Four flowers hugged the ring.", "ארבעה פרחים חיבקו את העיגול."),
  },
  overlays: [
    ...garland(0.5, 0.316, 0.13),
    stand("aya", AYA, 0.66, 0.71, 0.28),
    stand("gobgob", GOBGOB, 0.33, 0.835, 0.355),
    stand("bebe", BEBE, 0.47, 0.855, 0.39),
    stand("pep", PEP, 0.62, 0.865, 0.175),
  ],
};

const p5: Page = {
  id: "p5",
  plateId: "PLroom",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "A little flag and the design hang over the puppet stage.", he: "דגל קטן והקישוט תלויים מעל במת הבובות." },
  text: line(
    "Up went the hoop, right under the little flag. Aya held her breath. “Can you see it now?”",
    "החישוק עלה עד לדגל הקטן. איה עצרה את הנשימה. ״עכשיו רואים?״",
  ),
  overlays: [
    stand("flag", FLAG, 0.5, 0.158, 0.135, { anchor: "feet", footX: 0.12, shadow: 0 }),
    ...garland(0.5, 0.294, 0.135),
    stand("aya", AYA, 0.68, 0.71, 0.28),
    stand("gobgob", GOBGOB, 0.33, 0.835, 0.355),
  ],
};

const decorations = garland(0.5, 0.163, 0.14);
const p6: Page = {
  id: "p6",
  plateId: "PLstage",
  phoneCrop: 0.5,
  hero: null,
  description: { en: "The curtain opens on Aya, GobGob and Bebe.", he: "הווילון נפתח. איה, גובגוב ובבה על הבמה." },
  text: line(
    "Tap, tap, tap. The curtain opened. “There it is!” called the tiny voice.",
    "טק, טק, טק. הווילון נפתח. ״הנה הבמה!״ קרא הקול הקטן.",
  ),
  overlays: [
    stand("aya", AYA, 0.335, 0.67, 0.3),
    stand("gobgob", GOBGOB, 0.5, 0.67, 0.3),
    stand("bebe", BEBE, 0.67, 0.68, 0.36),
    ...decorations,
  ],
  artStates: [{ id: "flowers", overlays: decorations.map((o) => o.id), cue: { atFraction: 0.53 }, cueKey: "show", silentAfterMs: 1400,
    description: { en: "The design appears high above all three friends.", he: "הקישוט מופיע גבוה מעל שלושת החברים." } }],
};

const p7: Page = {
  id: "p7",
  plateId: "PLcrew",
  phoneCrop: 0.66,
  hero: null,
  description: { en: "Friends watch the shadows of a lion and a mouse under the lamp.", he: "החברים צופים בצללים של אריה ועכבר לאור המנורה." },
  text: line(
    "A shadow mouse crept past a sleeping lion. From the back row came a tiny giggle.",
    "צל של עכבר התגנב ליד אריה ישן. מהשורה האחרונה עלה צחקוק קטן.",
  ),
  echo: {
    a: line("One little petal waved back.", "עלה כותרת קטן נופף בחזרה."),
    b: line("The rings rippled like a pond.", "העיגולים רעדו כמו גלים קטנים בבריכה."),
    c: line("Four flowers swayed around their ring.", "ארבעה פרחים התנדנדו סביב העיגול שלהם."),
  },
  overlays: garland(0.66, 0.17, 0.145),
  closing: line("Then even the mouse was still.", "ואז אפילו העכבר לא זז."),
};

export const festivalOfManyFlowers: Book = {
  id: BOOK_ID,
  title: { en: `The Festival of Many Flowers`, he: `חגיגת הפרחים בעמק` },
  coverLine: { en: COVER_LINE.en, he: COVER_LINE.he.m },
  sourceRef: "Original Arbor story — valley missions pack, read-play-make proof (7 Dec 2026)",
  knowledge: "Different designs can help the same friend find the stage from the back row.",
  childRole: "CAST — the festival's guest: helping the back row find the stage, never named or drawn (no hero slot). Aya, Bebe and GobGob are the season cast as Kids Studio already shows them.",
  additions: ["the round cloth in Stitch Garden's hoop", "the felt flag over the Story room's puppet stage", "Pep in the back row", "the tiny voice and the shadow mouse", "the curled flowers, wandering ring and four places on the rim"],
  ageBand: "5-8",
  // Ages 5–8 only (60–72 m and 6–8 y). No 9–12 band: the pack's 9–10 profile stays held.
  ageBands: ["60m", "6-8y"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-07" },
  cover,
  pages: [p1, p2, p4, p5, p6, p7],
  decision: {
    pageId: "p2",
    // a = felt flowers (EASY: the three-tap smoothing page), b = rings (HARD), c = a bit of both (THIRD).
    choices: [
      { id: "a", type: "easy", label: { en: `Felt flowers`, he: `פרחי לבד` }, icon: "spa", sound: "pillow-1", branch: [p3a] },
      { id: "b", type: "hard", label: { en: `Rings inside rings`, he: `עיגולים בתוך עיגולים` }, icon: "interests", sound: "glass-a4-1", branch: [p3b] },
      { id: "c", type: "third", label: { en: `A bit of both`, he: `קצת משניהם` }, icon: "auto_awesome", sound: "harp-e5-1", branch: [p3c] },
    ],
    // The card shows the actual design on the hoop. These shipped props are its fallback.
    choiceArt: { a: `${BOP}rover-bloom-open.webp`, b: `${BOP}rover-rug.webp`, c: `${BOP}item-band.webp` },
  },
  rejoinPageId: "p4",
  parent: {
    knows: {
      en: `The friends need a sign the back row can see. Each of three designs gives the little voice a way to find the stage.`,
      he: `החברים צריכים סימן שיראו גם מהשורה האחרונה. כל אחד משלושת הקישוטים עוזר לקול הקטן למצוא את הבמה.`,
    },
    whyNow: {
      en: `Trying a design and checking it from a friend’s seat gives children a reason to look again and change one thing.`,
      he: `כשבודקים את הקישוט מהמקום של חבר בקהל, יש סיבה להסתכל שוב ולשנות פרט אחד.`,
    },
    tomorrow: {
      en: `Make a sign together. Hang it up, walk across the room and check what you can see.`,
      he: `להכין שלט יחד, לתלות אותו ולבדוק מה רואים מהצד השני של החדר.`,
    },
    together: {
      en: `On a re-read, choose another idea for the cloth and notice that the show still works.`,
      he: `בקריאה חוזרת, לבחור רעיון אחר לבד ולשים לב שהמופע עדיין עובד.`,
    },
    askAfter: line(`What would you hang up for the back row?`, `מה הייתם תולים כדי שיראו גם מהשורה האחרונה?`),
    sourceNote: {
      en: `An original Arbor story with the Kids Studio cast; not film or episode canon. Editorial and native Hebrew review pending.`,
      he: `סיפור מקורי של ארבור עם הדמויות של הסטודיו לילדים; לא חלק מהסרט או מהפרקים. ממתין לעריכה ולבדיקת עברית של דובר שפת אם.`,
    },
  },
};
