/**
 * B-BOOK release — the new library books THIS child can open in Kid Mode:
 * a book from lib/library whose `bookAssets` doc (the child's private hero
 * sheet + narration, uploaded by an admin) covers every pose the book needs.
 * Cloud-only in a Firebase build (the files live in Storage); a child without
 * assets gets [] — and the kid home is exactly as before (no silhouette, no
 * empty card). K2: the local sandbox (no Firebase) reads the doc the book
 * sheet builder kept on the device.
 * Valley book (7 Dec 2026): a caller that passes the child also gets the STOCK books whose age
 * bands hold the child's band (lib/bookAssets stockLibraryBookEntries: no private files, no hero,
 * so no load to wait for), after the child's own books.
 */
import { useMemo } from "react";
import { useChildCollection } from "../../hooks/useChildCollection";
import { bookDocsOnDevice, libraryBookEntries, stockLibraryBookEntries, type LibraryBookEntry } from "../../lib/bookAssets";
import { knownAgeMonthsOf, type AgedChild } from "../../lib/age/forChild";
import type { BookAssetsDoc } from "../../lib/library/bookAssetPaths";
import type { PlanBookDoc } from "../../lib/library/plans/planBookDoc";

export function useChildLibraryBooks(childId: string, child?: AgedChild | null): LibraryBookEntry[] {
  const col = useChildCollection<BookAssetsDoc>(childId, "bookAssets");
  // B-BOOK-75: the child's composed Everyday Plan books (the parent's choices;
  // the words are recomposed on read). Shown only with a complete plan sheet.
  const plans = useChildCollection<PlanBookDoc>(childId, "books");
  const own = useMemo(
    () => (col.loaded && !col.error && (col.remote || bookDocsOnDevice()) ? libraryBookEntries(col.items, plans.loaded && !plans.error ? plans.items : [], new Date()) : []),
    [col.items, col.remote, col.loaded, col.error, plans.items, plans.loaded, plans.error],
  );
  // A birthday can change eligibility within a band. Use exact months (memo key): a re-rendered profile object changes nothing.
  const months = knownAgeMonthsOf(child);
  const stock = useMemo(() => (months !== null ? stockLibraryBookEntries(child) : []), [months]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (stock.length ? [...own, ...stock.filter((s) => !own.some((e) => e.book.id === s.book.id))] : own), [own, stock]);
}
