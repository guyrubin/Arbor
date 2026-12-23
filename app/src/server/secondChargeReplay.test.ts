import { describe, expect, it } from "vitest";
import { replaySecondCharges, type ReplayReceipt } from "./secondChargeReplay.js";
import type { StoredRollup } from "./cohortMetrics.js";

const start = (uid: string, source: string): StoredRollup => ({
  uid, source, market: "il", firstSeen: "2032-01-01", activeDays: [], cohort: "family",
});
const cohort = {
  starts: [start("owner", "instagram"), start("peer", "direct"), start("unpaid", "direct")],
  coParents: [{ ownerUid: "owner", recipientUid: "peer" }],
};
const charge = (over: Partial<ReplayReceipt> = {}): ReplayReceipt => ({
  id: "event-a", type: "INITIAL_PURCHASE", store: "APP_STORE", app_user_id: "owner",
  environment: "PRODUCTION", transaction_id: "txn-A", original_transaction_id: "subscription-A",
  purchased_at_ms: Date.UTC(2032, 0, 3), price_in_purchased_currency: 10, currency: "ILS",
  product_id: "arbor_plus_monthly_v2", ...over,
});
const renewal = charge({ id: "event-b", type: "RENEWAL", app_user_id: "peer",
  transaction_id: "txn-B", purchased_at_ms: Date.UTC(2032, 2, 8) });
const run = (...receipts: ReplayReceipt[]) => replaySecondCharges({ ...cohort, receipts })!;

describe("BD-25 / BD-37 • synthetic first-touch to second charge", () => {
  it("counts a late second charge once on the original channel, preserving all starts", () => {
    const expected = {
      content: { starts: 1, payers: 1, secondCharges: 1 },
      direct: { starts: 1, payers: 0, secondCharges: 0 },
    };
    expect(run(renewal, charge(), renewal, { ...renewal, id: "delivery-copy" })).toEqual(expected);
    expect(run(charge(), renewal)).toEqual(expected);
    expect(run(charge(), renewal, { ...renewal, transaction_id: "txn-C", id: "third" })).toEqual(expected);
  });
  it("does not treat two subscriptions, a trial, sandbox, transfer or restore as a renewal", () => {
    const second = { ...renewal, original_transaction_id: "another" };
    expect(run(charge(), second, charge({ type: "TRANSFER" }), charge({ type: "UNCANCELLATION" }),
      charge({ type: "TRIAL_STARTED", price_in_purchased_currency: 0 }),
      charge({ environment: "SANDBOX", transaction_id: "test" }))).toMatchObject({ content: { secondCharges: 0 } });
  });
  it("keeps actual gross charge history separate from refunds and reversals", () => {
    expect(run(charge(), renewal, { ...renewal, type: "REFUND" })).toEqual(run(charge(), renewal));
    expect(run(charge(), { ...renewal, type: "REFUND_REVERSED" }).content.secondCharges).toBe(0);
  });
  it("keeps unavailable evidence distinct from no charges", () => {
    expect(replaySecondCharges({ ...cohort, receipts: null })).toBeNull();
    expect(run().content).toEqual({ starts: 1, payers: 0, secondCharges: 0 });
  });
  it.each([
    { id: undefined }, { transaction_id: undefined }, { original_transaction_id: "" }, { price_in_purchased_currency: -1 },
    { price_in_purchased_currency: null }, { environment: undefined }, { app_user_id: "unpaid" },
    { purchased_at_ms: 1 }, { store: "unrecognized" },
  ])("holds ambiguous evidence %j", change => {
    expect(() => run(charge(), { ...renewal, ...change })).toThrow(/evidence/);
  });
  it("fails on a contradictory delivery or an ambiguous household link", () => {
    expect(() => run(charge(), { ...renewal, id: "event-a" })).toThrow(/evidence/);
    expect(() => run(charge(), charge({ price_in_purchased_currency: 4 }))).toThrow(/evidence/);
    expect(() => replaySecondCharges({ ...cohort, receipts: [charge()],
      coParents: [...cohort.coParents, { ownerUid: "unpaid", recipientUid: "peer" }] })).toThrow(/evidence/);
  });
});
