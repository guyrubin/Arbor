/**
 * H37 (Arbor 2.0, handoff board §4b) — ONE activity shape for every practice
 * and Daily Play activity: why (purpose), you need (time and things), change
 * it (easier / harder), source, tried it (the parent's one tap, lib/areas/
 * triedIt), plus steps, the say line, what to notice and a next step.
 *
 * A field the content does not carry is `null` and the card says so in one
 * line ("No source on this activity yet"), never hidden: the board's "gap to
 * fill" state. Practices take their purpose and variations from the evidence
 * family (content/activityFields TECHNIQUE_FIELDS) unless the activity is one
 * of the board's enhanced ones (FEATURED_FIELDS) or has authored
 * alternatives (B-NEXT-18). Pure: no React, no i18n runtime.
 */
import { PRACTICES, type Practice } from "../../content/practices";
import { PRACTICE_ADAPTATIONS } from "../../content/practiceAdaptations";
import { FEATURED_FIELDS, TECHNIQUE_FIELDS } from "../../content/activityFields";
import { OLDER_ACTIVITIES, type OlderActivity, type OlderBand } from "../../content/areaContent";
import { PLAY_ACTIVITIES, localizeActivity, type PlayActivity, type PlayBand } from "../../playbank/content";
import { DOMAIN_IDS, toDomains, type DomainId } from "../domains/registry";
import { shelfDef, type ShelfId } from "../shelves/registry";
import { resolveHebrewSlash, type ChildGenderish } from "../hebrewSlashGender";
import { practiceDoNamed, practiceTryTitle } from "../journal/shelfView";
import type { LocalizedText } from "../../content/governance";

export type ActivityLang = "en" | "he";

export interface ActivitySourceLine {
  label: string;
  url?: string;
}

export interface AreaActivity {
  id: string;
  kind: "practice" | "play" | "older";
  domain: DomainId;
  /** The shelf a tried-it row lands on (null for an activity with no shelf). */
  shelf: ShelfId | null;
  title: string;
  /** One line under the title (the practice's do / what the activity builds). */
  line: string;
  minutes: number;
  /** Purpose. */
  why: string | null;
  /** Things needed; null = nothing needed. */
  things: string | null;
  steps: string[];
  say: string | null;
  easier: string | null;
  harder: string | null;
  notice: string | null;
  source: ActivitySourceLine | null;
  next: string | null;
  /** Age the activity suits, as the content states it (months for practices). */
  ageMonths: number | null;
  bands: PlayBand[];
}

const loc = (text: LocalizedText | undefined, lang: ActivityLang, gender?: ChildGenderish): string | null =>
  text ? (lang === "he" ? resolveHebrewSlash(text.he, gender) : text.en) : null;

/** The sentences of an authored line, each one step. */
export function sentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => s.length > 1);
}

/** The next practice on the same shelf: the first in catalogue order that suits an older age. */
export function nextPracticeOnShelf(p: Pick<Practice, "id" | "shelf" | "ageMonths">, practices: readonly Practice[] = PRACTICES): Practice | null {
  let best: Practice | null = null;
  for (const q of practices) {
    if (q.shelf !== p.shelf || q.id === p.id || q.ageMonths <= p.ageMonths) continue;
    if (!best || q.ageMonths < best.ageMonths) best = q;
  }
  return best;
}

const sourceLine = (src: { org: string; title: string; url?: string }): ActivitySourceLine =>
  ({ label: `${src.org} · ${src.title}`, ...(src.url ? { url: src.url } : {}) });

export function practiceActivity(p: Practice, lang: ActivityLang, childName = "", gender?: ChildGenderish, practices: readonly Practice[] = PRACTICES): AreaActivity {
  const featured = FEATURED_FIELDS[p.id];
  const tech = TECHNIQUE_FIELDS[p.evidence.technique];
  const adapt = PRACTICE_ADAPTATIONS[p.id];
  const line = practiceDoNamed(p, lang, childName, gender);
  const steps = sentences(line);
  const extra = loc(featured?.step, lang, gender);
  if (extra) steps.push(extra);
  const next = loc(featured?.next, lang, gender) ?? (() => {
    const n = nextPracticeOnShelf(p, practices);
    return n ? practiceTryTitle(n, lang, childName, gender) : null;
  })();
  return {
    id: p.id,
    kind: "practice",
    domain: shelfDef(p.shelf).domain,
    shelf: p.shelf,
    title: practiceTryTitle(p, lang, childName, gender),
    line,
    minutes: p.minutes,
    why: loc(featured?.purpose ?? tech.purpose, lang, gender),
    things: loc(p.materials, lang, gender),
    steps,
    say: loc(p.say, lang, gender),
    easier: loc(featured?.easier ?? adapt?.too_difficult.do ?? tech.easier, lang, gender),
    harder: loc(featured?.harder ?? tech.harder, lang, gender),
    notice: loc(featured?.notice, lang, gender),
    source: sourceLine(p.evidence.source),
    next,
    ageMonths: p.ageMonths,
    bands: [],
  };
}

/** The registry area of a Daily Play activity (motor splits by activity). */
export const playDomain = (a: Pick<PlayActivity, "id" | "domain">): DomainId | null =>
  toDomains("play", a.domain, { activityId: a.id })[0] ?? null;

/** The next Daily Play activity in the same area and band, after this one in catalogue order. */
export function nextPlayActivity(a: PlayActivity, activities: readonly PlayActivity[] = PLAY_ACTIVITIES): PlayActivity | null {
  const dom = playDomain(a);
  const same = activities.filter((x) => playDomain(x) === dom && x.bands.some((b) => a.bands.includes(b)));
  if (same.length < 2) return null;
  const i = same.findIndex((x) => x.id === a.id);
  return same[(i + 1) % same.length] ?? null;
}

export function playActivity(raw: PlayActivity, lang: ActivityLang, gender?: ChildGenderish): AreaActivity {
  const a = localizeActivity(raw, lang);
  const featured = FEATURED_FIELDS[raw.id];
  const domain = playDomain(raw) ?? "playing";
  const shelves = domain === "body" ? null : (DOMAIN_SHELF[domain] ?? null);
  const nextAct = nextPlayActivity(raw);
  return {
    id: raw.id,
    kind: "play",
    domain,
    shelf: shelves,
    title: a.title,
    line: a.whatItBuilds,
    minutes: a.durationMin,
    why: a.whatItBuilds || null,
    things: a.householdItems.length ? a.householdItems.join(", ") : null,
    steps: [...a.steps],
    say: null,
    easier: loc(featured?.easier, lang, gender) ?? a.easierVariation ?? null,
    harder: loc(featured?.harder, lang, gender) ?? a.harderVariation ?? null,
    notice: loc(featured?.notice, lang, gender) ?? a.whatToNotice ?? null,
    source: a.source ? { label: `${a.source.org} · ${a.source.name}`, url: a.source.url } : null,
    next: loc(featured?.next, lang, gender) ?? (nextAct ? localizeActivity(nextAct, lang).title : null),
    ageMonths: null,
    bands: [...raw.bands],
  };
}

const DOMAIN_SHELF: Partial<Record<DomainId, ShelfId>> = {
  talking: "words", moving: "moving", hands: "hands", thinking: "school", playing: "play", feelings: "feelings", family: "family",
};

export function olderActivity(o: OlderActivity, domain: DomainId, lang: ActivityLang, gender?: ChildGenderish): AreaActivity {
  return {
    id: o.id,
    kind: "older",
    domain,
    shelf: domain === "body" ? "sleep" : (DOMAIN_SHELF[domain] ?? null),
    title: loc(o.title, lang, gender)!,
    line: loc(o.line, lang, gender)!,
    minutes: o.minutes,
    why: loc(o.purpose, lang, gender),
    things: loc(o.need, lang, gender),
    steps: o.steps.map((s) => loc(s, lang, gender)!),
    say: null,
    easier: loc(o.easier, lang, gender),
    harder: loc(o.harder, lang, gender),
    notice: loc(o.notice, lang, gender),
    source: sourceLine(o.source),
    next: null,
    ageMonths: null,
    bands: ["early-school"],
  };
}

/** The authored older activity of an area and band, or null. */
export function olderFor(domain: DomainId, band: OlderBand): OlderActivity | null {
  return OLDER_ACTIVITIES[domain]?.[band] ?? null;
}

/* ── §4b — capability and content coverage, per area ───────────────────── */

export interface AreaCoverageRow {
  domain: DomainId;
  practices: number;
  activities: number;
  /** Authored in the content itself (before the technique fallback). */
  authored: { purpose: number; variations: number; source: number; next: number };
  /** What the card shows after derivation: every practice and activity has
   *  each of the five fields, or its one-line gap (counted here as missing). */
  shown: { why: number; need: number; changeIt: number; source: number; triedIt: number; steps: number; next: number };
}

export function areaCoverage(practices: readonly Practice[] = PRACTICES, activities: readonly PlayActivity[] = PLAY_ACTIVITIES): AreaCoverageRow[] {
  return DOMAIN_IDS.map((domain) => {
    const ps = practices.filter((p) => shelfDef(p.shelf).domain === domain);
    const as = activities.filter((a) => playDomain(a) === domain);
    const cards = [...ps.map((p) => practiceActivity(p, "en")), ...as.map((a) => playActivity(a, "en"))];
    const count = (f: (c: AreaActivity) => boolean) => cards.filter(f).length;
    return {
      domain,
      practices: ps.length,
      activities: as.length,
      authored: {
        purpose: ps.filter((p) => FEATURED_FIELDS[p.id]?.purpose).length + as.filter((a) => !!a.whatItBuilds).length,
        variations: ps.filter((p) => FEATURED_FIELDS[p.id]?.easier || PRACTICE_ADAPTATIONS[p.id]).length + as.filter((a) => (a.easierVariation && a.harderVariation) || FEATURED_FIELDS[a.id]?.easier).length,
        source: ps.length + as.filter((a) => !!a.source).length,
        next: ps.filter((p) => FEATURED_FIELDS[p.id]?.next).length + as.filter((a) => FEATURED_FIELDS[a.id]?.next).length,
      },
      shown: {
        why: count((c) => !!c.why),
        need: cards.length, // minutes always; things or "nothing needed"
        changeIt: count((c) => !!(c.easier || c.harder)),
        source: count((c) => !!c.source),
        triedIt: cards.length, // the tap is on every card
        steps: count((c) => c.steps.length > 0),
        next: count((c) => !!c.next),
      },
    };
  });
}
