/**
 * B-AIOPS-02 · provider-independent monthly policy. Only injected in offline
 * tests. createLiveBudgetStore still selects the existing daily policy.
 * The server must supply a verified family plan and worst-case prices. There
 * are deliberately no default prices, exchange rates or paid settings.
 */
import { createHash, randomUUID } from "node:crypto";
import type { Plan } from "./entitlements.js";
import {
  LIVE_MIN_SLICE_MS, LIVE_RENEW_WINDOW_MS, LIVE_RENEWAL_MAX_MS, LIVE_RENEWAL_INVALID, LIVE_RESTING,
  liveBudgetDay, liveRenewalSliceMs, liveSliceMs,
  type LiveBudgetStore, type ReserveInput, type ReserveResult,
  type ReserveTurnInput,
} from "./liveBudget.js";

const minute = 60_000;
const monthlyMs = { free: 0, plus: 60 * minute, family: 150 * minute } satisfies Record<Plan, number>;
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const positive = (n: number) => count(n) && n > 0;

/** All amounts are integer millionths of a USD. The fallback bound covers
 * the entire server turn, including any retries, output and read-aloud. */
export type MonthlyPolicy = {
  plan: Plan;
  ceilingMicros: number;
  liveMicrosPerMinute: number;
  fallbackMaxMicros: number;
  fallbackMaxMs: number;
  /** A verified household trial, never a caller-selected plan or trial clock.
   * No duration or price is inferred from an ordinary Plus subscription. */
  trial?: { startsAt: number; endsAt: number; maxVoiceMs: number } | null;
};

export type Hold = {
  uid: string;
  kind: "live" | "turn" | "other";
  day: string;
  expiresAt: number;
  reservedMs: number;
  reservedMicros: number;
  trialStart?: number;
  operation?: string;
  renewed?: boolean;
  settledMs?: number;
  billedMicros?: number;
};

/** The operation must commit atomically for the entire family and UTC month
 * or throw. A backend supplies its own clock inside that transaction. With
 * no day argument, select the current month inside the same critical section. */
export type LedgerWork<T> = (holds: Map<string, Hold>, now: number, previous: ReadonlyMap<string, Hold>) => T | Promise<T>;
export const precedingMonth = (now: number) => {
  const d = new Date(now);
  return liveBudgetDay(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 1).slice(0, 7);
};

export type MonthlyLedger = {
  transact<T>(familyId: string, day: string | undefined, work: LedgerWork<T>): Promise<T>;
};

/** Synthetic/single-process adapter. Different route instances must share
 * this backend. Transactions queue by family, including across a UTC month
 * boundary. Work must not re-enter the same family. No durable store is
 * registered, and the app's default quota factory does not import this file. */
export class LocalMonthlyLedger implements MonthlyLedger {
  private readonly months = new Map<string, Map<string, Hold>>();
  private readonly tails = new Map<string, Promise<void>>();
  constructor(private readonly clock = Date.now) {}

  async transact<T>(familyId: string, day: string | undefined, work: LedgerWork<T>) {
    if (!familyId.trim()) throw new Error("Invalid family budget scope");
    const previous = this.tails.get(familyId);
    let release!: () => void;
    const tail = new Promise<void>(resolve => { release = resolve; });
    this.tails.set(familyId, tail);
    try {
      if (previous) await previous;
      const now = this.clock();
      if (!count(now) || !Number.isFinite(new Date(now).valueOf())) throw new Error("Invalid family budget scope");
      const period = day ?? liveBudgetDay(now);
      const key = JSON.stringify([familyId, period.slice(0, 7)]);
      // Copy on both boundaries. A failed callback can mutate a hold, and a
      // successful callback can retain a reference in its return value.
      const holds = structuredClone(this.months.get(key) ?? new Map<string, Hold>());
      const prior = this.months.get(JSON.stringify([familyId, precedingMonth(now)]));
      const result = await work(holds, now, structuredClone(prior ?? new Map<string, Hold>()));
      this.months.set(key, structuredClone(holds));
      return result;
    } finally {
      if (this.tails.get(familyId) === tail) this.tails.delete(familyId);
      release();
    }
  }
}

function snapshot(holds: Map<string, Hold>, policy: MonthlyPolicy, now: number, previous: ReadonlyMap<string, Hold>) {
  const date = new Date(now);
  const resetAt = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  const trial = policy.trial;
  if (trial != null && (policy.plan !== "plus" || !count(trial.startsAt) || !positive(trial.endsAt) ||
      trial.startsAt > now || trial.endsAt <= now || trial.endsAt - trial.startsAt > 14 * 86_400_000 ||
      !count(trial.maxVoiceMs))) throw new Error("Inactive or invalid family trial");
  let committedMs = 0, committedMicros = 0, exceededQuote = false;
  for (const h of holds.values()) {
    const ms = h.settledMs ?? h.reservedMs;
    const cost = h.billedMicros ?? h.reservedMicros;
    if (!count(ms) || !count(cost) || !count(h.reservedMs) || !positive(h.reservedMicros)) {
      throw new Error("Invalid family budget hold");
    }
    if (ms > h.reservedMs || cost > h.reservedMicros) exceededQuote = true;
    committedMs += ms;
    committedMicros += cost;
  }
  if (!count(committedMicros) || !count(committedMs)) throw new Error("Family budget overflow");
  let allowanceMs = monthlyMs[policy.plan];
  if (trial) {
    // A 14-day trial can straddle exactly one UTC boundary. A new month
    // resets money but cannot restart this family's trial voice allocation.
    let trialMs = 0;
    for (const month of [previous, holds]) {
      for (const h of month.values()) {
        if (h.trialStart === trial.startsAt) trialMs += h.settledMs ?? h.reservedMs;
      }
    }
    if (!count(trialMs)) throw new Error("Invalid trial usage");
    allowanceMs = Math.min(allowanceMs, trial.maxVoiceMs);
    committedMs = Math.max(committedMs, trialMs);
  }
  return {
    allowanceMs, committedMs, remainingMs: Math.max(0, allowanceMs - committedMs), resetAt: trial ? Math.min(resetAt, trial.endsAt) : resetAt,
    committedMicros, remainingMicros: exceededQuote ? 0 : Math.max(0, policy.ceilingMicros - committedMicros),
    exceededQuote,
  };
}

// Optional stable server job id. A replay cannot authorize another provider call.
// Never derive this from a request body or reuse a reservation as a bearer token.
type Operation = { operationId?: string };
const digest = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

export class MonthlyFamilyBudget implements LiveBudgetStore {
  constructor(
    private readonly ledger: MonthlyLedger,
    // A server-owned policy, never the plan or prices in a client request.
    private readonly policyFor: (familyId: string) => MonthlyPolicy | null,
  ) {}

  private policy(familyId: string, plan: Plan) {
    const p = this.policyFor(familyId);
    if (!familyId.trim() || !p || p.plan !== plan || !Object.hasOwn(monthlyMs, plan) || !count(p.ceilingMicros)) {
      throw new Error("Monthly family budget unavailable");
    }
    return p;
  }

  peek(familyId: string, plan: Plan) {
    return this.ledger.transact(familyId, undefined, (holds, now, previous) => snapshot(holds, this.policy(familyId, plan), now, previous));
  }

  reserve(input: ReserveInput & Operation) {
    return this.reserveWork(input, { kind: "live" });
  }

  reserveTurn(input: ReserveTurnInput & Operation) {
    return this.reserveWork(input, { kind: "turn", holdMs: input.holdMs });
  }

  /** Optional server reservation for other billable family work. No app route
   * uses this until its own maximum cost and settlement source are verified. */
  reserveSpend(input: ReserveInput & Operation, maxMicros: number, holdMs: number) {
    return this.reserveWork(input, { kind: "other", maxMicros, holdMs });
  }

  private reserveWork(
    input: ReserveInput & Operation,
    work: { kind: "live" } | { kind: "turn"; holdMs: number } | { kind: "other"; maxMicros: number; holdMs: number },
  ): Promise<ReserveResult> {
    const { familyId, uid, plan, renewOf } = input;
    return this.ledger.transact<ReserveResult>(familyId, undefined, (holds, now, previous) => {
      const policy = this.policy(familyId, plan);
      if (!uid.trim()) throw new Error("Missing family member");
      const { allowanceMs, remainingMs, resetAt, remainingMicros } = snapshot(holds, policy, now, previous);
      const quota = { allowanceMs, remainingMs, resetAt };
      const refuse = { ...quota, ok: false, code: LIVE_RESTING } as const;
      const owner = digest("member", familyId, uid);
      let operation: string | undefined;
      if (input.operationId !== undefined) {
        if (!input.operationId.trim() || input.operationId.length > 256) throw new Error("Invalid budget operation");
        operation = digest("operation", familyId, input.operationId);
        for (const month of [holds, previous]) {
          for (const h of month.values()) if (h.operation === operation) return refuse;
        }
      }
      const prev = renewOf === undefined ? undefined : holds.get(renewOf);
      if (renewOf !== undefined && (work.kind !== "live" || !prev || prev.uid !== owner || prev.kind !== "live" ||
          prev.renewed || prev.expiresAt <= now || prev.expiresAt - now > LIVE_RENEW_WINDOW_MS)) {
        return { ...quota, ok: false, code: LIVE_RENEWAL_INVALID };
      }

      let ms = 0, micros: number, expiresAt: number;
      if (work.kind === "live") {
        if (plan === "free") return refuse;
        if (!positive(policy.liveMicrosPerMinute)) throw new Error("Unpriced live minute");
        // Reserve the entire usable lifetime, including a renewal's overlap.
        // No token may spend into the following month's allowance.
        const overlap = prev ? prev.expiresAt - now : 0;
        const slice = prev ? liveRenewalSliceMs(prev.reservedMs) : liveSliceMs();
        ms = Math.min(remainingMs, resetAt - now, LIVE_RENEWAL_MAX_MS, overlap + Math.floor(slice));
        if (!positive(ms) || ms - overlap < LIVE_MIN_SLICE_MS) return refuse;
        const product = ms * policy.liveMicrosPerMinute;
        if (!positive(product)) throw new Error("Invalid live quote");
        micros = Math.ceil(product / minute);
        expiresAt = now + ms;
      } else {
        if (!positive(work.holdMs)) throw new Error("Missing server deadline");
        expiresAt = now + work.holdMs;
        if (expiresAt > resetAt) return refuse;
        if (work.kind === "turn") {
          // Free has browser speech only. It still needs a funded turn.
          if (plan !== "free") {
            if (!positive(policy.fallbackMaxMs)) throw new Error("Unbounded fallback");
            ms = policy.fallbackMaxMs;
            if (ms > remainingMs) return refuse;
          }
          micros = policy.fallbackMaxMicros;
        } else {
          micros = work.maxMicros;
        }
      }
      if (!positive(micros)) throw new Error("Missing family cost bound");
      if (micros > remainingMicros) return { ...refuse, remainingMs: 0 };
      const day = liveBudgetDay(now), id = randomUUID();
      if (prev && renewOf) holds.set(renewOf, { ...prev, renewed: true });
      holds.set(id, { uid: owner, day, kind: work.kind, expiresAt, reservedMs: ms, reservedMicros: micros,
        ...(policy.trial ? { trialStart: policy.trial.startsAt } : {}), ...(operation ? { operation } : {}) });
      // The client uses remainingMs to schedule renewals. When the last
      // funded slice is held, leave the raw balances only in server peek().
      const renewableMs = micros === remainingMicros ? 0 : remainingMs - ms;
      // Only the issuing route has this handle. It captures the exact hold and
      // parent, never client-supplied ids. Stable job ids keep their replay
      // fence and require separate settlement. The HTTP route has no job id.
      const releaseBeforeDispatch = async () => this.ledger.transact(familyId, day, current => {
        const hold = current.get(id);
        if (!hold || hold.kind !== "live" || hold.day !== day || hold.uid !== owner || hold.renewed ||
            hold.operation !== undefined || hold.billedMicros !== undefined) return;
        current.delete(id);
        const parent = renewOf ? current.get(renewOf) : undefined;
        if (renewOf && parent?.renewed && parent.uid === owner && parent.kind === "live") {
          const { renewed: _removed, ...original } = parent;
          current.set(renewOf, original);
        }
      });
      return { ok: true, reservation: { id, day, ms, expiresAt }, allowanceMs, remainingMs: renewableMs, resetAt,
        ...(work.kind === "live" && !operation ? { releaseBeforeDispatch } : {}) };
    });
  }

  // A browser close and a mint timeout cannot prove a token was never issued.
  // Keep the full hold even on cancellation. No client event can grant credit.
  async observe(..._args: Parameters<LiveBudgetStore["observe"]>) {}
  async cancel(_familyId: string, _day: string, _id: string) {}

  settleTurn(familyId: string, day: string, id: string, chargedMs: number) {
    return this.ledger.transact(familyId, day, (holds, now) => {
      const h = holds.get(id);
      if (!h || h.day !== day || h.kind !== "turn" || h.settledMs !== undefined) return;
      // Only the server can shorten the fallback time before its deadline.
      // Zero reserved ms is a Free browser turn. Its monetary hold remains.
      const ms = h.reservedMs === 0 ? 0 : count(chargedMs) ? chargedMs : h.reservedMs;
      holds.set(id, { ...h, settledMs: now >= h.expiresAt ? Math.max(ms, h.reservedMs) : ms });
    });
  }

  /** Server-only final cost, in the issuing month. Duplicate delivery is
   * idempotent. No partial, early or conflicting bill can release the hold.
   * An overrun is recorded in full and blocks new spend for this period. */
  reconcile(familyId: string, day: string, id: string, billedMicros: number) {
    return this.ledger.transact(familyId, day, (holds, now) => {
      const h = holds.get(id);
      if (!h || h.day !== day || now < h.expiresAt || !count(billedMicros) ||
          (h.billedMicros !== undefined && h.billedMicros !== billedMicros)) {
        throw new Error("Invalid final family cost");
      }
      holds.set(id, { ...h, billedMicros });
    });
  }
}
