/** The Valley Festival copy, English and Hebrew (both first-class). Short, spoken, no score words;
 *  kid Hebrew stays gender-free. Story lines follow the pack's EN/HE drafts
 *  (valley-missions.research.json `festival-banner` and "The Festival of Many Flowers"). */
type Lang = "en" | "he";

export interface FestivalCopy {
  title: string;
  /** The flag on the Story Stage (its accessible name), and the same name once a cloth was made. */
  entry: string;
  entryWaiting: string;
  close: string;
  invite: { withCloth: string; noCloth: string; waiting: string; choose: string; offer: string };
  make: string;
  preview: string;
  ready: string;
  show: { own: string; ready: string };
  finish: string;
  buttons: { useMine: string; make: string; makeNew: string; ready: string; hang: string; notNow: string; next: string; replay: string; leave: string };
  banner: { own: string; ready: string; plain: string };
}

const COPY: Record<Lang, FestivalCopy> = {
  en: {
    title: "The Valley Festival",
    entry: "The Valley Festival: decorate the stage",
    entryWaiting: "The Valley Festival: a cloth can hang on the stage",
    close: "Close the festival",
    invite: {
      choose: "Which banner shall we hang?",
      offer: "Shall we hang Aya’s banner?",
      withCloth: "The stage needs a decoration. Use your cloth, choose a ready-made banner, or make a new one.",
      noCloth: "The stage needs a decoration. Choose a ready-made banner, or make a cloth.",
      waiting: "When your cloth is kept, it can hang here too.",
    },
    make: "Choose flowers and colors for your cloth.",
    preview: "Your cloth could hang on the stage.",
    ready: "Aya has a ready-made banner for the stage.",
    show: { own: "Look! Your decoration is part of the show.", ready: "Look! The banner is part of the show." },
    finish: "Every friend can make something different. The stage is full of ideas!",
    buttons: { useMine: "Use my cloth", make: "Make a cloth", makeNew: "Make a new cloth", ready: "Ready-made banner", hang: "Hang it on the stage", notNow: "Not now", next: "Next", replay: "Watch again", leave: "Back to the room" },
    banner: { own: "Your cloth on the stage", ready: "A ready-made flower banner on the stage", plain: "The little stage, ready for a decoration" },
  },
  he: {
    title: "חגיגת העמק",
    entry: "חגיגת העמק: מקשטים את הבמה",
    entryWaiting: "חגיגת העמק: אפשר לתלות בד על הבמה",
    close: "לסגור את החגיגה",
    invite: {
      choose: "איזה קישוט נתלה?",
      offer: "נתלה את הקישוט של איה?",
      withCloth: "הבמה צריכה קישוט. אפשר לתלות את הבד שלנו, לבחור קישוט מוכן או להכין בד חדש.",
      noCloth: "הבמה צריכה קישוט. אפשר לבחור קישוט מוכן או להכין בד.",
      waiting: "כשהבד יישמר, אפשר יהיה לתלות גם אותו כאן.",
    },
    make: "נבחר פרחים וצבעים בשביל הבד שלנו.",
    preview: "אפשר לתלות את הבד שלנו על הבמה.",
    ready: "לאיה יש קישוט מוכן לבמה.",
    show: { own: "תראו! הקישוט שלנו הוא חלק מההצגה.", ready: "תראו! הקישוט הוא חלק מההצגה." },
    finish: "כל אחד יכול ליצור משהו אחר. הבמה מלאה ברעיונות!",
    buttons: { useMine: "להשתמש בבד שלי", make: "להכין בד", makeNew: "להכין בד חדש", ready: "קישוט מוכן", hang: "לתלות על הבמה", notNow: "לא עכשיו", next: "הלאה", replay: "לצפות שוב", leave: "חזרה לחדר" },
    banner: { own: "הבד שלנו על הבמה", ready: "קישוט פרחים מוכן על הבמה", plain: "הבמה הקטנה מחכה לקישוט" },
  },
};

export function festivalCopy(lang: Lang): FestivalCopy { return COPY[lang]; }
