import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useChildCollection, type ChildCollection } from "../../hooks/useChildCollection";
import { heroSheetOwnerKey, subscribeHeroSheetOwner } from "../../lib/heroSheetStore";
import { BOOK_READS, lastFinishByBook, type BookRead } from "../../lib/bookReads";
import type { LibraryBookEntry } from "../../lib/bookAssets";
import { bookEdition, resumeBook, type BookBookmark } from "../../lib/library/bookBookmarks";
import { COVER, END } from "../../lib/library/bookFlow";
import { kidsStoriesText } from "../../lib/i18nElevation/kidsStories";

type Returns = { bookmarks: readonly BookBookmark[]; finished: ReadonlySet<string> };
const Progress = createContext<Returns>({ bookmarks: [], finished: new Set() });

/** The reader accepts offline snapshots for the active account. An errored
 * listener's local fallback and a previous owner's rows are never positions. */
export function shelfRows<T extends { id: string }>(store: ChildCollection<T>, owner: string): readonly T[] {
  if (!store.loaded || store.error || owner === "signed-out") return [];
  const owned = store.remote ? store.ownerUid === owner : owner === "local-sandbox" && store.isCurrent();
  return owned ? store.items : [];
}

/** One listener per shelf, not one per tile. My books already holds the
 * ledger. Mine has a souvenir list, which cannot stand in for a finish. */
export function BookReturns({ childId, finished, children }: { childId: string; finished?: ReadonlySet<string>; children: ReactNode }) {
  const owner = useSyncExternalStore(subscribeHeroSheetOwner, heroSheetOwnerKey, heroSheetOwnerKey);
  const [refresh, setRefresh] = useState(false);
  const scope = owner === "signed-out" || refresh ? "" : childId;
  const local = owner === "local-sandbox";
  const bookmarks = useChildCollection<BookBookmark>(scope, "bookBookmarks", { trackConfirmation: true });
  const reads = useChildCollection<BookRead>(finished && !local ? "" : scope, BOOK_READS);
  // A local sandbox emits no storage event in the tab that made the write.
  // Refresh only stale subscriptions when the reader restores its opener.
  // The button stays mounted and focused throughout.
  useEffect(() => {
    if (!local) return;
    if (refresh) { setRefresh(false); return; }
    const check = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.matches("button[data-kid-library-book]")) return;
      if ((bookmarks.loaded && !bookmarks.isCurrent()) || (reads.loaded && !reads.isCurrent())) setRefresh(true);
    };
    document.addEventListener("focusin", check);
    return () => document.removeEventListener("focusin", check);
  }, [local, refresh, bookmarks, reads]);
  const positions = shelfRows(bookmarks, owner);
  const ledger = shelfRows(reads, owner);
  const value = useMemo(() => ({
    bookmarks: positions,
    finished: ledger.length ? new Set(lastFinishByBook(ledger, Date.now()).keys()) : finished ?? new Set<string>(),
  }), [positions, ledger, finished]);
  return <Progress.Provider value={value}>{children}</Progress.Provider>;
}

/** A mid-story reread takes priority over an earlier finish. Cover, stale
 * edition, unknown branch and out-of-path pages never promise a resume. */
export function libraryReturn(entry: LibraryBookEntry, bookmarks: readonly BookBookmark[], read: boolean) {
  const row = bookmarks.find(item => item?.id === entry.book.id);
  if (row) {
    const { at } = resumeBook(entry.book, bookEdition(entry.book, entry.doc), row);
    if (at !== COVER && at !== END) return "continue";
  }
  return read ? "again" : null;
}

export function useBookFinished(id: string) {
  return useContext(Progress).finished.has(id);
}

export function BookReturn({ id, entry, lang, read }: { id: string; entry?: LibraryBookEntry; lang: "en" | "he"; read?: boolean }) {
  const { bookmarks, finished } = useContext(Progress);
  const completed = read || finished.has(id);
  const action = useMemo(() => entry ? libraryReturn(entry, bookmarks, completed) : completed ? "again" : null,
    [bookmarks, entry, completed]);
  if (!action) return null;
  return <span data-kid-book-return={action} lang={lang} dir={lang === "he" ? "rtl" : "ltr"}>
    {action === "continue" ? (lang === "he" ? "להמשיך" : "Continue") : kidsStoriesText("reader.again", lang)}
  </span>;
}
