/**
 * Arbor 3.0 V15 visual completion · Lane B1 — the read model of the My child
 * record objects. Pure, read-only: it lists what the parent already kept (the
 * Portrait's leaves, one filing for every page) and the steps they chose (the
 * existing action ledger), and never classifies, scores or links them.
 *
 * - Landscape: per sub-area counts of records filed to it DIRECTLY; an
 *   area-level record stays area-level (never re-filed).
 * - Timeline: one dated entry per record (a leaf filed in two areas is one
 *   entry with two areas), newest first; plans are typed as plans.
 * - Comparison: the same facts for two entries; unknowns stay unknown.
 */
import type { ActionLoopEntry } from "../../actionLoop/model";
import { DOMAIN_IDS, domainDef, isDomainId, type DomainId } from "../../lib/domains/registry";
import { shelfDef } from "../../lib/shelves/registry";
import { routeHash } from "../../lib/routes";
import type { LeavesByDomain, PortraitLeaf } from "../companion/portrait/portraitRings";
import { RECORD_TYPES, SUB_AREA_READS, type RecordType } from "./recordsCopy";

/* ── Address: the area page's own query (no new route) ─────────────────────── */

/** Query keys this lane owns on `#/development?view=area&area=<id>`. */
export const REC_KEYS = ["sub", "rec", "ta", "tt", "pick", "open"] as const;
export type RecKey = (typeof REC_KEYS)[number];
export type RecMode = "timeline" | "compare" | null;

export interface RecState {
  sub: string | null;
  mode: RecMode;
  /** Timeline area filter: "all" or a domain id. */
  ta: "all" | DomainId;
  tt: "all" | RecordType;
  picks: string[];
  open: string | null;
}

/** Read this lane's state from the area page query (unknown values fall back, never throw). */
export function recState(query: Pick<URLSearchParams, "get">, domain: DomainId): RecState {
  const sub = query.get("sub");
  const rec = query.get("rec");
  const ta = query.get("ta");
  const tt = query.get("tt");
  const picks = (query.get("pick") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 2);
  return {
    sub: sub && domainDef(domain).subAreas.includes(sub) ? sub : null,
    mode: rec === "timeline" || rec === "compare" ? rec : null,
    ta: ta === "all" ? "all" : isDomainId(ta) ? ta : domain,
    tt: (RECORD_TYPES as readonly string[]).includes(tt ?? "") ? (tt as RecordType) : "all",
    picks: [...new Set(picks)],
    open: query.get("open"),
  };
}

/** The area page hash with this lane's params (no leading #). Empty values drop out. */
export function areaHashWith(domain: DomainId, s: Partial<RecState>): string {
  const q = new URLSearchParams();
  q.set("view", "area");
  q.set("area", domain);
  if (s.sub) q.set("sub", s.sub);
  if (s.mode) q.set("rec", s.mode);
  if (s.mode && s.ta && s.ta !== domain) q.set("ta", s.ta);
  if (s.mode && s.tt && s.tt !== "all") q.set("tt", s.tt);
  if (s.mode && s.picks && s.picks.length) q.set("pick", s.picks.join(","));
  if (s.mode && s.open) q.set("open", s.open);
  return `/development?${q.toString()}`;
}

/**
 * The return address a record opened from this lane carries (`ret` on the
 * LeafSource address): the area and only this lane's keys. Read back by
 * `areaReturnHash`, so Back from a record lands on the same selection.
 */
export function returnParam(domain: DomainId, s: Partial<RecState>): string {
  return areaHashWith(domain, s).split("?")[1] ?? "";
}

/** The area page to go back to from a record: `ret` when it is a valid area address, else the plain area. */
export function areaReturnHash(ret: string | null, fallback: DomainId): string {
  if (!ret) return routeHash("development", { view: "area", area: fallback });
  const q = new URLSearchParams(ret);
  const area = q.get("area");
  const domain = isDomainId(area) ? area : fallback;
  const out = new URLSearchParams();
  out.set("view", "area");
  out.set("area", domain);
  for (const k of REC_KEYS) { const v = q.get(k); if (v) out.set(k, v.slice(0, 200)); }
  return `/development?${out.toString()}`;
}

/* ── Landscape ─────────────────────────────────────────────────────────────── */

export interface Region { id: string; count: number; last: string | null }
export interface Landscape { regions: Region[]; areaLevel: number; areaLevelLast: string | null; total: number; withRecords: number }

/** The area's parts with records filed to each DIRECTLY; the rest stays area-level. */
export function landscapeOf(leaves: readonly PortraitLeaf[], domain: DomainId): Landscape {
  const subs = domainDef(domain).subAreas;
  const regions: Region[] = subs.map((id) => ({ id, count: 0, last: null }));
  const byId = new Map(regions.map((r) => [r.id, r]));
  let areaLevel = 0;
  let areaLevelLast: string | null = null;
  const later = (a: string | null, b: string) => (!a || Date.parse(b) > Date.parse(a) ? b : a);
  for (const l of leaves) {
    const r = l.observation.subArea ? byId.get(l.observation.subArea) : undefined;
    if (r) { r.count += 1; r.last = later(r.last, l.at); }
    else { areaLevel += 1; areaLevelLast = later(areaLevelLast, l.at); }
  }
  return { regions, areaLevel, areaLevelLast, total: leaves.length, withRecords: regions.filter((r) => r.count > 0).length };
}

/* ── Timeline ──────────────────────────────────────────────────────────────── */

export interface TimelineEntry {
  /** The canonical id: the observation id for a leaf, `step:<ledger id>` for a step or plan. */
  id: string;
  type: RecordType;
  at: string;
  areas: DomainId[];
  subArea: string | null;
  leaf?: PortraitLeaf;
  loop?: ActionLoopEntry;
}

/** The record type of a kept leaf. A practice or play the parent logged is a step they tried. */
export function leafType(leaf: PortraitLeaf): RecordType {
  switch (leaf.kind) {
    case "hard": return "hard";
    case "word": return "word";
    case "seen": return "seen";
    case "note": return leaf.observation.value.type === "practice" || leaf.observation.value.type === "play" ? "step" : "moment";
    default: return "moment";
  }
}

/**
 * Ledger rows that are the parent's own steps. Practice rows already reach the
 * record as observations (one entry, not two); a from-record row is an answer
 * about a record, an observation question is not a step, and a superseded row
 * stopped asking.
 */
export function isStepRow(row: ActionLoopEntry): boolean {
  return row.source !== "practice" && row.source !== "from-record" && !row.observation && row.status !== "superseded" && !!row.recommendation?.trim();
}

/** A step is tried once the parent completed or answered it; until then it is a plan. */
export const stepType = (row: ActionLoopEntry): RecordType => (row.status === "completed" || row.outcome ? "step" : "plan");

export function timelineEntries(leaves: LeavesByDomain, loops: readonly ActionLoopEntry[], now: Date = new Date()): TimelineEntry[] {
  const byId = new Map<string, TimelineEntry>();
  for (const d of DOMAIN_IDS) {
    for (const leaf of leaves[d] ?? []) {
      const had = byId.get(leaf.id);
      if (had) { if (!had.areas.includes(d)) had.areas.push(d); continue; }
      byId.set(leaf.id, { id: leaf.id, type: leafType(leaf), at: leaf.at, areas: [d], subArea: leaf.observation.subArea ?? null, leaf });
    }
  }
  const until = now.getTime();
  for (const row of loops) {
    if (!isStepRow(row)) continue;
    const t = Date.parse(row.acceptedAt);
    if (!Number.isFinite(t) || t > until) continue;
    const id = `step:${row.id}`;
    if (byId.has(id)) continue;
    const areas = row.shelf ? [shelfDef(row.shelf).domain] : [];
    byId.set(id, { id, type: stepType(row), at: row.acceptedAt, areas, subArea: null, loop: row });
  }
  const t = (e: TimelineEntry) => Date.parse(e.at) || 0;
  return [...byId.values()].sort((a, b) => t(b) - t(a) || a.id.localeCompare(b.id));
}

export function filterEntries(entries: readonly TimelineEntry[], area: "all" | DomainId, type: "all" | RecordType): TimelineEntry[] {
  return entries.filter((e) => (area === "all" || e.areas.includes(area)) && (type === "all" || e.type === type));
}

/** Toggle an entry in the comparison pick (at most two; a third is refused, never swapped in silently). */
export function togglePick(picks: readonly string[], id: string): string[] {
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  return picks.length >= 2 ? [...picks] : [...picks, id];
}

/** Months as a stable key (YYYY-MM, local) for the timeline's month marks. */
export function monthKey(at: string): string {
  const d = new Date(at);
  return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : "";
}

/** Whole local days between two instants (a fact about dates, never a trend). */
export function daysApart(a: string, b: string): number {
  const day = (s: string) => { const d = new Date(s); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.abs(Math.round((day(a) - day(b)) / 86_400_000));
}

/* ── Connected knowledge (editorial navigation) ────────────────────────────── */

/**
 * Read ids next to a sub-area, then the area's own shelf. `resolve` is the
 * eligibility gate (learnCardById / the live catalogue): ids it refuses drop.
 */
export function readIdsFor(subs: readonly (string | null)[], areas: readonly DomainId[], areaReads: (d: DomainId) => readonly string[], max = 4): { sub: string[]; area: string[] } {
  const sub: string[] = [];
  for (const s of subs) for (const id of (s ? SUB_AREA_READS[s] : undefined) ?? []) if (!sub.includes(id)) sub.push(id);
  const area: string[] = [];
  for (const d of areas) for (const id of areaReads(d)) if (!sub.includes(id) && !area.includes(id)) area.push(id);
  return { sub: sub.slice(0, max), area: area.slice(0, Math.max(0, max - sub.length)) };
}
