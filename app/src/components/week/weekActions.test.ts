import { describe, expect, it, vi } from "vitest";
import { createDate, holdChange, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import type { ChildCollection } from "../../hooks/useChildCollection";
import { prepareWeekWrites, reverseWeekWrites, writeWeekRows } from "./weekActions";
import { weekReceiptText } from "./useWeekDecision";
import { WEEK_COPY } from "./weekCopy";
import { familyWeek, type WeekChildInput } from "../../lib/week/weekAtGlance";

const now = new Date(2026, 10, 18, 8, 30);
const me: FamilyPlanAdult = { uid: "parent", role: "owner", email: null };
const iso = now.toISOString();
const pickup = (id: string) => createDate({ id, kind: "event", title: "Pickup", date: "2026-11-19", time: "15:00", origin: "manual" }, me.uid, iso);
const active = () => true;
const queue = (plan: FamilyPlanDate[]) => {
  const child: WeekChildInput = { id: "c", name: "Noa", active: true, plan, notesToCheck: 0, logs: [], practiceAts: [], routines: [], readAts: [], appointments: [] };
  return familyWeek({ children: [child], now, weekStartMs: now.getTime(), meUid: me.uid }).needs[0];
};

const collection = (items: FamilyPlanDate[]) => {
  const replaceIfCurrent = vi.fn(async (_before: FamilyPlanDate, _after: FamilyPlanDate) => true);
  const col = { items, loaded: true, error: false, confirmed: true, replaceIfCurrent } as unknown as ChildCollection<FamilyPlanDate>;
  return { planOf: () => col, replaceIfCurrent, col };
};

describe("Week acknowledged writes", () => {
  it("only acknowledged versions get Undo, even when a write fails in the middle", async () => {
    const rows = [pickup("a"), pickup("b"), pickup("c"), pickup("d")];
    const { planOf, replaceIfCurrent } = collection(rows);
    const writes = prepareWeekWrites(queue(rows), planOf, me, now);
    replaceIfCurrent.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(false);
    const result = await writeWeekRows(writes, planOf, active);
    expect(result.changed.map(w => w.before.id)).toEqual(["a", "d"]);
    expect(result.failed.map(w => w.before.id)).toEqual(["b"]);
    expect(result.stale).toBe(1);
    expect(weekReceiptText({ action: "take", title: "Pickup", completed: result.changed, writes: result.failed, saving: false, day: "2026-11-18", stale: result.stale }, WEEK_COPY.en)).toBe("2 saved · 2 still to review.");
    replaceIfCurrent.mockClear().mockResolvedValueOnce(false);
    const reversed = await writeWeekRows(reverseWeekWrites(result.changed), planOf, active);
    expect(replaceIfCurrent).toHaveBeenCalledTimes(2);
    expect(replaceIfCurrent).toHaveBeenNthCalledWith(1, writes[0].after, writes[0].before, expect.objectContaining({ valid: active }));
    expect(reversed.stale).toBe(1);
    expect(reversed.changed.map(w => w.before.id)).toEqual(["d"]);
  });
  it("declines missing, stale, unconfirmed and withdrawn dates without claiming success", async () => {
    const row = pickup("a");
    const { planOf, replaceIfCurrent, col } = collection([row]);
    const item = queue([row]);
    const writes = prepareWeekWrites(item, planOf, me, now);
    expect(prepareWeekWrites(item, () => null, me, now)).toEqual([]);
    expect(prepareWeekWrites(item, planOf, me, new Date(2026, 10, 20))).toEqual([]);
    col.items = [takeIt(row, { ...me, uid: "other" }, iso)];
    expect(prepareWeekWrites(item, planOf, me, now)).toEqual([]);
    expect((await writeWeekRows(writes, planOf, () => false)).stale).toBe(1);
    col.confirmed = false;
    expect((await writeWeekRows(writes, planOf, active)).failed).toEqual(writes);
    expect(replaceIfCurrent).not.toHaveBeenCalled();
    col.confirmed = true;
    replaceIfCurrent.mockResolvedValueOnce(false);
    expect((await writeWeekRows(writes, planOf, active)).changed).toEqual([]);
    expect(weekReceiptText({ action: "take", title: "Pickup", completed: [], writes: [], saving: false, day: "2026-11-18", stale: 1 }, WEEK_COPY.en)).toBe(WEEK_COPY.en.stale);
  });
  it("keeps the original and the proposed time separate and asks the current adult again", async () => {
    const row = holdChange(takeIt(pickup("a"), { ...me, uid: "other" }, iso), { date: "2026-11-19", time: "16:30" }, iso);
    const { planOf } = collection([row]);
    const writes = prepareWeekWrites(queue([row]), planOf, me, now, "Can you still take this date?");
    expect(writes[0].before).toMatchObject({ time: "15:00", holder: { uid: "other" } });
    expect(writes[0].after).toMatchObject({ time: "16:30", holder: null, request: { toUid: "other", status: "asked" }, pendingChange: null });
    expect(reverseWeekWrites(writes)[0].after).toEqual(row);
  });
  it("marks a held deadline done and blocks another adult's version", () => {
    const mine = takeIt({ ...pickup("form"), kind: "deadline" }, me, iso);
    const { planOf, col } = collection([mine]);
    const item = queue([mine]);
    expect(prepareWeekWrites(item, planOf, me, now)[0].after.status).toBe("done");
    col.items = [takeIt(mine, { ...me, uid: "other" }, iso)];
    expect(prepareWeekWrites(item, planOf, me, now)).toEqual([]);
  });
});
