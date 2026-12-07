/** A stock library book on "My books" (KidLibrary): the same 3:4 cover object and caption as a
 *  story's KidBookCover, the cover's own picture window (LibraryBookCover: the book's cover plate,
 *  no hero) over the kit's title card while it loads, and the small read mark when the read ledger
 *  holds a true ending. One tap opens the book in the existing reader. No count, no badge. */
import type { LibraryBookEntry } from "../../../../../lib/bookAssets";
import { KID_BOOK_ASPECT, KidBookTitleCard } from "../../../KidBookCover";
import { LibraryBookCover } from "../../../LibraryBookCover";
import type { KidThemeId } from "../../../../../lib/kidThemeManifest";

export interface StockBookTileProps {
  entry: LibraryBookEntry;
  childId: string;
  lang: "en" | "he";
  theme: KidThemeId;
  read: boolean;
  readLabel: string;
  onOpen: () => void;
}

export function StockBookTile({ entry, childId, lang, theme, read, readLabel, onOpen }: StockBookTileProps) {
  const title = entry.book.title[lang];
  return (
    <button type="button" onClick={onOpen} data-kid-library-book={entry.book.id} data-kid-studio="" className="play-pressable"
      style={{ appearance: "none", cursor: "pointer", textAlign: "start", display: "flex", flexDirection: "column", inlineSize: "100%", minBlockSize: 44,
        // the shelf grid's Studio picture tile (kidBookCover.css, B-KID-172): a white card, the cover on top, its title inside
        padding: "6px 6px 10px", gap: 8, border: "1px solid var(--studio-surface)", borderRadius: "var(--studio-radius-card)", background: "var(--studio-surface)", boxShadow: "0 6px 18px var(--studio-shade)" }}>
      <span className="kid-book-cover__object" style={{ position: "relative", display: "block", overflow: "hidden", inlineSize: "100%", aspectRatio: KID_BOOK_ASPECT, background: "var(--studio-pearl)" }}>
        <KidBookTitleCard title={title} pack="growth" theme={theme} titleSize={16} />
        <LibraryBookCover childId={childId} entry={entry} />
        {read && (
          <span role="img" aria-label={readLabel} data-kid-book-read=""
            style={{ position: "absolute", insetBlockStart: 6, insetInlineEnd: 6, inlineSize: 26, blockSize: 26, display: "grid", placeItems: "center", borderRadius: 999, background: "var(--studio-surface)", border: "1px solid var(--studio-line)", color: "var(--studio-teal-ink)" }}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </span>
      <span dir="auto" style={{ paddingInline: 4, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: "var(--kid-t-label)", lineHeight: 1.2, color: "var(--studio-graphite)" }}>
        {title}
      </span>
    </button>
  );
}
