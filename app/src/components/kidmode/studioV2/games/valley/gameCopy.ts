import type { GameLanguage } from "./valleyGames";

interface WoolWords {
  /** One line for the grown-up's guide to the games. */
  how: string;
  idea: Record<"slope" | "over" | "gap" | "bounce" | "wind" | "two" | "cloud" | "swing" | "mix" | "grand" | "meadow", string>;
  go: string; ball: string; ready: string; rolling: string; again: string;
  ground: string; rest: string; home: Record<"aya" | "pep" | "chock", string>;
  dots: string; laid: string; meadow: string; fresh: string;
  lines: string; line: (n: number) => string;
  end: (n: number, last: boolean) => string; toys: string[];
  moved: Record<"up" | "down" | "left" | "right", string>;
  near: Record<"above" | "below" | "at", string>;
}
interface GameWords {
  next: string; again: string; back: string; hint: string; undo: string; reset: string;
  hop: string; aim: string; ready: string; short: string; tall: string; tryPad: string;
  pads: string[]; heights: string[]; caught: string; flight: string;
  water: string; bend: string; grow: string; wet: string; dry: string;
  tile: (row: number, col: number) => string; sides: string[];
  trace: string; star: string; retrace: string; follow: string;
  wool: WoolWords;
}
export const gameWords: Record<GameLanguage, GameWords> = {
  en: {
    next: "Next", again: "Play again", back: "Done", hint: "Hint", undo: "Undo", reset: "Start over",
    hop: "Bounce!", aim: "Tap or slide a pad up. Aim through the hoop!",
    ready: "All lined up. Let’s bounce!", short: "Too low! Change the marked pad.",
    tall: "Too high! Change the marked pad.", tryPad: "Tap the marked pad to change the bounce.",
    pads: ["First pad", "Second pad", "Third pad"], heights: ["Low", "Medium", "High"],
    caught: "Pep caught the ball!", flight: "Here it comes!",
    water: "Turn the little canals to bring water to the flowers.",
    bend: "Turn the marked tile to join the water.", grow: "The garden is in bloom!",
    wet: "Water flowing", dry: "Dry", tile: (row, col) => "Turn tile, row " + row + ", column " + col,
    sides: ["top", "right", "bottom", "left"],
    trace: "Tap or glide to a bright star. Use each line once.", star: "Star",
    retrace: "That path ends early. Undo a step and try another way.",
    follow: "Follow the ring to the next star.",
    wool: {
      how: "Draw a line of yarn, then tap the ball to let it roll.",
      idea: {
        slope: "Draw a path of yarn from the ball to the basket!",
        over: "A hill in the way! Draw the yarn over it.",
        gap: "Short yarn! Let the ball fly off the end.",
        bounce: "The mushroom is bouncy. Drop the ball on it!",
        wind: "The pinwheel blows up, up, up. Roll into the wind!",
        two: "The basket is behind the ball! Try two lines.",
        cloud: "The cloud gives rides. Roll the ball onto it!",
        swing: "Roll to the loop and swing across!",
        mix: "Mushroom, then wind. Where does the yarn go?",
        grand: "Bounce, ride and swing! Start the ball rolling.",
        meadow: "Your meadow! Draw anything. Slide the mushrooms and the pinwheel.",
      },
      go: "Roll!", ball: "Roll the ball", ready: "Lovely line! Tap the ball.",
      rolling: "Here it goes!", again: "Hee hee! Draw some more.",
      ground: "Plop! Hee hee. Pull the yarn or draw a new line.",
      rest: "The ball stopped for a rest. Make the yarn go down more.",
      home: { aya: "In the basket! Aya is hopping.", pep: "In the basket! Pep is wagging.", chock: "In the basket! Chock is so happy." },
      dots: "Draw along the dots. Or tap Hint again and the yarn will do it.", laid: "The yarn is ready. Tap the ball!",
      meadow: "To the meadow", fresh: "Hills again",
      lines: "Ready-made yarn", line: n => "Lay yarn " + n,
      end: (n, last) => (last ? "End" : "Start") + " of yarn " + n + ". Move it with the arrow keys.",
      toys: ["Mushroom. Move it with the arrow keys.", "Pinwheel. Move it with the arrow keys."],
      moved: { up: "Up", down: "Down", left: "Left", right: "Right" },
      near: { above: "above the basket", below: "below the basket", at: "level with the basket" },
    },
  },
  he: {
    next: "הבא", again: "עוד משחק", back: "סיימנו", hint: "רמז", undo: "צעד אחורה", reset: "מהתחלה",
    hop: "מקפיצים!", aim: "נוגעים בכרית או גוררים למעלה. מכוונים לחישוק!",
    ready: "הכול מוכן. בואו נקפיץ!", short: "נמוך מדי! נוגעים בכרית המסומנת.",
    tall: "גבוה מדי! נוגעים בכרית המסומנת.", tryPad: "נוגעים בכרית המסומנת כדי לשנות את גובה הקפיצה.",
    pads: ["כרית ראשונה", "כרית שנייה", "כרית שלישית"], heights: ["נמוך", "בינוני", "גבוה"],
    caught: "פפ תפס את הכדור!", flight: "הנה זה בא!",
    water: "מסובבים את התעלות כדי שהמים יגיעו לפרחים.",
    bend: "מסובבים את האריח המסומן כדי לחבר את התעלה.", grow: "הגינה פורחת!",
    wet: "המים זורמים", dry: "יבש", tile: (row, col) => "סיבוב אריח בשורה " + row + ", עמודה " + col,
    sides: ["למעלה", "ימינה", "למטה", "שמאלה"],
    trace: "נוגעים בכוכב זוהר או גוררים אליו. כל קו פעם אחת.", star: "כוכב",
    retrace: "הדרך נגמרה מוקדם. חוזרים צעד ומנסים כיוון אחר.",
    follow: "הטבעת מסמנת את הכוכב הבא.",
    wool: {
      how: "מציירים קו מחוט צמר ונוגעים בכדור כדי שיתגלגל.",
      idea: {
        slope: "מציירים שביל מחוט, מהכדור עד הסל!",
        over: "יש גבעה בדרך! מציירים את החוט מעליה.",
        gap: "החוט קצר! נותנים לכדור לעוף מהקצה.",
        bounce: "הפטרייה קופצנית. מפילים עליה את הכדור!",
        wind: "השבשבת נושפת למעלה. מגלגלים את הכדור לתוך הרוח!",
        two: "הסל מאחורי הכדור! מנסים שני קווים.",
        cloud: "הענן מסיע כדורים. מגלגלים את הכדור אליו!",
        swing: "מגלגלים עד הלולאה ומתנדנדים לצד השני!",
        mix: "קודם פטרייה, אחר כך רוח. איפה נמתח את החוט?",
        grand: "קופצים, נוסעים ומתנדנדים! שולחים את הכדור לדרך.",
        meadow: "האחו שלכם! מציירים מה שרוצים ומזיזים את הפטריות והשבשבת.",
      },
      go: "מגלגלים!", ball: "לגלגל את הכדור", ready: "איזה קו יפה! נוגעים בכדור.",
      rolling: "הנה הוא יוצא לדרך!", again: "חי חי! מציירים עוד.",
      ground: "פלופ! חי חי. מושכים את החוט או מציירים קו חדש.",
      rest: "הכדור עצר לנוח. מציירים חוט שיורד יותר.",
      home: { aya: "ישר לסל! איה קופצת משמחה.", pep: "ישר לסל! פפ מכשכש בזנב.", chock: "ישר לסל! צ׳וק שמח כל כך." },
      dots: "מציירים על הנקודות. אפשר גם לגעת שוב ברמז, והחוט יימתח לבד.", laid: "החוט מוכן. נוגעים בכדור!",
      meadow: "אל האחו", fresh: "שוב לגבעות",
      lines: "חוטים מוכנים", line: n => "למתוח חוט " + n,
      end: (n, last) => (last ? "סוף" : "תחילת") + " חוט " + n + ". מזיזים עם מקשי החיצים.",
      toys: ["פטרייה. מזיזים עם מקשי החיצים.", "שבשבת. מזיזים עם מקשי החיצים."],
      moved: { up: "למעלה", down: "למטה", left: "שמאלה", right: "ימינה" },
      near: { above: "מעל הסל", below: "מתחת לסל", at: "בגובה הסל" },
    },
  },
};
