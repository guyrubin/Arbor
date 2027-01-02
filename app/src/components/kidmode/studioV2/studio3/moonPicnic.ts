import { childScopedKey } from "../../../../lib/childLocalState";
// A story follows the child's choices, never a score or a completion claim.
// The overlay owns this bookmark for one sitting. Only an explicit keepsake below can outlive the sitting.
const props = {
  "stitch-garden": ["a patchwork sail", "מפרש טלאים"],
  "bottle-lab": ["a bottle of starlight", "בקבוק של אור כוכבים"],
  "flip-fever": ["a pancake moon", "ירח מפנקייק"],
  "skyshift": ["a flying invitation", "הזמנה מעופפת"],
  "clay-theatre": ["a clay guest", "אורח מפלסטלינה"],
  "bloom-brook": ["a glowing flower", "פרח זוהר"],
  "echo-heist": ["a secret echo", "הד סודי"],
  "river-rescue": ["a surprise parcel", "חבילת הפתעה"],
  "fox-trail": ["a fox lantern", "פנס שועלים"],
  "wool-run": ["a woolly blanket", "שמיכת צמר"],
  "star-stitch": ["a pocket of stars", "כיס מלא כוכבים"],
  "chaos-garage": ["a picnic car", "מכונית לפיקניק"],
  "sneak": ["a silent guest", "אורח שקט"],
  "hoop-hop": ["a bouncing ball", "כדור קופץ"],
  "rhythm-garden": ["a dancing drum", "תוף רוקד"],
  "maker-desk": ["a tiny invention", "המצאה קטנה"],
  "calm-builder": ["a soft pillow", "כרית רכה"],
  "find-pep-chock": ["two hiding friends", "שני חברים שמתחבאים"],
} as const;

export type PicnicId = keyof typeof props;
const order = Object.keys(props) as PicnicId[];
export type Picnic = { route: PicnicId[]; offset: number; together: boolean; ending?: "dance" | "dream" };
export type PicnicBookmark = { current: { child: string; story: Picnic; returning: boolean } | null };

export function picnicProp(id: PicnicId, lang: "en" | "he") {
  return props[id][lang === "he" ? 1 : 0];
}

export function picnicPage(allowed: readonly string[], story: Picnic, kept?: string) {
  const games = order.filter(id => allowed.includes(id));
  const preferred = games.find(id => id === kept);
  if (preferred) games.unshift(...games.splice(games.indexOf(preferred), 1));
  const route = story.route.filter((id, index, all) => games.includes(id) && all.indexOf(id) === index).slice(0, 3);
  const remaining = games.filter(id => !route.includes(id));
  const start = story.offset % Math.max(1, remaining.length);
  const length = Math.min(games.length, 3);
  const options = route.length === length ? [] : [...remaining.slice(start), ...remaining.slice(0, start)].slice(0, 2);
  return { route, length, options };
}

// A single optional postcard, following the garage collection's child erasure contract.
// No timestamps, names, recordings, free text, scores, or partner information.
type Postcard = { route: PicnicId[]; ending: "dance" | "dream" };
function postcardKey(child: string) {
  return typeof child === "string" && /^[a-z0-9_-]{1,160}$/i.test(child)
    && !/^(?:guest|unknown|default|anonymous|anon|generic|demo|local|none|null|undefined|child|kid|placeholder)$/i.test(child)
    ? childScopedKey("kids.moonPostcard", child) : null;
}

function postcard(raw: unknown): Postcard | null {
  if (!raw || typeof raw !== "object") return null;
  const { route, ending } = raw as Postcard;
  return (ending === "dance" || ending === "dream") && Array.isArray(route)
    && route.length >= 2 && route.length <= 3 && new Set(route).size === route.length
    && route.every(id => order.includes(id)) ? { route, ending } : null;
}

export function readPostcard(child: string, allowed: readonly string[]) {
  const key = postcardKey(child);
  if (!key) return null;
  try {
    const data = localStorage.getItem(key);
    const saved = data && data.length <= 256 ? postcard(JSON.parse(data)) : null;
    return saved?.route.every(id => allowed.includes(id)) ? saved : null;
  } catch { return null; }
}

export function keepPostcard(child: string, story: Picnic | null) {
  const key = postcardKey(child);
  if (!key) return false;
  try {
    if (!story) {
      localStorage.removeItem(key);
      return localStorage.getItem(key) === null;
    }
    const value = postcard(story);
    if (!value) return false;
    const data = JSON.stringify(value);
    localStorage.setItem(key, data);
    return localStorage.getItem(key) === data;
  } catch { return false; }
}
