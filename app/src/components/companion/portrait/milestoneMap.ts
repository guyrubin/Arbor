/**
 * H15 (Arbor 2.0) — the milestone map's read model. Pure.
 *
 * The map at the child's age: the CDC 2022 rows ("what most children do by
 * this age") of three age bands — the band before the child's, for context;
 * the child's own band; and the next one — drawn as three rings over the same
 * eight wedges as the portrait, with a TODAY line between the child's band and
 * the next. The child's record sits on top: each row is seen (a Seen it on
 * record), next to notice (Arbor's one pick in that area), or not noticed yet.
 *
 * Never a score and never a total: no row count per band, no share seen, no
 * comparison between areas. A row that is not noticed yet says nothing about
 * what the child can do. Body and Family have no age line in the guide.
 */
import type { Milestone } from "../../../types";
import { DOMAIN_IDS, type DomainId } from "../../../lib/domains/registry";
import { MILESTONE_AGE_BANDS, bandForAgeMonths } from "../../../lib/milestoneData";
import { shelfDef } from "../../../lib/shelves/registry";
import { shelfOfMilestone } from "../../../lib/milestones/selectByShelf";
import { areaAngle, RING } from "./portraitRings";

export type MapBandKey = "context" | "now" | "next";
export type MapRowState = "seen" | "next" | "open";

export interface MapBand { key: MapBandKey; months: number; radius: number }

export interface MapRow {
  milestone: Milestone;
  domain: DomainId;
  band: MapBandKey;
  state: MapRowState;
  /** The parent's answer when it is not Seen it (asked again later). */
  answer: "not_yet" | "not_sure" | null;
  /** 1-based, per area: the same number on the ring and on the row (context rows carry none). */
  n: number | null;
  /** Where the row's leaf sits on the rings. */
  x: number;
  y: number;
  rotate: number;
}

export interface MilestoneMapModel {
  bands: MapBand[];
  rows: MapRow[];
  /** Areas the guide gives no age line (no CDC 2022 row in these bands). */
  noAgeLine: DomainId[];
  /** The today line's radius, between the child's band and the next. */
  todayRadius: number;
}

const BAND_RADIUS: Record<MapBandKey, number> = { context: 128, now: 186, next: 244 };

/** The three bands at a comparison age (preterm-corrected months). */
export function mapBands(comparisonMonths: number): MapBand[] {
  const months = MILESTONE_AGE_BANDS.map((b) => b.months);
  const current = bandForAgeMonths(Math.max(0, comparisonMonths)).months;
  const i = months.indexOf(current);
  const out: MapBand[] = [];
  if (i > 0) out.push({ key: "context", months: months[i - 1], radius: BAND_RADIUS.context });
  out.push({ key: "now", months: current, radius: BAND_RADIUS.now });
  if (i >= 0 && i < months.length - 1) out.push({ key: "next", months: months[i + 1], radius: BAND_RADIUS.next });
  return out;
}

const isCdc2022 = (m: Milestone) => m.source?.org === "CDC" && m.source.year === 2022 && !m.custom;
const domainOf = (m: Milestone): DomainId | null => {
  const shelf = shelfOfMilestone(m);
  return shelf ? shelfDef(shelf).domain : null;
};
const seen = (m: Milestone) => m.observationStatus === "yes" || (!m.observationStatus && m.checked);

/**
 * Build the map. `picks` is Arbor's next-to-notice milestone id per area (at
 * most one each); a picked row that is already answered is not "next".
 */
export function milestoneMap(milestones: readonly Milestone[], comparisonMonths: number, picks: Partial<Record<DomainId, string>> = {}): MilestoneMapModel {
  const bands = mapBands(comparisonMonths);
  const bandOf = new Map(bands.map((b) => [b.months, b]));
  const grouped = new Map<string, { m: Milestone; domain: DomainId; band: MapBand }[]>();
  for (const m of milestones) {
    if (!isCdc2022(m) || typeof m.ageMonths !== "number") continue;
    const band = bandOf.get(bandForAgeMonths(m.ageMonths).months);
    const domain = domainOf(m);
    if (!band || !domain) continue;
    const key = `${domain}:${band.key}`;
    const list = grouped.get(key) ?? [];
    list.push({ m, domain, band });
    grouped.set(key, list);
  }
  const rows: MapRow[] = [];
  const order: MapBandKey[] = ["now", "next", "context"];
  for (const domain of DOMAIN_IDS) {
    let n = 0;
    for (const key of order) {
      const list = grouped.get(`${domain}:${key}`) ?? [];
      const c = areaAngle(domain);
      const span = list.length >= 4 ? 34 : 26;
      list.forEach(({ m, band }, j) => {
        const off = list.length === 1 ? 0 : -span / 2 + (span * j) / (list.length - 1);
        const a = ((c + off) * Math.PI) / 180;
        const isSeen = seen(m);
        const answer = !isSeen && (m.observationStatus === "not_yet" || m.observationStatus === "not_sure") ? m.observationStatus : null;
        const state: MapRowState = isSeen ? "seen" : picks[domain] === m.id && !answer ? "next" : "open";
        rows.push({
          milestone: m, domain, band: key, state, answer,
          n: key === "context" ? null : ++n,
          x: RING.cx + band.radius * Math.cos(a), y: RING.cy + band.radius * Math.sin(a), rotate: c + off + 90,
        });
      });
    }
  }
  const noAgeLine = DOMAIN_IDS.filter((d) => !rows.some((r) => r.domain === d && r.band !== "context") );
  const now = bands.find((b) => b.key === "now")!;
  const next = bands.find((b) => b.key === "next");
  const within = next ? Math.min(1, Math.max(0, (comparisonMonths - now.months) / (next.months - now.months))) : 0.5;
  const todayRadius = next ? now.radius + (next.radius - now.radius) * within : now.radius + 24;
  return { bands, rows, noAgeLine, todayRadius };
}

/** The rows of one area, numbered rows first (in number order), then context. */
export function areaRows(model: MilestoneMapModel, domain: DomainId): MapRow[] {
  return model.rows.filter((r) => r.domain === domain);
}

/** Months as words-ready parts: whole years and the months over. */
export function ageParts(months: number): { years: number; months: number } {
  const whole = Math.max(0, Math.floor(months));
  return { years: Math.floor(whole / 12), months: whole % 12 };
}
