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
import { useMemo, useSyncExternalStore } from "react";
import { useChildCollection, type ChildCollection } from "../../hooks/useChildCollection";
import { bookDocsOnDevice, libraryBookEntries, stockLibraryBookEntries, type LibraryBookEntry } from "../../lib/bookAssets";
import { knownAgeMonthsOf, type AgedChild } from "../../lib/age/forChild";
import type { BookAssetsDoc } from "../../lib/library/bookAssetPaths";
import { heroSheetOwnerKey, subscribeHeroSheetOwner } from "../../lib/heroSheetStore";
import { isPlanNarrationDoc, planNarrationSetId } from "../../lib/library/plans/planNarration";
import { planBookId, readPlanBookDoc, type PlanBookDoc } from "../../lib/library/plans/planBookDoc";

// Match the Studio plan rail: acknowledged cached books remain usable offline.
// A pending local write cannot introduce private text or a new voice set.
const shelfRead = { trackConfirmation: true, acceptCachedNoPendingWrites: true };

function readable(owner: string, rows: Pick<ChildCollection<BookAssetsDoc>, "loaded" | "confirmed" | "error" | "remote" | "ownerUid">) {
  if (!rows.loaded || !rows.confirmed || rows.error || owner === "signed-out") return false;
  return rows.remote ? rows.ownerUid === owner : owner === "local-sandbox" && bookDocsOnDevice();
}

export function useChildLibraryBooks(childId: string, child?: AgedChild | null): LibraryBookEntry[] {
  const owner = useSyncExternalStore(subscribeHeroSheetOwner, heroSheetOwnerKey, heroSheetOwnerKey);
  const col = useChildCollection<BookAssetsDoc>(childId, "bookAssets", shelfRead);
  const plans = useChildCollection<PlanBookDoc>(childId, "books", shelfRead);
  const assetsReady = readable(owner, col);
  const plansReady = readable(owner, plans);
  const own = useMemo(() => {
    if (!assetsReady) return [];
    // A plan and its optional name-bearing voice have independent child keys.
    // A missing or mismatched voice leaves the correct book readable in silence.
    const docs = col.items.filter(d => !isPlanNarrationDoc(d) || d.setId === planNarrationSetId(childId));
    const approved = plansReady ? plans.items.filter(row => {
      const plan = readPlanBookDoc(row);
      return plan && plan.id === planBookId(plan.pattern, childId);
    }) : [];
    return libraryBookEntries(docs, approved, new Date());
  }, [assetsReady, plansReady, childId, col.items, plans.items]);
  // A birthday can change eligibility within a band. Use exact months (memo key): a re-rendered profile object changes nothing.
  const months = knownAgeMonthsOf(child);
  const stock = useMemo(() => (months !== null ? stockLibraryBookEntries(child) : []), [months]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (stock.length ? [...own, ...stock.filter((s) => !own.some((e) => e.book.id === s.book.id))] : own), [own, stock]);
}
