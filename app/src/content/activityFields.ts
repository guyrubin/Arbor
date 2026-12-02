/**
 * H37 (Arbor 2.0, handoff board §4b) — the fields every practice and activity
 * carries: why (purpose), you need (time and things), change it (easier and
 * harder), source, and tried it (the parent's one tap), with its steps and a
 * next step.
 *
 * Practices (content/practices.ts) carry do, say, minutes, materials and a
 * source, but no purpose and no variations (B-NEXT-18 authored four
 * alternatives on ten). This file closes the gap without touching the
 * fix-by-id practice layout:
 *  - TECHNIQUE_FIELDS: one purpose and one easier/harder pair per evidence
 *    family (the practice's `evidence.technique`). The purpose says what the
 *    PARENT's behaviour gives the child; the variations change the parent's
 *    behaviour, never a target for the child.
 *  - FEATURED_FIELDS: the board's enhanced activities (CAP-Areas "Do today, in
 *    full"), authored in full where the board marks a field "added in this
 *    design".
 * Every line is an editorial draft like the practices themselves (their
 * reviewStatus stays "draft"); no line names a norm, a score or a verdict
 * (activityFields.test.ts scans both languages). Hebrew addresses the parent
 * in the plural; the child stays in slash forms, resolved by the caller.
 */
import type { LocalizedText } from "./governance";
import type { PracticeTechnique } from "./practices";

const L = (en: string, he: string): LocalizedText => ({ en, he });

export interface TechniqueFields {
  purpose: LocalizedText;
  easier: LocalizedText;
  harder: LocalizedText;
}

export const TECHNIQUE_FIELDS: Readonly<Record<PracticeTechnique, TechniqueFields>> = {
  responsive_interaction: {
    purpose: L("Your child hears their own words come back a little richer, from someone who is listening.", "הילד/ה שומע/ת את המילים של עצמו/ה חוזרות קצת עשירות יותר, ממישהו שמקשיב."),
    easier: L("Just smile and say the word back once.", "פשוט חייכו ואמרו את המילה בחזרה פעם אחת."),
    harder: L("Add one more word to what your child said.", "הוסיפו מילה אחת למה שהילד/ה אמר/ה."),
  },
  dialogic_reading: {
    purpose: L("Your child becomes the storyteller, and the book becomes a conversation.", "הילד/ה נעשה/ית המספר/ת, והספר הופך לשיחה."),
    easier: L("Point and name one picture; that is enough today.", "הצביעו ותנו שם לתמונה אחת; זה מספיק להיום."),
    harder: L("Ask one “what happens next?” and wait for the answer.", "שאלו פעם אחת \"מה יקרה עכשיו?\" וחכו לתשובה."),
  },
  serve_and_return: {
    purpose: L("Back-and-forth turns, where you answer what your child starts.", "תורות הלוך ושוב, שבהם אתם עונים למה שהילד/ה מתחיל/ה."),
    easier: L("One turn each is enough.", "תור אחד לכל אחד מספיק."),
    harder: L("Wait a little longer before your turn.", "חכו עוד קצת לפני התור שלכם."),
  },
  child_directed_play: {
    purpose: L("Your child leads the game and you follow, so the ideas are theirs.", "הילד/ה מוביל/ה את המשחק ואתם הולכים אחרי, כך שהרעיונות שלו/ה."),
    easier: L("Sit close and describe what your child does, without joining in.", "שבו קרוב ותארו מה הילד/ה עושה, בלי להצטרף."),
    harder: L("Add one small twist and let your child decide what happens.", "הוסיפו תפנית קטנה אחת ותנו לילד/ה להחליט מה קורה."),
  },
  specific_praise: {
    purpose: L("Naming exactly what your child did, so the effort is seen.", "לומר בדיוק מה הילד/ה עשה/תה, כך שהמאמץ נראה."),
    easier: L("Name one thing, once.", "אמרו דבר אחד, פעם אחת."),
    harder: L("Name the effort along the way, not only the end.", "אמרו את המאמץ בדרך, לא רק בסוף."),
  },
  routine_building: {
    purpose: L("The same steps in the same order, so your child knows what comes next.", "אותם שלבים באותו סדר, כך שהילד/ה יודע/ת מה בא אחר כך."),
    easier: L("Keep two steps only, in the same order.", "השאירו רק שני שלבים, באותו סדר."),
    harder: L("Let your child lead one step and tell you what comes next.", "תנו לילד/ה להוביל שלב אחד ולספר לכם מה בא אחר כך."),
  },
  joint_attention: {
    purpose: L("Looking at the same thing together, and naming it.", "להסתכל יחד על אותו דבר ולתת לו שם."),
    easier: L("Follow your child's gaze and name one thing.", "עקבו אחרי המבט של הילד/ה ותנו שם לדבר אחד."),
    harder: L("Point to something new and wait for your child to look.", "הצביעו על משהו חדש וחכו שהילד/ה יסתכל/תסתכל."),
  },
  fine_motor_play: {
    purpose: L("Small, careful hand work, in a game rather than a lesson.", "עבודת ידיים קטנה ומדויקת, בתוך משחק ולא בשיעור."),
    easier: L("Use bigger pieces and help with the first one.", "השתמשו בחלקים גדולים יותר ועזרו עם הראשון."),
    harder: L("Use smaller pieces, or make a pattern together.", "השתמשו בחלקים קטנים יותר, או צרו יחד דוגמה."),
  },
  gross_motor_play: {
    purpose: L("Big movement and balance, with you cheering the try.", "תנועה גדולה ושיווי משקל, ואתם מעודדים את הניסיון."),
    easier: L("Make the distance shorter and hold a hand.", "קצרו את המרחק ותנו יד."),
    harder: L("Add one new move, like a hop or a turn.", "הוסיפו תנועה חדשה אחת, כמו קפיצה או סיבוב."),
  },
  executive_function_game: {
    purpose: L("Holding a few steps in mind and taking turns: early planning and memory.", "להחזיק כמה שלבים בראש ולהתחלף בתורות: תכנון וזיכרון ראשונים."),
    easier: L("One step at a time.", "שלב אחד בכל פעם."),
    harder: L("Three steps, or your child gives you one.", "שלושה שלבים, או שהילד/ה נותן/ת לכם משימה."),
  },
};

/** The board's enhanced activities (CAP-Areas ACT): the fields the design adds. */
export interface FeaturedFields {
  purpose?: LocalizedText;
  easier?: LocalizedText;
  harder?: LocalizedText;
  /** One extra step after the authored ones. */
  step?: LocalizedText;
  notice?: LocalizedText;
  next?: LocalizedText;
}

export const FEATURED_FIELDS: Readonly<Record<string, FeaturedFields>> = {
  // Talking · "Say it back" (Talk Together week 4).
  "pr-words-07": {
    purpose: L("Your child hears the word the usual way, inside your reply, without being corrected.", "הילד/ה שומע/ת את המילה בצורה הרגילה, בתוך התשובה שלכם, בלי תיקון."),
    easier: L("Just smile and say the word back.", "פשוט חייכו ואמרו את המילה בחזרה."),
    harder: L("Add one word to it (Talk Together week 5, “Add one word”).", "הוסיפו לה מילה אחת (מדברים ביחד, שבוע 5, \"מוסיפים מילה\")."),
    step: L("Then carry on; never ask your child to repeat it.", "ואז המשיכו; אל תבקשו לחזור על המילה."),
    notice: L("New words this week: the program counts them in your words.", "מילים חדשות השבוע: התוכנית סופרת אותן במילים שלכם."),
    next: L("Talk Together, week 5: Add one word", "מדברים ביחד, שבוע 5: מוסיפים מילה"),
  },
  // Moving · Sock basketball (Daily Play).
  "sock-basketball": {
    notice: L("The waiting between turns. Afterwards: which throw felt best? Do it again in slow motion.", "ההמתנה בין התורות. אחר כך: איזו זריקה הרגישה הכי טוב? עשו אותה שוב בהילוך איטי."),
    next: L("Jumps with both feet: the floor-is-lava path", "קופץ/ת בשתי רגליים: שביל הרצפה הלוהטת"),
  },
  // Hands · Thread the pasta necklace (Daily Play).
  "motor-thread-the-pasta": {
    easier: L("Big rigatoni and a stiff lace.", "פסטה גדולה ושרוך קשיח."),
    harder: L("A pattern, two colours in turn.", "דוגמה, שני צבעים לסירוגין."),
    notice: L("It matches the milestone “strings things together”: tap Seen it there.", "זה מתאים לאבן הדרך \"משחיל/ה חרוזים\": הקישו שם ראיתי."),
    next: L("Notice: strings large beads or pasta", "לשים לב: משחיל/ה חרוזים גדולים או פסטה"),
  },
  // Thinking · The silly two-step mission.
  "pr-cdc-30m-8": {
    purpose: L("Holding two steps in mind: early planning and memory.", "להחזיק שני שלבים בראש: תכנון וזיכרון ראשונים."),
    easier: L("One step.", "שלב אחד."),
    harder: L("Three steps, or your child gives you a mission.", "שלושה שלבים, או שהילד/ה נותן/ת לכם משימה."),
    notice: L("Whether both steps come in order.", "האם שני השלבים באים לפי הסדר."),
  },
  // Playing · Set up a little shop (Daily Play).
  "soc-play-shop": {
    easier: L("You stay the customer.", "אתם נשארים הקונים."),
    harder: L("A second customer joins.", "קונה נוסף מצטרף."),
  },
  // Body · Draw the bedtime steps (Steady Nights week 1).
  "pr-sleep-08": {
    purpose: L("A routine your child can see, and lead.", "שגרה שהילד/ה יכול/ה לראות, ולהוביל."),
    harder: L("Your child moves a peg to the step they are on.", "הילד/ה מזיז/ה אטב לשלב שבו הוא/היא נמצא/ת."),
    step: L("Each night, your child points before each step.", "בכל לילה, הילד/ה מצביע/ה לפני כל שלב."),
    notice: L("Routine done in order: the program counts it.", "שגרה לפי הסדר: התוכנית סופרת אותה."),
    next: L("Steady Nights, week 2: light and screens", "לילות רגועים, שבוע 2: אור ומסכים"),
  },
  // Family · Family photos.
  "pr-family-01": {
    purpose: L("Knowing the people who love your child, by name.", "להכיר בשם את האנשים שאוהבים את הילד/ה."),
    notice: L("Who your child names first.", "את מי הילד/ה מזכיר/ה ראשון."),
    step: L("Before the next family call, your child picks one photo to show.", "לפני השיחה המשפחתית הבאה, הילד/ה בוחר/ת תמונה אחת להראות."),
  },
};
