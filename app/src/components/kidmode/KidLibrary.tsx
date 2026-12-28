/**
 * KidLibrary — B-KID-85 (KB-28 + KA-04): the kid "My books" screen. It
 * replaces the kid story catalogue (crest, Sprout bubble, pack filter chips,
 * age switch, ribbons, virtue chips, the separate Library shelf) with ONE
 * cover grid: 2 columns at phone width, the title under each cover, the books
 * from the one list (kidBooks — the home row reads the same), then the saved
 * comics ("Made before") from this device. The overlay title names the
 * screen ("My books"); this component prints no second title and no back.
 *
 * - No filters, no ages, no "ORIGINAL" ribbon, no virtue tags, no counts.
 * - A finished book carries the small read mark (KidBookCover).
 * - KS3-I C8: a book without its own cover is a title card; neighbouring
 *   title cards stand on different Studio plates (kidBookPlates, for the
 *   grid's measured column count: 2 at phone width, 3+ from sm up), and the
 *   title is shown once per tile, in the same position below each picture.
 * - A child with nothing to read gets an honest line with the hero, never a
 *   grid of content written for someone else.
 * - Zero model calls: covers are static art or token title cards.
 * - Valley book (7 Dec 2026): the STOCK library books this child's age fits (The Festival of Many
 *   Flowers, ages 5–8) lead the grid as covers of their own (StockBookTile); a tap opens the
 *   existing library reader over the shell (the caller's `onOpenLibraryBook`).
 */
import { type KeyboardEvent, useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { ChildProfile, HeroStorySpec } from "../../types";
import { storyCoverArt, type KidThemeId } from "../../lib/kidThemeManifest";
import { kidsStoriesText } from "../../lib/i18nElevation/kidsStories";
import { HeroAvatar, resolveHeroUrl } from "../ui/HeroAvatar";
import { KID_BOOK_EAGER_COUNT, KidBookCover, kidBookPlates } from "./KidBookCover";
import KidComicsShelf from "./KidComicsShelf";
import { kidIsolate } from "./kidText";
import { heroSheetOwnerKey, subscribeHeroSheetOwner } from "../../lib/heroSheetStore";
import { scopedKidLibraryKey } from "./kidLibraryScope";
import type { KidBook } from "./kidBooks";
import { useHeroSheetState } from "./hero/useHeroSheet";
import type { HeroPoseId, HeroSheet } from "./hero/heroSheet";
import { BookReturns } from "./BookReturn";
import type { LibraryBookEntry } from "../../lib/bookAssets";
import { StockBookTile } from "./studioV2/missions/book/StockBookTile";
import "./kidLibrary.css";

// Keep the cover recognisable before a child can read its title. Use only
// poses on the same approved sheet. A missing pose goes straight to idle.
const COVER_POSE: Partial<Record<string, HeroPoseId>> = {
  "joseph-and-his-brothers": "hold-up",
  "moses-and-pharaoh": "freeze-b",
  "david-and-goliath": "dash",
  "noahs-ark": "cheer",
  "jonah-and-the-great-fish": "tiptoe",
  "jacob-wrestling-the-angel": "freeze-a",
};

export function coverFigure(sheet: HeroSheet | null, id: string): string | null {
  const sprite = sheet?.poses[COVER_POSE[id] ?? "idle"] ?? sheet?.poses.idle;
  return sprite?.url ?? null;
}

export interface KidLibraryProps {
  books: readonly KidBook[];
  theme: KidThemeId;
  lang: "en" | "he";
  childProfile: ChildProfile;
  /** The story whose book is opening (its cover is busy; the grid is inert). */
  loadingId: string | null;
  onOpen: (story: HeroStorySpec) => void;
  /** Eligible editions in reader order, including this child’s approved private books. */
  libraryBooks?: readonly LibraryBookEntry[];
  /** Book ids whose true ending the read ledger holds (the small read mark). */
  readLibraryBooks?: ReadonlySet<string>;
  onOpenLibraryBook?: (bookId: string) => void;
}

/** KS3-I C8: the number of columns the grid actually lays out (its resolved track list), kept
 *  current as the width changes; `fallback` before layout and where measuring is unavailable. */
function useGridColumns(el: HTMLElement | null, fallback: number): number {
  const [columns, setColumns] = useState(fallback);
  useLayoutEffect(() => {
    if (!el || typeof getComputedStyle !== "function") return;
    const measure = () => {
      const tracks = getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).filter((t) => t && t !== "none").length;
      setColumns(tracks > 0 ? tracks : fallback);
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el, fallback]);
  return columns;
}

// Keep native buttons and Tab order. Arrow keys follow the laid-out shelf,
// including a short last row. Only a focused cover can move focus.
export function navigateBookShelf(event: KeyboardEvent<HTMLUListElement>, columns: number) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const { currentTarget: grid, target, key } = event;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
  if (grid.ownerDocument.activeElement !== target || grid.getAttribute("aria-busy") === "true") return;
  const covers = Array.from(grid.querySelectorAll<HTMLButtonElement>(":scope > li > button"));
  const index = covers.findIndex(cover => cover === target);
  if (index < 0) return;

  const last = covers.length - 1;
  const rowStart = index - index % columns;
  let next = index;
  if (key === "Home") next = 0;
  else if (key === "End") next = last;
  else if (key === "ArrowUp" && rowStart > 0) next -= columns;
  else if (key === "ArrowDown" && rowStart + columns <= last) next = Math.min(index + columns, last);
  else if (key === "ArrowLeft" || key === "ArrowRight") {
    const forward = (key === "ArrowLeft") === (getComputedStyle(grid).direction === "rtl");
    next = forward ? Math.min(index + 1, rowStart + columns - 1, last) : Math.max(index - 1, rowStart);
  }
  if (next === index) return;
  event.preventDefault();
  covers[next].focus({ preventScroll: true });
  covers[next].scrollIntoView({ block: "nearest", inline: "nearest" });
}

export default function KidLibrary(props: KidLibraryProps) {
  // Remount the reading surface on every owner/child change. Merely keying
  // the nested shelf is insufficient: its "reading" callback can leave the
  // outer library grid hidden when a parent switches children or accounts.
  // A -> B -> A must also start with a closed reader, never reused old state.
  const owner = useSyncExternalStore(subscribeHeroSheetOwner, heroSheetOwnerKey, heroSheetOwnerKey);
  const scope = scopedKidLibraryKey(owner, props.childProfile.id);
  return <ScopedKidLibrary key={scope} {...props} owner={owner} scope={scope} />;
}

function ScopedKidLibrary({ books, theme, lang, childProfile, loadingId, onOpen, owner, scope, libraryBooks = [], readLibraryBooks, onOpenLibraryBook }: KidLibraryProps & { owner: string; scope: string }) {
  const editions = onOpenLibraryBook ? libraryBooks : [];
  // This state belongs to exactly one owner/child lifetime, not just a child id.
  // A saved comic open in the reader takes the whole surface.
  const [readingComic, setReadingComic] = useState(false);
  // B-BOOK-26: the child's own approved portrait on every title-card cover (never a shared likeness).
  const ownHero = resolveHeroUrl(childProfile) ? <HeroAvatar size={40} mood="wave" animate={false} ring={false} badge={false} decorative /> : undefined;
  // 5 Dec: the child's OWN full figure stands in each story's scene: only a sheet drawn for this
  // child (or their chosen stock hero), never the proof sheet or a placeholder (B-BOOK-31).
  const own = useHeroSheetState(childProfile);
  const sheet = own.ready && (own.from === "child" || own.from === "device" || own.from === "stock") ? own.sheet : null;
  // The tile before and the tile above are a title card's neighbours; "above" is `columns` back,
  // measured from the laid-out grid (2 at phone width, 3+ in the sm+ auto-fit grid).
  const [grid, setGrid] = useState<HTMLUListElement | null>(null);
  const columns = useGridColumns(grid, 2);
  const plates = kidBookPlates(books.map((b) => ({ pack: b.story.pack, titleCard: !storyCoverArt(theme, b.story.id) })), columns);
  return (
    <div className="space-y-6" data-testid="kid-library" data-kid-library-page="">
      {!readingComic && (books.length + editions.length > 0 ? (
        <BookReturns childId={childProfile.id} finished={readLibraryBooks}>
        <ul ref={setGrid} onKeyDown={event => navigateBookShelf(event, columns)} data-kid-studio="" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(160px,240px))] sm:justify-center" data-kid-library-grid="" style={{ listStyle: "none", margin: 0, padding: 0 }} aria-busy={loadingId ? true : undefined}>
          {editions.map((entry) => (
            <li key={`library:${entry.book.id}`} style={{ opacity: loadingId ? 0.6 : 1 }}>
              <StockBookTile entry={entry} childId={childProfile.id} lang={lang} theme={theme} read={!!readLibraryBooks?.has(entry.book.id)} readLabel={kidsStoriesText("kidBooks.readMark", lang)} onOpen={() => { if (!loadingId) onOpenLibraryBook?.(entry.book.id); }} />
            </li>
          ))}
          {books.map((b, i) => (
            <li key={b.story.id} style={{ opacity: loadingId && loadingId !== b.story.id ? 0.6 : 1 }}>
              <KidBookCover
                layout="grid"
                shelfCaption
                lang={lang}
                eager={i < KID_BOOK_EAGER_COUNT}
                storyId={b.story.id}
                title={kidIsolate(lang === "he" ? b.story.titleHe : b.story.title)}
                pack={b.story.pack}
                theme={theme}
                read={b.state === "finished"}
                readLabel={kidsStoriesText("kidBooks.readMark", lang)}
                onOpen={() => { if (!loadingId) onOpen(b.story); }}
                hero={ownHero}
                figure={coverFigure(sheet, b.story.id)}
                plate={plates[i]}
              />
            </li>
          ))}
        </ul>
        </BookReturns>
      ) : (
        // B-KID-172: the Studio's frosted card, not the comic ink panel.
        <div className="flex flex-col items-center gap-3 p-6 text-center" data-testid="kid-library-empty" data-kid-studio="" style={{ border: "1px solid var(--studio-surface)", borderRadius: "var(--studio-radius-card)", background: "var(--studio-frost)", boxShadow: "0 6px 18px var(--studio-shade)" }}>
          <HeroAvatar size={88} mood="think" animate={false} decorative />
          <p className="kid-type-label" dir="auto" style={{ margin: 0, fontFamily: "var(--studio-font)", fontWeight: 800, color: "var(--studio-graphite)" }}>{kidsStoriesText("kidBooks.empty", lang)}</p>
        </div>
      ))}
      {/* "Made before": the saved comics, after the books, only those that open on this device. */}
      {owner !== "signed-out" && <KidComicsShelf key={scope} authKey={owner} childProfile={childProfile} variant="madeBefore" onReadingChange={setReadingComic} />}
    </div>
  );
}
