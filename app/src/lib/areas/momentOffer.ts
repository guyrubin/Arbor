/**
 * H17 (Arbor 2.0, board CAP-Areas "Arbor heard, from your words this week") —
 * a moment in the parent's own words, not yet filed in any area, is offered
 * to the area it sounds like: Keep here · Another area · Not this. Nothing is
 * filed until the parent taps (ArborContext.fileMomentOnShelf, Undo through
 * restoreLog); "Not this" is remembered on this device only
 * (`arbor.areaOffer.<childId>`, a child-scoped key the erase sweeps) and the
 * moment stays in the journal exactly as written.
 *
 * The guess is a small word list in both languages — Arbor's pencil, no model
 * call, no child data leaves the device. It reads only the parent's own words
 * (lib/recordCounts parentWords: never AI text, never a co-parent's import).
 * Pure except the two storage helpers.
 */
import type { BehaviorLog } from "../../types";
import { DOMAIN_IDS, type DomainId } from "../domains/registry";
import type { ShelfId } from "../shelves/registry";
import { parentWords } from "../recordCounts";

/** Word stems per area, English and Hebrew (lower-case; matched at a word start). */
const CUES: Readonly<Record<DomainId, readonly string[]>> = {
  talking: ["said", "says", "say ", "word", "talk", "told", "tells", "asked", "sentence", "called me", "sang", "named", "אמר", "מילה", "מילים", "דיבר", "דיברה", "סיפר", "שאל", "משפט", "קרא לי", "קראה לי"],
  moving: ["climb", "jump", "ran ", "run", "slide", "kick", "ball", "bike", "scooter", "swim", "walked", "balance", "טיפס", "טיפסה", "קפץ", "קפצה", "רץ", "רצה", "מגלשה", "בעט", "כדור", "אופניים", "שחה", "שחתה"],
  hands: ["zip", "button", "drew", "draw", "crayon", "fork", "spoon", "dressed", "shoes", "socks", "coat", "scissors", "bead", "thread", "רוכסן", "כפתור", "צייר", "ציירה", "מזלג", "כפית", "התלבש", "נעליים", "גרביים", "מעיל", "מספריים", "חרוז"],
  thinking: ["why", "puzzle", "counted", "count", "colour", "color", "shape", "figured", "solved", "remembered", "pushed the stool", "למה", "פאזל", "ספר עד", "ספרה עד", "צבע", "צורה", "פתר", "פתרה", "זכר", "זכרה", "הבין", "הבינה"],
  playing: ["played", "friend", "pretend", "took turns", "shared", "playdate", "together with", "שיחק", "שיחקה", "חבר", "חברה", "העמיד פנים", "תור", "שיתף", "שיתפה"],
  feelings: ["cried", "cry", "tantrum", "upset", "angry", "cross", "sad", "scared", "afraid", "hug", "calm", "goodbye", "drop-off", "worried", "בכה", "בכתה", "התפרץ", "התפרצה", "כעס", "כעסה", "עצוב", "פחד", "פחדה", "חיבוק", "נרגע", "נרגעה", "פרידה", "נפרד"],
  body: ["sleep", "slept", "asleep", "nap", "bedtime", "woke", "ate", "eat", "food", "dinner", "breakfast", "lunch", "toilet", "potty", "ישן", "ישנה", "נרדם", "נרדמה", "שינה", "התעורר", "התעוררה", "אכל", "אכלה", "אוכל", "ארוחה", "סיר", "שירותים"],
  family: ["grandma", "grandpa", "granny", "savta", "saba", "cousin", "aunt", "uncle", "staying with us", "new baby", "sister", "brother", "moving house", "סבתא", "סבא", "בן דוד", "בת דודה", "דודה", "אחות", "אח ", "תינוק חדש", "עוברים דירה"],
};

/** Body files on Sleep when the words are about sleep, else on Body, food & growth. */
const SLEEP_CUES = ["sleep", "slept", "asleep", "nap", "bedtime", "woke", "ישן", "ישנה", "נרדם", "נרדמה", "שינה", "התעורר", "התעוררה"];

const hits = (text: string, cues: readonly string[]): number => {
  const t = ` ${text.toLowerCase()} `;
  let n = 0;
  for (const c of cues) {
    let i = t.indexOf(c);
    while (i >= 0) {
      const before = t[i - 1] ?? " ";
      // a cue matches at a word start (Hebrew prefixes ו/ה/ב/ש/ל/כ/מ allowed)
      if (/[\s"“(.,!?־-]/.test(before) || /[והבשלכמ]/.test(before) && /[\s"“(]/.test(t[i - 2] ?? " ")) { n++; break; }
      i = t.indexOf(c, i + 1);
    }
  }
  return n;
};

/** The area the words sound like, or null (no cue). Ties go to registry order. */
export function areaGuess(text: string): DomainId | null {
  let best: DomainId | null = null;
  let bestN = 0;
  for (const d of DOMAIN_IDS) {
    const n = hits(text, CUES[d]);
    if (n > bestN) { best = d; bestN = n; }
  }
  return best;
}

/** The shelf a moment files on when the parent keeps it in an area. */
export function shelfForArea(domain: DomainId, text: string): ShelfId {
  switch (domain) {
    case "talking": return "words";
    case "moving": return "moving";
    case "hands": return "hands";
    case "thinking": return "school";
    case "playing": return "play";
    case "feelings": return "feelings";
    case "family": return "family";
    case "body": return hits(text, SLEEP_CUES) > 0 ? "sleep" : "food";
  }
}

export interface MomentOffer {
  log: BehaviorLog;
  words: string;
  guess: DomainId;
}

const OFFER_DAYS = 14;

/** The newest unfiled moment of the last two weeks in the parent's words that sounds like `domain`. */
export function momentOfferFor(domain: DomainId, logs: readonly BehaviorLog[], dismissed: ReadonlySet<string>, now: Date = new Date()): MomentOffer | null {
  const from = now.getTime() - OFFER_DAYS * 86_400_000;
  const sorted = [...logs].sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  for (const log of sorted) {
    if (log.shelf || log.behaviorType !== "Moment" || dismissed.has(log.id)) continue;
    const at = Date.parse(log.timestamp);
    if (!Number.isFinite(at) || at < from || at > now.getTime()) continue;
    const words = parentWords(log);
    if (!words) continue;
    if (areaGuess(words) === domain) return { log, words, guess: domain };
  }
  return null;
}

/* ── "Not this": remembered on this device, per child ─────────────────── */

export const areaOfferKey = (childId: string): string => `arbor.areaOffer.${childId}`;

export function readDismissedOffers(childId: string): Set<string> {
  try {
    const raw = localStorage.getItem(areaOfferKey(childId));
    const ids = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function writeDismissedOffers(childId: string, ids: ReadonlySet<string>): void {
  try {
    if (ids.size === 0) localStorage.removeItem(areaOfferKey(childId));
    else localStorage.setItem(areaOfferKey(childId), JSON.stringify([...ids].slice(-200)));
  } catch { /* private mode: the offer simply comes back */ }
}
