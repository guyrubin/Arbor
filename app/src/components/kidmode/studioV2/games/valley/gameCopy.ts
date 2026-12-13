import type { GameLanguage } from "./valleyGames";

interface GameWords {
  next: string; again: string; back: string; hint: string; undo: string; reset: string;
  hop: string; aim: string; ready: string; short: string; tall: string; tryPad: string;
  pads: string[]; heights: string[]; caught: string; flight: string;
  water: string; bend: string; grow: string; wet: string; dry: string;
  tile: (row: number, col: number) => string; sides: string[];
  trace: string; star: string; first: string; retrace: string; follow: string;
}
export const gameWords: Record<GameLanguage, GameWords> = {
  en: {
    next: "Next", again: "Play again", back: "Done", hint: "Hint", undo: "Undo", reset: "Start over",
    hop: "Bounce!", aim: "Tap a pad to bend the dotted path through each hoop.",
    ready: "All lined up. Let’s bounce!", short: "Too low! Change the marked pad.",
    tall: "Too high! Change the marked pad.", tryPad: "Tap the marked pad to change the bounce.",
    pads: ["First pad", "Second pad", "Third pad"], heights: ["Low", "Medium", "High"],
    caught: "Pep caught the ball!", flight: "Here it comes!",
    water: "Turn the little canals to bring water to the flowers.",
    bend: "Turn the marked tile to join the water.", grow: "The garden is in bloom!",
    wet: "Water flowing", dry: "Dry", tile: (row, col) => "Turn tile, row " + row + ", column " + col,
    sides: ["top", "right", "bottom", "left"],
    trace: "Start at the big star. Light each line just once.", star: "Star",
    first: "Start here", retrace: "That path ends early. Undo a step and try another way.",
    follow: "Follow the ring to the next star.",
  },
  he: {
    next: "הבא", again: "עוד משחק", back: "סיימנו", hint: "רמז", undo: "צעד אחורה", reset: "מהתחלה",
    hop: "מקפיצים!", aim: "נוגעים בכרית כדי שהקו המקווקו יעבור בכל חישוק.",
    ready: "הכול מוכן. בואו נקפיץ!", short: "נמוך מדי! נוגעים בכרית המסומנת.",
    tall: "גבוה מדי! נוגעים בכרית המסומנת.", tryPad: "נוגעים בכרית המסומנת כדי לשנות את גובה הקפיצה.",
    pads: ["כרית ראשונה", "כרית שנייה", "כרית שלישית"], heights: ["נמוך", "בינוני", "גבוה"],
    caught: "פפ תפס את הכדור!", flight: "הנה זה בא!",
    water: "מסובבים את התעלות כדי שהמים יגיעו לפרחים.",
    bend: "מסובבים את האריח המסומן כדי לחבר את התעלה.", grow: "הגינה פורחת!",
    wet: "המים זורמים", dry: "יבש", tile: (row, col) => "סיבוב אריח בשורה " + row + ", עמודה " + col,
    sides: ["למעלה", "ימינה", "למטה", "שמאלה"],
    trace: "מתחילים בכוכב הגדול. מאירים כל קו רק פעם אחת.", star: "כוכב",
    first: "מתחילים כאן", retrace: "הדרך נגמרה מוקדם. חוזרים צעד ומנסים כיוון אחר.",
    follow: "הטבעת מסמנת את הכוכב הבא.",
  },
};
