import { describe, expect, it } from "vitest";
import { LIVE_RESTING } from "./liveBudget.js";
import { LocalMonthlyLedger, MonthlyFamilyBudget, type MonthlyPolicy } from "./monthlyFamilyBudget.js";

const at = Date.UTC(2032, 0, 31, 23, 59);
const member = { familyId: "demo-household", uid: "demo-a", plan: "plus" } as const;
const other = { ...member, uid: "demo-b" };
const policy = (): MonthlyPolicy => ({
  plan: "plus", ceilingMicros: 1_000, liveMicrosPerMinute: 10, fallbackMaxMicros: 8, fallbackMaxMs: 30_000,
  trial: { startsAt: at - 86_400_000, endsAt: at + 13 * 86_400_000, maxVoiceMs: 90_000 },
});
const resting = { ok: false, code: LIVE_RESTING };

describe("BD-53 synthetic household trial policy", () => {
  it("counts the same trial across UTC month rollover without carrying monthly money twice", async () => {
    let now = at;
    const ledger = new LocalMonthlyLedger(() => now);
    const a = new MonthlyFamilyBudget(ledger, policy), b = new MonthlyFamilyBudget(ledger, policy);
    expect(await a.reserve(member)).toMatchObject({ ok: true, reservation: { ms: 60_000 }, remainingMs: 30_000 });
    now += 60_000;
    expect(await b.peek(other.familyId, "plus")).toMatchObject({ remainingMs: 30_000, committedMicros: 0 });
    const pair = await Promise.all([a.reserve(member), b.reserveTurn({ ...other, holdMs: 5_000 })]);
    expect(pair.filter(r => r.ok)).toHaveLength(1);
    expect(await b.reserve(other)).toMatchObject(resting);
    expect(await b.reserve({ ...other, familyId: "different" })).toMatchObject({ ok: true });
  });

  it("clips realtime at the entitlement boundary and refuses a fallback that would cross it", async () => {
    let now = at - 60_000;
    const p = policy();
    p.trial!.endsAt = now + 31_000;
    const b = new MonthlyFamilyBudget(new LocalMonthlyLedger(() => now), () => p);
    expect(await b.reserveTurn({ ...other, holdMs: 32_000 })).toMatchObject(resting);
    expect(await b.reserve(member)).toMatchObject({ ok: true, reservation: { ms: 31_000, expiresAt: p.trial!.endsAt } });
    now += 31_000;
    await expect(b.reserve(member)).rejects.toThrow(/trial/);
  });

  it("a zero trial cannot consume voice and an upgrade preserves prior money", async () => {
    const p = policy();
    const b = new MonthlyFamilyBudget(new LocalMonthlyLedger(() => at), () => p);
    p.trial!.maxVoiceMs = 0;
    expect(await b.reserve(member)).toMatchObject(resting);
    expect(await b.reserveTurn({ ...other, holdMs: 5_000 })).toMatchObject(resting);
    p.trial!.maxVoiceMs = 60_000;
    expect((await b.reserve(member)).ok).toBe(true);
    p.trial = null;
    expect(await b.peek(member.familyId, "plus")).toMatchObject({ committedMicros: 10, remainingMs: 59 * 60_000 });
  });

  it.each([
    { startsAt: at + 1 }, { endsAt: at }, { endsAt: at + 14 * 86_400_000 },
    { maxVoiceMs: NaN }, { maxVoiceMs: -10 }, { maxVoiceMs: 0.2 },
  ])("rejects missing authority or invalid trial bounds %j", async patch => {
    const p = policy();
    Object.assign(p.trial!, patch);
    const b = new MonthlyFamilyBudget(new LocalMonthlyLedger(() => at), () => p);
    await expect(b.reserve(member)).rejects.toThrow(/trial/);
  });

  it("deduplicates stable server operations across routes and across the next UTC boundary", async () => {
    let now = at;
    const b = new MonthlyFamilyBudget(new LocalMonthlyLedger(() => now), policy);
    const job = { ...other, operationId: "synthetic-job-01" };
    expect((await b.reserveSpend(job, 12, 10_000)).ok).toBe(true);
    expect(await b.reserve(job)).toMatchObject(resting);
    now += 60_000;
    expect(await b.reserveTurn({ ...job, holdMs: 5000 })).toMatchObject(resting);
    expect((await b.reserve({ ...job, familyId: "another" })).ok).toBe(true);
  });
});
