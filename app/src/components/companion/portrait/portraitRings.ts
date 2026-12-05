/**
 * H15 / H16 / H25 (Arbor 2.0) — the growth rings' read model. Pure.
 *
 * A LEAF is one thing the parent kept: every entry of Moments' record
 * (`isMomentRecord`: never a child's own practice, a check or a measurement),
 * filed by `recordAreas` (S5C2-01: the same filing Moments' chips and an
 * area's page count, so the three pages give one count per area). The words a
 * parent kept for a thing seen (its keepsake) belong to that thing seen, so
 * they are its words, not a second leaf.
 *
 * The rings are eight equal wedges, clockwise from the top in BOTH languages
 * (AB-Hebrew-Phone: the screen mirrors, the rings do not). A wedge is the same
 * size and the same ink whatever it holds; leaves sit inside out by date
 * (oldest nearest the centre). Nothing here is a measure: the only numbers are
 * how many things were recorded, never a share, a rate or a comparison.
 */
import type { BehaviorLog, Milestone } from "../../../types";
import { DOMAIN_IDS, type DomainId } from "../../../lib/domains/registry";
import { domainHue, domainInk, domainSoft } from "../../../lib/domains/visuals";
import { INCIDENT_TYPES } from "../../../content/behaviorTaxonomy";
import { milestoneShelfIndex } from "../../../lib/milestones/domainMap";
import type { Observation } from "../../../lib/observations";
import { shelfDef, shelfOfOrUndefined, type ShelfId } from "../../../lib/shelves/registry";
import { isMomentRecord } from "../../moments/momentsModel";

/** What a leaf is. A hard moment is drawn as a rose heart: kept, never a step back. */
export type LeafKind = "seen" | "moment" | "hard" | "word" | "kept" | "note";

export interface PortraitLeaf {
  /** The observation id (`<origin>:<record id>`), the leaf's address. */
  id: string;
  domain: DomainId;
  at: string;
  kind: LeafKind;
  observation: Observation;
  /** For a thing seen: the words the parent kept for it (its keepsake note). */
  words?: string;
  /** For a thing seen: the catalogue row id. */
  milestoneId?: string;
}

export type LeavesByDomain = Record<DomainId, PortraitLeaf[]>;

const emptyByDomain = (): LeavesByDomain => Object.fromEntries(DOMAIN_IDS.map((d) => [d, [] as PortraitLeaf[]])) as LeavesByDomain;

export function leafKind(o: Observation, logs: readonly BehaviorLog[] = []): LeafKind {
  switch (o.value.type) {
    case "milestone": return "seen";
    case "keepsake": return "kept";
    case "word": return "word";
    case "moment": {
      if (INCIDENT_TYPES.has(o.value.behaviorType)) return "hard";
      const log = logs.find((l) => `behaviorLogs:${l.id}` === o.id);
      return log && log.behaviorType && INCIDENT_TYPES.has(log.behaviorType) ? "hard" : "moment";
    }
    default: return "note";
  }
}

/**
 * Every leaf per area, oldest first. `now` drops an entry dated in the future
 * (the record does not hold it yet). The keepsake kept FOR a thing seen is
 * merged into that leaf as its words; a keepsake with no Seen it of its own
 * stays a leaf (kind "kept").
 */
export function portraitLeaves(
  observations: readonly Observation[],
  milestones: readonly Milestone[],
  logs: readonly BehaviorLog[] = [],
  now: Date = new Date(),
): LeavesByDomain {
  const out = emptyByDomain();
  const shelfById = milestoneShelfIndex(milestones);
  const until = now.getTime();
  const seenIds = new Set<string>();
  for (const o of observations) if (o.value.type === "milestone") seenIds.add(o.value.milestoneId);
  const words = new Map<string, string>();
  for (const o of observations) {
    if (o.value.type === "keepsake" && seenIds.has(o.value.milestoneId) && o.value.note.trim()) words.set(o.value.milestoneId, o.value.note.trim());
  }
  for (const o of observations) {
    if (!isMomentRecord(o)) continue;
    const at = Date.parse(o.at);
    if (!Number.isFinite(at) || at > until) continue;
    if (o.value.type === "keepsake" && seenIds.has(o.value.milestoneId)) continue;
    const kind = leafKind(o, logs);
    const milestoneId = o.value.type === "milestone" || o.value.type === "keepsake" ? o.value.milestoneId : undefined;
    for (const domain of recordAreas(o, shelfById)) {
      out[domain].push({
        id: o.id, domain, at: o.at, kind, observation: o,
        ...(milestoneId ? { milestoneId } : {}),
        ...(milestoneId && words.has(milestoneId) ? { words: words.get(milestoneId) } : {}),
      });
    }
  }
  for (const d of DOMAIN_IDS) out[d].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id));
  return out;
}

/**
 * S5C2-01 — the ONE filing of a kept entry, shared by every My child page
 * (Portrait rings, Moments' chips and rows, an area's wheel, list and count),
 * so one area is never counted two ways. A thing seen (or the keepsake kept for
 * it) files on the ONE area its Seen-it count uses (its shelf's area); every
 * other entry keeps its own areas. An entry with none is "not filed yet".
 */
export function recordAreas(o: Observation, shelfById: ReadonlyMap<string, ShelfId>): readonly DomainId[] {
  const v = o.value;
  if (v.type !== "milestone" && v.type !== "keepsake") return o.domains;
  const shelf = shelfById.get(v.milestoneId) ?? o.shelf ?? shelfOfOrUndefined(o);
  return shelf ? [shelfDef(shelf).domain] : o.domains;
}

/** The kept record (Moments' set) with every entry's areas set by `recordAreas`. */
export function fileOnRecord(observations: readonly Observation[], milestones: readonly Milestone[]): Observation[] {
  const shelfById = milestoneShelfIndex(milestones);
  return observations.filter(isMomentRecord).map((o) => {
    const areas = recordAreas(o, shelfById);
    return areas === o.domains ? o : { ...o, domains: [...areas] };
  });
}

/** Kept entries that file on no area yet (the rest of Moments' "All"). */
export function unfiledCount(observations: readonly Observation[], milestones: readonly Milestone[]): number {
  return unfiledAt(observations, milestones).length;
}

/** The dates of the kept entries not filed yet (the phone's weeks count them too). */
export function unfiledAt(observations: readonly Observation[], milestones: readonly Milestone[]): string[] {
  return fileOnRecord(observations, milestones).filter((o) => o.domains.length === 0).map((o) => o.at);
}

/** Things kept per area: the leaves the rings draw, the one count every page shows. */
export function keptByArea(leaves: LeavesByDomain): Record<DomainId, number> {
  return Object.fromEntries(DOMAIN_IDS.map((d) => [d, leaves[d].length])) as Record<DomainId, number>;
}

/** Find one leaf by its address in any area. */
export function findLeaf(leaves: LeavesByDomain, id: string | null | undefined, domain?: DomainId | null): PortraitLeaf | null {
  if (!id) return null;
  const order = domain ? [domain, ...DOMAIN_IDS.filter((d) => d !== domain)] : DOMAIN_IDS;
  for (const d of order) {
    const hit = leaves[d].find((l) => l.id === id);
    if (hit) return hit;
  }
  return null;
}

/* ───────────────────────────── Geometry ───────────────────────────── */

export const RING = { cx: 300, cy: 300, outer: 262, inner: 92 } as const;
/** The wedge's half-width in degrees (45° per area, a 3° gap each side). */
const HALF = 21;

export const areaAngle = (domain: DomainId): number => -90 + DOMAIN_IDS.indexOf(domain) * 45;

export const ringPoint = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [RING.cx + r * Math.cos(a), RING.cy + r * Math.sin(a)];
};
const pt = ringPoint;
const f = (n: number) => n.toFixed(1);

/** One area's wedge (an annular sector), the same size for every area. */
export function wedgePath(domain: DomainId, outer: number = RING.outer, inner: number = RING.inner): string {
  const c = areaAngle(domain);
  const [ox0, oy0] = pt(outer, c - HALF);
  const [ox1, oy1] = pt(outer, c + HALF);
  const [ix1, iy1] = pt(inner, c + HALF);
  const [ix0, iy0] = pt(inner, c - HALF);
  return `M${f(ox0)},${f(oy0)} A${outer},${outer} 0 0 1 ${f(ox1)},${f(oy1)} L${f(ix1)},${f(iy1)} A${inner},${inner} 0 0 0 ${f(ix0)},${f(iy0)} Z`;
}

/** Leaf rows, inside out, and how many leaves each row holds. */
const ROWS: readonly { r: number; cap: number }[] = [
  { r: 122, cap: 1 }, { r: 154, cap: 2 }, { r: 186, cap: 3 }, { r: 218, cap: 3 }, { r: 246, cap: 4 },
];
export const LEAF_CAPACITY = ROWS.reduce((n, row) => n + row.cap, 0);

export interface LeafSlot { x: number; y: number; rotate: number }

/**
 * Where an area's leaves sit: inside out by date. With more leaves than the
 * wedge holds, the newest LEAF_CAPACITY are drawn (the area's list keeps
 * every one); the returned slots line up with `drawn`.
 */
export function leafSlots<T>(domain: DomainId, leaves: readonly T[]): { drawn: T[]; slots: LeafSlot[] } {
  const drawn = leaves.length > LEAF_CAPACITY ? leaves.slice(leaves.length - LEAF_CAPACITY) : [...leaves];
  const c = areaAngle(domain);
  const slots: LeafSlot[] = [];
  let k = 0;
  for (const row of ROWS) {
    if (k >= drawn.length) break;
    const m = Math.min(row.cap, drawn.length - k);
    const span = row.cap === 1 ? 0 : 30 * (m - 1) / (row.cap - 1);
    for (let j = 0; j < m; j++) {
      const deg = m === 1 ? c : c - span / 2 + (span * j) / (m - 1);
      const [x, y] = pt(row.r, deg);
      slots.push({ x, y, rotate: deg + 90 });
    }
    k += m;
  }
  return { drawn, slots };
}

/** The figure's frame around the 600 × 600 rings, so the labels fit outside. */
export const FRAME = { x: -70, y: -46, w: 740, h: 692 } as const;

/** A label's centre on the ring, as a share of the frame (logical left/top, %). */
export function labelSpot(domain: DomainId, radius = 300): { left: number; top: number } {
  const [x, y] = pt(radius, areaAngle(domain));
  return { left: ((x - FRAME.x) / FRAME.w) * 100, top: ((y - FRAME.y) / FRAME.h) * 100 };
}

/** A point of the rings as a share of the frame (for a leaf's tap target). */
export function frameSpot(x: number, y: number): { left: number; top: number } {
  return { left: ((x - FRAME.x) / FRAME.w) * 100, top: ((y - FRAME.y) / FRAME.h) * 100 };
}

/** The area's text ink (lib/domains/visuals: the board palette, polish 2 Dec). */
export function areaInk(domain: DomainId): string {
  return domainInk(domain);
}

/** The area's board hue: leaves, dots and other marks. */
export function areaHue(domain: DomainId): string {
  return domainHue(domain);
}

/** The area's soft tint (the picked wedge, a glyph ground). */
export function areaWash(domain: DomainId): string {
  return domainSoft(domain);
}

/** A hard moment's mark: the kind colour (--k-hard on the boards), so a hard
 *  moment never shares an area's colour (polish 2 Dec: it used to share
 *  Playing's pink ink). */
export const HARD_MARK = "var(--arbor-k-hard)";

export const LEAF_PATH = "M0,-11 C7,-6 7,6 0,11 C-7,6 -7,-6 0,-11 Z";
export const HEART_PATH = "M0,8 C-9,1 -8,-7 -3,-7 C-1.4,-7 0,-5.6 0,-4.4 C0,-5.6 1.4,-7 3,-7 C8,-7 9,1 0,8 Z";

/* ───────────────────────────── Week by week (H25) ───────────────────────────── */

export interface RecordWeek {
  /** The week's first day (local Monday, ISO date). */
  start: string;
  leaves: PortraitLeaf[];
}

const mondayOf = (d: Date): Date => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const back = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - back);
  return x;
};
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * The record week by week, newest week first: every leaf (each thing kept,
 * once even when it files on two areas), `weeks` weeks back from `now`.
 * An empty week stays in the list: it is a busy week, never a warning.
 */
export function recordWeeks(leaves: LeavesByDomain, now: Date, weeks = 6): RecordWeek[] {
  const first = mondayOf(now);
  const out: RecordWeek[] = [];
  const seen = new Set<string>();
  const all: PortraitLeaf[] = [];
  for (const d of DOMAIN_IDS) for (const l of leaves[d]) if (!seen.has(l.id)) { seen.add(l.id); all.push(l); }
  for (let w = 0; w < weeks; w++) {
    const start = new Date(first);
    start.setDate(first.getDate() - 7 * w);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    const inWeek = all.filter((l) => { const at = Date.parse(l.at); return at >= start.getTime() && at < end.getTime(); })
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    out.push({ start: isoDay(start), leaves: inWeek });
  }
  return out;
}

/** Things kept and the areas they are in, over the whole loaded record. */
export function recordSummary(leaves: LeavesByDomain): { things: number; areas: number; first: string | null } {
  const ids = new Set<string>();
  let areas = 0;
  let first: string | null = null;
  for (const d of DOMAIN_IDS) {
    if (leaves[d].length) areas++;
    for (const l of leaves[d]) {
      ids.add(l.id);
      if (!first || Date.parse(l.at) < Date.parse(first)) first = l.at;
    }
  }
  return { things: ids.size, areas, first };
}

/* ───────────────────────────── A pattern (H25) ───────────────────────────── */

export type PatternPlace = "Home" | "School" | "Transit" | "Public";

export interface PlacePattern {
  /** Stable id: area + place + the moments it read (a new moment is a new reading). */
  id: string;
  domain: DomainId;
  place: PatternPlace;
  /** The newest moments it read (at most three), newest first, with their place. */
  moments: { leaf: PortraitLeaf; log: BehaviorLog }[];
  /** How many of the area's placed moments were at that place. */
  atPlace: number;
}

/**
 * A reading about WHEN and WHERE, never how well (DS-Objects, Pattern). The
 * area with the most moments that carry a place (at least three, in the
 * last `days`), and the place most of them share (more than half). It is a
 * guess from the parent's own tags, shown with another explanation; null when
 * the record does not hold enough to say anything.
 */
export function placePattern(leaves: LeavesByDomain, logs: readonly BehaviorLog[], now: Date, days = 56): PlacePattern | null {
  const since = now.getTime() - days * 86_400_000;
  const byId = new Map(logs.map((l) => [`behaviorLogs:${l.id}`, l]));
  let best: PlacePattern | null = null;
  for (const domain of DOMAIN_IDS) {
    const placed = leaves[domain]
      // A hard moment is never read for a pattern here: "more of this" would read as a judgement.
      .filter((l) => l.observation.origin === "behaviorLogs" && l.kind !== "hard" && Date.parse(l.at) >= since && Date.parse(l.at) <= now.getTime())
      .map((leaf) => ({ leaf, log: byId.get(leaf.id) }))
      .filter((x): x is { leaf: PortraitLeaf; log: BehaviorLog } => !!x.log?.context);
    if (placed.length < 3) continue;
    const counts = new Map<PatternPlace, number>();
    for (const x of placed) counts.set(x.log.context as PatternPlace, (counts.get(x.log.context as PatternPlace) ?? 0) + 1);
    const [place, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (n * 2 <= placed.length) continue;
    const moments = placed.filter((x) => x.log.context === place).sort((a, b) => Date.parse(b.leaf.at) - Date.parse(a.leaf.at)).slice(0, 3);
    const candidate: PlacePattern = { id: `${domain}:${place}:${moments.map((m) => m.leaf.id).join(",")}`, domain, place, moments, atPlace: n };
    if (!best || placed.length > best.atPlace) best = candidate;
  }
  return best;
}
