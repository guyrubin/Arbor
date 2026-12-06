/* ════════════════════════════════════════════════════════════════════════════
   S9 · FORYOU-01/02/03 (AB-ForYou-D, AB-ForYou-Phone) — the week's ONE focus
   and the short topic name every playbook page wears.

   · A saved page has a short topic name ("Goodbyes at kindergarten") and a
     colour from a fixed palette. Both are the parent's to change; until they
     do, the name is DERIVED here from their own question (a fixed keyword
     table, then the question's first clause; no model) and the colour from
     the page's place in the list. The parent's raw question stays in
     "Your words", unchanged.
   · The week's focus is worked out ONCE: the page being tried, else the
     newest saved page, else the open family question. The read, the brief
     and the script all follow it, so they tell one story.
   · The brief is chosen only among reads that match the focus. When none
     does, there is no brief, and the page says so rather than showing an
     unrelated one.

   Pure. Parent-only inputs (their saved pages, their question); never another
   family's, never a score about the child.
   ════════════════════════════════════════════════════════════════════════════ */

import type { InsightRecord } from "../../types";
import type { LearnCard, LearnRankSignals } from "../../learn/learnLibrary";
import { cardConcerns, topicBoost } from "../../learn/learnLibrary";
import { ageVisibleLearnCards, todaysLearnPick, type TodaysPickOptions, type TodaysPickResult } from "../../learn/todaysPick";
import { TOPIC_COLOR_IDS, activeAttempt, journeyOf } from "../../lib/playbookJourney";

/* ── The palette: the design system's six domain inks, by neutral names ──── */

export const TOPIC_COLORS = TOPIC_COLOR_IDS;
export type TopicColor = (typeof TOPIC_COLORS)[number];
/** CSS for each palette colour (tokens from index.css; AB-ForYou-D S.bye #be185d, S.morn #6d28d9, …). */
export const TOPIC_COLOR_VAR: Record<TopicColor, string> = {
  rose: "var(--arbor-domain-feelings)",
  violet: "var(--arbor-domain-thinking)",
  indigo: "var(--arbor-domain-body)",
  amber: "var(--arbor-domain-hands)",
  blue: "var(--arbor-domain-talking)",
  teal: "var(--arbor-domain-family)",
};
export const isTopicColor = (v: unknown): v is TopicColor => typeof v === "string" && (TOPIC_COLORS as readonly string[]).includes(v);

/* ── The short topic name ─────────────────────────────────────────────────── */

type Lang = "en" | "he";
interface TopicRule {
  id: string;
  /** Words in the parent's question that name this moment (EN and HE, lower case). */
  words: RegExp;
  name: Record<Lang, string>;
  /** A narrower name when the question also names a place or time. */
  narrow?: { words: RegExp; name: Record<Lang, string> };
  /** The content concern the topic is about (to match a brief). */
  concern?: string;
  /** The words a brief is matched on (EN and HE alike). */
  match: string;
}

/** Order matters: a drop-off question is about the goodbye even though it happens in the morning. */
const RULES: readonly TopicRule[] = [
  { id: "goodbye", words: /good-?bye|drop[- ]?off|separat|clingy|cling|leave him|leave her|פרידה|פרידות|להיפרד|נפרד|נצמד/, concern: "separation",
    name: { en: "Goodbyes", he: "פרידות" },
    narrow: { words: /kindergarten|preschool|nursery|daycare|day care|school|(^|[\sבלמה])גן([\s,.?!]|$)|גנון|מעון|בית ספר/, name: { en: "Goodbyes at kindergarten", he: "פרידות בגן" } },
    match: "goodbye separation פרידה" },
  { id: "bedtime", words: /bed ?time|bed\b|sleep|asleep|nap|night|wak(e|ing)|nightmare|שינה|לישון|להירדם|נרדם|לילה|השכבה|להשכיב|מיטה|מתעורר|השכמה/, concern: "sleep",
    name: { en: "Bedtime and sleep", he: "שינה והשכבה" },
    narrow: { words: /early wak|5 ?am|wakes up early|השכמה מוקדמת|מתעורר מוקדם/, name: { en: "Bedtime and early waking", he: "שינה והשכמות מוקדמות" } },
    match: "bedtime sleep שינה" },
  { id: "mornings", words: /morning|out the door|leaving the house|get dressed|getting dressed|shoes|בוקר|בקרים|לצאת מהבית|להתלבש|נעליים/, concern: "routines",
    name: { en: "Mornings out the door", he: "בקרים ויציאה מהבית" }, match: "morning routine שגרה" },
  { id: "feelings", words: /tantrum|meltdown|scream|yell|angry|anger|upset|frustrat|outburst|big feelings|התקף|זעם|צורח|צרחות|צועק|כועס|כעס|תסכול|התפרצות/, concern: "regulation",
    name: { en: "Big feelings", he: "רגשות גדולים" }, match: "tantrum feelings התקף זעם" },
  { id: "hitting", words: /\bhit|hitting|bite|biting|kick|push(es|ing)?\b|מרביץ|מכות|נושך|נשיכה|בועט/, concern: "aggression",
    name: { en: "Hitting and biting", he: "מכות ונשיכות" }, match: "hitting biting מכות נשיכה" },
  { id: "meals", words: /\beat|eating|food|meal|dinner|lunch|breakfast|picky|vegetable|אוכל|לאכול|ארוחה|ארוחות|בררן|ירקות/, concern: "food",
    name: { en: "Mealtimes", he: "ארוחות" }, match: "food meal אוכל ארוחה" },
  { id: "screens", words: /screen|tablet|ipad|phone|youtube|tv\b|television|cartoon|מסך|מסכים|טאבלט|טלפון|יוטיוב|טלוויזיה/, concern: "screens",
    name: { en: "Screen time", he: "זמן מסך" }, match: "screens tablet מסך" },
  { id: "bath", words: /\bbath|shower|hair wash|אמבטיה|מקלחת|חפיפה/, name: { en: "Bath time", he: "זמן האמבטיה" }, match: "bath routine אמבטיה" },
  { id: "potty", words: /potty|toilet|nappy|diaper|גמילה|סיר|שירותים|חיתול/, name: { en: "Potty learning", he: "גמילה מחיתולים" }, match: "potty toilet גמילה" },
  { id: "siblings", words: /sibling|brother|sister|new baby|אח |אחות|אחים|התינוק החדש/, concern: "peer-conflict",
    name: { en: "Siblings", he: "אחים" }, match: "sibling אחים" },
  { id: "languages", words: /bilingual|two languages|hebrew|english|language|שתי שפות|דו.?לשוני|עברית|אנגלית|שפה/,
    name: { en: "Two languages at home", he: "שתי שפות בבית" }, match: "language bilingual שפה" },
  { id: "fears", words: /afraid|scared|fear|monster|dark\b|anxious|worr(y|ied)|מפחד|פחד|חושך|מפלצות|חרדה|דואג/, concern: "fears",
    name: { en: "Fears", he: "פחדים" }, match: "fears afraid פחד" },
  { id: "transitions", words: /transition|stop playing|leave the park|leaving the park|switch(ing)? off|מעבר|מעברים|להפסיק לשחק|לעזוב את הגן שעשועים/, concern: "transitions",
    name: { en: "Transitions", he: "מעברים" }, match: "transitions מעברים" },
];

function ruleFor(question: string): TopicRule | null {
  const q = ` ${question.toLocaleLowerCase()} `;
  return RULES.find((r) => r.words.test(q)) ?? null;
}

const CUT_EN = /\s(is|are|was|were|keeps?|won'?t|will not|doesn'?t|does not|can'?t|cannot|never|always|gets?|cries|cry|hits|refuses?|takes?|has|have|feels?)\s/i;
const MAX_WORDS = 5;

/** The question's first clause, at most five words, with no end punctuation. */
function clauseName(question: string): string {
  let s = question.replace(/\s+/g, " ").trim().replace(/^[“"״'']+|[”"״'']+$/g, "");
  s = s.split(/[,.;:!?—–()]|\s-\s/)[0]?.trim() ?? "";
  const cut = s.search(CUT_EN);
  if (cut > 0) s = s.slice(0, cut).trim();
  s = s.replace(/^(how (do|can|should) (i|we)|what (do|can|should) (i|we) do (about|when|with)|why (does|do|is)|help with|my (son|daughter|child|kid)'?s?)\s+/i, "");
  const words = s.split(" ").filter(Boolean);
  const out = words.slice(0, MAX_WORDS).join(" ");
  const name = words.length > MAX_WORDS ? `${out}…` : out;
  return name ? name.charAt(0).toLocaleUpperCase() + name.slice(1) : "";
}

/** The short name a page gets before the parent names it: a known moment, else the question's first clause. */
export function deriveTopic(question: string | null | undefined, lang: Lang): string {
  const q = (question ?? "").trim();
  if (!q) return lang === "he" ? "הדף שלכם" : "Your page";
  const rule = ruleFor(q);
  if (rule) return rule.narrow && rule.narrow.words.test(` ${q.toLocaleLowerCase()} `) ? rule.narrow.name[lang] : rule.name[lang];
  return clauseName(q) || q;
}

export interface PageTopic {
  /** The short name, as shown on the pill and in the list. */
  name: string;
  /** True when the parent named it; false when Arbor derived it (never a model). */
  own: boolean;
  color: TopicColor;
  /** The text a brief is matched on: the known moment's words, else the name and the question. */
  match: string;
  concern: string | null;
}

/** A page's topic: the parent's own name and colour when set, else the derived default. */
export function topicOf(row: InsightRecord, lang: Lang, rows: readonly InsightRecord[] = [row]): PageTopic {
  const j = journeyOf(row);
  const own = typeof j.topic === "string" && j.topic.trim().length > 0;
  const rule = ruleFor(row.title ?? "");
  const name = own ? j.topic!.trim() : deriveTopic(row.title, lang);
  return {
    name,
    own,
    color: isTopicColor(j.color) ? j.color : defaultColor(row, rows),
    match: own ? `${j.topic} ${rule?.match ?? ""}`.trim() : rule?.match ?? `${name} ${row.title ?? ""}`,
    concern: rule?.concern ?? null,
  };
}

/** The default colour: the page's place among the saved pages (oldest first), so neighbours differ. */
export function defaultColor(row: InsightRecord, rows: readonly InsightRecord[]): TopicColor {
  const order = [...rows].sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.id.localeCompare(b.id));
  const i = Math.max(0, order.findIndex((r) => r.id === row.id));
  return TOPIC_COLORS[i % TOPIC_COLORS.length];
}

/** English: a derived name reads mid-sentence in lower case ("about goodbyes at kindergarten");
 *  the parent's own name is never changed, only quoted ("about “The door”"). Hebrew copy quotes every name itself. */
export function topicInSentence(t: Pick<PageTopic, "name" | "own">, lang: Lang): string {
  if (lang === "he") return t.name;
  if (t.own) return `“${t.name}”`;
  return /^[A-Z][a-z]/.test(t.name) ? t.name.charAt(0).toLowerCase() + t.name.slice(1) : t.name;
}

/* ── The week's focus ─────────────────────────────────────────────────────── */

export type FocusSource = "trying" | "saved" | "question";
export interface WeekFocus {
  source: FocusSource;
  /** The page (trying / saved); null for the open family question. */
  row: InsightRecord | null;
  topic: PageTopic;
}

/** The ONE focus of the week: the page being tried, else the newest saved page, else the open family question. */
export function weekFocus(input: { savedAnswers: readonly InsightRecord[]; familyTopic?: { title: string } | null; lang: Lang }): WeekFocus | null {
  const rows = input.savedAnswers;
  let trying: InsightRecord | null = null;
  let tryingAt = "";
  for (const row of rows) {
    const a = activeAttempt(journeyOf(row));
    if (a && a.startedAt > tryingAt) { trying = row; tryingAt = a.startedAt; }
  }
  if (trying) return { source: "trying", row: trying, topic: topicOf(trying, input.lang, rows) };
  const newest = [...rows].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0] ?? null;
  if (newest) return { source: "saved", row: newest, topic: topicOf(newest, input.lang, rows) };
  const q = input.familyTopic?.title?.trim();
  if (q) {
    const rule = ruleFor(q);
    const name = deriveTopic(q, input.lang);
    return { source: "question", row: null, topic: { name, own: false, color: "violet", match: rule ? `${rule.match} ${q}` : q, concern: rule?.concern ?? null } };
  }
  return null;
}

/** Saved pages about the same moment as the focus (same short name), for "3 saves about goodbyes". */
export function savesAbout(focus: WeekFocus, rows: readonly InsightRecord[], lang: Lang): InsightRecord[] {
  return rows.filter((r) => topicOf(r, lang, rows).name.toLocaleLowerCase() === focus.topic.name.toLocaleLowerCase());
}

/* ── The brief that matches the focus ─────────────────────────────────────── */

/** How well a read matches the focus: the question boost, plus 2 when the read is chiefly about the focus's concern. */
export function focusMatch(card: LearnCard, topic: Pick<PageTopic, "match" | "concern">): number {
  const base = topicBoost(card, topic.match);
  if (base <= 0) return 0;
  return base + (topic.concern && cardConcerns(card)[0] === topic.concern ? 2 : 0);
}

/**
 * The brief for this week: with a focus, the ranked pick among the age-visible
 * reads that match it best (the same ranking and seed as today's pick, with
 * the focus as the question), or null when no read matches it. Without a
 * focus, today's pick as before.
 */
export function focusBriefPick(cards: LearnCard[], signals: LearnRankSignals, opts: TodaysPickOptions, focus: WeekFocus | null): TodaysPickResult | null {
  if (!focus) return todaysLearnPick(cards, signals, opts);
  const visible = ageVisibleLearnCards(cards, signals.ageYears);
  const matched = visible.map((c) => ({ c, s: focusMatch(c, focus.topic) })).filter((x) => x.s > 0);
  if (matched.length === 0) return null;
  // "Not this brief" (the parent's -1 pulse) moves the brief to the next matching read, when there is one.
  const wanted = matched.filter((x) => signals.helpfulness?.[x.c.id] !== -1);
  const scored = wanted.length > 0 ? wanted : matched;
  const best = Math.max(...scored.map((x) => x.s));
  const pool = scored.filter((x) => x.s === best).map((x) => x.c);
  return todaysLearnPick(pool, { ...signals, ageYears: null, topicText: focus.topic.match }, opts);
}
