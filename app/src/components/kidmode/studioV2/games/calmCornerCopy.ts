/** Calm Builder (the Game Cut) words. Aya hosts as narrator: her lines describe
 *  what happens and never speak as her ("I", "my"), never judge, and stay short.
 *  Hebrew is gender-free (plural and impersonal forms). The tile, intro and
 *  finish words of the rest of the Studio (studioCopy, studioGameVoice) are
 *  unchanged. `things` names what the picture shows: the saved ids `panda` and
 *  `basket` are the toy box's felt mouse and felt ball. */
export const CALM_CORNER_COPY = {
  en: {
    title: "Calm Builder", instruction: "Tap a thing. It hops into your corner.",
    room: "Your corner", tray: "Things for your corner", spot: "Spot", aya: "Aya",
    things: { cushion: "Cushion", plant: "Plant", books: "Notebook", lamp: "Lamp", blanket: "Rug", panda: "Toy mouse", flowers: "Flower", basket: "Ball" },
    scene: "Change the place", scenes: { treehouse: "Glass room", garden: "Garden", sky: "In the clouds" },
    light: "Change the light", lights: { day: "Daylight", evening: "Evening", night: "Starlight" },
    undo: "Undo", away: "Put it away", open: "Open my corner", done: "My corner is ready",
    say: {
      hello: "Tap a thing. It hops in.",
      placed: "In it goes. Another one?",
      pickedUp: "Now tap a spot to move it.",
      full: "Every spot is taken.",
      away: "Back in the tray.",
      scene: "A new place for the corner.",
      light: "The light fills the whole room.",
      kept: "The corner, just as it was.",
      poke: "Aya sniffs the new things.",
    },
    fullToast: "Your corner is full",
    finish: "A corner of your own", share: "If you like, tell a grown-up what you would put in a real corner.",
    again: "Play again", home: "Home",
  },
  he: {
    title: "בונים פינה נעימה", instruction: "נוגעים בדבר, והוא קופץ לפינה.",
    room: "הפינה שלך", tray: "דברים לפינה שלך", spot: "מקום", aya: "איה",
    things: { cushion: "כרית", plant: "עציץ", books: "מחברת", lamp: "מנורה", blanket: "שטיח", panda: "עכבר צעצוע", flowers: "פרח", basket: "כדור" },
    scene: "להחליף מקום", scenes: { treehouse: "חדר זכוכית", garden: "גינה", sky: "בין העננים" },
    light: "להחליף אור", lights: { day: "אור יום", evening: "שעת ערב", night: "אור כוכבים" },
    undo: "לבטל את הפעולה", away: "להחזיר למגש", open: "לפתוח את הפינה שלי", done: "הפינה שלי מוכנה",
    say: {
      hello: "נוגעים בדבר, והוא קופץ פנימה.",
      placed: "נכנס! עוד משהו?",
      pickedUp: "עכשיו נוגעים במקום כדי להזיז.",
      full: "כל המקומות תפוסים.",
      away: "חזרה למגש.",
      scene: "מקום חדש לפינה.",
      light: "האור ממלא את כל החדר.",
      kept: "הפינה, בדיוק כמו שהייתה.",
      poke: "איה מרחרחת את הדברים החדשים.",
    },
    fullToast: "הפינה שלך מלאה",
    finish: "פינה משלך", share: "אם מתחשק, אפשר לספר למבוגר מה כדאי לשים בפינה אמיתית.",
    again: "לשחק שוב", home: "הביתה",
  },
} as const;
