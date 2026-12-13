/** My books uses the same 3:4 cover window as the reader. Both private
 * and shared editions keep their full title, credit and return action. */
import type { LibraryBookEntry } from "../../../../../lib/bookAssets";
import { KID_BOOK_ASPECT, KidBookTitleCard } from "../../../KidBookCover";
import { BookReturn, useBookFinished } from "../../../BookReturn";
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
  const finished = useBookFinished(entry.book.id) || read;
  return (
    <button type="button" onClick={onOpen} data-kid-library-book={entry.book.id} data-kid-studio="" className="play-pressable"
      style={{ appearance: "none", cursor: "pointer", textAlign: "start", display: "flex", flexDirection: "column", inlineSize: "100%", minBlockSize: 48,
        // the shelf grid's Studio picture tile (kidBookCover.css, B-KID-172): a white card, the cover on top, its title inside
        padding: "6px 6px 10px", gap: 8, border: "1px solid var(--studio-surface)", borderRadius: "var(--studio-radius-card)", background: "var(--studio-surface)", boxShadow: "0 6px 18px var(--studio-shade)" }}>
      <span className="kid-book-cover__object" style={{ position: "relative", display: "block", overflow: "hidden", inlineSize: "100%", aspectRatio: KID_BOOK_ASPECT, background: "var(--studio-pearl)" }}>
        <KidBookTitleCard title="" pack="growth" theme={theme} titleSize={16} />
        <LibraryBookCover childId={childId} entry={entry} />
        {finished && (
          <span role="img" aria-label={readLabel} data-kid-book-read=""
            style={{ position: "absolute", insetBlockStart: 6, insetInlineEnd: 6, inlineSize: 26, blockSize: 26, display: "grid", placeItems: "center", borderRadius: 999, background: "var(--studio-surface)", border: "1px solid var(--studio-line)", color: "var(--studio-teal-ink)" }}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </span>
      <span style={{ paddingInline: 4, fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: "var(--kid-t-label)", lineHeight: 1.3, color: "var(--studio-graphite)" }}>
        <span dir="auto">{title}</span>
        {entry.book.credits && <span data-kid-book-credit="" dir="auto">{entry.book.credits.label[lang]}</span>}
        <BookReturn entry={entry} id={entry.book.id} lang={lang} read={read} />
      </span>
    </button>
  );
}
