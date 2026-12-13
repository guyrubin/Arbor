import { loadShowAllAges } from "../../../lib/ageFilter";
import type { LibraryBookEntry } from "../../../lib/bookAssets";
import { storyLanguage } from "../../../lib/heroJourneys";
import { kidBooks, kidShelfFor } from "../kidBooks";
import type { KidSouvenir } from "../rewards/kidSouvenirs";

type ShelfBook =
  | { kind: "library"; id: string; title: string; entry: LibraryBookEntry }
  | { kind: "story"; id: string; title: string };
type Tile = { item: KidSouvenir; book?: ShelfBook };

/** Start with souvenirStrip's validated newest-first records. Only the child's
 * current shelf supplies book titles, pictures and reader targets. A replacement
 * and its older edition share a cover. Unresolved records share a quiet marker
 * until their book is available again. Neither case rewrites the ledger. */
export function collectionTiles(
  items: readonly KidSouvenir[],
  library: readonly LibraryBookEntry[],
  uiLang: "en" | "he",
  aiLang: string,
  ageMonths: number | null,
): Tile[] {
  if (!items.some(item => item.kind === "book")) return items.map(item => ({ item }));
  const byRef = new Map<string, ShelfBook>();
  for (const { story } of kidBooks({
    lang: storyLanguage(uiLang, aiLang), ageMonths, showAllAges: loadShowAllAges("hero-journeys"),
    stories: kidShelfFor(library), runs: [], hasCover: () => false,
  })) {
    byRef.set(story.id, { kind: "story", id: story.id, title: uiLang === "he" ? story.titleHe : story.title });
  }
  for (const entry of library) {
    const { book } = entry;
    const target: ShelfBook = { kind: "library", id: book.id, title: book.title[uiLang], entry };
    byRef.set(book.id, target);
    if (book.kind !== "plan" && book.replacesStory) byRef.set(book.replacesStory, target);
  }
  const seen = new Set<string | undefined>();
  const tiles: Tile[] = [];
  for (const item of items) {
    if (item.kind === "world") {
      tiles.push({ item });
      continue;
    }
    const book = byRef.get(item.refId);
    if (seen.has(book?.id)) continue;
    seen.add(book?.id);
    tiles.push({ item, book });
  }
  return tiles;
}
