/** The Best Thing Ever. The builder is always Muzi, and the gift is always his. */
import type { Book } from "../types";
import { credits, illustrations, label, layerFor, line, scene } from "./bookDash";

const id = "best-thing-ever";
const source = "https://bookdash.org/books/the-best-thing-ever/";
const layer = layerFor(id);
const invitation = line("How can Muzi build without his toys?", "איך יבנה מוזי בלי הצעצועים שלו?");

export const bestThingEverPlates = illustrations(id, 1152, {
  PLtower: {}, PLblocks: {}, PLblanket: {}, PLbridge: {},
  PLtoys: { window: { cx: .39 } }, PLcart: {}, PLidea: {}, PLroad: { window: { cx: .43 } },
  PLriver: {
    window: { cx: .56 },
    focus: {
      a: { x: 0, y: .11, w: .70, h: .82 },
      b: { x: .412, y: 0, w: .436, h: .412 },
      c: { x: .397, y: .506, w: .358, h: .433 },
    },
  },
  PLfinds: {}, PLdoorway: {}, PLkitchen: {}, PLgogo: {}, PLhouse: { light: "golden" },
});

export const bestThingEver: Book = {
  id,
  title: label("The Best Thing Ever", "הדבר הכי נפלא בעולם"),
  coverLine: label(invitation.en, invitation.he.m),
  sourceRef: source,
  credits: credits(source, label(
    "The Best Thing Ever. Written by Melissa Fagan, illustrated by Lauren Nel, designed by Stefania Origgi and edited by Helen Moffett.",
    "The Best Thing Ever. כתיבה Melissa Fagan, איורים Lauren Nel, עיצוב Stefania Origgi ועריכה Helen Moffett.",
  )),
  knowledge: "Without his toy box, a builder can still see what a stick might become.",
  childRole: "CAST — Muzi builds. The reader can listen to the materials he finds.",
  additions: ["The pauses to explore sticks or leaves and their sounds.", "The glimpse of each found material on the finished house."],
  ageBand: "4–6", ageBands: ["48m", "60m", "6-8y"],
  review: { status: "editorial + native Hebrew review pending", since: "2026-12-13" },
  cover: scene("cover", "PLtower", invitation,
    label("Wooden blocks balance in a tall, wobbly tower.", "מגדל גבוה ומתנדנד של קוביות עץ.")),
  pages: [
    scene("p1", "PLblocks",
      line("Up, up, up. Muzi puts the last block on top. A fine tower! But the best thing ever? Not yet.",
        "עוד קובייה ועוד אחת. מוזי מניח את האחרונה למעלה. איזה מגדל! אבל הדבר הכי נפלא בעולם? עוד לא."),
      label("Muzi looks up. His tower is much taller than he is.", "מוזי מביט למעלה. המגדל גבוה ממנו בהרבה."),
      { overlays: [layer("muzi", .658, .821, .282, 201 / 232)] }),
    scene("p2", "PLblanket",
      line("He built a tent for his toys. Everyone fit inside. Then, flump! Down came the blanket.",
        "הוא בנה אוהל לצעצועים. היה מקום לכולם. ואז, פוף! השמיכה נפלה."),
      label("Muzi and his animals under a blue blanket. Below, the tent has fallen flat.",
        "מוזי והחיות שלו מתחת לשמיכה כחולה. למטה האוהל קרס."),
      { overlays: [layer("shelter", .5, .566, .50, 592 / 455)] }),
    scene("p3", "PLbridge",
      line("Yesterday he built a bridge. Along came the mice. Crack! A good bridge. The best? Not yet.",
        "אתמול הוא בנה גשר. העכברים עלו עליו. קראק! גשר מוצלח. הכי נפלא בעולם? עוד לא."),
      label("The bridge dips in the middle. One toy mouse is in the air.", "הגשר נשבר באמצע. עכבר צעצוע אחד באוויר.")),
    scene("p4", "PLtoys",
      line("Today Muzi is going to see his granny, Gogo. His toys stay here. Muzi looks back. What can he build now?",
        "היום מוזי נוסע לבקר את סבתא גוֹגוֹ. הצעצועים נשארים בבית. מוזי מביט לאחור. מה יוכל לבנות עכשיו?"),
      label("Sunlight crosses Muzi’s dark room and falls on a box of toys.", "פס אור חוצה את החדר החשוך ונופל על ארגז הצעצועים.")),
    scene("p5", "PLcart",
      line("At the bus stop, Mum shows him a cart. Pans and tins and tyres, piled high! A tower on wheels!",
        "בתחנה אמא מראה לו עגלה. מחבתות, פחיות וצמיגים נערמים לגובה. מגדל על גלגלים!"),
      label("A man pushes a cart piled high with old things. Muzi and Mum watch.", "איש דוחף עגלה עמוסה בחפצים ישנים. מוזי ואמא מסתכלים."),
      { overlays: [layer("bus-stop", .56, .968, .321, 345 / 425)] }),
    scene("p6", "PLidea",
      line("Through the bus window Muzi spots a cloud. A roof. A door. Oh! Now he knows what to build.",
        "מבעד לחלון האוטובוס מוזי מבחין בענן. גג. דלת. אה! עכשיו הוא יודע מה לבנות."),
      label("Muzi lifts a finger towards a cloud shaped like a house.", "מוזי מצביע על ענן בצורת בית."),
      { overlays: [layer("window", .5, .866, .732, 1)] }),
    scene("p7", "PLroad",
      line("On the road to Gogo’s, Muzi finds round things. Square things. Long things. Short things.",
        "בדרך לגוגו מוזי מוצא דברים עגולים. מרובעים. ארוכים. קצרים."),
      label("A winding road curls around cardboard tubes and a little yellow box.", "הכביש מתפתל סביב גלילי קרטון וקופסה צהובה קטנה.")),
    scene("p8", "PLriver",
      line("By the river, sticks and leaves! Shall we listen to them or follow Muzi?",
        "ליד הנהר יש מקלות ועלים! נקשיב להם או נמשיך עם מוזי?"),
      label("A footpath bends around a brown leaf. A forked twig lies above the path.",
        "שביל עפר מתעקל סביב עלה חום. מעל לשביל מונח ענף מפוצל.")),
    scene("p9", "PLdoorway",
      line("“Muzi! We’re here!” Gogo is waiting at the door.", "״מוזי! הגענו!״ גוגו מחכה בפתח הבית."),
      label("Mum and Muzi carry bags to a small house. Gogo peeks out.", "אמא ומוזי נושאים שקיות אל בית קטן. גוגו מציצה החוצה."),
      {
        overlays: [layer("door", .5, .797, .594, 788 / 642)],
        echo: {
          a: line("His little bag is full.", "השקית הקטנה שלו מלאה."),
          b: line("His sticks knock together. Tok, tok.", "המקלות שלו מקישים זה בזה. טוק, טוק."),
          c: line("His leaves whisper inside the bag.", "העלים שלו מרשרשים בשקית."),
        },
      }),
    scene("p10", "PLkitchen",
      line("Gogo stirs. Mum rolls. They’re baking for the hungry travellers. And Muzi? Tap, tap, tap.",
        "גוגו מערבבת. אמא מרדדת. הן אופות לנוסעים הרעבים. ומוזי? טק, טק, טק."),
      label("Gogo mixes dough while Mum holds a rolling pin.", "גוגו מערבבת בצק ואמא מחזיקה מערוך."),
      {
        overlays: [layer("builder", .577, .949, .322, 249 / 271)],
        artStates: [{
          id: "building", cue: { atFraction: .72 }, silentAfterMs: 2600, sound: "wood-1", overlays: ["builder"],
          description: label("Below the table, Muzi bends over a tiny pile of leaves and buttons.",
            "מתחת לשולחן מוזי רוכן מעל ערמה זעירה של עלים וכפתורים."),
        }],
      }),
    scene("p11", "PLgogo",
      line("“Gogo! I built you a house!” Gogo laughs. “Oh, Muzi! It’s the best thing ever!”",
        "״גוגו! בניתי לך בית!״ גוגו צוחקת. ״אוי, מוזי! זה הדבר הכי נפלא בעולם!״"),
      label("Gogo kneels to take a tiny house from Muzi’s hands.", "גוגו כורעת כדי לקבל מידיו של מוזי בית קטנטן."),
      { overlays: [layer("gift", .5, .81, .62, 530 / 457)] }),
    scene("p12", "PLhouse",
      line("A door made of sticks. Buttons along the roof.", "דלת ממקלות. שורת כפתורים לאורך הגג."),
      label("The little house has a yellow window, a button trim and leaves tucked under sticks.",
        "לבית הקטן חלון צהוב, קישוט מכפתורים ועלים תחובים מתחת למקלות."),
      {
        echo: {
          a: line("There’s the little yellow box, now a window!", "והנה הקופסה הצהובה הקטנה. עכשיו היא חלון!"),
          b: line("Those sticks hold the roof in place.", "המקלות האלה מחזיקים את הגג."),
          c: line("Those leaves are part of the roof!", "העלים האלה הם חלק מהגג!"),
        },
        closing: line("“Gogo, there are toys everywhere! Look what I made!”", "״גוגו, יש צעצועים בכל מקום! תראי מה הכנתי!״"),
      }),
  ],
  decision: {
    pageId: "p8",
    choices: [
      {
        id: "a", type: "hard", label: label("Read on", "להמשיך בסיפור"), sound: "page-1",
        branch: [scene("p8a", "PLfinds",
          line("A twig. A leaf. A handful of buttons. Muzi takes them all along.", "ענף. עלה. חופן כפתורים. מוזי לוקח את כולם איתו."),
          label("A twig and a golden leaf above a trail of bright buttons.", "ענף ועלה זהוב מעל שובל כפתורים צבעוניים."),
          { overlays: [layer("twig", .5, .278, .163, 318 / 107), layer("leaf", .5, .641, .343, 192 / 229)] })],
      },
      {
        id: "b", type: "easy", label: label("Tap the sticks", "להקיש במקלות"), sound: "wood-1",
        branch: [scene("p8b", "PLfinds",
          line("A crooked stick. A straighter stick. How do they sound?", "מקל עקום. מקל ישר יותר. איך הם נשמעים?"),
          label("Two brown sticks, one above the other, with buttons below.", "שני מקלות חומים זה מעל זה. למטה מונחים כפתורים."),
          {
            overlays: [
              layer("twig", .50, .329, .185, 318 / 107, { showWhen: { item: "bend", done: false } }),
              layer("stick", .50, .616, .176, 285 / 91, { showWhen: { item: "long", done: false } }),
              { ...layer("twig", .50, .389, .185, 318 / 107, { showWhen: { item: "bend", done: true }, motion: "settle" }), id: "bent-rest" },
              { ...layer("stick", .50, .535, .176, 285 / 91, { showWhen: { item: "long", done: true }, motion: "settle" }), id: "long-rest" },
            ],
            repair: {
              promptLabel: label("Tap each stick", "להקיש בכל מקל"),
              items: [
                { id: "bend", x: .5, y: .248, sound: "wood-2", label: label("Crooked stick", "מקל עקום"), line: line("Tok!", "טוק!") },
                { id: "long", x: .5, y: .545, sound: "wood-3", label: label("Long stick", "מקל ארוך"), line: line("Tak!", "טק!") },
              ],
              textAfter: line("Side by side. These will do.", "זה לצד זה. בדיוק מה שצריך."),
            },
          })],
      },
      {
        id: "c", type: "third", label: label("Rustle the leaves", "לרשרש בעלים"), sound: "bush",
        branch: [scene("p8c", "PLfinds",
          line("One leaf, soft and yellow. What’s that rustling beside it?", "עלה אחד, רך וצהוב. מה מרשרש לידו?"),
          label("A yellow leaf with pointed edges above the buttons.", "עלה צהוב ומשונן מעל הכפתורים."),
          {
            overlays: [layer("leaf", .43, .58, .36, 192 / 229), layer("little-leaf", .608, .602, .288, 95 / 179, { motion: "swing" })],
            artStates: [{
              id: "rustle", overlays: ["little-leaf"], cue: "audioEnd", silentAfterMs: 0, waitForTap: true, sound: "bush",
              description: label("A smaller brown leaf joins the yellow one.", "עלה חום קטן מצטרף לעלה הצהוב."),
            }],
          })],
      },
    ],
  },
  rejoinPageId: "p9",
  parent: {
    knows: label("Muzi’s toys stay at home. His idea of what a toy can be changes on the journey.",
      "הצעצועים של מוזי נשארים בבית. בדרך משתנה הרעיון שלו על מה יכול להיות צעצוע."),
    whyNow: label("A child who misses a familiar toy may need a moment for that feeling before looking around.",
      "כשמתגעגעים לצעצוע מוכר, לפעמים צריך רגע להרגיש את הגעגוע לפני שמסתכלים מסביב."),
    together: label("Pause at the cloud. Let a finger trace Muzi’s idea before the next page.",
      "עצרו ליד הענן. אפשר לעקוב באצבע אחרי הרעיון של מוזי לפני שמדפדפים."),
    tomorrow: label("Put an empty box and a folded cloth on the floor. Wait to see what the cloth becomes.",
      "הניחו על הרצפה קופסה ריקה ובד מקופל. חכו לראות למה יהפוך הבד."),
    askAfter: line("What would you make a window from?", "ממה אפשר להכין חלון?"),
    sourceNote: label("An interactive adaptation of The Best Thing Ever from Book Dash. The sounds beside the river are new. Muzi’s gift to Gogo is from the original.",
      "עיבוד אינטראקטיבי לסיפור של Book Dash. הצלילים ליד הנהר נוספו בעיבוד. המתנה של מוזי לגוגו מופיעה במקור."),
  },
};
