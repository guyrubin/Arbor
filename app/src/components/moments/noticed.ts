/**
 * AB-Child-D "Arbor noticed" — readings about WHEN and WHERE kept moments
 * happened, never about how the child is doing. Each reading is built only
 * from the parent's filed moments (an area the parent confirmed) and the place
 * they tagged or the clock time of the record; a hard moment is never read
 * (a "more of this" reading about it would sound like a judgement). Every
 * reading names how many moments it rests on. Pure.
 */
import { DOMAIN_IDS, type DomainId } from "../../lib/domains/registry";
import type { Observation } from "../../lib/observations";
import type { BehaviorContext } from "../../types";
import { isKind, placeOf } from "./momentsModel";

export type NoticedKind = "place" | "weekend" | "evening" | "morning";

export interface NoticedReading {
  /** Stable for the same moments: the parent's answer is stored against it. */
  id: string;
  kind: NoticedKind;
  domain: DomainId;
  /** Place readings: the places, most moments first (ties in a fixed order). */
  places: BehaviorContext[];
  /** The moments it rests on, newest first. */
  moments: Observation[];
}

const PLACE_ORDER: readonly BehaviorContext[] = ["Home", "School", "Transit", "Public"];
const DAY = 86_400_000;
const when = (o: Observation) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(o.at) ? `${o.at}T12:00:00` : o.at);

/** Moments a reading may use: dated, filed in `domain`, not hard, in the window. */
function readable(observations: readonly Observation[], domain: DomainId, now: Date, days: number): Observation[] {
  const from = now.getTime() - days * DAY;
  return observations
    .filter((o) => o.origin === "behaviorLogs" && o.domains.includes(domain) && !isKind(o, "hard"))
    .filter((o) => { const t = when(o).getTime(); return Number.isFinite(t) && t >= from && t <= now.getTime(); })
    .sort((a, b) => when(b).getTime() - when(a).getTime());
}

/** Up to `max` readings, at most one per area: a place reading first, then one about the time of day or week. */
export function noticedReadings(observations: readonly Observation[], now: Date, max = 2): NoticedReading[] {
  const out: NoticedReading[] = [];
  const used = new Set<DomainId>();
  // Where: the area with the most placed moments in eight weeks (three or more, two places or more).
  let best: NoticedReading | null = null;
  for (const domain of DOMAIN_IDS) {
    const placed = readable(observations, domain, now, 56).filter((o) => placeOf(o));
    if (placed.length < 3) continue;
    const counts = new Map<BehaviorContext, number>();
    for (const o of placed) counts.set(placeOf(o)!, (counts.get(placeOf(o)!) ?? 0) + 1);
    if (counts.size < 2) continue;
    const places = [...counts.keys()].sort((a, b) => (counts.get(b)! - counts.get(a)!) || PLACE_ORDER.indexOf(a) - PLACE_ORDER.indexOf(b));
    if (!best || placed.length > best.moments.length) {
      best = { id: `place:${domain}:${placed.map((o) => o.id).join(",")}`, kind: "place", domain, places, moments: placed };
    }
  }
  if (best) { out.push(best); used.add(best.domain); }
  // When: two or more moments in four weeks, every one at the weekend, or every one in the evening or the morning.
  for (const domain of DOMAIN_IDS) {
    if (out.length >= max) break;
    if (used.has(domain)) continue;
    const recent = readable(observations, domain, now, 28).filter((o) => !/^\d{4}-\d{2}-\d{2}$/.test(o.at));
    if (recent.length < 2) continue;
    const kind: NoticedKind | null = recent.every((o) => [0, 6].includes(when(o).getDay())) ? "weekend"
      : recent.every((o) => when(o).getHours() >= 17) ? "evening"
      : recent.every((o) => when(o).getHours() < 10) ? "morning" : null;
    if (!kind) continue;
    out.push({ id: `${kind}:${domain}:${recent.map((o) => o.id).join(",")}`, kind, domain, places: [], moments: recent });
    used.add(domain);
  }
  return out;
}
