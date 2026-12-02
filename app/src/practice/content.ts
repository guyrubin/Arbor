import type { AdventureSkill, PracticeDomain } from "../types";

/* Practice Studio content banks (Fall release).
   Curated, deterministic, sandbox-safe: every module works with no API key.
   Age guidance follows typical English acquisition norms (McLeod & Crowe 2018
   cross-linguistic review) and is always framed as "typical range", never as
   a diagnostic threshold. */

/* ---------------- Module A · Speech Coach (Articulation Station port) ---------------- */

export interface SoundEntry {
  id: string;            // display sound, e.g. "s"
  label: string;         // "S as in Sun"
  ipa: string;
  typicalAge: string;    // typical acquisition range, e.g. "by 3–4"
  band: "early" | "middle" | "late";
  cue: string;           // how a parent models the sound
  words: string[];
  sentences: string[];
  storyPrompt: string;   // story-level practice prompt for parent+child
}

export const SOUND_LIBRARY: SoundEntry[] = [
  // Early sounds (typically by ~2–3)
  { id: "p", label: "P as in Pig", ipa: "/p/", typicalAge: "by 2–3", band: "early", cue: "Lips together, then a little puff of air — like blowing out a tiny candle.", words: ["pig", "pan", "pop", "puppy", "apple", "cup"], sentences: ["The pig has a purple cup.", "Pop the puppy's bubbles."], storyPrompt: "Tell a story about a puppy who finds a pot of popcorn." },
  { id: "b", label: "B as in Ball", ipa: "/b/", typicalAge: "by 2–3", band: "early", cue: "Lips together and switch your voice on — feel the buzz on your lips.", words: ["ball", "bear", "bus", "baby", "bubble", "web"], sentences: ["The bear bounces a big ball.", "The baby blows bubbles on the bus."], storyPrompt: "Tell a story about a bear who loses his blue ball." },
  { id: "m", label: "M as in Moon", ipa: "/m/", typicalAge: "by 2–3", band: "early", cue: "Lips closed, hum through your nose — mmm like something yummy.", words: ["moon", "mama", "milk", "mouse", "hammer", "drum"], sentences: ["The mouse drinks warm milk.", "Mama hums to the moon."], storyPrompt: "Tell a story about a mouse who wants to touch the moon." },
  { id: "n", label: "N as in Nose", ipa: "/n/", typicalAge: "by 2–3", band: "early", cue: "Tongue tip up behind your teeth, hum through your nose.", words: ["nose", "net", "nine", "banana", "bunny", "sun"], sentences: ["Nine bunnies eat one banana.", "The sun shines on my nose."], storyPrompt: "Tell a story about a bunny with a very nosy nose." },
  { id: "h", label: "H as in Hat", ipa: "/h/", typicalAge: "by 2–3", band: "early", cue: "Just breathe out softly — like fogging up a window.", words: ["hat", "house", "horse", "hand", "hello", "hop"], sentences: ["The horse hops to the house.", "Say hello with your hand."], storyPrompt: "Tell a story about a horse who wears a huge hat." },
  { id: "w", label: "W as in Water", ipa: "/w/", typicalAge: "by 2–3", band: "early", cue: "Round your lips like a little kiss, then open — wuh.", words: ["water", "wave", "worm", "window", "wagon", "cow"], sentences: ["The worm waves from the wagon.", "Wash the window with water."], storyPrompt: "Tell a story about a worm who rides a wagon in the rain." },
  { id: "d", label: "D as in Dog", ipa: "/d/", typicalAge: "by 2–3", band: "early", cue: "Tongue tip taps behind your top teeth with your voice on.", words: ["dog", "duck", "door", "daddy", "ladder", "bed"], sentences: ["The dog digs by the door.", "The duck naps on daddy's bed."], storyPrompt: "Tell a story about a dog and a duck who share a bed." },
  { id: "t", label: "T as in Top", ipa: "/t/", typicalAge: "by 2–3", band: "early", cue: "Tongue tip taps behind your top teeth — a quiet tick.", words: ["top", "toe", "two", "turtle", "button", "cat"], sentences: ["Two turtles tap their toes.", "The cat sits on top."], storyPrompt: "Tell a story about a turtle who is always late." },
  // Middle sounds (typically by ~3–5)
  { id: "k", label: "K as in Kite", ipa: "/k/", typicalAge: "by 3–4", band: "middle", cue: "Back of the tongue pops up at the back of your mouth — like a tiny cough.", words: ["kite", "key", "car", "cookie", "monkey", "book"], sentences: ["The monkey keeps a cookie in the car.", "My key can fly like a kite."], storyPrompt: "Tell a story about a monkey who bakes cookies." },
  { id: "g", label: "G as in Go", ipa: "/g/", typicalAge: "by 3–4", band: "middle", cue: "Same back-of-tongue pop, but switch your voice on — guh.", words: ["go", "goat", "game", "girl", "wagon", "frog"], sentences: ["The goat plays a game in the garden.", "Go get the green frog."], storyPrompt: "Tell a story about a goat who wins every game." },
  { id: "f", label: "F as in Fish", ipa: "/f/", typicalAge: "by 3–4", band: "middle", cue: "Top teeth gently on your bottom lip, blow soft air — ffff.", words: ["fish", "fan", "foot", "phone", "muffin", "leaf"], sentences: ["The fish fans a fluffy muffin.", "Four feet, one leaf."], storyPrompt: "Tell a story about a fish who answers the phone." },
  { id: "y", label: "Y as in Yes", ipa: "/j/", typicalAge: "by 3–4", band: "middle", cue: "Smile, tongue ready, then glide — yuh like the start of 'you'.", words: ["yes", "you", "yellow", "yo-yo", "yummy", "yard"], sentences: ["Your yellow yo-yo is yummy? No!", "Yes, you can play in the yard."], storyPrompt: "Tell a story about a yellow yo-yo that says yes." },
  { id: "ng", label: "NG as in Ring", ipa: "/ŋ/", typicalAge: "by 3–4", band: "middle", cue: "Back of the tongue up, hum through your nose — the end of 'sing'.", words: ["ring", "king", "song", "swing", "wing", "long"], sentences: ["The king sings a long song.", "Swing your wings, little bird."], storyPrompt: "Tell a story about a king who can't stop singing." },
  // Later sounds (typically by ~4–7)
  { id: "l", label: "L as in Lion", ipa: "/l/", typicalAge: "by 4–5", band: "late", cue: "Tongue tip up to the bumpy ridge behind your top teeth, voice on — llll.", words: ["lion", "leg", "light", "lemon", "balloon", "ball"], sentences: ["The lion licks a lemon lollipop.", "Look at the yellow balloon."], storyPrompt: "Tell a story about a lion who is scared of balloons." },
  { id: "sh", label: "SH as in Ship", ipa: "/ʃ/", typicalAge: "by 4–5", band: "late", cue: "Round your lips, quiet air — the 'be quiet' sound, shhh.", words: ["ship", "shoe", "sheep", "shark", "fishing", "brush"], sentences: ["The sheep wears shiny shoes on the ship.", "Shhh — the shark is sleeping."], storyPrompt: "Tell a story about a sheep who sails a ship." },
  { id: "ch", label: "CH as in Chair", ipa: "/tʃ/", typicalAge: "by 4–5", band: "late", cue: "Tongue tip up, then release like a tiny sneeze — chuh, like a train: ch-ch-ch.", words: ["chair", "cheese", "chicken", "chin", "peach", "lunch"], sentences: ["The chicken eats cheese for lunch.", "A peach rolled under the chair."], storyPrompt: "Tell a story about a chicken who opens a cheese shop." },
  { id: "s", label: "S as in Sun", ipa: "/s/", typicalAge: "by 4–5", band: "late", cue: "Teeth almost together, smile, thin stream of air — like a quiet snake, ssss.", words: ["sun", "sock", "soap", "seal", "dinosaur", "bus"], sentences: ["The seal sees the sun.", "Six socks sit on the bus."], storyPrompt: "Tell a story about a seal who collects silly socks." },
  { id: "z", label: "Z as in Zoo", ipa: "/z/", typicalAge: "by 4–6", band: "late", cue: "Same as S but switch your voice on — a buzzing bee, zzzz.", words: ["zoo", "zebra", "zip", "zero", "puzzle", "buzz"], sentences: ["The zebra zips to the zoo.", "Bees buzz over the puzzle."], storyPrompt: "Tell a story about a zebra who works at the zoo." },
  { id: "r", label: "R as in Rocket", ipa: "/r/", typicalAge: "by 5–7", band: "late", cue: "Tongue pulled back and up, lips slightly round — a growly rrrr like a race car.", words: ["rocket", "rain", "red", "rabbit", "carrot", "star"], sentences: ["The rabbit rides a red rocket.", "Rain falls on the carrot."], storyPrompt: "Tell a story about a rabbit who flies a rocket to a star. Roar the R like a dragon — rrrr!" },
  { id: "th", label: "TH as in Thumb", ipa: "/θ/", typicalAge: "by 5–7", band: "late", cue: "Tongue tip peeks between your teeth, blow soft air — think 'thank you'.", words: ["thumb", "three", "throw", "bath", "tooth", "mouth"], sentences: ["Three thumbs up for the bath!", "My tooth thinks it's Thursday."], storyPrompt: "Tell a story about a tooth that loves bath time." },
];

export const BAND_LABEL: Record<SoundEntry["band"], string> = {
  early: "Early sounds · typically by 2–3",
  middle: "Growing sounds · typically by 3–4",
  late: "Later sounds · typically by 4–7",
};

/* ---------------- Module B · Mimic Studio (Speech Blubs port) ---------------- */

export interface MimicPrompt {
  id: string;
  emoji: string;
  title: string;
  instruction: string;  // what the parent models, the child mirrors
  focus: string;        // what it builds
}

export interface MimicPack {
  id: string;
  title: string;
  emoji: string;
  blurb: string;
  prompts: MimicPrompt[];
}

export const MIMIC_PACKS: MimicPack[] = [
  {
    id: "animal-sounds", title: "Animal Sounds", emoji: "🦁", blurb: "Big easy sounds that wake up the voice — the classic first step.",
    prompts: [
      { id: "lion", emoji: "🦁", title: "Lion roar", instruction: "Open wide and roar from your belly: ROAAAR!", focus: "Voice power · open jaw" },
      { id: "snake", emoji: "🐍", title: "Snake hiss", instruction: "Smile, teeth close, long sssssss.", focus: "S sound · air control" },
      { id: "cow", emoji: "🐮", title: "Cow moo", instruction: "Round lips, long mmmooooo.", focus: "M + OO · lip rounding" },
      { id: "bee", emoji: "🐝", title: "Bee buzz", instruction: "Buzz with your voice on: zzzzzz. Feel the tickle!", focus: "Z sound · voicing" },
      { id: "horse", emoji: "🐴", title: "Horse lips", instruction: "Blow air through loose lips — brrrrr!", focus: "Lip strength · airflow" },
      { id: "owl", emoji: "🦉", title: "Owl hoo", instruction: "Tiny round lips: hoo-hoo, hoo-hoo.", focus: "H + OO · breath rhythm" },
    ],
  },
  {
    id: "silly-faces", title: "Silly Faces", emoji: "😜", blurb: "Mouth gymnastics — tongue, lips and cheeks get strong by being silly.",
    prompts: [
      { id: "tongue-out", emoji: "😛", title: "Tongue says hello", instruction: "Stick your tongue way out, hold it, then back in. Three times!", focus: "Tongue extension" },
      { id: "tongue-up", emoji: "👆", title: "Tongue to the nose", instruction: "Try to touch your nose with your tongue tip.", focus: "Tongue elevation (L, T, D)" },
      { id: "fish-lips", emoji: "🐠", title: "Fish lips", instruction: "Suck your cheeks in and make fish lips. Can you pop them?", focus: "Lip + cheek control" },
      { id: "big-smile", emoji: "😁", title: "Giant smile, tiny kiss", instruction: "Biggest smile… now tiny kiss lips. Switch fast: smile, kiss, smile, kiss!", focus: "Lip rounding ↔ spreading (EE/OO)" },
      { id: "puffy-cheeks", emoji: "🐹", title: "Hamster cheeks", instruction: "Puff your cheeks with air, hold… then pop them with your hands!", focus: "Air pressure (P, B)" },
      { id: "licky-lips", emoji: "🍦", title: "Ice-cream lips", instruction: "Pretend there's ice cream on your lips — lick all the way around.", focus: "Tongue circling" },
    ],
  },
  {
    id: "power-syllables", title: "Power Syllables", emoji: "🥁", blurb: "Drum-beat syllables that build speech-motor speed and rhythm.",
    prompts: [
      { id: "bababa", emoji: "🥁", title: "Ba-ba-ba", instruction: "Drum it out: ba-ba-ba, BA-BA-BA. Slow, then fast.", focus: "Lip sounds · rhythm" },
      { id: "mamama", emoji: "🎵", title: "Ma-ma-ma", instruction: "Sing it up and down: ma-ma-ma like a little song.", focus: "Nasal + vowel shifts" },
      { id: "dadada", emoji: "🚂", title: "Da-da-da", instruction: "Train wheels: da-da-da-da getting faster!", focus: "Tongue-tip speed" },
      { id: "pataka", emoji: "⚡", title: "Pa-ta-ka", instruction: "The champion round: pa-ta-ka, pa-ta-ka. Front, middle, back!", focus: "Full-mouth sequencing" },
      { id: "weewoo", emoji: "🚒", title: "Wee-woo siren", instruction: "Fire truck! Wee-woo wee-woo, big lip moves.", focus: "Vowel glides (EE/OO)" },
      { id: "lalala", emoji: "🎤", title: "La-la-la", instruction: "Opera time: la-la-la-laaaa with your tongue tapping up.", focus: "L sound · tongue tap" },
    ],
  },
  {
    id: "first-words", title: "First Words", emoji: "🍪", blurb: "High-power early words — the ones that get things done.",
    prompts: [
      { id: "more", emoji: "➕", title: "More!", instruction: "Say 'more' with hands together — mmm-ore. Use it at snack time.", focus: "Requesting · M" },
      { id: "up", emoji: "🙌", title: "Up!", instruction: "Arms up high and say 'UP!'", focus: "Requesting · vowel + P" },
      { id: "go", emoji: "🟢", title: "Go!", instruction: "Ready… set… GO! Make it explode.", focus: "G · anticipation play" },
      { id: "bye", emoji: "👋", title: "Bye-bye", instruction: "Wave big: bye-bye! To toys, to the bath water, to socks.", focus: "B · social routine" },
      { id: "uhoh", emoji: "🫢", title: "Uh-oh!", instruction: "Drop a soft toy and say 'uh-oh!' — the funniest first word.", focus: "Vowel play · cause-effect" },
      { id: "no", emoji: "🙅", title: "No-no-no", instruction: "Shake your head: no-no-no (the silly game version).", focus: "N · head + voice together" },
    ],
  },
];

/* ---------------- Module C · Development Missions (Otsimo port) ---------------- */

export interface MissionTemplate {
  id: string;
  day: number;            // position in the 5-day cycle
  domain: PracticeDomain;
  title: string;
  emoji: string;
  /** 3-step parent script; {name} and {lang} are templated to the child. */
  steps: [string, string, string];
  coachPrompt: string;    // sent to Ask Arbor on "Coach me"
}

export const MISSION_CYCLE: MissionTemplate[] = [
  {
    id: "new-words", day: 0, domain: "language", title: "Five new words", emoji: "🗣️",
    steps: [
      "Pick 5 things around the house {name} doesn't name yet (whisk, hinge, shadow…).",
      "Hunt for them together — touch each one, name it, and use it in one silly sentence.",
      "At dinner, see how many {name} can remember. Celebrate 2+ — that's a win.",
    ],
    coachPrompt: "Give me 5 fresh, slightly-challenging words to teach {name} (age {age}) today around the house, with one playful way to anchor each word.",
  },
  {
    id: "emotion-spotting", day: 1, domain: "emotional", title: "Emotion detective", emoji: "🕵️",
    steps: [
      "During a book or show, pause on a face and ask: \"How does she feel? How do you know?\"",
      "Make the feeling face together in a mirror — exaggerate it.",
      "Name one moment {name} felt that feeling this week. \"Remember when you were so proud…\"",
    ],
    coachPrompt: "Give me a 5-minute emotion-recognition game for {name} (age {age}) using faces in books or a mirror, plus the exact words to label 4 core feelings.",
  },
  {
    id: "story-retell", day: 2, domain: "cognition", title: "Story retell", emoji: "📖",
    steps: [
      "Read or tell a short story {name} knows well.",
      "Ask {name} to tell it BACK to you — to a stuffed animal works even better.",
      "Prompt only with \"and then what happened?\" Order matters more than detail.",
    ],
    coachPrompt: "How do I scaffold story retelling for {name} (age {age})? Give me a 3-question ladder from easiest to hardest and what a typical retell looks like at this age.",
  },
  {
    id: "sound-safari", day: 3, domain: "speech", title: "Sound safari", emoji: "🦜",
    steps: [
      "Pick one sound {name} is working on (or open Speech Coach for today's sound).",
      "Go on a 5-minute hunt for 5 things that start with it. Say each one twice, playfully.",
      "Finish with the silliest sentence you can build from your finds.",
    ],
    coachPrompt: "Plan a playful 5-minute articulation hunt at home for {name} (age {age}) on one target sound, with what to do when a word comes out wrong (model, don't correct).",
  },
  {
    id: "social-play", day: 4, domain: "social", title: "Turn-taking game", emoji: "🎲",
    steps: [
      "Pick any turn-based game (rolling a ball counts). You go, {name} goes.",
      "Narrate the social moves out loud: \"My turn… your turn… you waited — that was kind.\"",
      "Lose at least once, dramatically. Practicing losing is the secret skill.",
    ],
    coachPrompt: "Give me one turn-taking game for {name} (age {age}) that practices waiting and losing gracefully, with scripts for the moment frustration shows up.",
  },
];

/** B-GROWTH-26 — DOMAIN_META carries VISUALS only. A practice domain's NAME
 *  comes from the one domain registry (`lib/domains/registry.ts`
 *  `domainLabel("practice", id, t)` on a rendered surface, `domainLabelEn` in
 *  a data module or the English clinician export), never a private label here
 *  (`lib/domains/noPrivateVocab.guard.test.ts`). */
export const DOMAIN_META: Record<PracticeDomain, { color: string; soft: string }> = {
  language:  { color: "#2f7bbf", soft: "#e5f0fb" },
  speech:    { color: "#1f8a5a", soft: "#e4f4ec" },
  cognition: { color: "#6354c4", soft: "#ece9fb" },
  social:    { color: "#a9780f", soft: "#fbf1d4" },
  emotional: { color: "#bd4f74", soft: "#fce2ec" },
};

/* ---------------- Module D · Story Quest (H23: every choice is a story) ---------------- */

/** H23 (KS-Studio "Play depth"): Story Quest has no wrong picks. Every choice
 *  opens its own next page, and each story has three endings — the first
 *  choice picks the path, the second colours it, the path ends its own way.
 *  Replay comes from the endings not yet found. Bilingual: the child reads
 *  (or hears) the page in the app's language. Third person and the child's
 *  name only, so the Hebrew reads the same for a boy and a girl. */
export interface Bi { en: string; he: string }

export interface AdventureChoice {
  id: string;
  emoji: string;
  text: Bi;
  /** What happens because of this choice (never "right" or "not yet"). */
  line: Bi;
  /** The next page or ending this choice opens. */
  next: string;
}

export interface AdventurePage {
  id: string;
  skill: AdventureSkill;
  prompt: Bi;
  choices: AdventureChoice[];
}

export interface AdventureEnding {
  id: string;
  text: Bi;
}

export interface AdventureScenario {
  id: string;
  title: string;
  emoji: string;
  ageBand: [number, number];
  intro: Bi;
  /** The first page's id. */
  start: string;
  pages: AdventurePage[];
  endings: AdventureEnding[];
}

const c = (id: string, emoji: string, en: string, he: string, lineEn: string, lineHe: string, next: string): AdventureChoice =>
  ({ id, emoji, text: { en, he }, line: { en: lineEn, he: lineHe }, next });

export const ADVENTURE_SCENARIOS: AdventureScenario[] = [
  {
    id: "hungry-lion", title: "The Hungry Lion", emoji: "🦁", ageBand: [2, 4], start: "start",
    intro: { en: "Leo the lion woke up with a big rumbly tummy. Shall we help him, {name}?", he: "האריה ליאו התעורר עם בטן מקרקרת. נעזור לו, {name}?" },
    pages: [
      { id: "start", skill: "logic", prompt: { en: "Leo the lion is SO hungry. What does he find?", he: "האריה ליאו רעב מאוד. מה הוא מוצא?" }, choices: [
        c("apple", "🍎", "An apple", "תפוח", "Crunch! A shiny red apple.", "קראנץ'! תפוח אדום ומבריק.", "apple"),
        c("fish", "🐟", "A fish", "דג", "Splash! A fish jumps out of the river.", "שפריץ! דג קופץ מהנהר.", "fish"),
        c("cake", "🎂", "A cake", "עוגה", "A big birthday cake, right there on the grass!", "עוגת יום הולדת גדולה, ממש על הדשא!", "cake"),
      ] },
      { id: "apple", skill: "vocabulary", prompt: { en: "Leo shares his apple. Who comes to eat with him?", he: "ליאו מתחלק בתפוח. מי בא לאכול איתו?" }, choices: [
        c("monkey", "🐒", "A monkey", "קוף", "The monkey takes a tiny bite.", "הקוף נוגס ביס קטנטן.", "end-apple"),
        c("bird", "🐦", "A bird", "ציפור", "The bird pecks one seed.", "הציפור מנקרת גרעין אחד.", "end-apple"),
        c("elephant", "🐘", "An elephant", "פיל", "The elephant says thank you with its trunk.", "הפיל אומר תודה עם החדק.", "end-apple"),
      ] },
      { id: "fish", skill: "instructions", prompt: { en: "The fish is slippery! What does Leo do?", he: "הדג חלקלק! מה ליאו עושה?" }, choices: [
        c("paws", "🐾", "Catch it with two paws", "תופס בשתי כפות", "Whoops, it wiggles away!", "אופס, הוא מתפתל ובורח!", "end-fish"),
        c("swim", "💦", "Let it swim away", "נותן לו לשחות", "Bye-bye, fish!", "ביי ביי, דג!", "end-fish"),
        c("bear", "🐻", "Ask the bear for help", "מבקש עזרה מהדוב", "The bear knows where the berries grow.", "הדוב יודע איפה גדלים פירות היער.", "end-fish"),
      ] },
      { id: "cake", skill: "abstract", prompt: { en: "Whose cake is it?", he: "של מי העוגה?" }, choices: [
        c("rabbit", "🐰", "The rabbit's", "של הארנבת", "It's Rabbit's birthday today!", "היום יום ההולדת של הארנבת!", "end-cake"),
        c("giraffe", "🦒", "The giraffe's", "של הג'ירפה", "Giraffe baked it all by herself.", "הג'ירפה אפתה אותה לבד.", "end-cake"),
        c("everyone", "🎉", "Everyone's", "של כולם", "A cake for the whole jungle!", "עוגה לכל הג'ונגל!", "end-cake"),
      ] },
    ],
    endings: [
      { id: "end-apple", text: { en: "Leo and his friend sit in the sun with full tummies. The end.", he: "ליאו והחבר יושבים בשמש עם בטן מלאה. הסוף." } },
      { id: "end-fish", text: { en: "Leo laughs by the river and eats sweet berries instead. The end.", he: "ליאו צוחק ליד הנהר ואוכל פירות יער מתוקים במקום. הסוף." } },
      { id: "end-cake", text: { en: "Everyone sings, and Leo gets the first slice. The end.", he: "כולם שרים, וליאו מקבל את הפרוסה הראשונה. הסוף." } },
    ],
  },
  {
    id: "lost-mitten", title: "The Lost Mitten", emoji: "🧤", ageBand: [3, 5], start: "start",
    intro: { en: "Mia the fox lost one red mitten in the snow. Shall we look together, {name}?", he: "השועלה מיה איבדה כפפה אדומה בשלג. נחפש יחד, {name}?" },
    pages: [
      { id: "start", skill: "logic", prompt: { en: "Mia lost her red mitten in the snow. Where does she look first?", he: "מיה איבדה את הכפפה האדומה בשלג. איפה היא מחפשת קודם?" }, choices: [
        c("path", "👣", "Along her footprints", "לאורך העקבות", "Step, step, step in the snow.", "צעד, צעד, צעד בשלג.", "path"),
        c("tree", "🌲", "Under the big tree", "מתחת לעץ הגדול", "Plop! Snow falls from a branch.", "פלופ! שלג נופל מענף.", "tree"),
        c("owl", "🦉", "She asks the owl", "שואלת את הינשוף", "The owl opens one big eye.", "הינשוף פוקח עין אחת גדולה.", "owl"),
      ] },
      { id: "path", skill: "sequencing", prompt: { en: "The footprints lead up a little hill. What is on top?", he: "העקבות מובילות לגבעה קטנה. מה יש למעלה?" }, choices: [
        c("snowman", "⛄", "A snowman", "איש שלג", "The snowman wears the red mitten as a hat!", "איש השלג חובש את הכפפה האדומה ככובע!", "end-path"),
        c("sled", "🛷", "A sled", "מזחלת", "Wheee, all the way down!", "ויייי, עד למטה!", "end-path"),
        c("hare", "🐇", "A hare", "ארנבת", "The hare was keeping it warm.", "הארנבת שמרה עליה חמימה.", "end-path"),
      ] },
      { id: "tree", skill: "vocabulary", prompt: { en: "Something is moving under the tree. What is it?", he: "משהו זז מתחת לעץ. מה זה?" }, choices: [
        c("squirrel", "🐿️", "A squirrel", "סנאי", "It made a little bed in the mitten!", "הוא עשה מיטה קטנה בתוך הכפפה!", "end-tree"),
        c("bird", "🐦", "A little bird", "ציפור קטנה", "Tweet! It found something red.", "ציוץ! היא מצאה משהו אדום.", "end-tree"),
        c("wind", "🍂", "The wind", "הרוח", "Whoosh! The leaves dance.", "ווש! העלים רוקדים.", "end-tree"),
      ] },
      { id: "owl", skill: "instructions", prompt: { en: "The owl says: look where it is warm. Where is it warm?", he: "הינשוף אומר: לחפש איפה שחם. איפה חם?" }, choices: [
        c("home", "🏠", "Mia's home", "הבית של מיה", "Cozy and warm inside.", "נעים וחם בפנים.", "end-owl"),
        c("fire", "🔥", "By the campfire", "ליד המדורה", "Crackle, crackle.", "קראק, קראק.", "end-owl"),
        c("sun", "☀️", "The sunny spot", "הפינה השמשית", "The sun peeks out.", "השמש מציצה.", "end-owl"),
      ] },
    ],
    endings: [
      { id: "end-path", text: { en: "Mia finds her mitten, and both paws are warm again. The end.", he: "מיה מוצאת את הכפפה, ושתי הכפות שוב חמות. הסוף." } },
      { id: "end-tree", text: { en: "Mia and her new friend share the warm mitten. The end.", he: "מיה והחבר החדש מתחלקים בכפפה החמה. הסוף." } },
      { id: "end-owl", text: { en: "There it is! Mia says thank you to the owl. The end.", he: "הנה היא! מיה אומרת תודה לינשוף. הסוף." } },
    ],
  },
  {
    id: "rocket-picnic", title: "Picnic on the Moon", emoji: "🚀", ageBand: [4, 7], start: "start",
    intro: { en: "Astronaut Zoe is packing a rocket picnic. Shall we fly with her, {name}?", he: "האסטרונאוטית זואי אורזת פיקניק לטיסה. נטוס איתה, {name}?" },
    pages: [
      { id: "start", skill: "logic", prompt: { en: "Zoe is packing a picnic for the moon. What goes in the basket?", he: "זואי אורזת פיקניק לירח. מה נכנס לסל?" }, choices: [
        c("sandwich", "🥪", "Sandwiches", "כריכים", "Two sandwiches, wrapped up tight.", "שני כריכים, עטופים היטב.", "sandwich"),
        c("berries", "🍓", "Strawberries", "תותים", "Red and sweet.", "אדומים ומתוקים.", "berries"),
        c("juice", "🧃", "Juice boxes", "קופסאות מיץ", "With bendy straws!", "עם קשים מתכופפים!", "juice"),
      ] },
      { id: "sandwich", skill: "abstract", prompt: { en: "On the moon, the sandwich floats up! Who catches it?", he: "על הירח, הכריך מרחף למעלה! מי תופס אותו?" }, choices: [
        c("zoe", "👩‍🚀", "Zoe", "זואי", "Got it!", "נתפס!", "end-sandwich"),
        c("robot", "🤖", "Robot Bip", "הרובוט ביפ", "Beep-boop, caught!", "ביפ-בופ, נתפס!", "end-sandwich"),
        c("alien", "👽", "A friendly alien", "חייזר חביב", "It waves hello with three hands.", "הוא מנופף לשלום בשלוש ידיים.", "end-sandwich"),
      ] },
      { id: "berries", skill: "sequencing", prompt: { en: "The strawberries roll into a crater. How do they get them back?", he: "התותים מתגלגלים לתוך מכתש. איך מחזירים אותם?" }, choices: [
        c("rope", "🪢", "Climb down a rope", "יורדים בחבל", "Slowly, slowly, down they go.", "לאט, לאט, יורדים למטה.", "end-berries"),
        c("bounce", "🦘", "Bounce down", "קופצים למטה", "Boing! Moon jumps are huge.", "בוינג! קפיצות על הירח ענקיות.", "end-berries"),
        c("scoop", "🧺", "Scoop with the basket", "גורפים עם הסל", "Scoop, scoop, all in!", "גרף, גרף, הכול בפנים!", "end-berries"),
      ] },
      { id: "juice", skill: "vocabulary", prompt: { en: "The juice makes a floating bubble! What does it look like?", he: "המיץ יוצר בועה מרחפת! למה היא דומה?" }, choices: [
        c("planet", "🪐", "A tiny planet", "כוכב לכת קטנטן", "Round and wobbly.", "עגולה ומתנדנדת.", "end-juice"),
        c("balloon", "🎈", "A balloon", "בלון", "It bobs up and down.", "היא עולה ויורדת.", "end-juice"),
        c("fish", "🐟", "A fish", "דג", "It swims through the air!", "היא שוחה באוויר!", "end-juice"),
      ] },
    ],
    endings: [
      { id: "end-sandwich", text: { en: "They eat floating sandwiches and watch the Earth glow. The end.", he: "הם אוכלים כריכים מרחפים ומסתכלים על כדור הארץ זוהר. הסוף." } },
      { id: "end-berries", text: { en: "Every strawberry is back, and the crater becomes the picnic spot. The end.", he: "כל התותים חזרו, והמכתש הופך למקום הפיקניק. הסוף." } },
      { id: "end-juice", text: { en: "Zoe sips the bubble with her straw and laughs all the way home. The end.", he: "זואי שותה את הבועה בקש וצוחקת כל הדרך הביתה. הסוף." } },
    ],
  },
  {
    id: "bedtime-bear", title: "Bear Can't Sleep", emoji: "🐻", ageBand: [2, 5], start: "start",
    intro: { en: "Bruno the bear can't fall asleep. Shall we help him, {name}?", he: "הדוב ברונו לא מצליח להירדם. נעזור לו, {name}?" },
    pages: [
      { id: "start", skill: "logic", prompt: { en: "Bruno the bear can't fall asleep. What would help?", he: "הדוב ברונו לא מצליח להירדם. מה יעזור?" }, choices: [
        c("story", "📖", "A story", "סיפור", "Bruno picks his favorite book.", "ברונו בוחר את הספר האהוב עליו.", "story"),
        c("cuddle", "🧸", "A cuddle", "חיבוק", "A big, soft bear hug.", "חיבוק דובי גדול ורך.", "cuddle"),
        c("song", "🎵", "A song", "שיר", "La-la-loo, soft and slow.", "לה-לה-לו, רך ואיטי.", "song"),
      ] },
      { id: "story", skill: "sequencing", prompt: { en: "In the story, who goes to sleep first?", he: "בסיפור, מי הולך לישון ראשון?" }, choices: [
        c("sheep", "🐑", "A sheep", "כבשה", "Baa… yawn.", "מֶה… פיהוק.", "end-story"),
        c("owl", "🦉", "An owl", "ינשוף", "The owl says goodnight to the moon.", "הינשוף אומר לילה טוב לירח.", "end-story"),
        c("snail", "🐌", "A snail", "חילזון", "Very, very slowly.", "לאט, לאט מאוד.", "end-story"),
      ] },
      { id: "cuddle", skill: "abstract", prompt: { en: "Who gives Bruno the cuddle?", he: "מי נותן לברונו את החיבוק?" }, choices: [
        c("mama", "🐻", "Mama Bear", "אמא דובה", "Warm and safe.", "חם ובטוח.", "end-cuddle"),
        c("brother", "🐻‍❄️", "His big brother", "האח הגדול", "A squeezy hug.", "חיבוק חזק.", "end-cuddle"),
        c("teddy", "🧸", "His teddy", "הדובי שלו", "Soft and fuzzy.", "רך ופרוותי.", "end-cuddle"),
      ] },
      { id: "song", skill: "vocabulary", prompt: { en: "Bruno hums along. What does the song sound like?", he: "ברונו מזמזם יחד. איך נשמע השיר?" }, choices: [
        c("rain", "🌧️", "Soft rain", "גשם רך", "Pitter-patter.", "טיף-טף.", "end-song"),
        c("waves", "🌊", "Quiet waves", "גלים שקטים", "Shhh, shhh.", "שששש, שששש.", "end-song"),
        c("moon", "🌙", "The moon humming", "הירח מזמזם", "Mmmm.", "ממממ.", "end-song"),
      ] },
    ],
    endings: [
      { id: "end-story", text: { en: "Bruno's eyes close before the last page. Goodnight, Bruno. The end.", he: "העיניים של ברונו נעצמות לפני העמוד האחרון. לילה טוב, ברונו. הסוף." } },
      { id: "end-cuddle", text: { en: "Snuggled up tight, Bruno starts to snore. The end.", he: "מכורבל חזק, ברונו מתחיל לנחור. הסוף." } },
      { id: "end-song", text: { en: "The song ends, and Bruno is fast asleep. The end.", he: "השיר נגמר, וברונו ישן עמוק. הסוף." } },
    ],
  },
];

/** One page of a story, or undefined. */
export function adventurePage(s: AdventureScenario, id: string): AdventurePage | undefined {
  return s.pages.find((p) => p.id === id);
}
/** One ending of a story, or undefined. */
export function adventureEnding(s: AdventureScenario, id: string): AdventureEnding | undefined {
  return s.endings.find((e) => e.id === id);
}
/** How many pages one run reads: the choice pages on a path plus its ending. */
export function adventureRunLength(s: AdventureScenario): number {
  let n = 0;
  let at: string | undefined = s.start;
  const seen = new Set<string>();
  while (at && !seen.has(at)) {
    seen.add(at);
    n += 1;
    const page = adventurePage(s, at);
    at = page?.choices[0]?.next;
  }
  return n;
}

/** Scenarios appropriate for the child's age (with a one-year grace each way). */
export function scenariosForAge(age: number): AdventureScenario[] {
  const fits = ADVENTURE_SCENARIOS.filter((s) => age >= s.ageBand[0] - 1 && age <= s.ageBand[1] + 1);
  return fits.length > 0 ? fits : ADVENTURE_SCENARIOS;
}

/** Template {name}/{age}/{lang} placeholders in content strings. */
export function fillTemplate(text: string, vars: { name: string; age?: number; lang?: string }): string {
  return text
    .replace(/\{name\}/g, vars.name)
    .replace(/\{age\}/g, String(vars.age ?? ""))
    .replace(/\{lang\}/g, vars.lang ?? "");
}
