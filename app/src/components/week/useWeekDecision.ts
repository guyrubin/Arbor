import { useEffect, useRef, useState } from "react";
import { track } from "../../lib/analytics";
import { trackPlanDateCovered } from "../../lib/arborEvents";
import { dayKey, type FamilyPlanAdult } from "../../lib/familyPlan/model";
import type { NeedItem } from "../../lib/week/weekAtGlance";
import type { FamilyWeek } from "./useFamilyWeek";
import { prepareWeekWrites, reverseWeekWrites, writeWeekRows, type WeekAction, type WeekWrite } from "./weekActions";
import type { WeekCopy } from "./weekCopy";

interface Request {
  action: WeekAction;
  title: string;
  writes: WeekWrite[];
  day: string;
  stale: number;
  completed: WeekWrite[];
}
interface Receipt extends Request { saving: boolean }

export function weekReceiptText(receipt: Receipt, c: WeekCopy) {
  const { action, saving, completed, stale, writes, title } = receipt;
  if (saving) return action === "undo" ? c.undoing : c.saving;
  const left = stale + writes.length;
  if (!completed.length) return !writes.length ? c.stale : action === "undo" ? c.failedUndo : c.failed;
  if (left) return (action === "undo" ? c.partialUndo : c.partial)(completed.length, left);
  if (action === "undo") return c.undone;
  return (action === "take" ? c.took : action === "done" ? c.ticked : c.changed)(title);
}

/** A single request owns the receipt, across re-renders and layout changes.
 * Re-entry under a different child or parent mounts a fresh Week page. */
export function useWeekDecision(fw: FamilyWeek, me: FamilyPlanAdult, onSettled: (reviewDone: boolean) => void) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const mounted = useRef(true);
  const locked = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = async (request: Request) => {
    if (locked.current) return;
    locked.current = true;
    const { action, writes, completed } = request;
    setReceipt({ ...request, saving: true });
    const valid = () => mounted.current && request.day === dayKey(new Date());
    try {
      const result = await writeWeekRows(writes, fw.planOf, valid);
      if (!mounted.current) return;
      const { changed, stale, failed } = result;
      setReceipt({ ...request, saving: false, writes: failed, stale: request.stale + stale, completed: [...completed, ...changed] });
      onSettled(!failed.length);
      if (!changed.length) return;
      if (action === "change") {
        const { before, after } = changed[0];
        track("family_plan_change_applied", { asked_again: after.request?.status === "asked", time_changed: after.time !== before.time, day_changed: after.date !== before.date });
      } else {
        track(action === "undo" ? "week_need_undo" : action === "take" ? "week_need_took" : "week_need_done", { rows: changed.length });
        if (action === "take" && !completed.length) trackPlanDateCovered("self");
      }
    } finally {
      locked.current = false;
    }
  };

  const act = (item: NeedItem, reaskNote?: string) => {
    if (locked.current || (item.action !== "take" && item.action !== "done" && item.kind !== "change")) return;
    let writes: WeekWrite[] = [];
    try { writes = prepareWeekWrites(item, fw.planOf, me, new Date(), reaskNote); }
    catch { /* malformed or withdrawn proposals require another review */ }
    const action = item.action === "take" || item.action === "done" ? item.action : "change";
    void run({ action, title: writes[0]?.after.title ?? item.title, writes, day: dayKey(fw.now), completed: [], stale: item.rows.length - writes.length });
  };

  const undo = receipt && !receipt.saving && receipt.action !== "undo" && receipt.completed.length
    ? () => void run({ action: "undo", title: receipt.title, writes: reverseWeekWrites(receipt.completed), completed: [], stale: 0, day: dayKey(fw.now) })
    : undefined;
  const retry = receipt && !receipt.saving && receipt.writes.length
    ? () => void run(receipt)
    : undefined;

  return { act, receipt, undo, retry, busy: !!receipt?.saving };
}
