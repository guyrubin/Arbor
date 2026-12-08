/**
 * Arbor 3.0 V15 Lane A — the Knowledge map's place in the URL.
 *
 * Every resolution and selection lives in the existing For you hash
 * (`#/masterclasses?view=atlas&…`), so browser Back/Forward and the in-app
 * up path return to the exact resolution and selection. No new route, no
 * store. Ids that do not resolve against the LIVE index are dropped (a read
 * withdrawn since the link was made falls back to its family and says so).
 *
 *   lens = self | child | family     (default self)
 *   d    = domain id                  (R2)
 *   f    = concept family id          (R3)
 *   c    = read id                    (R4)
 *   step = do                         (R5)
 *   g    = list                       (R4 connections as a list; default map)
 *   q    = a question typed into the map's own search
 */
import { routeHash } from "../../../lib/routes";
import type { AtlasLens } from "./atlasCopy";
import type { AtlasIndex } from "./atlasIndex";

export interface AtlasState {
  lens: AtlasLens;
  d: string | null;
  f: string | null;
  c: string | null;
  step: "do" | null;
  g: "map" | "list";
  q: string | null;
  /** A `c` was asked for but is not eligible now (withdrawn / expired / unknown). */
  dropped: boolean;
}

export const LENSES: readonly AtlasLens[] = ["self", "child", "family"];
const isLens = (v: string | null): v is AtlasLens => !!v && (LENSES as readonly string[]).includes(v);

/** The lens's foreground layer. */
export const LENS_LAYER: Record<AtlasLens, "self" | "child" | "family"> = { self: "self", child: "child", family: "family" };

export function atlasStateOf(q: URLSearchParams, index: AtlasIndex): AtlasState {
  const lens = isLens(q.get("lens")) ? (q.get("lens") as AtlasLens) : "self";
  const g = q.get("g") === "list" ? "list" : "map";
  const query = (q.get("q") ?? "").trim() || null;
  let d = index.domain(q.get("d")) ? q.get("d") : null;
  let f: string | null = null;
  let c: string | null = null;
  let dropped = false;
  const fam = index.family(q.get("f"));
  if (d && fam && fam.domainId === d) f = fam.id;
  const askedC = q.get("c");
  if (d && askedC) {
    const card = index.card(askedC);
    const home = card ? index.homes(card.id).find((h) => h.domainId === d && (!f || h.familyId === f)) ?? index.homes(card.id).find((h) => h.domainId === d) : undefined;
    if (card && home) { f = home.familyId; c = card.id; }
    else dropped = true;
  }
  if (!d) { f = null; }
  const step = c && q.get("step") === "do" ? "do" : null;
  return { lens, d, f, c, step, g, q: query, dropped };
}

/** 1 overview · 2 domain · 3 family · 4 read · 5 try it. */
export function depthOf(s: Pick<AtlasState, "d" | "f" | "c" | "step">): 1 | 2 | 3 | 4 | 5 {
  if (s.c && s.step === "do") return 5;
  if (s.c) return 4;
  if (s.f) return 3;
  if (s.d) return 2;
  return 1;
}

export type AtlasTarget = Partial<Pick<AtlasState, "lens" | "d" | "f" | "c" | "step" | "g" | "q">>;

/** The params for a target (lens kept unless overridden; empty values omitted). */
export function atlasParams(t: AtlasTarget): Record<string, string | null> {
  return {
    view: "atlas",
    lens: t.lens && t.lens !== "self" ? t.lens : null,
    d: t.d ?? null,
    f: t.d ? t.f ?? null : null,
    c: t.d ? t.c ?? null : null,
    step: t.c && t.step === "do" ? "do" : null,
    g: t.c && t.g === "list" ? "list" : null,
    q: t.q ?? null,
  };
}

/** `#/masterclasses?view=atlas&…` for an anchor's href (a real link: Back returns). */
export function atlasHref(t: AtlasTarget): string {
  return `#${routeHash("masterclasses", atlasParams(t))}`;
}

/** The selection one level up (the in-app Back / up path). */
export function upOf(s: AtlasState): AtlasTarget {
  const depth = depthOf(s);
  const base = { lens: s.lens };
  if (depth === 5) return { ...base, d: s.d, f: s.f, c: s.c, g: s.g };
  if (depth === 4) return { ...base, d: s.d, f: s.f };
  if (depth === 3) return { ...base, d: s.d };
  return base;
}

/** The key of the control that opened the CURRENT level (focused again on the way back up). */
export function childKeyAt(s: AtlasState, depth: number): string | null {
  if (depth === 1) return s.d ? `d:${s.d}` : null;
  if (depth === 2) return s.f ? `f:${s.f}` : null;
  if (depth === 3) return s.c ? `c:${s.c}` : null;
  if (depth === 4) return s.step ? "step:do" : null;
  return null;
}
