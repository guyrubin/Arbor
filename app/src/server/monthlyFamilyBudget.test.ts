/** B-AIOPS-02. Synthetic integer prices only. No provider, account or billing IO. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIVE_RENEWAL_INVALID, LIVE_RESTING, type ReserveResult } from "./liveBudget.js";
import { LocalMonthlyLedger, MonthlyFamilyBudget, type MonthlyPolicy } from "./monthlyFamilyBudget.js";

const minute = 60_000;
const member = { familyId: "house-a", uid: "one", plan: "plus" } as const;
const partner = { ...member, uid: "two" };
const other = { ...member, familyId: "house-b" };
const turn = { ...partner, holdMs: 30_000 };
const resting = { ok: false, code: LIVE_RESTING };
const invalid = { ok: false, code: LIVE_RENEWAL_INVALID };
function granted(result: ReserveResult) {
  if (result.ok === false) throw new Error(result.code);
  return result.reservation;
}
let now: number;
let policy: MonthlyPolicy;
let ledger: LocalMonthlyLedger;
let budget: MonthlyFamilyBudget;
const snapshot = () => budget.peek(member.familyId, policy.plan);

beforeEach(() => {
  vi.stubEnv("LIVE_RESERVATION_MINUTES", "5");
  now = Date.UTC(2032, 0, 10, 12);
  policy = { plan: "plus", ceilingMicros: 10_000, liveMicrosPerMinute: 10, fallbackMaxMicros: 20, fallbackMaxMs: 30_000 };
  ledger = new LocalMonthlyLedger(() => now);
  budget = new MonthlyFamilyBudget(ledger, () => policy);
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("one household, one UTC month", () => {
  it.each([["plus", 60], ["family", 150]] as const)("%s admits exactly %i minutes across clients, servers and days", async (plan, minutes) => {
    policy.plan = plan;
    const sibling = new MonthlyFamilyBudget(ledger, () => policy);
    granted(await sibling.reserve({ ...partner, plan }));
    now += 86_400_000;
    const requests = Array.from({ length: 40 }, (_, i) =>
      i % 2 ? sibling.reserve({ ...partner, plan }) : budget.reserve({ ...member, plan }));
    const results = await Promise.all(requests);
    expect(results.filter(r => r.ok)).toHaveLength(minutes / 5 - 1);
    expect(await snapshot()).toMatchObject({
      allowanceMs: minutes * minute, committedMs: minutes * minute, remainingMs: 0,
      committedMicros: minutes * 10, resetAt: Date.UTC(2032, 1, 1),
    });
    expect(await budget.reserveTurn({ ...turn, plan })).toMatchObject(resting);
    expect(await budget.reserve({ ...other, plan })).toMatchObject({ ok: true });
    now = Date.UTC(2032, 1, 1);
    expect(await snapshot()).toMatchObject({ committedMs: 0, committedMicros: 0, resetAt: Date.UTC(2032, 2, 1) });
    granted(await budget.reserve({ ...member, plan }));
  });

  it("Free has zero realtime and the browser path still needs money", async () => {
    policy.plan = "free";
    policy.ceilingMicros = 20;
    expect(await budget.reserve({ ...member, plan: "free" })).toMatchObject({ ...resting, allowanceMs: 0 });
    const h = granted(await budget.reserveTurn({ ...turn, plan: "free" }));
    await budget.settleTurn(member.familyId, h.day, h.id, 10_000);
    expect(await snapshot()).toMatchObject({ committedMs: 0, committedMicros: 20 });
    expect(await budget.reserveTurn({ ...turn, plan: "free" })).toMatchObject(resting);
  });

  it("a last slice clips at year end, rounds cost up and cannot borrow next month's money", async () => {
    const midnight = Date.UTC(2033, 0, 1);
    now = midnight - 30_001;
    const h = granted(await budget.reserve(member));
    expect(h).toMatchObject({ expiresAt: midnight, ms: 30_001 });
    expect(await snapshot()).toMatchObject({ committedMicros: 6 });
    now += 2;
    expect(await budget.reserve(partner)).toMatchObject(resting);
    expect(await budget.reserveTurn(turn)).toMatchObject(resting);
    now = midnight;
    granted(await budget.reserve(partner));
    await budget.reconcile(member.familyId, h.day, h.id, 4);
    expect(await snapshot()).toMatchObject({ committedMicros: 50, committedMs: 5 * minute });
    expect(await budget.reserve({ ...member, renewOf: h.id })).toMatchObject(invalid);
  });

  it("only one in-window same-owner renewal succeeds and even overlap is priced", async () => {
    const h = granted(await budget.reserve(member));
    const renewal = { ...member, renewOf: h.id };
    expect(await budget.reserve(renewal)).toMatchObject(invalid);
    now = h.expiresAt - 30_000;
    expect(await budget.reserve({ ...partner, renewOf: h.id })).toMatchObject(invalid);
    expect(await budget.reserve({ ...other, renewOf: h.id })).toMatchObject(invalid);
    const [first, replay] = await Promise.all([budget.reserve(renewal), budget.reserve(renewal)]);
    const issued = granted(first);
    expect(issued.expiresAt - now).toBe(8 * minute);
    expect(replay).toMatchObject(invalid);
    expect(await snapshot()).toMatchObject({ committedMs: 13 * minute, committedMicros: 130 });
  });

  it("browser time and token time compete for the final 30 seconds", async () => {
    for (let i = 0; i < 11; i++) granted(await budget.reserve(member));
    for (let i = 0; i < 9; i++) granted(await budget.reserveTurn(turn));
    expect(await snapshot()).toMatchObject({ remainingMs: 30_000 });
    const [last, competing] = await Promise.all([budget.reserve(member), budget.reserveTurn(turn)]);
    expect(granted(last).ms).toBe(30_000);
    expect(competing).toMatchObject(resting);
    expect(await snapshot()).toMatchObject({ remainingMs: 0, committedMs: 60 * minute });
  });

  it("an upgrade or downgrade cannot erase a previous charge", async () => {
    granted(await budget.reserve(member));
    policy.plan = "family";
    expect(await snapshot()).toMatchObject({ remainingMs: 145 * minute });
    policy.plan = "free";
    expect(await snapshot()).toMatchObject({ remainingMs: 0, committedMicros: 50 });
    await expect(budget.reserve(member)).rejects.toThrow("unavailable");
  });
});

describe("integer money ceiling and trusted final settlement", () => {
  it("admits at most the last funded request across Live, browser and additional server spend", async () => {
    policy.ceilingMicros = policy.fallbackMaxMicros = 50;
    const results = await Promise.all([budget.reserveSpend(member, 50, 1000), budget.reserveTurn(turn), budget.reserve(member)]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(await snapshot()).toMatchObject({ committedMicros: 50, remainingMicros: 0 });
    expect(await budget.reserve(other)).toMatchObject({ ok: true });
  });

  it("a close, cancel, expiry or retry never refunds a potentially minted token", async () => {
    policy.ceilingMicros = 50;
    const h = granted(await budget.reserve(member));
    await budget.observe(member.familyId, h.day, h.id, { observedMs: 0, incomplete: false, closed: true });
    await budget.cancel(member.familyId, h.day, h.id);
    await expect(budget.reconcile(member.familyId, h.day, h.id, 0)).rejects.toThrow();
    now = h.expiresAt;
    expect(await budget.reserve(partner)).toMatchObject(resting);
    expect(await budget.reserveTurn(turn)).toMatchObject(resting);
    for (const bill of [-1, Number.NaN, 0.3, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(budget.reconcile(member.familyId, h.day, h.id, bill)).rejects.toThrow();
    }
    await expect(budget.reconcile(other.familyId, h.day, h.id, 1)).rejects.toThrow();
    await expect(budget.reconcile(member.familyId, "2032-01-11", h.id, 1)).rejects.toThrow();
    await budget.reconcile(member.familyId, h.day, h.id, 30);
    await budget.reconcile(member.familyId, h.day, h.id, 30);
    await expect(budget.reconcile(member.familyId, h.day, h.id, 1)).rejects.toThrow();
    expect(await snapshot()).toMatchObject({ committedMs: 5 * minute, remainingMicros: 20 });
    granted(await budget.reserveTurn(turn));
    expect(await snapshot()).toMatchObject({ remainingMicros: 0 });
  });

  it("a crash holds full time and money, only a timely server completion releases unused fallback time once", async () => {
    const h = granted(await budget.reserveTurn(turn));
    now = h.expiresAt;
    await budget.settleTurn(member.familyId, h.day, h.id, 1);
    expect(await snapshot()).toMatchObject({ committedMs: 30_000, committedMicros: 20 });
    const next = granted(await budget.reserveTurn(turn));
    await budget.settleTurn(member.familyId, next.day, next.id, 2_000);
    await budget.settleTurn(member.familyId, next.day, next.id, 0);
    expect(await snapshot()).toMatchObject({ committedMs: 32_000, committedMicros: 40 });
    const invalid = granted(await budget.reserveTurn(turn));
    await budget.settleTurn(member.familyId, invalid.day, invalid.id, -1);
    expect(await snapshot()).toMatchObject({ committedMs: 62_000 });
  });

  it.each(["late duration", "cost"])("records a %s overrun in full and closes further reservations", async kind => {
    const h = granted(await budget.reserveTurn(turn));
    now = h.expiresAt;
    if (kind === "cost") await budget.reconcile(member.familyId, h.day, h.id, 21);
    else await budget.settleTurn(member.familyId, h.day, h.id, 30_001);
    expect(await snapshot()).toMatchObject({
      exceededQuote: true, remainingMicros: 0,
      committedMs: kind === "cost" ? 30_000 : 30_001, committedMicros: kind === "cost" ? 21 : 20,
    });
    expect(await budget.reserve(member)).toMatchObject(resting);
    expect(await budget.reserveTurn(turn)).toMatchObject(resting);
    expect(await budget.reserveSpend(member, 1, 10)).toMatchObject(resting);
  });

  it("fails closed on invalid scope, missing prices, unsupported arithmetic or storage failure", async () => {
    await expect(budget.reserve({ ...member, uid: "" })).rejects.toThrow();
    await expect(budget.reserve({ ...member, familyId: "" })).rejects.toThrow();
    await expect(budget.reserveSpend(member, 0, 1000)).rejects.toThrow();
    await expect(budget.reserveTurn({ ...turn, holdMs: 0 })).rejects.toThrow();
    for (const value of [0, NaN, -1, 0.01, Number.MAX_SAFE_INTEGER + 1]) {
      policy.liveMicrosPerMinute = policy.fallbackMaxMicros = value;
      await expect(budget.reserve(member)).rejects.toThrow();
      await expect(budget.reserveTurn(turn)).rejects.toThrow();
    }
    policy.liveMicrosPerMinute = Number.MAX_SAFE_INTEGER;
    await expect(budget.reserve(member)).rejects.toThrow();
    expect(await snapshot()).toMatchObject({ committedMs: 0, committedMicros: 0 });
    policy.ceilingMicros = NaN;
    await expect(budget.peek(member.familyId, member.plan)).rejects.toThrow();
    const outage = new MonthlyFamilyBudget({ transact: async () => { throw new Error("outage"); } }, () => policy);
    await expect(outage.reserve(member)).rejects.toThrow("outage");
  });

  it("rolls back mutated holds even when a transaction fails after an await", async () => {
    const h = granted(await budget.reserveTurn(turn));
    await expect(ledger.transact(member.familyId, h.day, async (holds) => {
      const saved = holds.get(h.id)!;
      saved.billedMicros = 0;
      await Promise.resolve();
      holds.clear();
      throw new Error("interrupted");
    })).rejects.toThrow("interrupted");
    expect(await snapshot()).toMatchObject({ committedMs: 30_000, committedMicros: 20 });
  });

  it("does not leak mutable references through the ledger result", async () => {
    const h = granted(await budget.reserveTurn(turn));
    const copy = await ledger.transact(member.familyId, h.day, (holds) => holds.get(h.id)!);
    copy.billedMicros = 0;
    expect(await snapshot()).toMatchObject({ committedMicros: 20 });
  });

  it("a pending transaction cannot lend uncommitted time or money to the next member", async () => {
    policy.ceilingMicros = 20;
    const h = granted(await budget.reserveTurn(turn));
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const first = ledger.transact(member.familyId, h.day, async (holds) => {
      holds.clear();
      entered();
      await pending;
      throw new Error("lost receipt");
    });
    await started;
    const second = budget.reserveTurn({ ...turn, uid: member.uid });
    release();
    await expect(first).rejects.toThrow("lost receipt");
    expect(await second).toMatchObject(resting);
    expect(await snapshot()).toMatchObject({ committedMicros: 20 });
  });

  it("takes the UTC month after acquiring the household and does not stall another household", async () => {
    now = Date.UTC(2032, 0, 31, 23, 58);
    const h = granted(await budget.reserveTurn(turn));
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const first = ledger.transact(member.familyId, h.day, () => pending);
    const next = snapshot();
    try {
      expect(await budget.peek(other.familyId, other.plan)).toMatchObject({ committedMicros: 0 });
      now = Date.UTC(2032, 1, 1);
    } finally { release(); }
    await first;
    expect(await next).toMatchObject({ committedMicros: 0, resetAt: Date.UTC(2032, 2, 1) });
  });
});
