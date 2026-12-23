/** Opt-in storage for B-AIOPS-02. Only constructed by synthetic tests.
 * No SDK initialization, credentials, price defaults or runtime selection. */
import { createHash } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import { liveBudgetDay } from "./liveBudget.js";
import {
  MonthlyFamilyBudget, precedingMonth, type Hold, type LedgerWork, type MonthlyLedger, type MonthlyPolicy,
} from "./monthlyFamilyBudget.js";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const amount = z.number().int().nonnegative();
const entry = z.tuple([z.uuid(), z.strictObject({
  uid: digest, kind: z.enum(["live", "turn", "other"]), day: z.iso.date(),
  expiresAt: amount, reservedMs: amount, reservedMicros: amount.positive(),
  renewed: z.literal(true).optional(), settledMs: amount.optional(), billedMicros: amount.optional(),
  trialStart: amount.optional(), operation: digest.optional(),
})]);
const entries = z.array(entry);
const maxBytes = 800 * 1024; // Refuse before Firestore's document limit. Never evict a charge.
function encode(holds: Map<string, Hold>) {
  const value = JSON.stringify([...holds]);
  if (Buffer.byteLength(value) > maxBytes) throw new Error("Monthly budget capacity reached");
  return value;
}

function decode(data: FirebaseFirestore.DocumentData | undefined, month: string) {
  const holds = new Map<string, Hold>();
  if (!data) return holds;
  if (data.schema !== 1 || data.month !== month || typeof data.entries !== "string") {
    throw new Error("Invalid monthly budget record");
  }
  const parsed = entries.safeParse(JSON.parse(data.entries));
  if (!parsed.success) throw new Error("Invalid monthly budget entries");
  for (const [id, hold] of parsed.data) {
    if (holds.has(id) || !hold.day.startsWith(month + "-") ||
        hold.expiresAt < Date.parse(hold.day) || hold.expiresAt > Date.parse(hold.day) + 2 * 86_400_000 ||
        (hold.kind !== "turn" && hold.settledMs !== undefined) ||
        (hold.kind !== "live" && hold.renewed !== undefined)) throw new Error("Invalid monthly budget hold");
    holds.set(id, hold);
  }
  return holds;
}

export function monthlyDocId(familyId: string, month: string) {
  return "monthly_v1_" + createHash("sha256").update(familyId).digest("hex") + "_" + month;
}

/** One bounded document per household and UTC month. Firestore retries the
 * whole callback on contention, so work must never mint, send or log a bill. */
export class FirestoreMonthlyLedger implements MonthlyLedger {
  constructor(private readonly db: Firestore, private readonly clock = Date.now) {}

  async transact<T>(familyId: string, day: string | undefined, work: LedgerWork<T>): Promise<T> {
    if (!familyId.trim() || (day !== undefined && !z.iso.date().safeParse(day).success)) {
      throw new Error("Invalid family budget scope");
    }
    const doc = (month: string) => this.db.collection("aiQuota").doc(monthlyDocId(familyId, month));
    return this.db.runTransaction(async tx => {
      const start = this.clock();
      const month = (day ?? liveBudgetDay(start)).slice(0, 7);
      const previous = precedingMonth(start);
      // Read in chronological order. Final settlement only needs its issuing month.
      const prior = day ? new Map<string, Hold>() : decode((await tx.get(doc(previous))).data(), previous);
      const ref = doc(month);
      const snap = await tx.get(ref);
      const now = this.clock();
      if (!Number.isSafeInteger(now) || now < 0 || (!day && liveBudgetDay(now).slice(0, 7) !== month)) {
        throw new Error("Monthly budget clock changed during reservation");
      }
      const holds = decode(snap.data(), month);
      const before = encode(holds);
      const result = await work(holds, now, prior);
      const after = encode(holds);
      if (before !== after) {
        const cutoff = new Date(month + "-01T00:00:00.000Z");
        cutoff.setUTCMonth(cutoff.getUTCMonth() + 2); // Retain through the following UTC month.
        if (this.clock() >= cutoff.getTime()) throw new Error("Monthly reconciliation window closed");
        const record = { schema: 1, month, entries: after, expireAt: cutoff };
        decode(record, month);
        tx.set(ref, record);
      }
      return result;
    });
  }
}

/** Caller must explicitly distinguish verified paid access from a trial. */
export function firestoreFamilyBudget(
  db: Firestore,
  policyFor: (familyId: string) => (MonthlyPolicy & { trial: Exclude<MonthlyPolicy["trial"], undefined> }) | null,
  clock = Date.now,
) {
  return new MonthlyFamilyBudget(new FirestoreMonthlyLedger(db, clock), id => {
    const policy = policyFor(id);
    return policy?.trial === undefined ? null : policy;
  });
}
