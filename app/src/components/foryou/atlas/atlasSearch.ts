/** Topics and groups match either language. Reads retain the app's question-first
 * ranking, opening in the selected lens whenever the read belongs there. */
import { normalizeSearchText, searchCatalog } from "../../../lib/searchIndex";
import type { LearnCard } from "../../../learn/learnLibrary";
import type { AtlasDomain, AtlasFamily, AtlasIndex, CardHome } from "./atlasIndex";
import type { AtlasLens } from "./atlasCopy";

export interface AtlasSearchResult {
  domains: AtlasDomain[];
  families: AtlasFamily[];
  reads: { card: LearnCard; home: CardHome }[];
}

export function searchAtlas(index: AtlasIndex, query: string, limit = 6, lens?: AtlasLens): AtlasSearchResult {
  const q = normalizeSearchText(query);
  if (!q) return { domains: [], families: [], reads: [] };
  const matches = ({ label }: AtlasDomain | AtlasFamily) =>
    normalizeSearchText(label.en).includes(q) || normalizeSearchText(label.he).includes(q);
  const topics = index.layers.flatMap((l) => l.domains)
    .filter((d) => d.available)
    .sort((a, b) => Number(b.layer === lens) - Number(a.layer === lens));
  const domains = topics.filter(matches).slice(0, 4);
  const families = topics.flatMap((d) => d.families).filter(matches).slice(0, 4);
  const reads: AtlasSearchResult["reads"] = [];
  for (const e of searchCatalog(query, 60)) {
    if (e.kind !== "learn") continue;
    const card = index.card(e.id.slice("learn:".length));
    if (!card) continue;
    const homes = index.homes(card.id);
    const home = homes.find((h) => index.domain(h.domainId)?.layer === lens) ?? homes[0];
    if (home) reads.push({ card, home });
    if (reads.length >= limit) break;
  }
  return { domains, families, reads };
}
