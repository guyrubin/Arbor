import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useNowClock } from "../../companion/useNowClock";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { bedtimeDoorOpen } from "../../../lib/timeOfDay";
import { heGender } from "../../../lib/library/bookText";
import type { PlanBookDoc } from "../../../lib/library/plans/planBookDoc";
import { dayKey, leadPlan, recordTry, tonightStepForChild, tryRecorded } from "../../../lib/plans/planWeek";
import { useChildLibraryBooks } from "../useChildLibraryBooks";
import { kidSfx } from "../audio/kidAudio";
import type { StudioWorldId } from "./studioCatalog";

export interface StudioPlanRailOptions {
  lang: "en" | "he";
  /** Opens a library book over the shell (the plan book's deep link). */
  onOpenBook?: (bookId: string) => void;
  /** Without a printed sheet, the plan book's shelf (Hero Stories) opens instead. */
  onWorld: (worldId: StudioWorldId) => void;
}

/** S1 (surfacing), shared by both kid homes (legacy StudioHome and the 3.0 valley).
 *  Exactly one home is mounted at a time, so this hook is the single owner of a
 *  "I tried!" write: one LOCAL day key merged into the plan row's `tries` (a count,
 *  never a streak, never "missed"). Moved here unchanged from StudioHome. */
export function useStudioPlanRail({ lang, onOpenBook, onWorld }: StudioPlanRailOptions) {
  const { childProfile } = useArbor();
  const { user } = useAuth();
  const planRows = useChildCollection<PlanBookDoc>(childProfile.id, "books", { trackConfirmation: true, acceptCachedNoPendingWrites: true });
  const now = useNowClock();
  const plan = useMemo(() => leadPlan(planRows.items, now), [planRows.items, now]);
  const books = useChildLibraryBooks(childProfile.id);
  const planEntry = plan ? books.find((e) => e.book.id === plan.doc.bookId) : undefined;
  const step = plan ? tonightStepForChild(plan.doc, lang, heGender(childProfile.gender)) : null;
  // A pending Firestore snapshot is not an earned action. Never show
  // "I tried tonight!" before confirmation or after an owner/child switch.
  const tryScope = `${user?.uid ?? "signed-out"}:${childProfile.id}:${plan?.doc.id ?? "none"}:${dayKey(now)}`;
  type TryGuard = { scope: string; busy: boolean; active: boolean };
  const tryGuard = useRef<TryGuard>({ scope: tryScope, busy: false, active: true });
  if (tryGuard.current.scope !== tryScope) {
    tryGuard.current.active = false;
    tryGuard.current = { scope: tryScope, busy: false, active: true };
  }
  const guard = tryGuard.current;
  const useLifetimeEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useLifetimeEffect(() => { guard.active = true; return () => { guard.active = false; }; }, [guard]);
  const latestRows = useRef(planRows);
  latestRows.current = planRows;
  const [trySave, setTrySave] = useState<{ guard: TryGuard; status: "saving" | "error" | "saved" } | null>(null);
  const tryStatus = trySave?.guard === guard ? trySave.status : null;
  const currentTry = () => guard.active && tryGuard.current === guard && dayKey(new Date()) === dayKey(now);
  const tried = !!plan && ((planRows.confirmed && tryRecorded(plan.doc, now)) || tryStatus === "saved");
  const tryPending = tryGuard.current.busy || tryStatus === "saving";
  const tryReady = !!user && planRows.loaded && planRows.confirmed && !planRows.error && planRows.isCurrent();
  const evening = bedtimeDoorOpen(now.getHours());
  const openPlanBook = () => { if (planEntry && onOpenBook) onOpenBook(planEntry.book.id); else onWorld("stories"); };
  const tryTonight = async () => {
    if (!currentTry() || !plan || tried || guard.busy || !tryReady || !planRows.isCurrent()) return;
    guard.busy = true;
    setTrySave({ guard, status: "saving" });
    const { tries, updatedAt } = recordTry(plan.doc, new Date());
    // Sparse merge preserves the parent's concurrent approval, night
    // confirmations and plan choices. No child score or observation is written.
    const patch = { id: plan.doc.id, tries, updatedAt } as PlanBookDoc;
    try {
      await planRows.upsert(patch, { merge: true, requireAcknowledgement: true });
      if (currentTry()) {
        // A normal pending/ack snapshot retires the original read receipt.
        // Settle this operation using the current read, never the captured one.
        const confirmed = latestRows.current.isCurrent();
        setTrySave(confirmed ? { guard, status: "saved" } : null);
        if (confirmed) kidSfx("tap");
      }
    } catch {
      if (currentTry()) setTrySave({ guard, status: "error" });
    } finally {
      if (currentTry()) guard.busy = false;
    }
  };
  return {
    plan, step, evening, tried, tryPending, tryReady, tryStatus,
    /** The rows have loaded (the "keep it when the book is ready" hint waits for this). */
    loaded: planRows.loaded,
    openPlanBook, tryTonight,
  };
}
