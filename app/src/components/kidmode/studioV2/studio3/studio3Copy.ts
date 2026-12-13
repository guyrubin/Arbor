/** Kids Studio 3.0 copy, English and Hebrew (both first-class). Short, spoken, no score words. */
import type { Studio3RoomId } from "../../../../lib/studio3Art";
import type { GarageAddon, GarageOutcome, GarageWheels } from "./garageRules";
import type { GarageDrawerBeat, GarageSpotKey } from "./ChaosGarage";
import type { Studio3ContinueKind } from "./studio3Continue";

type Lang = "en" | "he";

export interface Studio3Copy {
  hello: (name: string | null) => string;
  rooms: Record<Studio3RoomId, { title: string; host: string }>;
  /** The home's place cards: what a child finds inside, a few words, no count. */
  tags: Record<Studio3RoomId, string>;
  /** The home's "everything" card under the places (opens All games). */
  allTag: string;
  /** The dock's words. `read` is the books' one name, equal to the library's title (kidBooks.title);
   *  My creations is studioCopy(lang).collection (KS3-I A4: one name per destination). */
  dock: { play: string; read: string; all: string; close: string };
  whereTo: string;
  /** KS-Studio §3: the valley's header after Sprout's hand-over already said hello ("Where to?"). */
  mapTitle: string;
  /** The plan rail's short book button (its full name, "Open my book", is the button's accessible name). */
  planBook: string;
  planInvite: string;
  makeTitle: string;
  roomTune: string;
  unavailable: string;
  playThis: (title: string) => string;
  /** Stream G (BP H6): the home's one "today" card when it holds a confirmed creation. No "saved"
   *  word: the card appears only after the creation was read back. */
  today: { continueTitle: string; continueGo: string; waiting: Record<Studio3ContinueKind, string> };
  /** Stream G (checklist #4): Sprout's one rotating hint on the home, with "Take me". Short (about
   *  28 characters), so two lines beside "Take me" hold it on a 360 px phone. */
  sprout: { rooms: Record<Studio3RoomId, string>; quest: string };
  /** Checklist #19: the mark on a room pin whose souvenir the child has earned. */
  kept: string;
  toyLines: string[];
  /** Stream F (KS3): every room's own host lines, first = `rooms[room].host` (the arrival line);
   *  the rest are for the host to rotate through (wired by the rooms stream). */
  roomLines: Record<Studio3RoomId, readonly string[]>;
  /** Stream F (KS3): each toy spot's own lines, keyed by spot key (studio3Rooms), so a pad in
   *  the Sound Workshop never says a Toybox line. Rotate per tap. */
  spotLines: Record<string, readonly string[]>;
  /** Checklist #17: a room where nothing fits this child (age, language, Sneak switch) says so
   *  kindly; `toys` when the room still has toys to touch, `bare` when it has none. */
  /** garage / books: a room with no activity for this child, only that door (P0, 6 Dec). */
  emptyRoom: { toys: string; bare: string; garage: string; books: string };
  spotNames: Record<string, string>;
  /** B-KID-180: each toy's own line (the Sound Workshop instruments name their note). */
  toySays: Record<string, string>;
  look: { left: string; right: string };
  garage: {
    title: string; door: string; wheels: string; wind: string; addon: string; undo: string; testDrive: string; go: string; ready: string;
    mission: string; missionDone: string; tryAgain: string; backToRoom: string; carAlt: string;
    wheelNames: Record<GarageWheels, string>; addonNames: Record<GarageAddon, string>;
    tip: Record<GarageOutcome, string>; result: Record<GarageOutcome, { title: string; line: string }>;
    secret: string; keepLater: string;
    /** G1: the garage plate's objects (names for the reading parent, lines the guide says;
     *  they rotate per touch) and the bench drawer's three beats. */
    spotNames: Record<GarageSpotKey, string>;
    spotLines: Record<Exclude<GarageSpotKey, "benchDrawer">, readonly string[]>;
    drawer: Record<GarageDrawerBeat, string>;
  };
  /** One place model (Stream C): the valley's name as a Back destination. */
  nav: { home: string };
}

const EN: Studio3Copy = {
  hello: (name) => (name ? `Hi ${name}!` : "Hi there!"),
  rooms: {
    toybox: { title: "Toybox Mayhem", host: "Everything here moves. Try it!" },
    story: { title: "Story Stage", host: "Pick a story and put on a show!" },
    sound: { title: "Sound Workshop", host: "Tap the pads, then play the drum!" },
    trail: { title: "Mystery Trail", host: "Something is hiding. Shall we look?" },
    cozy: { title: "Cozy World", host: "Let’s make this your room." },
  },
  tags: { toybox: "Build, race and tinker", story: "Stories, shows and boats", sound: "Drums, pads and music", trail: "Puzzles, clues and rescues", cozy: "Calm corners to make yours" },
  allTag: "Every game in one place",
  dock: { play: "Let’s play", read: "My books", all: "All games", close: "Close" },
  whereTo: "Where shall we go?",
  mapTitle: "Where to?",
  planBook: "My book",
  planInvite: "Want to read our plan?",
  makeTitle: "Make",
  roomTune: "Play the room tune",
  unavailable: "Unavailable now",
  playThis: (title) => `Play ${title}`,
  today: {
    continueTitle: "Continue my creation", continueGo: "Continue",
    waiting: { corner: "My little world is waiting.", melody: "My tune is waiting.", dance: "My dance is waiting.", textile: "My cloth is waiting.", bottle: "My bottle is waiting." },
  },
  sprout: {
    rooms: {
      toybox: "The toys are wide awake!",
      story: "Story Stage is ready!",
      sound: "Let’s make some music!",
      trail: "Something hides on the trail.",
      cozy: "Rest a while in Cozy World.",
    },
    quest: "Your cozy corner waits.",
  },
  kept: "Kept",
  toyLines: ["Boing! Again?", "Surprise!", "Crash! Stack it again?", "Zoom!", "Hear the gears?"],
  spotNames: { ball: "Ball", "pad-amber": "Amber pad", "pad-blue": "Blue pad", "pad-violet": "Violet pad", xylophone: "Xylophone", flapbook: "Flappy book", rockboat: "Rocking boat", feltCrown: "Crown", drumtoy: "Little drum", chimes: "Chimes", maracas: "Maracas", butterfly: "Butterfly", sailboat: "Sailboat", magnifier: "Magnifying glass", cloud: "Cloud", horse: "Rocking horse", teacup: "Teacup",
    window: "Window", throw: "Stitched blanket", shelf: "Shelf", calm: "Teal cushion", "cushion-amber": "Orange cushion", "cushion-blue": "Blue cushion", bottles: "Little bottles", glassShelf: "Glass shelf" },
  toySays: {
    ball: "Boing! Again?", "pad-amber": "Plink! The star harp.", "pad-blue": "Boom! The drum.", "pad-violet": "Ting! The chimes.",
    xylophone: "Ding! Tap again and it climbs.", drumtoy: "Rat-a-tat!", chimes: "Ting-a-ling!", maracas: "Shake, shake, shake!",
    flapbook: "Flap, flap! What’s inside?", rockboat: "The boat rocks to and fro.", feltCrown: "A crown for the show!",
    butterfly: "Flutter, flutter!", sailboat: "Wind in the sail!", magnifier: "Look closer… a clue?",
    cloud: "So soft and puffy.", horse: "Giddy-up!", teacup: "Tea for two?",
    "cushion-amber": "So soft! A cushion to sit on.", "cushion-blue": "Boing! A bouncy cushion.", bottles: "Clink, clink! Three little bottles.",
  },
  roomLines: {
    toybox: ["Everything here moves. Try it!", "Tap a toy. What does it do?", "The toys are wide awake today."],
    story: ["Pick a story and put on a show!", "The curtain is ready. Who comes on stage?", "Books, boats and clay. Where shall we start?"],
    sound: ["Tap the pads, then play the drum!", "Every pad sings its own note.", "Can you make a little tune?"],
    trail: ["Something is hiding. Shall we look?", "Footprints! Where do they go?", "Look behind the bush, and under the bridge."],
    cozy: ["Let’s make this your room.", "Touch the window, shelf, blanket or teal cushion to make something.", "A quiet room. Let’s make something slowly."],
  },
  spotLines: {
    ball: ["Boing! Again?", "Bounce, bounce!", "Where will it roll?"],
    "pad-amber": ["Plink! The star harp.", "One little string!"],
    "pad-blue": ["Boom! The drum.", "Boom! Now the violet one?"],
    "pad-violet": ["Ting! The chimes.", "Ting! Try all three in a row."],
    bridge: ["Tiptoe over the bridge. Now freeze!", "Soft paws… stop!"],
    flapbook: ["Flap, flap! The book wants to fly.", "Shh. It’s reading to itself."],
    rockboat: ["Rock-a-bye, little boat.", "Whoosh! A wave!"],
    feltCrown: ["A crown! Who wears it today?", "Spin, crown, spin!"],
    drumtoy: ["Boom! A little drum.", "Boom-boom! Again?"],
    chimes: ["Ting-a-ling! Can you hear the wind?", "The chimes are singing."],
    maracas: ["Shake, shake, shake!", "Cha-cha-cha!"],
    xylophone: ["Ding! Tap again and it climbs.", "Higher! Can you climb all the bars?"],
    butterfly: ["Flutter, flutter. Hello, butterfly!", "Where will it land?"],
    sailboat: ["Sail away, little boat!", "The wind pushes the sail."],
    magnifier: ["Look closer. What’s tiny here?", "Everything looks big now!"],
    cloud: ["A soft cloud. Puff!", "Is it going to rain?"],
    horse: ["Giddy-up, little horse!", "Rock, rock, gallop!"],
    teacup: ["A teacup. Tea for two?", "Clink! Careful, it’s warm."],
    // A2-11 (KS-08, KS-05-Worlds): the Cozy World objects that open the makers, and Bottle Lab's glass shelf.
    window: ["Turn the year outside the window.", "Sun, rain or snow? Let’s look outside."],
    throw: ["Stitch a cloth, and it becomes the rug.", "A soft stitched blanket. Let’s stitch one!"],
    shelf: ["Mend a bowl with gold, and it sits on this shelf.", "Gold makes a crack shine."],
    calm: ["A calm, soft spot. Let’s make a quiet corner.", "Slow and soft. A corner of our own."],
    "cushion-amber": ["So soft! A cushion to sit on.", "Plop! A squishy seat."],
    "cushion-blue": ["Boing! A bouncy cushion.", "Sink in slowly."],
    bottles: ["Clink, clink! Three little bottles.", "Bottles get made in the Toybox, on the glass shelf."],
    glassShelf: ["Coloured glass! Let’s make a bottle that glows.", "Clink! The glass catches the light."],
  },
  emptyRoom: { toys: "Play with the toys here, or let’s visit another room.", bare: "This room is getting ready for you. Shall we visit another one?", garage: "Chaos Garage is open. Build a car and take it for a drive!", books: "The bookshelf is ready. Pick a story to read!" },
  look: { left: "Look left", right: "Look right" },
  garage: {
    title: "Chaos Garage", door: "Chaos Garage", wheels: "Wheels", wind: "Wind it", addon: "Add-on", undo: "Undo", testDrive: "Test drive!", go: "Go!", ready: "Ready?",
    mission: "Mission: fly over the water", missionDone: "You flew over the water!", tryAgain: "Try again", backToRoom: "Back to the toybox", carAlt: "Your rover",
    wheelNames: { big: "Big wheels", small: "Small wheels", bouncy: "Bouncy wheels" },
    addonNames: { wing: "Wing", bumper: "Bumper", flag: "Flag" },
    tip: { short: "Wind it more, or try big wheels!", boing: "The bumper bounces off the ramp!", jump: "That one could fly!", splash: "No wing… splash?", loop: "Something secret might happen…" },
    result: {
      short: { title: "Needs more wind!", line: "Wind it three times, or pick big wheels." },
      boing: { title: "Boing!", line: "The bumper bounced off the ramp. A wing can fly over the water." },
      jump: { title: "Over the water!", line: "There’s one more secret. What do bouncy wheels do?" },
      splash: { title: "Splash!", line: "Into the water! A wing, or more wind, would help." },
      loop: { title: "Secret loop!", line: "You found the Garage secret." },
    },
    secret: "Secret! The ball bounced into the garage.",
    keepLater: "Keeping cars comes later.",
    spotNames: { rollDoor: "Garage door", skyWindow: "Window", hangingPlant: "Plant", toolBoard: "Tool board", partBins: "Little drawers", benchDrawer: "Bench drawer" },
    spotLines: {
      rollDoor: ["Rattle-rattle! The big door rolls.", "The valley is right outside!"],
      skyWindow: ["A sunny day for a test drive.", "Knock knock! Hello, valley."],
      hangingPlant: ["The plant waves hello!", "Swish! Leaves everywhere."],
      toolBoard: ["Clink! The spanners swing.", "Every tool has its own hook."],
      partBins: ["Nuts and bolts. Tiny ones!", "Clatter, clatter!"],
    },
    drawer: { rattle: "Rattle… something is in this drawer.", spring: "A spare spring! Rover is wound all the way.", sock: "Only an old sock left. Who put that here?" },
  },
  nav: { home: "Home" },
};

const HE: Studio3Copy = {
  hello: (name) => (name ? `היי ${name}!` : "היי!"),
  rooms: {
    toybox: { title: "בלגן בארגז הצעצועים", host: "הכול כאן זז. נסו!" },
    story: { title: "במת הסיפור", host: "בחרו סיפור ותעלו הצגה!" },
    sound: { title: "סדנת הצלילים", host: "הקישו על הכריות, ואז על התוף!" },
    trail: { title: "שביל התעלומה", host: "משהו מסתתר. נחפש?" },
    cozy: { title: "העולם הנעים", host: "בואו נעשה את החדר שלכם." },
  },
  tags: { toybox: "בונים, מרוצים ומתקנים", story: "סיפורים, הצגות וסירות", sound: "תופים, כריות ומוזיקה", trail: "פאזלים, רמזים והצלות", cozy: "פינות רגועות לעצב" },
  allTag: "כל המשחקים במקום אחד",
  dock: { play: "בואו נשחק", read: "הספרים שלי", all: "כל המשחקים", close: "סגירה" },
  whereTo: "לאן נלך?",
  mapTitle: "לאן הולכים?",
  planBook: "הספר שלי",
  planInvite: "רוצה לקרוא את התוכנית שלנו?",
  makeTitle: "יצירה",
  roomTune: "לנגן את מנגינת החדר",
  unavailable: "לא זמין כרגע",
  playThis: (title) => `לשחק ב${title}`,
  today: {
    continueTitle: "ממשיכים ביצירה שלי", continueGo: "ממשיכים",
    waiting: { corner: "העולם הקטן שלי מחכה.", melody: "המנגינה שלי מחכה.", dance: "הריקוד שלי מחכה.", textile: "הבד שלי מחכה.", bottle: "הבקבוק שלי מחכה." },
  },
  sprout: {
    rooms: {
      toybox: "הצעצועים ערים לגמרי!",
      story: "במת הסיפור מוכנה!",
      sound: "בואו ננגן קצת!",
      trail: "משהו מסתתר בשביל.",
      cozy: "נחים קצת בעולם הנעים.",
    },
    quest: "הפינה הנעימה שלנו מחכה.",
  },
  kept: "שמור אצלי",
  toyLines: ["בוינג! עוד פעם?", "הפתעה!", "בום! לבנות שוב?", "זום!", "שומעים את הגלגלים?"],
  spotNames: { ball: "כדור", "pad-amber": "כרית כתומה", "pad-blue": "כרית כחולה", "pad-violet": "כרית סגולה", xylophone: "קסילופון", flapbook: "ספר מתנפנף", rockboat: "סירה מתנדנדת", feltCrown: "כתר", drumtoy: "תוף קטן", chimes: "פעמונים", maracas: "מרקות", butterfly: "פרפר", sailboat: "סירת מפרש", magnifier: "זכוכית מגדלת", cloud: "ענן", horse: "סוס נדנדה", teacup: "ספל תה",
    window: "חלון", throw: "שמיכה רקומה", shelf: "מדף", calm: "כרית טורקיז", "cushion-amber": "כרית כתומה", "cushion-blue": "כרית כחולה", bottles: "בקבוקונים", glassShelf: "מדף זכוכית" },
  toySays: {
    ball: "בוינג! עוד פעם?", "pad-amber": "פלינק! נבל הכוכב.", "pad-blue": "בום! התוף.", "pad-violet": "טינג! הפעמונים.",
    xylophone: "דינג! עוד הקשה, והצליל עולה.", drumtoy: "טרם-טם-טם!", chimes: "טין-טין-טין!", maracas: "מנערים, מנערים!",
    flapbook: "פלאפ, פלאפ! מה יש בפנים?", rockboat: "הסירה מתנדנדת הלוך ושוב.", feltCrown: "כתר בשביל ההצגה!",
    butterfly: "הפרפר עף!", sailboat: "רוח במפרש!", magnifier: "מסתכלים מקרוב… רמז?",
    cloud: "ענן רך ונפוח.", horse: "דהרו, סוסון!", teacup: "תה לשניים?",
    "cushion-amber": "כמה רך! כרית לשבת עליה.", "cushion-blue": "בוינג! כרית קופצנית.", bottles: "קלינק, קלינק! שלושה בקבוקונים.",
  },
  roomLines: {
    toybox: ["הכול כאן זז. נסו!", "נוגעים בצעצוע. מה הוא עושה?", "הצעצועים ערים היום."],
    story: ["בחרו סיפור ותעלו הצגה!", "המסך מוכן. מי עולה לבמה?", "ספרים, סירות וחימר. במה נתחיל?"],
    sound: ["הקישו על הכריות, ואז על התוף!", "לכל כרית יש צליל משלה.", "נמציא מנגינה קטנה?"],
    trail: ["משהו מסתתר. נחפש?", "עקבות! לאן הן הולכות?", "מציצים מאחורי השיח ומתחת לגשר."],
    cozy: ["בואו נעשה את החדר שלכם.", "נוגעים בחלון, במדף, בשמיכה או בכרית הטורקיז, ויוצרים משהו.", "חדר שקט. יוצרים משהו לאט לאט."],
  },
  spotLines: {
    ball: ["בוינג! עוד פעם?", "קופץ, קופץ!", "לאן הוא יתגלגל?"],
    "pad-amber": ["פלינק! נבל הכוכב.", "מיתר קטן אחד!"],
    "pad-blue": ["בום! התוף.", "בום! ועכשיו הסגולה?"],
    "pad-violet": ["טינג! הפעמונים.", "טינג! מנסים את שלושתן ברצף."],
    bridge: ["חוצים את הגשר על קצות האצבעות וקופאים במקום!", "צועדים בשקט… ועוצרים!"],
    flapbook: ["רפרוף, רפרוף! הספר רוצה לעוף.", "ששש. הוא קורא לעצמו."],
    rockboat: ["נדנדה, נדנדה, סירה קטנה.", "הופה! גל!"],
    feltCrown: ["כתר! למי הכתר היום?", "מסתובב, מסתובב!"],
    drumtoy: ["בום! תוף קטן.", "בום־בום! עוד פעם?"],
    chimes: ["דינג־דנג! שומעים את הרוח?", "הפעמונים שרים."],
    maracas: ["מנערים, מנערים!", "צ׳יק־צ׳יק־צ׳יק!"],
    xylophone: ["דינג! עוד הקשה, והצליל עולה.", "עוד יותר גבוה! מטפסים על כל הקלידים?"],
    butterfly: ["פרפר, פרפר, שלום!", "איפה הוא ינחת?"],
    sailboat: ["הפליגי, סירה קטנה!", "הרוח דוחפת את המפרש."],
    magnifier: ["מסתכלים מקרוב. מה קטן כאן?", "עכשיו הכול נראה גדול!"],
    cloud: ["ענן רך. פוף!", "ירד גשם?"],
    horse: ["הופ הופ, סוס קטן!", "מתנדנדים ודוהרים!"],
    teacup: ["ספל תה. תה לשניים?", "דינג! זהירות, חם."],
    window: ["מסובבים את השנה מחוץ לחלון.", "שמש, גשם או שלג? בואו נציץ החוצה."],
    throw: ["רוקמים בד, והוא נהיה השטיח.", "שמיכה רקומה ורכה. בואו נרקום אחת!"],
    shelf: ["מתקנים קערה בזהב, והיא יושבת על המדף הזה.", "זהב גורם לסדק לנצנץ."],
    calm: ["פינה רכה ורגועה. בואו נבנה פינה שקטה.", "לאט ורך. פינה משלנו."],
    "cushion-amber": ["כמה רך! כרית לשבת עליה.", "פלופ! מושב רך."],
    "cushion-blue": ["בוינג! כרית קופצנית.", "שוקעים לאט לאט."],
    bottles: ["קלינק, קלינק! שלושה בקבוקונים.", "בקבוקים מכינים בארגז הצעצועים, על מדף הזכוכית."],
    glassShelf: ["זכוכית צבעונית! בואו נכין בקבוק שזוהר.", "דינג! הזכוכית תופסת את האור."],
  },
  emptyRoom: { toys: "משחקים כאן עם הצעצועים, או מבקרים בחדר אחר?", bare: "החדר הזה עוד מתכונן בשבילנו. נבקר בחדר אחר?", garage: "מוסך הבלגן פתוח. בונים מכונית ויוצאים לנסיעה!", books: "מדף הספרים מוכן. בוחרים סיפור וקוראים!" },
  look: { left: "להסתכל שמאלה", right: "להסתכל ימינה" },
  garage: {
    title: "מוסך הבלגן", door: "מוסך הבלגן", wheels: "גלגלים", wind: "למתוח", addon: "תוספת", undo: "ביטול", testDrive: "נסיעת מבחן!", go: "נוסעים!", ready: "מוכנים?",
    mission: "משימה: לעוף מעל המים", missionDone: "עפנו מעל המים!", tryAgain: "עוד פעם", backToRoom: "חזרה לארגז הצעצועים", carAlt: "הרובר שלנו",
    wheelNames: { big: "גלגלים גדולים", small: "גלגלים קטנים", bouncy: "גלגלים קופצניים" },
    addonNames: { wing: "כנף", bumper: "פגוש", flag: "דגל" },
    tip: { short: "עוד מתיחה, או גלגלים גדולים!", boing: "הפגוש קופץ מהרמפה!", jump: "זה יעוף!", splash: "בלי כנף… למים?", loop: "משהו סודי קורה…" },
    result: {
      short: { title: "צריך עוד מתיחה!", line: "נסו למתוח שלוש פעמים, או לבחור גלגלים גדולים." },
      boing: { title: "בוינג!", line: "הפגוש קפץ מהרמפה. כנף יכולה לעוף מעל המים." },
      jump: { title: "מעל המים!", line: "יש עוד סוד. מה עושים גלגלים קופצניים?" },
      splash: { title: "שפריץ!", line: "הרובר צלל למים. כנף או עוד מתיחה יעזרו." },
      loop: { title: "לולאה סודית!", line: "מצאנו את הסוד של המוסך." },
    },
    secret: "סוד! הכדור קפץ למוסך.",
    keepLater: "שמירת מכוניות תגיע בהמשך.",
    spotNames: { rollDoor: "דלת המוסך", skyWindow: "חלון", hangingPlant: "עציץ", toolBoard: "לוח הכלים", partBins: "מגירות קטנות", benchDrawer: "מגירת השולחן" },
    spotLines: {
      rollDoor: ["רששש! הדלת הגדולה מתגלגלת.", "העמק ממש בחוץ!"],
      skyWindow: ["יום שמשי לנסיעת מבחן.", "טוק טוק! שלום, עמק."],
      hangingPlant: ["העציץ מנופף לשלום!", "ווש! עלים בכל מקום."],
      toolBoard: ["קלינג! המפתחות מתנדנדים.", "לכל כלי יש וו משלו."],
      partBins: ["ברגים ואומים. זעירים!", "קשקוש, קשקוש!"],
    },
    drawer: { rattle: "רעש… יש משהו במגירה.", spring: "קפיץ רזרבי! רובר מתוח עד הסוף.", sock: "רק גרב ישנה נשארה. מי שם אותה כאן?" },
  },
  nav: { home: "בית" },
};

export function studio3Copy(lang: Lang): Studio3Copy {
  return lang === "he" ? HE : EN;
}
