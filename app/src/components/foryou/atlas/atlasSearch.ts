/**
 * Arbor 3.0 V15 Lane A — a question asked inside the Knowledge map jumps to
 * R3 (a concept family) or R4 (a read). Reads are ranked by the app's ONE
 * question-first search (lib/searchIndex `searchCatalog`: phrase match first,
 * then question-word overlap), then kept only when the read is in the live
 * map. Concept families match by name in either language. No new scoring.
 */
import { normalizeSearchText, searchCatalog } from "../../../lib/searchIndex";
import type { LearnCard } from "../../../learn/learnLibrary";
import type { AtlasFamily, AtlasIndex, CardHome } from "./atlasIndex";

export interface AtlasSearchResult {
  families: AtlasFamily[];
  reads: { card: LearnCard; home: CardHome }[];
}

export function searchAtlas(index: AtlasIndex, query: string, limit = 6): AtlasSearchResult {
  const q = normalizeSearchText(query);
  if (!q) return { families: [], reads: [] };
  const reads: AtlasSearchResult["reads"] = [];
  for (const e of searchCatalog(query, 60)) {
    if (e.kind !== "learn") continue;
    const card = index.card(e.id.slice("learn:".length));
    const home = card ? index.homes(card.id)[0] : undefined;
    if (card && home) reads.push({ card, home });
    if (reads.length >= limit) break;
  }
  const families = index.layers
    .flatMap((l) => l.domains.flatMap((d) => d.families))
    .filter((f) => normalizeSearchText(f.label.en).includes(q) || normalizeSearchText(f.label.he).includes(q))
    .slice(0, 4);
  return { families, reads };
}
