import { randomUUID } from "node:crypto";
import { Firestore } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FirestoreMonthlyLedger, firestoreFamilyBudget, monthlyDocId } from "./firestoreMonthlyLedger.js";

const host = process.env.FIRESTORE_EMULATOR_HOST;

describe.skipIf(!host)("monthly family ledger on loopback Firestore", () => {
  let db: Firestore, peer: Firestore;
  beforeAll(() => {
    if (!/^127\.0\.0\.1:\d+$/.test(host!)) throw new Error("Loopback emulator required");
    db = new Firestore({ projectId: "demo-arbor-monthly" });
    peer = new Firestore({ projectId: "demo-arbor-monthly" });
  });
  afterAll(async () => { await Promise.all([db?.terminate(), peer?.terminate()]); });

  const t = Date.UTC(2032, 0, 31, 23, 59);
  const member = () => ({ familyId: randomUUID(), uid: "fictional-owner", plan: "plus" as const });
  const policy = () => ({
    plan: "plus" as const, ceilingMicros: 100, liveMicrosPerMinute: 10, fallbackMaxMicros: 10, fallbackMaxMs: 30_000,
    trial: { startsAt: t - 1, endsAt: t + 86_400_000, maxVoiceMs: 90_000 },
  });

  it("rolls back only the exact unminted renewal and keeps a later retry and job replay fence", async () => {
    const input = member();
    let now = t - 120_000;
    const trial = () => ({ ...policy(), trial: { startsAt: t - 240_000, endsAt: t + 86_400_000, maxVoiceMs: 360_000 } });
    const a = firestoreFamilyBudget(db, trial, () => now);
    const b = firestoreFamilyBudget(peer, trial, () => now);
    const first = await a.reserve(input);
    if (!first.ok) throw new Error("Expected the original hold");
    now += 30_000;
    const renewal = { ...input, renewOf: first.reservation.id };
    const next = await b.reserve(renewal);
    if (!next.ok || !next.releaseBeforeDispatch) throw new Error("Expected a reversible renewal");
    await next.releaseBeforeDispatch();
    expect(await a.peek(input.familyId, "plus")).toMatchObject({ committedMs: 60_000, committedMicros: 10 });
    const retry = await a.reserve({ ...renewal, operationId: "retry" });
    expect(retry.ok).toBe(true);
    expect(retry).not.toHaveProperty("releaseBeforeDispatch");
    await next.releaseBeforeDispatch();
    expect((await b.reserve(renewal)).ok).toBe(false);
    expect((await b.reserve({ ...input, operationId: "retry" })).ok).toBe(false);
    expect(await b.peek(input.familyId, "plus")).toMatchObject({ committedMs: 210_000, committedMicros: 35 });
  });

  it("serializes different clients, survives reconstruction and preserves trial use after midnight", async () => {
    const input = member();
    let now = t;
    const a = firestoreFamilyBudget(db, policy, () => now);
    const b = firestoreFamilyBudget(peer, policy, () => now);
    const results = await Promise.all([a.reserve(input), b.reserve({ ...input, uid: "fictional-second" })]);
    expect(results.filter(r => r.ok)).toHaveLength(2); // 60 + 30 seconds
    expect(await a.peek(input.familyId, "plus")).toMatchObject({ committedMs: 90_000, committedMicros: 15 });
    now += 60_000;
    const next = firestoreFamilyBudget(peer, policy, () => now);
    expect(await next.peek(input.familyId, "plus")).toMatchObject({ remainingMs: 0, committedMicros: 0 });
    expect((await next.reserve(input)).ok).toBe(false);
    const saved = (await db.collection("aiQuota").doc(monthlyDocId(input.familyId, "2032-01")).get()).data()!;
    expect(saved.entries).not.toContain("fictional");
    expect(saved.expireAt.toMillis()).toBe(Date.UTC(2032, 2, 1));
  }, 30_000);

  it("deduplicates retries, rolls back failed mutation and reconciles once in the issuing month", async () => {
    const input = { ...member(), operationId: "fictional-event" };
    let now = t;
    const a = firestoreFamilyBudget(db, policy, () => now);
    const b = firestoreFamilyBudget(peer, policy, () => now);
    const results = await Promise.all([a.reserveSpend(input, 40, 5000), b.reserveSpend(input, 40, 5000)]);
    const paid = results.filter(r => r.ok);
    expect(paid).toHaveLength(1);
    if (paid[0].ok === false) throw new Error(paid[0].code);
    const { day, id } = paid[0].reservation;
    const ledger = new FirestoreMonthlyLedger(db, () => now);
    await expect(ledger.transact(input.familyId, day, holds => {
      holds.clear(); throw new Error("abort");
    })).rejects.toThrow("abort");
    expect(await b.peek(input.familyId, "plus")).toMatchObject({ committedMicros: 40 });
    now += 60_000;
    await a.reconcile(input.familyId, day, id, 17);
    await b.reconcile(input.familyId, day, id, 17);
    await expect(a.reconcile(input.familyId, day, id, 1)).rejects.toThrow();
    expect(await ledger.transact(input.familyId, day, h => h.get(id)?.billedMicros)).toBe(17);
    expect((await b.reserveSpend(input, 40, 5000)).ok).toBe(false);
  }, 30_000);

  it("refuses a damaged document instead of treating it as a fresh allowance", async () => {
    const input = member();
    const ref = db.collection("aiQuota").doc(monthlyDocId(input.familyId, "2032-01"));
    const bad = { schema: 1, month: "2032-01", entries: "[{}]" };
    await ref.set(bad);
    await expect(firestoreFamilyBudget(db, policy, () => t).reserve(input)).rejects.toThrow(/entries/);
    expect((await ref.get()).data()).toEqual(bad);
  });

  it("serializes two renewal attempts across workers and charges the overlap only once", async () => {
    const input = member();
    let now = t + 60_000;
    const paid = () => ({ ...policy(), trial: null, ceilingMicros: 10_000 });
    const a = firestoreFamilyBudget(db, paid, () => now);
    const b = firestoreFamilyBudget(peer, paid, () => now);
    const first = await a.reserve(input);
    if (first.ok === false) throw new Error(first.code);
    now = first.reservation.expiresAt - 15_000;
    const renewal = { ...input, renewOf: first.reservation.id };
    const pair = await Promise.all([a.reserve(renewal), b.reserve(renewal)]);
    const granted = pair.filter(r => r.ok);
    expect(granted).toHaveLength(1);
    if (granted[0].ok === false) throw new Error(granted[0].code);
    const sum = first.reservation.ms + granted[0].reservation.ms;
    expect(await b.peek(input.familyId, "plus")).toMatchObject({ committedMs: sum });
  }, 30_000);

  it("rejects an unverified policy and a reservation delayed across UTC month-end", async () => {
    const input = member();
    const missing = firestoreFamilyBudget(db, () => null, () => t);
    await expect(missing.reserve(input)).rejects.toThrow("unavailable");
    let first = true;
    const slow = firestoreFamilyBudget(db, policy, () => {
      if (!first) return t + 60_000;
      first = false;
      return t;
    });
    await expect(slow.reserve(input)).rejects.toThrow("clock changed");
    expect((await firestoreFamilyBudget(peer, policy, () => t + 60_000).peek(input.familyId, "plus")).committedMs).toBe(0);
  });
});
