/**
 * "The Festival of Many Flowers" — the valley's own book (ROS proposal 2026-12-06 kids play depth
 * §6 "Festival book→maker→stage proof"; missions pack `valley-missions.research.json`,
 * readingProof.originalBookToPlayProof). The pack's eight beats, as data, in the existing reader:
 *
 *   cover → p1 arrival → p2 idea (the decision: what goes on the cloth) → one branch page per
 *   idea (felt flowers: three taps; rings; a bit of both) → p4 the rejoin ("room for more than one
 *   good idea") → p5 making → p6 the show → p7 the ending (a true END). The pack's eighth beat,
 *   "would you like to make a banner of your own?", is NOT a page: it is the END screen's one
 *   optional hand-off to the Valley Festival, offered only after a non-bedtime read (the kid door
 *   wires it; the goodnight ending only closes).
 *
 * Original story: Aya, Bebe and GobGob are the season cast as they already stand in Kids Studio;
 * no film or episode event is retold, no faith story is touched. The child is the festival's guest
 * (CAST): named on the first and the last page, never drawn — every page has `hero: null`, so the
 * book needs no private hero sheet and reads the same for every child (a STOCK book,
 * lib/library/books STOCK_LIBRARY_BOOK_IDS).
 *
 * Kid Hebrew is gender-free toward the child: every line's m and f forms are the same string,
 * the child is spoken to in the plural, and the cast is spoken ABOUT (Aya f, Bebe and GobGob m).
 * Choice labels are short nouns, one label for both genders.
 *
 * REVIEW: the text is an editorial candidate — "editorial + native Hebrew review pending" (see
 * `review` below and the parent panel's source note). No narration is recorded: the reader shows
 * the words with sound off/silent timing, exactly as for any book without files (no TTS, ever).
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
const FLAG = { file: "/visuals/studio-v2/kids3/toy-addon-flag.webp", aspect: 206 / 334 };
const BLOOM = { file: `${BOP}rover-bloom-open.webp`, aspect: 280 / 254 };
const RINGS = { file: `${BOP}rover-rug.webp`, aspect: 260 / 259 };

const stand = (id: string, art: { file: string; aspect: number }, x: number, y: number, scale: number, extra: Partial<PageOverlay> = {}): PageOverlay =>
  ({ id, file: art.file, aspect: art.aspect, x, y, scale, anchor: "center", shadow: 0.5, ...extra });
/** A flat felt piece lying on the cloth (top-down plate): centred on (cx, cy). */
const lay = (id: string, art: { file: string; aspect: number }, cx: number, cy: number, scale: number, extra: Partial<PageOverlay> = {}): PageOverlay =>
  ({ id, file: art.file, aspect: art.aspect, x: cx, y: cy + scale / 2, scale, anchor: "center", ...extra });

// ── cover ───────────────────────────────────────────────────────────────────
const COVER_LINE = line(
  `A little stage, a round cloth, and room for every idea.`,
  `במה קטנה, בד עגול, ומקום לכל רעיון.`,
);
const cover: Page = { id: "cover", plateId: "PLstage", type: "spread", phoneCrop: 0.5, hero: null, text: COVER_LINE };

// ── 1 arrival ───────────────────────────────────────────────────────────────
const p1: Page = {
  id: "p1",
  plateId: "PLroom",
  phoneCrop: 0.5,
  hero: null,
  text: line(
    `Today is the Festival of Many Flowers, {name}. Aya peeked behind the curtain. The little stage was waiting, but nothing hung above it yet.`,
    `היום חגיגת הפרחים בעמק, {name}. איה הציצה מאחורי הווילון. הבמה הקטנה כבר חיכתה, אבל מעליה עוד לא היה תלוי כלום.`,
  ),
  overlays: [
    stand("aya", AYA, 0.67, 0.71, 0.3),
    stand("gobgob", GOBGOB, 0.3, 0.97, 0.42),
    stand("bebe", BEBE, 0.85, 0.99, 0.5),
  ],
};

// The same felt cut-outs and placements make the reversible preview and the finished cloth.
// Only the sewing page has taps, so trying a design cannot sew anything or skip that page.
const FLOWER_SPOTS = [
  { id: "flower-1", from: { x: 0.33, y: 0.9 }, to: { x: 0.38, y: 0.36 } },
  { id: "flower-2", from: { x: 0.5, y: 0.92 }, to: { x: 0.62, y: 0.42 } },
  { id: "flower-3", from: { x: 0.67, y: 0.9 }, to: { x: 0.47, y: 0.64 } },
] as const;
const flowers = FLOWER_SPOTS.map((s) => lay(`${s.id}-sewn`, BLOOM, s.to.x, s.to.y, 0.2));
const rings = [lay("rings", RINGS, 0.5, 0.5, 0.66)];
const both = [
  lay("ring", RINGS, 0.5, 0.5, 0.34),
  lay("flower-top", BLOOM, 0.5, 0.13, 0.17),
  lay("flower-start", BLOOM, 0.33, 0.5, 0.17),
  lay("flower-end", BLOOM, 0.67, 0.5, 0.17),
  lay("flower-bottom", BLOOM, 0.5, 0.87, 0.17),
];
const preview = (choiceId: string, pieces: PageOverlay[]) =>
  pieces.map((piece) => ({ ...piece, forChoices: [choiceId] }));

// ── 2 idea: the decision ────────────────────────────────────────────────────
const p2: Page = {
  id: "p2",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  text: line(
    `GobGob found a round cloth in a hoop, clean and empty. What could we put on it?`,
    `גובגוב מצא בד עגול בתוך חישוק, נקי וריק. מה אפשר לשים עליו?`,
  ),
  overlays: [...preview("a", flowers), ...preview("b", rings), ...preview("c", both)],
};

// ── 3 the three ideas (each one page; all rejoin at p4) ─────────────────────
/** EASY: felt flowers, sewn on by three taps (the pack's one finite interaction; nothing can fail). */
const p3a: Page = {
  id: "p3a",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  text: line(`Felt flowers! Bebe brought three of them to the cloth.`, `פרחי לבד! בבה הביא שלושה כאלה אל הבד.`),
  overlays: FLOWER_SPOTS.flatMap((s, i) => [
    lay(`${s.id}-waiting`, BLOOM, s.from.x, s.from.y, 0.15, { showWhen: { item: s.id, done: false } }),
    { ...flowers[i], showWhen: { item: s.id, done: true } },
  ]),
  repair: {
    promptLabel: { en: `Sew on the flowers`, he: `לתפור את הפרחים` },
    items: FLOWER_SPOTS.map((s) => ({ id: s.id, label: { en: `Sew a flower`, he: `לתפור פרח` }, x: s.from.x, y: s.from.y, to: { ...s.to } })),
    textAfter: line(`Snip, stitch, done! Now the cloth was blooming.`, `גזירה, תפירה, וזהו! עכשיו הבד פורח.`),
  },
};
/** HARD: rings, one inside the next. */
const p3b: Page = {
  id: "p3b",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  text: line(
    `Rings inside rings! GobGob laid them one inside the next, like ripples in a pond.`,
    `עיגולים בתוך עיגולים! גובגוב סידר אותם אחד בתוך השני, כמו אדוות בבריכה.`,
  ),
  overlays: rings,
};
/** THIRD: a bit of both. */
const p3c: Page = {
  id: "p3c",
  plateId: "PLcloth",
  phoneCrop: 0.5,
  hero: null,
  text: line(
    `A bit of both! Aya put one ring in the middle and flowers all around it.`,
    `קצת משניהם! איה שמה עיגול אחד באמצע, ופרחים מסביב.`,
  ),
  overlays: both,
};

// A small arrangement for the puppet theatre, the stage and the final picture.
// Keep the two outer flowers clear of the centre piece even at the narrowest crop.
function garland(x: number, y: number, scale = 1): PageOverlay[] {
  return [
    lay("bloom-start", BLOOM, x - 0.11 * scale, y, 0.105 * scale, { forChoices: ["a", "c"] }),
    lay("bloom-end", BLOOM, x + 0.11 * scale, y, 0.105 * scale, { forChoices: ["a", "c"] }),
    lay("bloom-middle", BLOOM, x, y, 0.125 * scale, { forChoices: ["a"] }),
    lay("ring-middle", RINGS, x, y, 0.146 * scale, { forChoices: ["b", "c"] }),
  ];
}

// ── 4 the rejoin ────────────────────────────────────────────────────────────
const p4: Page = {
  id: "p4",
  plateId: "PLroom",
  phoneCrop: 0.5,
  hero: null,
  text: line(`Bebe smiled. There was room for more than one good idea.`, `בבה חייך. היה מקום ליותר מרעיון טוב אחד.`),
  echo: {
    a: line(`The felt flowers looked ready to dance.`, `פרחי הלבד נראו מוכנים לרקוד.`),
    b: line(`The rings looked like a pond when a pebble drops in.`, `העיגולים נראו כמו בריכה כשזורקים לתוכה אבן.`),
    c: line(`The ring sat in a little garden of flowers.`, `העיגול היה באמצע גינה קטנה של פרחים.`),
  },
  overlays: [
    ...garland(0.5, 0.366, 0.74),
    stand("aya", AYA, 0.66, 0.71, 0.28),
    stand("gobgob", GOBGOB, 0.29, 0.97, 0.4),
    stand("bebe", BEBE, 0.47, 0.99, 0.56),
  ],
};

// ── 5 making ────────────────────────────────────────────────────────────────
const p5: Page = {
  id: "p5",
  plateId: "PLroom",
  phoneCrop: 0.5,
  hero: null,
  text: line(
    `They chose the colours together. Then they hung their cloth on the felt flag above the stage.`,
    `הם בחרו יחד את הצבעים. אחר כך תלו את הבד על דגל הלבד שמעל הבמה.`,
  ),
  overlays: [
    // The Valley Festival's own door in the Story room: the felt flag on the puppet stage's roof
    // (missions/festival/FestivalEntry FESTIVAL_FLAG_SPOT, in this plate's crop).
    stand("flag", FLAG, 0.5, 0.245, 0.15, { anchor: "feet", footX: 0.12, shadow: 0 }),
    ...garland(0.5, 0.292, 0.84),
    stand("aya", AYA, 0.68, 0.71, 0.28),
    stand("gobgob", GOBGOB, 0.3, 0.97, 0.4),
  ],
};

// ── 6 the show ──────────────────────────────────────────────────────────────
// Keep the full decoration inside the narrow page crop and above the footer.
const decorations = garland(0.5, 0.79);
const p6: Page = {
  id: "p6",
  plateId: "PLstage",
  phoneCrop: 0.5,
  hero: null,
  text: line(
    `The curtain opened. Their decoration was part of the show. Aya bowed, GobGob waved, and Bebe clapped along.`,
    `הווילון נפתח. הקישוט שלהם היה חלק מההצגה. איה קדה, גובגוב נופף, ובבה מחא כפיים בקצב.`,
  ),
  overlays: [
    stand("aya", AYA, 0.33, 0.67, 0.3),
    stand("gobgob", GOBGOB, 0.5, 0.67, 0.3),
    stand("bebe", BEBE, 0.67, 0.68, 0.36),
    ...decorations,
  ],
  // The reveal: the selected decorations appear at the stage's edge after the show starts (silent timing;
  // no narration file exists, so the cue is the silent one).
  artStates: [{ id: "flowers", overlays: decorations.map((o) => o.id), cue: { afterMs: 1400 }, silentAfterMs: 1400 }],
};

// ── 7 the ending (a true END) ───────────────────────────────────────────────
const p7: Page = {
  id: "p7",
  plateId: "PLcrew",
  phoneCrop: 0.66,
  hero: null,
  text: line(
    `Every friend added something of their own. Pep and Chock came to watch too. The stage was full of ideas.`,
    `כל חבר הוסיף משהו משלו. גם פפ וצ'וק באו לראות. הבמה התמלאה ברעיונות.`,
  ),
  echo: {
    a: line(`Up above, the felt flowers swayed.`, `למעלה, פרחי הלבד התנדנדו.`),
    b: line(`Up above, the rings shimmered like a pond.`, `למעלה, העיגולים נצצו כמו מים בבריכה.`),
    c: line(`Up above, the flowers circled their ring.`, `למעלה, הפרחים הקיפו את העיגול שלהם.`),
  },
  // Above the audience, bring back the full circle of flowers from the mixed design.
  overlays: [
    ...garland(0.66, 0.181, 1.05),
    lay("bloom-top", BLOOM, 0.66, 0.057, 0.086, { forChoices: ["c"] }),
    lay("bloom-bottom", BLOOM, 0.66, 0.305, 0.086, { forChoices: ["c"] }),
  ],
  closing: line(`Thank you for coming to the festival, {name}.`, `תודה שבאתם לחגיגה, {name}.`),
};

export const festivalOfManyFlowers: Book = {
  id: BOOK_ID,
  title: { en: `The Festival of Many Flowers`, he: `חגיגת הפרחים בעמק` },
  coverLine: { en: COVER_LINE.en, he: COVER_LINE.he.m },
  sourceRef: "Original Arbor story — valley missions pack, read-play-make proof (7 Dec 2026)",
  knowledge: "Different ideas can belong to one shared thing: nobody's way has to win for the show to work.",
  childRole: "CAST — the festival's guest: named on the first and last pages, never drawn (no hero slot). Aya, Bebe and GobGob are the season cast as Kids Studio already shows them.",
  additions: ["the round cloth in Stitch Garden's hoop", "the felt flag over the Story room's puppet stage", "Pep and Chock in the audience"],
  ageBand: "5-8",
  // Ages 5–8 only (60–72 m and 6–8 y). No 9–12 band: the pack's 9–10 profile stays held.
  ageBands: ["60m", "6-8y"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-07" },
  cover,
  pages: [p1, p2, p4, p5, p6, p7],
  decision: {
    pageId: "p2",
    // a = felt flowers (EASY: the three-tap sewing page), b = rings (HARD), c = a bit of both (THIRD).
    choices: [
      { id: "a", type: "easy", label: { en: `Felt flowers`, he: `פרחי לבד` }, icon: "spa", branch: [p3a] },
      { id: "b", type: "hard", label: { en: `Rings inside rings`, he: `עיגולים בתוך עיגולים` }, icon: "interests", branch: [p3b] },
      { id: "c", type: "third", label: { en: `A bit of both`, he: `קצת משניהם` }, icon: "auto_awesome", branch: [p3c] },
    ],
    // The card shows the actual design on the hoop. These shipped props are its fallback.
    choiceArt: { a: `${BOP}rover-bloom-open.webp`, b: `${BOP}rover-rug.webp`, c: `${BOP}item-band.webp` },
  },
  rejoinPageId: "p4",
  parent: {
    knows: {
      en: `Three friends decorate one cloth three different ways, and every way makes the show. Nobody's idea has to win.`,
      he: `שלושה חברים מקשטים בד אחד בשלוש דרכים שונות, וכל דרך הופכת לחלק מהמופע. אף רעיון לא צריך לנצח.`,
    },
    whyNow: {
      en: `Between five and eight, children start to compare what they make with what friends make. The story keeps every idea welcome.`,
      he: `בין חמש לשמונה ילדים מתחילים להשוות את מה שהם יוצרים למה שחברים יוצרים. הסיפור שומר על מקום לכל רעיון.`,
    },
    tomorrow: {
      en: `Make one small thing side by side, each in your own way, and put both on show together.`,
      he: `ליצור דבר קטן אחד זה לצד זה, כל אחד בדרך שלו, ולהציג את שניהם יחד.`,
    },
    together: {
      en: `On a re-read, choose another idea for the cloth and notice that the show still works.`,
      he: `בקריאה חוזרת, לבחור רעיון אחר לבד ולשים לב שהמופע עדיין עובד.`,
    },
    askAfter: line(`What would you put on the cloth?`, `מה הייתם שמים על הבד?`),
    sourceNote: {
      en: `An original Arbor story with the Kids Studio cast; not film or episode canon. Editorial and native Hebrew review pending.`,
      he: `סיפור מקורי של ארבור עם הדמויות של הסטודיו לילדים; לא חלק מהסרט או מהפרקים. ממתין לעריכה ולבדיקת עברית של דובר שפת אם.`,
    },
  },
};
