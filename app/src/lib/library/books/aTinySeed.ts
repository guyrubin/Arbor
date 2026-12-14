/** A Tiny Seed. The reader can examine a seed or a nursery, never direct
 * Wangari's decisions. Only plant and animal details carry movement. */
import type { Book } from "../types";
import { credits, illustrations, label, layerFor, line, scene } from "./bookDash";

const id = "a-tiny-seed";
const source = "https://bookdash.org/books/a-tiny-seed/";
const layer = layerFor(id);
const invitation = line("The story of Wangari Maathai", "סיפורה של ואנגרי מאטאיי");

export const aTinySeedPlates = illustrations(id, 1536, {
  PLtree: {}, PLkenya: { light: "morning" }, PLgarden: {}, PLowl: { light: "dusk" },
  PLschool: {}, PLatlas: {}, PLflower: {}, PLstumps: {},
  PLplanters: {
    focus: {
      a: { x: .202, y: .009, w: .596, h: .664 },
      b: { x: .278, y: .665, w: .208, h: .24 },
      c: { x: .485, y: .656, w: .228, h: .256 },
    },
  },
  PLworkers: {}, PLnursery: {}, PLpots: {}, PLseeds: {}, PLroots: {}, PLforest: {},
  PLportrait: {}, PLmemory: { light: "golden" },
});

export const aTinySeed: Book = {
  id,
  title: label("A Tiny Seed", "זרע קטנטן"),
  coverLine: label(invitation.en, invitation.he.m),
  sourceRef: source,
  credits: credits(source, label(
    "A Tiny Seed. Written by Nicola Rijsdijk, illustrated by Maya Marshak and designed by Tarryn-Anne Anderson.",
    "A Tiny Seed. כתיבה Nicola Rijsdijk, איורים Maya Marshak ועיצוב Tarryn-Anne Anderson.",
  )),
  knowledge: "Wangari and the women who raised seedlings changed the landscape together.",
  childRole: "CAST — readers observe the life of Wangari Maathai. No reader replaces a person in this biography.",
  additions: ["The pauses to examine seeds, seedlings, roots and the tree canopy.", "The sound of leaves at the close."],
  ageBand: "6–8", ageBands: ["6-8y"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-13" },
  cover: scene("cover", "PLtree", invitation,
    label("The branches of a broad tree spread like an open fan.", "ענפים של עץ רחב נפרשים כמניפה.")),
  pages: [
    scene("p1", "PLkenya",
      line("High on the slopes of Mount Kenya, a girl grew up. Her name was Wangari. She worked in the fields beside her mother.",
        "על מורדות הר קניה גדלה ילדה. קראו לה ואנגרי. היא עבדה בשדות לצד אמא שלה."),
      label("Wangari and her mother stand below a green mountain. A giraffe stretches towards a tree. A zebra carries two birds.",
        "ואנגרי ואמה עומדות למרגלות הר ירוק. ג׳ירפה מתמתחת אל עץ. שתי ציפורים על גב הזברה."),
      { overlays: [layer("mountain", .5, .61, .509, 1371 / 958)] }),
    scene("p2", "PLgarden",
      line("Wangari loved the feel of warm earth. In the family garden she broke up the soil. She pressed tiny seeds into it.",
        "ואנגרי אהבה לחוש את האדמה החמימה. היא פוררה את רגבי האדמה בגינת המשפחה. לתוכה טמנה זרעים קטנטנים."),
      label("Rows of vegetables fill the outline of Wangari’s dress. Seeds fall from her fingers.",
        "שורות של ירקות מצוירות בתוך קווי השמלה של ואנגרי. זרעים נושרים מבין אצבעותיה."),
      { overlays: [layer("sower", .5, .708, .646, 991 / 1057)] }),
    scene("p3", "PLowl",
      line("Best of all was the hour just after sunset. When the plants disappeared into the dark, Wangari headed home. Along narrow paths. Across rivers.",
        "מכל שעות היום אהבה במיוחד את השעה שאחרי השקיעה. כשהצמחים נעלמו בחושך, ואנגרי חזרה הביתה. בשבילים צרים. מעבר לנהרות."),
      label("A band of sunset crosses Wangari’s dress. An owl sits on a branch.", "פס של שקיעה חוצה את שמלתה של ואנגרי. ינשוף יושב על ענף."),
      { overlays: [layer("sunset", .386, .888, .667, 631 / 1037)] }),
    scene("p4", "PLschool",
      line("Wangari wanted to go to school. Her parents needed help at home. Her big brother persuaded them to let her go. She was seven.",
        "ואנגרי רצתה ללכת לבית הספר. ההורים שלה היו זקוקים לעזרה בבית. אחיה הגדול שכנע אותם לתת לה ללמוד. היא הייתה בת שבע."),
      label("Wangari and her brother hold hands. A blue river winds across her skirt.",
        "ואנגרי ואחיה אוחזים ידיים. נהר כחול מתפתל לרוחב החצאית שלה."),
      { overlays: [layer("siblings", .5, .723, .621, 1069 / 958)] }),
    scene("p5", "PLatlas",
      line("One book led to another. Then came an invitation to study in the United States. How much more was there to discover?",
        "ספר הוביל לספר. ואז הגיעה הזמנה ללמוד בארצות הברית. מה עוד נשאר לגלות?"),
      label("A pencil rests beside an open book. A pale green map fills the pages.", "עיפרון מונח לצד ספר פתוח. מפה ירוקה בהירה ממלאת את דפיו.")),
    scene("p6", "PLflower",
      line("At university, Wangari studied how plants grow. She remembered the forests of Kenya. She and her brothers used to play in their shade.",
        "באוניברסיטה למדה ואנגרי איך צמחים גדלים. היא נזכרה ביערות של קניה. פעם שיחקה בצילם עם האחים שלה."),
      label("A magnifying glass makes a tiny yellow flower look enormous.", "זכוכית מגדלת הופכת פרח צהוב זעיר לענק."),
      {
        overlays: [layer("insects", .52, .944, .146, 710 / 285)],
        artStates: [{
          id: "study", overlays: ["insects"], cue: { atFraction: .37 }, silentAfterMs: 1800,
          description: label("Pencil drawings of a tiny beetle and plant parts appear below the flower.",
            "מתחת לפרח מופיעים רישומי עיפרון של חיפושית זעירה וחלקי צמחים."),
        }],
      }),
    scene("p7", "PLstumps",
      line("When Wangari returned home, great farms stretched across the land. Where were the trees? Women needed wood for cooking fires. Children were hungry.",
        "כשואנגרי שבה הביתה, חוות ענק השתרעו למרחוק. איפה העצים? הנשים היו זקוקות לעצים כדי להבעיר אש לבישול. הילדים רעבו."),
      label("An antelope stands among tree stumps. A long line of ants crosses the ground.", "אנטילופה עומדת בין גדמי עצים. שיירת נמלים ארוכה חוצה את האדמה.")),
    scene("p8", "PLplanters",
      line("Wangari showed women how to grow trees from seeds. Shall we look closer, or read on?",
        "ואנגרי הראתה לנשים איך לגדל עצים מזרעים. נתבונן מקרוב או נמשיך בסיפור?"),
      label("Women with a spade and a sapling. Below them lie seeds and small pots of seedlings.",
        "נשים עם את חפירה ושתיל. מתחתיהן זרעים ושתילים בעציצים קטנים.")),
    scene("p9", "PLseeds",
      line("What lies hidden inside a seed? First, roots reach down. Years later, a canopy of leaves spreads overhead.",
        "מה מסתתר בתוך זרע? תחילה השורשים נשלחים מטה. כעבור שנים נפרשת למעלה צמרת מלאה עלים."),
      label("A handful of seeds, some round and some long and thin.", "חופן זרעים. חלקם עגולים וחלקם ארוכים ודקים."),
      {
        artStates: [
          {
            id: "roots", plateId: "PLroots", overlays: [], waitForTap: true, cue: "audioEnd", silentAfterMs: 0, sound: "pillow-3",
            description: label("White roots curl down from brown seeds. Two green leaves reach up.",
              "שורשים לבנים מתעגלים כלפי מטה מתוך זרעים חומים. שני עלים ירוקים צומחים למעלה."),
          },
          {
            id: "canopy", plateId: "PLtree", overlays: [], waitForTap: true, cue: "audioEnd", silentAfterMs: 0, sound: "bush",
            description: label("A broad canopy of green leaves now stretches over a thick trunk.",
              "מעל גזע עבה נפרשת עכשיו צמרת רחבה של עלים ירוקים."),
          },
        ],
        echo: {
          a: line("A tree like the ones the women planted.", "עץ כמו העצים שנטעו הנשים."),
          b: line("A seed that small can grow this tall.", "מזרע קטן כל כך יכול לצמוח עץ גבוה כל כך."),
          c: line("The little pot would never hold this tree now!", "עכשיו כבר אין מקום לעץ הזה בעציץ הקטן!"),
        },
      }),
    scene("p10", "PLforest",
      line("The women sold young trees to help feed their families. Millions of trees grew. Forests spread and rivers flowed again. Across Africa, others heard what the women had done.",
        "הנשים מכרו שתילים ובכסף קנו אוכל למשפחותיהן. מיליוני עצים צמחו. היערות התרחבו והנהרות שבו לזרום. ברחבי אפריקה שמעו עוד אנשים על מעשיהן."),
      label("Small groups of trees form the outline of Africa.", "קבוצות עצים יוצרות את קווי המתאר של אפריקה.")),
    scene("p11", "PLportrait",
      line("Wangari Maathai received the Nobel Peace Prize for her work. She was the first African woman to receive it.",
        "ואנגרי מאטאיי קיבלה את פרס נובל לשלום על פועלה. היא הייתה האישה הראשונה מאפריקה שזכתה בו."),
      label("A ring of trees frames Wangari’s portrait. She wears a blue headwrap with yellow flowers.",
        "מעגל עצים מקיף את דיוקנה של ואנגרי. על ראשה מטפחת כחולה עם פרחים צהובים.")),
    scene("p12", "PLmemory",
      line("Wangari died in twenty eleven. The trees kept growing.", "ואנגרי מתה בשנת אלפיים ואחת עשרה. העצים המשיכו לגדול."),
      label("A spreading tree stands above a row of leaves.", "עץ רחב ניצב מעל שורת עלים."),
      {
        echo: {
          a: line("Think of all those hands that planted them.", "אפשר לדמיין את כל הידיים שנטעו אותם."),
          b: line("Each tree began with a seed.", "כל עץ התחיל בזרע."),
          c: line("Some once fitted into little pots.", "כמה מהם גדלו פעם בעציצים קטנים."),
        },
        overlays: [layer("butterfly", .657, .186, .112, 289 / 231, { motion: "settle" })],
        artStates: [{
          id: "butterfly", overlays: ["butterfly"], cue: { atFraction: .69 }, silentAfterMs: 2900,
          description: label("A blue and yellow butterfly hovers above the tree.", "פרפר כחול וצהוב מרחף מעל העץ."),
        }],
        closing: line("When we see a beautiful tree, we can remember Wangari.", "כשנראה עץ יפה, נוכל להיזכר בואנגרי."),
      }),
  ],
  decision: {
    pageId: "p8",
    choices: [
      {
        id: "a", type: "hard", label: label("Read on", "להמשיך בסיפור"), sound: "page-2",
        branch: [scene("p8a", "PLworkers",
          line("One woman held a young tree. Another opened the soil. Small trees went into the ground, one by one.",
            "אישה אחת החזיקה שתיל. אחרת חפרה באדמה. שתילים נכנסו לאדמה, בזה אחר זה."),
          label("Two women with a sapling and a spade. Little trees fill their silhouettes.",
            "שתי נשים עם שתיל ואת חפירה. עצים קטנים ממלאים את דמויותיהן."))],
      },
      {
        id: "b", type: "easy", label: label("Look at the seeds", "להתבונן בזרעים"), sound: "pillow-2",
        branch: [scene("p8b", "PLnursery",
          line("Look at the seeds. A little hook. A long, thin grain.", "הנה הזרעים. אחד דומה לקרס קטן. אחר ארוך ודק."),
          label("Two groups of seeds sit above a row of seedlings.", "שתי קבוצות זרעים מעל שורת שתילים."),
          {
            overlays: [
              layer("seeds", .383, .49, .245, 269 / 235, { showWhen: { item: "left", done: false } }),
              { ...layer("seeds", .615, .502, .245, 269 / 235, { showWhen: { item: "right", done: false } }), id: "other-seeds", rotate: 145 },
              layer("plant", .383, .56, .336, 96 / 173, { showWhen: { item: "left", done: true }, motion: "settle" }),
              layer("seedling", .615, .56, .302, 117 / 179, { showWhen: { item: "right", done: true }, motion: "settle" }),
            ],
            repair: {
              promptLabel: label("Touch each group of seeds", "לגעת בכל קבוצת זרעים"),
              items: [
                { id: "left", x: .383, y: .362, label: label("Seeds on the left", "הזרעים משמאל"), sound: "pillow-1", line: line("A shoot.", "נבט.") },
                { id: "right", x: .615, y: .37, label: label("Seeds on the right", "הזרעים מימין"), sound: "pillow-3", line: line("Green leaves.", "עלים ירוקים.") },
              ],
              textAfter: line("In time, each pot holds a seedling.", "עם הזמן צומח בכל עציץ שתיל."),
            },
          })],
      },
      {
        id: "c", type: "third", label: label("Visit the nursery", "לבקר במשתלה"), sound: "bush",
        branch: [scene("p8c", "PLpots",
          line("A nursery is a place for plants to grow. Can you spot the tallest seedling? Even that one still fits in a pot.",
            "משתלה היא מקום שבו מגדלים צמחים. איפה השתיל הכי גבוה? אפילו לו עוד יש מקום בעציץ."),
          label("A cluster of pots holds young trees of different heights. The tallest is at the back.",
            "בעציצים צומחים עצים צעירים בגבהים שונים. הגבוה מכולם נמצא מאחור."))],
      },
    ],
  },
  rejoinPageId: "p9",
  parent: {
    knows: label("Wangari Maathai’s life connects the time a tree takes to grow with the work of many people.",
      "סיפור חייה של ואנגרי מאטאיי קושר בין הזמן הדרוש לעץ לצמוח לבין עבודתם של אנשים רבים."),
    whyNow: label("A seed and a mature tree are easy to see. The years and the people between them are harder to picture.",
      "קל לראות זרע ועץ בוגר. קשה יותר לדמיין את השנים ואת האנשים שביניהם."),
    together: label("Pause between the roots and the canopy. What might have happened in the years between those pictures?",
      "עצרו בין השורשים לצמרת. מה קרה אולי בשנים שעברו בין שתי התמונות?"),
    tomorrow: label("Return to one tree on a familiar walk. Find the edge of its shade and look for the youngest leaf.",
      "חזרו לעץ אחד במסלול הליכה מוכר. מצאו היכן נגמר הצל שלו וחפשו את העלה הצעיר ביותר."),
    askAfter: line("Who helped a seed become a forest?", "מי עזר לזרע להפוך ליער?"),
    sourceNote: label("Based on A Tiny Seed from Book Dash. The close looks at seeds and the nursery are new. Wangari Maathai received the Nobel Peace Prize in 2004 and died in 2011.",
      "על פי הספר של Book Dash. ההתבוננות בזרעים ובמשתלה נוספה בעיבוד. ואנגרי מאטאיי זכתה בפרס נובל לשלום בשנת 2004 ומתה בשנת 2011."),
  },
};
