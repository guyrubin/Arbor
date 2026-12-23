/** BD-25 / BD-37 offline replay. Input must be a complete, verified receipt
 * export for the start cohort. No webhook, entitlement or customer-data IO.
 * This counts actual gross second charges, never projected renewals or net
 * revenue. Refunds remain on the existing purchased-currency ledger. */
import { applyBillingMoney, billingMoneyKind, recordFromRevenueCat, type RevenueCatEvent } from "./billing.js";
import { foldCoParents, householdGroupKey, type CoParentLink, type StoredRollup } from "./cohortMetrics.js";

export type ReplayReceipt = RevenueCatEvent & {
  transaction_id?: string;
  original_transaction_id?: string;
  purchased_at_ms?: number;
};
type Charge = { owner: string; chain: string; at: number; currency: string; minor: number };
const missing = () => { throw new Error("Incomplete or conflicting renewal evidence"); };

/** Reconstruct from immutable transactions on each run. Both a redelivered
 * webhook and a second event ID referring to the same transaction fold once.
 * A transfer never creates another payer. A disputed attribution stops the
 * report, rather than crediting two different acquisition channels. */
export function replaySecondCharges(input: {
  starts: readonly StoredRollup[];
  coParents: readonly CoParentLink[];
  receipts: readonly ReplayReceipt[] | null;
}) {
  if (!input.receipts) return null;
  const owners = new Map<string, string>();
  for (const link of input.coParents) {
    const prior = owners.get(link.recipientUid);
    if (prior && prior !== link.ownerUid) missing();
    owners.set(link.recipientUid, link.ownerUid);
  }
  const ids = new Set(input.starts.map(r => r.uid));
  if (ids.size !== input.starts.length || input.starts.some(r => !r.uid?.trim())) missing();
  for (const owner of owners.values()) if (!ids.has(owner) || owners.has(owner)) missing();

  const folded = foldCoParents({
    rollups: input.starts, coParents: input.coParents, billing: null, offers: null, events: [],
  });
  const households = new Map(folded.rollups.map(r => [r.uid!, r]));
  const deliveries = new Map<string, string>();
  const transactions = new Map<string, Charge>();
  const chains = new Map<string, string>();
  for (const event of input.receipts) {
    if (event.environment === "SANDBOX" || billingMoneyKind(event) !== "charge") continue;
    if (event.environment !== "PRODUCTION") missing();
    const mapped = recordFromRevenueCat(event);
    if (!mapped || !["app_store", "play_store", "stripe"].includes(mapped.record.provider ?? "")) return missing();
    const owner = owners.get(mapped.uid) ?? mapped.uid;
    const start = households.get(owner);
    if (!start) return missing();
    if (start.cohort === "internal" || start.cohort === "demo") continue;
    const priced = applyBillingMoney(null, event, mapped.record);
    if (priced.billingUnpriced || priced.grossMinor == null || !priced.billingCurrency) return missing();
    if (priced.grossMinor === 0) continue;
    const at = event.purchased_at_ms;
    const since = Date.parse(start.firstSeen ?? "");
    if (at == null || !Number.isSafeInteger(at) || !Number.isFinite(since) || at < since ||
        !event.transaction_id?.trim() || !event.original_transaction_id?.trim()) return missing();
    const chain = JSON.stringify([mapped.record.provider, event.original_transaction_id]);
    const key = JSON.stringify([mapped.record.provider, event.transaction_id]);
    if (!event.id?.trim()) return missing();
    const delivery = JSON.stringify([mapped.record.provider, event.id]);
    if (deliveries.has(delivery) && deliveries.get(delivery) !== key) missing();
    deliveries.set(delivery, key);
    if (chains.has(chain) && chains.get(chain) !== owner) missing();
    chains.set(chain, owner);
    const charge = { owner, chain, at, currency: priced.billingCurrency, minor: priced.grossMinor };
    const prior = transactions.get(key);
    if (prior && (prior.owner !== owner || prior.chain !== chain || prior.at !== at ||
        prior.currency !== charge.currency || prior.minor !== charge.minor)) missing();
    transactions.set(key, charge);
  }

  const paid = new Set<string>(), renewed = new Set<string>(), charged = new Set<string>();
  for (const { chain, owner } of transactions.values()) {
    paid.add(owner);
    if (charged.has(chain)) renewed.add(owner);
    charged.add(chain);
  }
  const rows = new Map<string, { starts: number; payers: number; secondCharges: number }>();
  for (const [owner, start] of households) {
    if (start.cohort === "internal" || start.cohort === "demo") continue;
    const channel = householdGroupKey(start, "channel");
    const row = rows.get(channel) ?? { starts: 0, payers: 0, secondCharges: 0 };
    row.starts++;
    if (paid.has(owner)) row.payers++;
    if (renewed.has(owner)) row.secondCharges++;
    rows.set(channel, row);
  }
  return Object.fromEntries([...rows].sort(([a], [b]) => a.localeCompare(b)));
}
