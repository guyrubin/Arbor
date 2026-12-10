/**
 * Arbor 3.0 V15 Lane A — the Knowledge map's live index (KN-01/02/04).
 *
 * Pure. Built from the reads a parent may see right now (`liveLearnCards`:
 * the module-load catalogue minus any pilot card that has since closed or was
 * withdrawn) and the editorial grouping in atlasTaxonomy.ts. Nothing here
 * comes from the V13 catalogue or a research graph, and nothing is invented:
 *   - a family no eligible read falls into is dropped;
 *   - a domain with no eligible read is kept only when it is a My child area
 *     (the area page exists and holds the record), marked unavailable;
 *   - connections between reads are EDITORIAL navigation (shared concept
 *     family, shared topic tag, shared developmental area): they say "these sit
 *     together", never "this causes that".
 */
import type { ContentConcern, LocalizedText } from "../../../content/governance";
import { AREA_DEFINITION } from "../../../content/areaContent";
import { LEARN_SHELF_DOMAINS, alsoInArea } from "../../../learn/courseAreas";
import { LEARN_CATEGORIES, cardConcerns, type LearnCard, type LearnCategoryId } from "../../../learn/learnLibrary";
import { en as DOMAIN_EN, he as DOMAIN_HE } from "../../../lib/i18nElevation/domains";
import { DOMAIN_ICONS } from "../../../lib/domains/icons";
import type { DomainId } from "../../../lib/domains/registry";
import {
  ATLAS_LAYERS, AUTHORED_DOMAINS, CHILD_AREA_ORDER,
  type AtlasLayerId, type DomainDefA, type FamilyDef, type PlacementRule,
} from "./atlasTaxonomy";

export interface AtlasFamily {
  id: string;
  domainId: string;
  label: LocalizedText;
  blurb: LocalizedText;
  cards: readonly LearnCard[];
}

export interface AtlasDomain {
  id: string;
  layer: AtlasLayerId;
  icon: string;
  label: LocalizedText;
  blurb: LocalizedText;
  question: LocalizedText;
  area?: DomainId;
  /** Only families that hold at least one eligible read. */
  families: readonly AtlasFamily[];
  /** Distinct eligible reads in the domain. */
  cardIds: readonly string[];
  available: boolean;
}

export interface AtlasLayer {
  id: AtlasLayerId;
  n: string;
  label: LocalizedText;
  blurb: LocalizedText;
  domains: readonly AtlasDomain[];
}

export interface CardHome {
  domainId: string;
  familyId: string;
}

export interface AtlasIndex {
  layers: readonly AtlasLayer[];
  domain: (id: string | null | undefined) => AtlasDomain | undefined;
  family: (id: string | null | undefined) => AtlasFamily | undefined;
  card: (id: string | null | undefined) => LearnCard | undefined;
  /** Every place a read sits, in layer/domain order (first = its canonical home). */
  homes: (cardId: string) => readonly CardHome[];
  /** Eligible reads, catalogue order. */
  cards: readonly LearnCard[];
}

const L = (en: string, he: string): LocalizedText => ({ en, he });

/** Does a read satisfy a placement rule? Named ids OR all given constraints. */
export function ruleMatches(rule: PlacementRule, card: LearnCard): boolean {
  if (rule.ids?.includes(card.id)) return true;
  const constrained = !!(rule.cats || rule.concerns || rule.fw);
  if (!constrained) return false;
  if (rule.cats && !rule.cats.includes(card.category)) return false;
  if (rule.concerns && !cardConcerns(card).some((c) => rule.concerns!.includes(c))) return false;
  if (rule.fw && !card.domains.some((d) => rule.fw!.includes(d))) return false;
  return true;
}

function buildFamilies(domainId: string, defs: readonly FamilyDef[], cards: readonly LearnCard[]): AtlasFamily[] {
  const buckets = new Map<string, LearnCard[]>(defs.map((f) => [f.id, []]));
  for (const card of cards) {
    const hit = defs.find((f) => ruleMatches(f.rule, card));
    if (hit) buckets.get(hit.id)!.push(card);
  }
  return defs
    .map((f) => ({ id: f.id, domainId, label: f.label, blurb: f.blurb, cards: buckets.get(f.id)! }))
    .filter((f) => f.cards.length > 0);
}

const SHELF_BLURB: Record<LearnCategoryId, LocalizedText> = {
  minds: L("Reads on attention, memory and thinking.", "קריאות על קשב, זיכרון וחשיבה."),
  language: L("Reads on words, conversation and languages.", "קריאות על מילים, שיחה ושפות."),
  feelings: L("Reads on feelings, fears and comfort.", "קריאות על רגשות, פחדים ונחמה."),
  behavior: L("Reads on limits, behaviour and cooperation.", "קריאות על גבולות, התנהגות ושיתוף פעולה."),
  sleep: L("Reads on sleep and nights.", "קריאות על שינה ולילות."),
  play: L("Reads on play and how it teaches.", "קריאות על משחק ואיך הוא מלמד."),
  screens: L("Reads on screens at home.", "קריאות על מסכים בבית."),
  eating: L("Reads on eating and appetite.", "קריאות על אכילה ותיאבון."),
  motion: L("Reads on movement and the senses.", "קריאות על תנועה וחושים."),
  parent: L("Reads for the adult.", "קריאות למבוגר."),
};

const AREA_QUESTION: Record<DomainId, LocalizedText> = {
  talking: L("How do words and conversation grow?", "איך מילים ושיחה צומחות?"),
  moving: L("How do big movements develop?", "איך תנועות גדולות מתפתחות?"),
  hands: L("How do careful hands and doing it alone develop?", "איך ידיים מדויקות ועשייה לבד מתפתחות?"),
  thinking: L("How does problem solving grow?", "איך פתרון בעיות צומח?"),
  playing: L("How does play with others grow?", "איך משחק עם אחרים צומח?"),
  feelings: L("How do feelings and coping grow?", "איך רגשות והתמודדות צומחים?"),
  body: L("What do sleep and eating routines need?", "מה שגרות שינה ואכילה צריכות?"),
  family: L("What around the child shapes every area?", "מה סביב הילד/ה מעצב כל תחום?"),
};

const ALSO_LABEL = L("Hand skills", "מיומנויות ידיים");
const ALSO_BLURB = L("Grip, drawing, the hand that leads, and jobs done by hand.", "אחיזה, ציור, היד המובילה, ומשימות שעושים בידיים.");

function childDomains(): DomainDefA[] {
  return CHILD_AREA_ORDER.map((area) => ({
    id: `area-${area}`,
    layer: "child" as const,
    icon: DOMAIN_ICONS[area],
    label: L(DOMAIN_EN[`elev.domains.${area}`] ?? area, DOMAIN_HE[`elev.domains.${area}`] ?? area),
    blurb: AREA_DEFINITION[area],
    question: AREA_QUESTION[area],
    area,
    families: LEARN_CATEGORIES
      .filter((c) => LEARN_SHELF_DOMAINS[c.id] === area)
      .map((c): FamilyDef => ({ id: `area-${area}.${c.id}`, label: c.label, blurb: SHELF_BLURB[c.id], rule: { cats: [c.id] } }))
      // V15 Hands shelf: published reads that also serve this area (learn/courseAreas LEARN_CARD_ALSO_IN).
      .concat(alsoInArea(area).length ? [{ id: `area-${area}.also`, label: ALSO_LABEL, blurb: ALSO_BLURB, rule: { ids: alsoInArea(area) } }] : []),
  }));
}

/** The whole live index, from the eligible reads passed in. */
export function buildAtlasIndex(eligible: readonly LearnCard[]): AtlasIndex {
  const defs = [...AUTHORED_DOMAINS, ...childDomains()];
  const domains = defs.map((d): AtlasDomain => {
    const families = buildFamilies(d.id, d.families, eligible);
    const ids = [...new Set(families.flatMap((f) => f.cards.map((c) => c.id)))];
    return {
      id: d.id, layer: d.layer, icon: d.icon, label: d.label, blurb: d.blurb, question: d.question, area: d.area,
      families, cardIds: ids, available: ids.length > 0,
    };
  }).filter((d) => d.available || d.area);

  const byDomain = new Map(domains.map((d) => [d.id, d]));
  const byFamily = new Map(domains.flatMap((d) => d.families.map((f) => [f.id, f] as const)));
  const byCard = new Map(eligible.map((c) => [c.id, c]));
  const homes = new Map<string, CardHome[]>();
  for (const d of domains) for (const f of d.families) for (const c of f.cards) {
    const list = homes.get(c.id) ?? [];
    list.push({ domainId: d.id, familyId: f.id });
    homes.set(c.id, list);
  }
  const layers = ATLAS_LAYERS.map((l) => ({ ...l, domains: domains.filter((d) => d.layer === l.id) }));
  return {
    layers,
    domain: (id) => (id ? byDomain.get(id) : undefined),
    family: (id) => (id ? byFamily.get(id) : undefined),
    card: (id) => (id ? byCard.get(id) : undefined),
    homes: (id) => homes.get(id) ?? [],
    cards: eligible,
  };
}

/* ── R4: labelled editorial connections ─────────────────────────────────── */

export type ConnectionKind = "family" | "concern" | "area";

export interface AtlasConnection {
  card: LearnCard;
  kind: ConnectionKind;
  /** The shared topic tag (kind "concern") or developmental area (kind "area"). */
  topic?: ContentConcern;
  area?: DomainId;
  /** Where the connected read opens in the map (its home in the same domain when it has one). */
  home: CardHome;
}

/**
 * Up to `max` reads connected to `cardId`, strongest editorial link first:
 * the same concept family, then a shared topic tag, then a shared developmental
 * area (a different shelf placed in the same My child area). Ties keep catalogue
 * order. Each link carries exactly one label: the strongest reason it is shown.
 */
export function connectionsFor(index: AtlasIndex, cardId: string, ctx: { familyId?: string | null; domainId?: string | null }, max = 6): AtlasConnection[] {
  const card = index.card(cardId);
  if (!card) return [];
  const family = ctx.familyId ? index.family(ctx.familyId) : undefined;
  const sameFamily = new Set(family?.cards.map((c) => c.id) ?? []);
  const myTopics = cardConcerns(card);
  const myArea = LEARN_SHELF_DOMAINS[card.category];
  const out: (AtlasConnection & { s: number; i: number })[] = [];
  index.cards.forEach((other, i) => {
    if (other.id === card.id) return;
    const homes = index.homes(other.id);
    if (!homes.length) return;
    const home = homes.find((h) => h.domainId === ctx.domainId) ?? homes[0];
    if (sameFamily.has(other.id)) { out.push({ card: other, kind: "family", home, s: 3, i }); return; }
    const topic = cardConcerns(other).find((t) => myTopics.includes(t));
    if (topic) { out.push({ card: other, kind: "concern", topic, home, s: 2, i }); return; }
    const otherArea = LEARN_SHELF_DOMAINS[other.category];
    if (other.category !== card.category && otherArea === myArea && card.domains.some((d) => other.domains.includes(d))) {
      out.push({ card: other, kind: "area", area: myArea, home, s: 1, i });
    }
  });
  // Mix the kinds so the graph shows each reason: at most half from one family.
  out.sort((a, b) => b.s - a.s || a.i - b.i);
  const fam = out.filter((x) => x.kind === "family").slice(0, Math.ceil(max / 2));
  const rest = out.filter((x) => x.kind !== "family");
  return [...fam, ...rest].slice(0, max).map(({ s: _s, i: _i, ...c }) => c);
}

/** Other domains that share reads with `domainId` (editorial: "N reads in common"). */
export function domainNeighbours(index: AtlasIndex, domainId: string, max = 5): { domain: AtlasDomain; shared: number }[] {
  const d = index.domain(domainId);
  if (!d) return [];
  const mine = new Set(d.cardIds);
  const all = index.layers.flatMap((l) => l.domains);
  return all
    .filter((o) => o.id !== d.id)
    .map((o) => ({ domain: o, shared: o.cardIds.filter((id) => mine.has(id)).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared)
    .slice(0, max);
}

/** Age window across a set of reads (display only). */
export function ageSpan(cards: readonly LearnCard[]): { min: number; max: number } | null {
  if (!cards.length) return null;
  return { min: Math.min(...cards.map((c) => c.ageMin)), max: Math.max(...cards.map((c) => c.ageMax)) };
}
