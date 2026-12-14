/** Descriptions for the signed personal edition live outside the manuscript.
 *  Existing saved pages and private asset sets retain their edition key. */
import type { AnyBook, BookLabel, Page } from "./types";

const stones: Record<string, BookLabel> = {
  cover: { en: "Golden light fills the valley. Goliath towers over a line of soldiers.", he: "אור זהוב ממלא את העמק. גוליית מתנשא מעל שורת חיילים." },
  p1: { en: "Sheep graze beside a stone wall under a wide olive tree.", he: "כבשים רועות ליד גדר אבן בצל עץ זית רחב." },
  p2: { en: "A white lamb bounds along the path below the hilltop village.", he: "טלה לבן מדלג בשביל מתחת לכפר שבראש הגבעה." },
  p2b: { en: "A keeper waves beside the flock as the road winds down into the valley.", he: "שומר העדר מנופף לשלום. הדרך מתפתלת ויורדת לעמק." },
  p3: { en: "From the shade of his tent King Saul watches the giant across the valley.", he: "שאול המלך משקיף מצל האוהל על הענק שמעבר לעמק." },
  p3b: { en: "Eliab folds his arms at the edge of the tent. The giant stands in the distance.", he: "אליאב משלב ידיים בפתח האוהל. הענק עומד במרחק." },
  p4: { en: "Saul holds out an open hand. Sunlight pours through a gap in the tent.", he: "שאול מושיט יד פתוחה. אור השמש מציף את פתח האוהל." },
  p4b: { en: "The king bends forward, holding out a great bronze helmet.", he: "המלך רוכן קדימה ומושיט כובע נחושת גדול." },
  p5: { en: "The king in his purple robe stands beside a bronze suit of armour.", he: "המלך בגלימה סגולה עומד ליד שריון נחושת." },
  p6a: { en: "A sunlit path leads from the king’s tent into the open valley.", he: "שביל שטוף שמש מוביל מאוהל המלך אל העמק הפתוח." },
  p6b: { en: "The bronze helmet slips down over David’s eyes.", he: "כובע הנחושת נשמט ומכסה את עיניו של דוד." },
  p7b: { en: "David struggles inside the king’s oversized armour.", he: "דוד מתקשה לזוז בתוך שריון המלך שגדול עליו." },
  "p7b:after": { en: "The king’s heavy things lie in a heap on the rug.", he: "החפצים הכבדים של המלך מונחים בערימה על השטיח." },
  p6c: { en: "David huddles by the rocks. Across the stream the giant raises a fist.", he: "דוד מתכווץ ליד הסלעים. מעבר לנחל הענק מניף אגרוף." },
  p7c: { en: "The giant stands alone in the valley. The soldiers crouch behind the rocks.", he: "הענק עומד לבדו בעמק. החיילים שפופים מאחורי הסלעים." },
  "p7c:after": { en: "David stands up in front of the crouching soldiers.", he: "דוד נעמד לפני החיילים השפופים." },
  p8: { en: "Round pebbles shine through the shallow water. The giant’s shadow reaches across the stream.", he: "חלוקי נחל עגולים נוצצים במים הרדודים. צלו של הענק נמתח על פני הנחל." },
  p9: { en: "The soldiers watch from a ridge. Goliath fills the other side of the picture.", he: "החיילים משקיפים מהרכס. גוליית ממלא את הצד השני של התמונה." },
  "p9:flight": { en: "A tiny dark speck crosses the bright sky between David and Goliath.", he: "נקודה כהה קטנטנה חוצה את השמיים הבהירים בין דוד לגוליית." },
  "p9:dust": { en: "A thick cloud of dust hides the giant.", he: "ענן אבק סמיך מסתיר את הענק." },
  "p9:quiet": { en: "Dust drifts away as the soldiers rise on the ridge, arms in the air.", he: "האבק מתפזר והחיילים קמים על הרכס ומניפים ידיים." },
  p9b: { en: "The soldiers hurry down the slope. The giant is gone.", he: "החיילים ממהרים לרדת במדרון. הענק איננו." },
  p10: { en: "The flock rests by the old olive tree under a pink evening sky.", he: "העדר נח ליד עץ הזית העתיק תחת שמי ערב ורודים." },
};

const editions: Record<string, Record<string, BookLabel>> = { "five-smooth-stones": stones };

/** A later scene can replace the opening description, just like its art. */
export function pictureDescription(book: AnyBook, page: Page, stageId?: string): BookLabel | undefined {
  const prior = editions[book.id];
  return (stageId && prior?.[`${page.id}:${stageId}`]) || page.description || prior?.[page.id];
}
