/**
 * "The Cloud Who Held It In" (ages 5 to 8): a small wool cloud is sure its rain is too much for
 * anyone. Three excellent ideas fail. Then nobody has an idea, and Chock moves over.
 *
 * Editorial brief. The feeling is never named and nobody draws a conclusion: the cloud says it is
 * fine, sloshes, and grows. Chock never says it will not be a lot. It IS a lot; the watering can
 * sails off; nobody goes home. "Chock moved over" is planted on p6 before anyone knows it matters
 * and closes the book, so the second reading starts at the end of the first. The Hebrew title is
 * the word children use for holding on, which is the joke and the whole story.
 *
 * What the child does: asks twice (the cloud only gets bigger), picks the first idea, plays it,
 * then lets three drops go one at a time. On p6 the right thing to do is nothing: the cloud comes
 * down in its own time.
 *
 * Art: the plates, the cloud's moods and the small felt props are original (record:
 * docs/design/kids-studio-felt-art-story.json). Aya, Chock and Pep are the shipped cut-outs, drawn
 * unaltered as page overlays. They are never mirrored, so the staging follows the way each looks:
 * Aya's side view faces right, Chock's and Pep's face left, sitting Pep looks up to the right.
 */
import { makePlate, type LightRig, type PlateTable } from "../bookPlates";
import type { ArtState, Book, BookLine, Page, PageOverlay } from "../types";

const id = "cloud-who-held-it-in";
const line = (en: string, he: string): BookLine => ({ en, he: { m: he, f: he } });
const own = (name: string) => `/visuals/books/${id}/overlays/${name}.webp`;

const plate = (key: string, light: LightRig = "day", variantOf?: string) => makePlate(id, key, light, {
  width: 1200, height: 800, textZone: "bottom", ...(variantOf ? { variantOf } : {}),
  provenance: { childFree: true, textFree: true, reviewedBy: "Claude, full-size plate inspection, 2026-12-24" },
});
export const cloudWhoHeldItInPlates: PlateTable = {
  PLcover: plate("PLcover"),
  PLgarden: plate("PLgarden"),
  PLrain: plate("PLrain", "dusk", "PLgarden"),
  PLfresh: plate("PLfresh", "morning", "PLgarden"),
  PLhill: plate("PLhill"),
  PLhilllate: plate("PLhilllate", "golden", "PLhill"),
  PLbank: plate("PLbank", "golden"),
  PLbankday: plate("PLbankday", "day", "PLbank"),
  PLdusk: plate("PLdusk", "dusk"),
};

/* ── the cloud and its things ─────────────────────────────────────────────── */
const PROP_ASPECT = {
  "cloud-hold": 640 / 402, "cloud-puff": 640 / 450, "cloud-giggle": 640 / 396, "cloud-huge": 760 / 480,
  "cloud-sit": 640 / 349, "cloud-letgo": 640 / 408, "cloud-white": 616 / 429,
  lump: 172 / 165, feather: 135 / 296, drop: 141 / 206, tune: 190 / 209,
  "card-lump": 1.4, "card-feather": 1.4, "card-tune": 1.4,
  rainfall: 1.5, shade: 4, hillfront: 1200 / 360,
} as const;
type Prop = keyof typeof PROP_ASPECT;
/** (x, y) is the bottom centre, scale the height, both in plate fractions. */
const prop = (key: string, name: Prop, x: number, y: number, scale: number, extra: Partial<PageOverlay> = {}): PageOverlay => {
  // The three choice pictures carry a clear margin, a fifth of the thing's height above and below,
  // so a card never crops them. A page still gives the size of the thing itself.
  const air = name.startsWith("card-") ? 0.2 : 0;
  return { id: key, file: own(name), aspect: PROP_ASPECT[name], x, y: y + scale * air, scale: scale * (1 + 2 * air), anchor: "center", ...extra };
};

/* ── the friends: shipped cut-outs, each on its own soft contact shadow ───── */
const MAKERS = "/visuals/studio-v2/makers/";
const BOP = "/visuals/studio-v2/bop/";
/** foot = the width of the paws on the ground, as a share of the cut-out's height. */
const CAST = {
  "aya-side": { file: `${MAKERS}kit-aya-side.webp`, aspect: 373 / 768, foot: 0.36 },
  "aya-front": { file: `${MAKERS}kit-aya-front.webp`, aspect: 408 / 768, foot: 0.4 },
  "aya-back": { file: `${MAKERS}kit-aya-back.webp`, aspect: 368 / 768, foot: 0.4 },
  "aya-sitting": { file: `${MAKERS}kit-aya-sitting.webp`, aspect: 452 / 768, foot: 0.6 },
  "chock-side": { file: `${MAKERS}kit-chock-side.webp`, aspect: 768 / 598, foot: 1.2 },
  "chock-sitting": { file: `${BOP}chock-idle.webp`, aspect: 1, foot: 0.62 },
  "chock-happy": { file: `${BOP}chock-happy.webp`, aspect: 1, foot: 0.62 },
  "chock-unsure": { file: `${MAKERS}kit-chock-uncertain.webp`, aspect: 512 / 464, foot: 0 },
  "chock-relieved": { file: `${MAKERS}kit-chock-relieved.webp`, aspect: 512 / 491, foot: 0 },
  "pep-side": { file: `${MAKERS}kit-pep-side.webp`, aspect: 733 / 768, foot: 0.85 },
  "pep-front": { file: `${MAKERS}kit-pep-front.webp`, aspect: 326 / 768, foot: 0.42 },
  "pep-sitting": { file: `${BOP}pep-idle.webp`, aspect: 1, foot: 0.48 },
  "pep-bow": { file: `${BOP}pep-happy.webp`, aspect: 1, foot: 0.85 },
} as const;
function friend(key: string, pose: keyof typeof CAST, x: number, y: number, scale: number, extra: Partial<PageOverlay> = {}): PageOverlay[] {
  const { file, aspect, foot } = CAST[pose];
  const wide = foot * scale;
  return [
    ...(foot ? [prop(`${key}-shade`, "shade", x, y + wide / 8, wide / 4, extra)] : []),
    { id: key, file, aspect, x, y, scale, anchor: "center", ...extra },
  ];
}
const both = (key: string) => [`${key}-shade`, key];
/** The picture a page opens on, when the next one replaces it (an overlay a state names is hidden
 *  until a state lists it, so what gives way later is listed here from the first moment). */
const opening = (overlays: string[], sound: string, description: ArtState["description"]): ArtState =>
  ({ id: "opening", overlays, sound, cue: "start", silentAfterMs: 0, description });
const onTap = (key: string, overlays: string[], sound: string, description: ArtState["description"]): ArtState =>
  ({ id: key, overlays, sound, description, waitForTap: true, cue: "start", silentAfterMs: 0 });

const coverLine = { en: "The cloud said it was fine, and grew a little more.", he: "הענן אמר שהוא בסדר, וגדל עוד קצת." };

/* ── three excellent ideas ────────────────────────────────────────────────── */
const lumps = [
  { id: "left", x: 0.315, y: 0.5, up: 0.262, sound: "pillow-1 boing", label: { en: "Push in the left lump", he: "ללחוץ על הגוש משמאל" } },
  { id: "right", x: 0.685, y: 0.53, up: 0.155, sound: "pillow-2 boing", label: { en: "Push in the right lump", he: "ללחוץ על הגוש מימין" } },
  { id: "under", x: 0.5, y: 0.655, up: 0.062, sound: "pillow-3 boing", label: { en: "Push in the lump underneath", he: "ללחוץ על הגוש מלמטה" } },
];
const squeeze: Page = {
  id: "p4a", plateId: "PLhill", hero: null,
  text: line("“Like a sponge,” said Chock. Everybody squeezed. Tap each lump to push it in.", "״כמו ספוג,״ אמר צ׳וק. כולם סחטו. נוגעים בכל גוש כדי לדחוף אותו פנימה."),
  description: { en: "Aya, Pep and Chock push at the puffed-up cloud. Three lumps stick out.", he: "איה, פפ וצ׳וק דוחפים את הענן הנפוח. שלושה גושים בולטים ממנו." },
  overlays: [
    ...lumps.flatMap(({ id: item, x, y, up }, i) => [
      prop(`lump-${item}`, "lump", x, y + 0.085, 0.17, { showWhen: { item, done: false } }),
      prop(`lump-${item}-up`, "lump", 0.5 + (i === 1 ? 0.008 : -0.004), up + 0.07, 0.15 - i * 0.015, { motion: "settle", showWhen: { item, done: true } }),
    ]),
    prop("cloud", "cloud-puff", 0.5, 0.68, 0.42),
    ...friend("aya", "aya-side", 0.315, 0.92, 0.36),
    ...friend("pep", "pep-sitting", 0.485, 0.955, 0.25),
    ...friend("chock", "chock-side", 0.637, 0.93, 0.25),
  ],
  repair: {
    ordered: true,
    promptLabel: { en: "Push the lumps in", he: "דוחפים את הגושים פנימה" },
    items: lumps.map(({ id: item, x, y, up, sound, label }) => ({ id: item, x, y, to: { x: 0.5, y: up }, sound, label })),
    description: { en: "All three lumps are now stacked on top of the cloud.", he: "עכשיו כל שלושת הגושים מונחים זה על זה מעל הענן." },
    textAfter: line("Every lump popped out on top. It was the same cloud, only taller.", "כל גוש קפץ החוצה למעלה. זה היה אותו ענן, רק גבוה יותר."),
  },
};

const thunder = ["puff-near", "puff-mid", "puff-far"];
const tickle: Page = {
  id: "p4b", plateId: "PLhill", hero: null,
  text: line("Aya found a feather. Tap the cloud to tickle it. Giggle, wiggle, PRRRMP! “Was that thunder?” whispered Chock. “That was Pep,” said the cloud.", "איה מצאה נוצה. נוגעים בענן כדי לדגדג אותו. חי, חי, חי, פררררמפ! ״זה היה רעם?״ לחש צ׳וק. ״זה היה פפ,״ אמר הענן."),
  description: { en: "Aya holds a yellow feather up to the cloud’s side.", he: "איה מקרבת נוצה צהובה לצד של הענן." },
  overlays: [
    prop("cloud-still", "cloud-hold", 0.545, 0.62, 0.33),
    prop("cloud-laughs", "cloud-giggle", 0.545, 0.63, 0.36, { motion: "swing" }),
    prop("cloud-booms", "cloud-giggle", 0.545, 0.61, 0.36, { motion: "ripple", rotate: 7 }),
    prop("puff-near", "lump", 0.7, 0.66, 0.1, { motion: "ripple" }),
    prop("puff-mid", "lump", 0.735, 0.72, 0.07, { motion: "ripple" }),
    prop("puff-far", "lump", 0.715, 0.765, 0.045, { motion: "ripple" }),
    prop("feather", "feather", 0.395, 0.655, 0.22, { rotate: 24 }),
    ...friend("aya", "aya-side", 0.33, 0.93, 0.4),
    ...friend("pep", "pep-sitting", 0.485, 0.95, 0.27),
    ...friend("chock", "chock-side", 0.635, 0.94, 0.25),
  ],
  artStates: [
    opening(["cloud-still"], "bush", { en: "The cloud keeps its mouth shut tight.", he: "הענן סוגר את הפה חזק חזק." }),
    onTap("giggle", ["cloud-laughs"], "marimba-g4 marimba-c5 marimba-g4", { en: "The cloud squeezes its eyes shut and giggles.", he: "הענן עוצם עיניים וצוחק." }),
    onTap("boom", ["cloud-booms", ...thunder], "drum-1 drum-3", { en: "Three little puffs pop out behind the cloud. Pep looks up.", he: "שלושה גושים קטנים קופצים מאחורי הענן. פפ מרים מבט." }),
  ],
};

const singers = [
  { id: "aya", x: 0.335, y: 0.665, note: 0.53, sound: "marimba-c5 marimba-g4 marimba-c5", label: { en: "Aya sings", he: "איה שרה" }, line: line("“La la laaa!”", "״לה לה לה!״") },
  { id: "chock", x: 0.485, y: 0.67, note: 0.59, sound: "drum-1 drum-1", label: { en: "Chock sings", he: "צ׳וק שר" }, line: line("“Bom. Bom.”", "״בום. בום.״") },
  { id: "pep", x: 0.665, y: 0.705, note: 0.6, sound: "bottle bottle", label: { en: "Pep sings", he: "פפ שר" }, line: line("“Ow-ow-owooo!”", "״אאו, אאו, אאוווו!״") },
];
const sing: Page = {
  id: "p4c", plateId: "PLhill", hero: null,
  text: line("“A song melts everybody,” said Pep. Tap each singer.", "״משיר יפה כולם נמסים,״ אמר פפ. נוגעים בכל מי ששר."),
  description: { en: "Aya, Chock and Pep stand in a row under the cloud.", he: "איה, צ׳וק ופפ עומדים בשורה מתחת לענן." },
  overlays: [
    prop("cloud-still", "cloud-hold", 0.5, 0.45, 0.31, { showWhen: { item: "pep", done: false } }),
    prop("cloud-hums", "cloud-giggle", 0.5, 0.45, 0.32, { motion: "swing", showWhen: { item: "pep", done: true } }),
    ...friend("aya", "aya-front", 0.335, 0.93, 0.4),
    ...friend("chock", "chock-sitting", 0.5, 0.95, 0.34),
    ...friend("pep", "pep-front", 0.665, 0.94, 0.3),
    ...singers.map(({ id: item, x, note }) => prop(`tune-${item}`, "tune", x + (item === "aya" ? 0.075 : item === "chock" ? 0.07 : 0.05), note, 0.09, { motion: "ripple", showWhen: { item, done: true } })),
  ],
  repair: {
    ordered: true,
    promptLabel: { en: "Start the song", he: "מתחילים לשיר" },
    items: singers.map(({ id: item, x, y, sound, label, line: said }) => ({ id: item, x, y, sound, label, line: said })),
    description: { en: "Red notes float above all three singers. The cloud laughs along.", he: "תווים אדומים מרחפים מעל שלושת הזמרים. הענן צוחק איתם." },
    textAfter: line("The cloud hummed along. The carrots asked them to stop.", "הענן זמזם איתם. הגזרים ביקשו שיפסיקו."),
  },
};

/* ── the grass bank: the same seats at dusk (p6) and at the end (p11) ─────── */
function bank(cloudScale: number) {
  return [
    ...friend("pep", "pep-sitting", 0.305, 0.872, 0.25),
    ...friend("chock-near", "chock-sitting", 0.5, 0.89, 0.31),
    ...friend("chock-over", "chock-sitting", 0.412, 0.89, 0.31),
    prop("cloud-far", "cloud-sit", 0.575, 0.4, 0.15),
    prop("cloud-down-shade", "shade", 0.575, 0.9, cloudScale * 0.42),
    prop("cloud-down", "cloud-sit", 0.575, 0.878, cloudScale, { motion: "ripple" }),
    ...friend("aya", "aya-sitting", 0.7, 0.9, 0.33),
  ];
}
const BEFORE = [...both("chock-near"), "cloud-far"];
const AFTER = [...both("chock-over"), ...both("cloud-down")];

export const cloudWhoHeldItIn: Book = {
  id, title: { en: "The Cloud Who Held It In", he: "הענן שהתאפק" }, coverLine,
  sourceRef: "Arbor Kids Studio original • The Cloud Who Held It In",
  knowledge: "What is held in can be a lot, and good company can sit through a lot.",
  childRole: "CAST — the reader asks, squeezes, tickles or sings, and lets the drops go, from outside the picture.",
  additions: ["The wool cloud", "The thirsty garden and its watering can", "The grass bank with room on it"],
  ageBand: "5-8", ageBands: ["60m", "6-8y"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-24" },
  cover: {
    id: "cover", plateId: "PLcover", type: "spread", hero: null, text: line(coverLine.en, coverLine.he),
    description: { en: "Three friends look up at a very puffed-up wool cloud.", he: "שלושה חברים מסתכלים על ענן צמר נפוח מאוד." },
    overlays: [
      prop("cloud", "cloud-puff", 0.5, 0.63, 0.46),
      ...friend("aya", "aya-side", 0.345, 0.93, 0.36),
      ...friend("chock", "chock-side", 0.63, 0.93, 0.27),
      ...friend("pep", "pep-sitting", 0.485, 0.955, 0.27),
    ],
  },
  pages: [
    {
      id: "p1", plateId: "PLgarden", hero: null,
      description: { en: "Limp beans, flopped carrots and a tipped-over watering can in a dry garden.", he: "שעועית נבולה, גזרים שמוטים ומשפך הפוך בגינה יבשה." },
      text: line("The valley garden was thirsty. The beans drooped. The carrots sulked. Even the watering can yawned. “We need rain,” said Aya.", "הגינה בעמק הייתה צמאה. השעועית השתופפה. הגזרים עשו פרצוף. אפילו המשפך פיהק. ״צריך גשם,״ אמרה איה."),
      overlays: [
        ...friend("aya", "aya-side", 0.345, 0.91, 0.4),
        ...friend("chock", "chock-side", 0.625, 0.91, 0.28),
        ...friend("pep", "pep-sitting", 0.485, 0.955, 0.27),
      ],
    },
    {
      id: "p2", plateId: "PLhill", hero: null,
      description: { en: "A round grey cloud peeks over the hill at Pep.", he: "ענן אפור ועגול מציץ אל פפ מעל הגבעה." },
      text: line("Pep found a cloud behind the hill. It was round and grey and holding its breath. “Are you full of rain?” asked Pep. “No,” said the cloud. Something inside it went slosh.", "מאחורי הגבעה פפ מצא ענן. הוא היה עגול ואפור ועצר את הנשימה. ״יש בך גשם?״ שאל פפ. ״לא,״ אמר הענן. ומשהו בבטן שלו עשה פלוק."),
      overlays: [
        prop("cloud", "cloud-hold", 0.43, 0.85, 0.38),
        prop("hill-in-front", "hillfront", 0.5, 1, 0.45),
        ...friend("pep", "pep-side", 0.65, 0.945, 0.31),
      ],
    },
    {
      id: "p3", plateId: "PLhill", hero: null,
      description: { en: "Aya looks up at the cloud.", he: "איה מרימה מבט אל הענן." },
      text: line("“Could we have just a little?” asked Aya. “I’m fine,” squeaked the cloud, and puffed up. Tap the cloud to ask again.", "״אפשר רק קצת גשם?״ שאלה איה. ״אני בסדר,״ צייץ הענן, והתנפח. נוגעים בענן כדי לשאול שוב."),
      overlays: [
        prop("cloud-small", "cloud-hold", 0.56, 0.64, 0.3),
        prop("cloud-bigger", "cloud-puff", 0.56, 0.68, 0.4, { motion: "ripple" }),
        prop("cloud-biggest", "cloud-puff", 0.55, 0.74, 0.54, { motion: "ripple" }),
        ...friend("aya", "aya-side", 0.335, 0.93, 0.42),
      ],
      artStates: [
        opening(["cloud-small"], "bush", { en: "The cloud holds its breath.", he: "הענן עוצר את הנשימה." }),
        onTap("again", ["cloud-bigger"], "bottle", { en: "The cloud is bigger, with round pink cheeks.", he: "הענן גדל, והלחיים שלו עגולות וורודות." }),
        onTap("and-again", ["cloud-biggest"], "bottle boing", { en: "The cloud nearly fills the sky above Aya.", he: "הענן כמעט ממלא את השמיים מעל איה." }),
      ],
    },
    {
      id: "p4", plateId: "PLhill", hero: null,
      description: { en: "The friends stand around the puffed-up cloud, thinking.", he: "החברים עומדים מסביב לענן הנפוח וחושבים." },
      text: line("The friends had three ideas. They thought all three were excellent. Which one shall we try first?", "לחברים היו שלושה רעיונות. לדעתם, שלושתם היו מצוינים. מה ננסה קודם?"),
      overlays: [
        prop("cloud", "cloud-puff", 0.5, 0.63, 0.42),
        ...friend("aya", "aya-side", 0.335, 0.92, 0.36),
        ...friend("chock", "chock-sitting", 0.5, 0.955, 0.33),
        ...friend("pep", "pep-side", 0.665, 0.93, 0.26),
      ],
    },
    {
      id: "p5", plateId: "PLhilllate", hero: null,
      description: { en: "The cloud is dark and enormous. Three small friends look up.", he: "הענן כהה וענקי. שלושה חברים קטנים מסתכלים למעלה." },
      text: line("Not one drop.", "אפילו לא טיפה אחת."),
      echo: {
        a: line("So they tickled it. Then they sang.", "אז הם דגדגו. אחר כך הם שרו."),
        b: line("So they squeezed it. Then they sang.", "אז הם סחטו. אחר כך הם שרו."),
        c: line("So they squeezed it. Then they tickled it.", "אז הם סחטו. אחר כך הם דגדגו."),
      },
      closing: line("Now the cloud was enormous. It wobbled when it blinked.", "עכשיו הענן היה ענקי. הוא רעד בכל פעם שמצמץ."),
      overlays: [
        prop("left-over-lump", "card-lump", 0.575, 0.115, 0.1, { forChoices: ["a"] }),
        prop("cloud", "cloud-huge", 0.5, 0.735, 0.66),
        prop("left-over-feather", "card-feather", 0.645, 0.3, 0.19, { rotate: 22, forChoices: ["b"] }),
        prop("left-over-tune", "card-tune", 0.655, 0.29, 0.11, { rotate: 10, forChoices: ["c"] }),
        ...friend("aya", "aya-back", 0.385, 0.93, 0.26),
        ...friend("pep", "pep-sitting", 0.485, 0.955, 0.19),
        ...friend("chock", "chock-side", 0.605, 0.94, 0.19),
      ],
    },
    {
      id: "p6", plateId: "PLbank", hero: null,
      description: { en: "Pep, Chock and Aya sit on the grass in the evening light.", he: "פפ, צ׳וק ואיה יושבים על הדשא באור הערב." },
      text: line("They ran out of ideas. Aya sat down. Pep sat down. Chock moved over. After a while, the cloud came down and sat there too. Nobody asked it anything.", "נגמרו הרעיונות. איה התיישבה. פפ התיישב. צ׳וק זז קצת הצידה. אחרי זמן מה הענן ירד והתיישב לידם. אף אחד לא שאל אותו כלום."),
      overlays: bank(0.27),
      artStates: [
        opening(BEFORE, "bush", { en: "The cloud hangs in the sky on its own.", he: "הענן נשאר בשמיים לבד." }),
        // The one page where waiting works. The cloud needs no tap; a tap or Next never blocks.
        { id: "down", overlays: AFTER, sound: "pillow-2", cue: { atFraction: 0.62 }, silentAfterMs: 4200, description: { en: "The cloud sits on the grass between Chock and Aya.", he: "הענן יושב על הדשא בין צ׳וק לאיה." } },
      ],
    },
    {
      id: "p7", plateId: "PLdusk", hero: null,
      description: { en: "The cloud looks down at Chock. Chock looks back.", he: "הענן מסתכל למטה אל צ׳וק. צ׳וק מסתכל אליו." },
      text: line("“What if I start,” whispered the cloud, “and I can’t stop?” Chock thought about it for a long time. “Then we’ll get very wet,” said Chock.", "״ומה אם אני אתחיל ולא אצליח להפסיק?״ לחש הענן. צ׳וק חשב על זה הרבה זמן. ״אז נהיה רטובים מאוד,״ אמר צ׳וק."),
      overlays: [
        prop("cloud", "cloud-sit", 0.56, 0.69, 0.42),
        { id: "chock", file: CAST["chock-unsure"].file, aspect: CAST["chock-unsure"].aspect, x: 0.375, y: 1, scale: 0.42, anchor: "center" },
      ],
    },
    {
      id: "p8", plateId: "PLdusk", hero: null,
      description: { en: "The cloud hangs low over Chock. A blue drop sits on Chock’s nose.", he: "הענן נמוך מעל צ׳וק. טיפה כחולה יושבת לו על האף." },
      text: line("One drop fell on Chock’s nose. “Too much?” “No.” Tap the cloud for another drop. “Now?” “No.” Plip, plop. “Now?” “Still no.” So the cloud stopped holding it in.", "טיפה אחת נפלה על האף של צ׳וק. ״זה יותר מדי?״ ״לא.״ נוגעים בענן בשביל עוד טיפה. ״ועכשיו?״ ״לא.״ טיף, טף. ״ועכשיו?״ ״עדיין לא.״ אז הענן הפסיק להתאפק."),
      overlays: [
        { id: "chock-waits", file: CAST["chock-unsure"].file, aspect: CAST["chock-unsure"].aspect, x: 0.5, y: 1, scale: 0.42, anchor: "center" },
        { id: "chock-wet", file: CAST["chock-relieved"].file, aspect: CAST["chock-relieved"].aspect, x: 0.5, y: 1, scale: 0.44, anchor: "center" },
        prop("drop-nose", "drop", 0.553, 0.782, 0.075, { motion: "ripple" }),
        prop("drop-brow", "drop", 0.455, 0.7, 0.07, { motion: "ripple" }),
        prop("wet-nose", "drop", 0.552, 0.755, 0.07),
        prop("wet-brow", "drop", 0.455, 0.64, 0.07),
        prop("wet-ear", "drop", 0.625, 0.69, 0.07, { motion: "ripple" }),
        prop("next-one", "drop", 0.42, 0.59, 0.1),
        prop("next-two", "drop", 0.65, 0.59, 0.1),
        prop("cloud", "cloud-sit", 0.53, 0.5, 0.38),
      ],
      artStates: [
        opening(["chock-waits", "drop-nose", "next-one", "next-two"], "glass-a4-1", { en: "Two more drops hang under the cloud, waiting.", he: "עוד שתי טיפות תלויות מתחת לענן ומחכות." }),
        onTap("now", ["chock-waits", "drop-nose", "drop-brow", "next-two"], "glass-a4-2", { en: "A second drop has landed between Chock’s ears.", he: "טיפה שנייה נחתה בין האוזניים של צ׳וק." }),
        onTap("still-no", ["chock-wet", "wet-nose", "wet-brow", "wet-ear"], "glass-a4-3 splash", { en: "Three drops now. Chock’s eyes are closed and his tongue is out.", he: "עכשיו שלוש טיפות. העיניים של צ׳וק עצומות והלשון בחוץ." }),
      ],
    },
    {
      id: "p9", plateId: "PLrain", hero: null, phoneCrop: 0.58,
      description: { en: "Rain pours from the open-mouthed cloud. The path is a river and the watering can floats on it.", he: "גשם נשפך מהענן פעור הפה. השביל הפך לנחל והמשפך שט עליו." },
      text: line("It rained on the beans. It rained on the carrots. It rained on Pep twice. The path became a river. The watering can sailed off. It was a lot. Nobody went home.", "ירד גשם על השעועית. ירד גשם על הגזרים. על פפ ירד פעמיים. השביל נהיה נחל. המשפך הפליג משם. זה היה המון. אף אחד לא הלך הביתה."),
      overlays: [
        prop("cloud", "cloud-letgo", 0.56, 0.42, 0.42),
        ...friend("aya", "aya-front", 0.695, 0.85, 0.33),
        ...friend("chock", "chock-happy", 0.775, 0.975, 0.31),
        ...friend("pep", "pep-bow", 0.435, 0.965, 0.3),
        prop("rain", "rainfall", 0.5, 1.0, 1.01),
      ],
    },
    {
      id: "p10", plateId: "PLfresh", hero: null,
      description: { en: "Green beans climb their poles. A small white cloud floats among the friends.", he: "שעועית ירוקה מטפסת על העמודים. ענן לבן וקטן מרחף בין החברים." },
      text: line("In the morning the beans stood tall. The carrots only sulked a little. The cloud was small and white. “You’re still here,” it said. “It’s breakfast,” said Pep.", "בבוקר השעועית עמדה זקופה. הגזרים עשו רק חצי פרצוף. הענן היה קטן ולבן. ״אתם עוד פה,״ הוא אמר. ״בטח, עוד לא אכלנו,״ אמר פפ."),
      overlays: [
        ...friend("aya", "aya-side", 0.34, 0.92, 0.38),
        ...friend("chock", "chock-side", 0.625, 0.92, 0.28),
        prop("cloud", "cloud-white", 0.53, 0.66, 0.25),
        ...friend("pep", "pep-sitting", 0.47, 0.955, 0.28),
      ],
    },
    {
      id: "p11", plateId: "PLbankday", hero: null,
      description: { en: "Pep, Chock and Aya sit on the green bank in the afternoon.", he: "פפ, צ׳וק ואיה יושבים על הדשא הירוק אחר הצהריים." },
      text: line("One day, something big and grey came over the hill.", "יום אחד הגיע מעל הגבעה משהו גדול ואפור."),
      echo: {
        a: line("This time, nobody squeezed.", "הפעם אף אחד לא סחט."),
        b: line("This time, nobody tickled.", "הפעם אף אחד לא דגדג."),
        c: line("This time, nobody sang. Not even Pep.", "הפעם אף אחד לא שר. אפילו לא פפ."),
      },
      closing: line("“It’s a lot today,” said the cloud. Chock moved over.", "״היום זה המון,״ אמר הענן. צ׳וק זז קצת הצידה."),
      overlays: bank(0.31),
      artStates: [
        opening(BEFORE, "bush", { en: "A dark grey cloud appears in the sky.", he: "ענן אפור כהה מופיע בשמיים." }),
        { id: "moved-over", overlays: AFTER, sound: "pillow-3", cue: { atFraction: 0.85 }, silentAfterMs: 4200, description: { en: "Chock has moved over, and the cloud sits beside him.", he: "צ׳וק זז הצידה, והענן יושב לידו." } },
      ],
    },
  ],
  decision: {
    pageId: "p4",
    choices: [
      { id: "a", type: "easy", label: { en: "Squeeze it", he: "לסחוט אותו" }, icon: "interests", sound: "pillow-1", branch: [squeeze] },
      { id: "b", type: "hard", label: { en: "Tickle it", he: "לדגדג אותו" }, icon: "spa", sound: "marimba-g4 marimba-c5", branch: [tickle] },
      { id: "c", type: "third", label: { en: "Sing to it", he: "לשיר לו" }, icon: "auto_awesome", sound: "harp-e5-1", branch: [sing] },
    ],
    choiceArt: { a: own("card-lump"), b: own("card-feather"), c: own("card-tune") },
  },
  rejoinPageId: "p5",
  parent: {
    knows: { en: "Asking again, and clever tricks, can make it harder to let go. Quiet company asks for nothing.", he: "לפעמים שאלות חוזרות ותחבולות רק מקשות לשחרר. מי שיושב לידנו בשקט לא מבקש כלום." },
    whyNow: { en: "The cloud says it is fine while it sloshes. That gap is funny, and children can enjoy spotting it before anyone in the book does.", he: "הענן אומר שהוא בסדר, ובינתיים משהו משקשק בו. זה מצחיק, וכיף לגלות את זה לפני הדמויות." },
    together: { en: "On the page where the friends sit down, wait with them. The cloud comes in its own time.", he: "בעמוד שבו החברים מתיישבים, אפשר פשוט לחכות איתם. הענן יורד כשמתאים לו." },
    tomorrow: { en: "Sit beside your child for a minute. Try “I’m here” and let them choose what happens next.", he: "אפשר לשבת רגע יחד, להגיד ״אני כאן״ ולתת לילד או לילדה לבחור מה יקרה עכשיו." },
    askAfter: line("What changed when the friends sat down?", "מה השתנה כשהחברים התיישבו?"),
    sourceNote: { en: "An original Arbor story. Editorial and native Hebrew review pending.", he: "סיפור מקורי של ארבור. ממתין לעריכה ולבדיקת עברית של דובר שפת אם." },
  },
};
