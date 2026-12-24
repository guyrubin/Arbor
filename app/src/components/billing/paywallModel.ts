import { planPrice, effectiveMonthly, formatPrice, type BillingCurrency, type PaidPlan } from "../../lib/pricing";
import type { NativePriceMap, OfferingStatus } from "../../lib/nativeBilling";

/**
 * MOB-02 — the paywall's pure view-model (node-testable, no React).
 *
 * Apple 3.1.2 / Play subscriptions policy: price, billing period and the
 * auto-renewal statement must be visible BEFORE purchase. The modal therefore
 * renders ONE selectable plan list + ONE primary CTA that names plan and price,
 * and on native it disables the CTA until the store has answered with a price
 * (StoreKit/Play is the price authority there — never the web EUR constant).
 */
export type Cadence = "monthly" | "annual";

/**
 * B-GA-12 — the accepted default cadence. Annual was decided as the default
 * toggle (billing-and-store-publishing.md) but both surfaces shipped monthly.
 * This is the ONE home for the initial selection: PaywallModal and the Settings
 * plan panel both seed their toggle from here, and an explicit tap thereafter
 * wins (nothing resets cadence on open). Pinned by annualDefault.test.ts.
 */
export const DEFAULT_CADENCE: Cadence = "annual";

export type Tr = (key: string, vars?: Record<string, string | number>) => string;

export type PlanRow = {
  plan: PaidPlan;
  /** i18n key of the plan name (set.plan.plus / set.plan.family). */
  nameKey: string;
  /** Localized price for the selected cadence, or null while the store loads. */
  price: string | null;
  /** Annual only: the effective per-month figure (null on monthly / while loading). */
  perMonth: string | null;
};

export const PLAN_NAME_KEY: Record<PaidPlan, string> = { plus: "set.plan.plus", family: "set.plan.family" };
export const PLAN_ORDER: readonly PaidPlan[] = ["plus", "family"];

export function buildPlanRows(args: {
  isNative: boolean;
  nativePrices: NativePriceMap | null;
  cadence: Cadence;
  /** Store-currency formatter for native per-month math (PlanPrices.fmtStoreCurrency). */
  fmtCurrency: (amount: number, currencyCode: string) => string;
  /** Web only: the checkout currency (lib/pricing checkoutCurrency); default €. */
  currency?: BillingCurrency;
}): PlanRow[] {
  const { isNative, nativePrices, cadence, fmtCurrency, currency = "EUR" } = args;
  return PLAN_ORDER.map((plan) => {
    if (isNative) {
      const p = nativePrices?.[plan]?.[cadence];
      if (!p) return { plan, nameKey: PLAN_NAME_KEY[plan], price: null, perMonth: null };
      return {
        plan,
        nameKey: PLAN_NAME_KEY[plan],
        price: p.priceString,
        perMonth: cadence === "annual" ? fmtCurrency(Math.round((p.amount / 12) * 100) / 100, p.currencyCode) : null,
      };
    }
    const price = planPrice(plan, cadence, currency);
    const perMonth = cadence === "annual" ? effectiveMonthly(plan, currency) : null;
    return {
      plan,
      nameKey: PLAN_NAME_KEY[plan],
      price: price === null ? null : formatPrice(price, currency),
      perMonth: perMonth === null ? null : formatPrice(perMonth, currency),
    };
  });
}

/** Which store's name goes into the loading + disclosure copy. */
export function storeLabelKey(platform: string): string {
  if (platform === "ios") return "elev.storeshell.store.ios";
  if (platform === "android") return "elev.storeshell.store.android";
  return "elev.storeshell.store.web";
}

export const periodKey = (cadence: Cadence): string =>
  cadence === "monthly" ? "elev.storeshell.pw.period.month" : "elev.storeshell.pw.period.year";

/** "€12.99/month" — price + period suffix in the parent's language. */
export const priceWithPeriod = (t: Tr, price: string, cadence: Cadence): string => `${price}/${t(periodKey(cadence))}`;

export type PaywallCta = { label: string; disabled: boolean; loading: boolean };

/**
 * The single primary CTA. Native while no price resolved → disabled + the
 * "prices are loading" line (never a purchase button without a price).
 */
export function paywallCta(args: { rows: PlanRow[]; selected: PaidPlan; cadence: Cadence; isNative: boolean; platform: string; t: Tr; status?: OfferingStatus }): PaywallCta {
  const { rows, selected, cadence, isNative, platform, t, status } = args;
  const row = rows.find((r) => r.plan === selected) ?? rows[0];
  const missing = isNative && (!row || row.price === null);
  // B-GA-12: the store answered with no usable offering — say so, stay disabled.
  if (missing && (status === "unavailable" || status === "ready")) {
    return { label: t("elev.storeshell.pw.pricesUnavailable", { store: t(storeLabelKey(platform)) }), disabled: true, loading: false };
  }
  if (missing) {
    return { label: t("elev.storeshell.pw.pricesLoading", { store: t(storeLabelKey(platform)) }), disabled: true, loading: true };
  }
  return {
    label: t("elev.storeshell.pw.cta", { plan: t(row.nameKey), price: priceWithPeriod(t, row.price as string, cadence) }),
    disabled: false,
    loading: false,
  };
}

/**
 * B-GA-12 — the Settings plan panel's offering gate: on native the upgrade
 * button is disabled until the store has a price for the selected cadence,
 * and the notice names loading vs. unavailable (same keys as the paywall CTA).
 * Web: never blocked, no notice (the display price is the client constant).
 */
export function offeringGate(args: { isNative: boolean; status: OfferingStatus; nativePrices: NativePriceMap | null; plan: PaidPlan; cadence: Cadence; platform: string; t: Tr }): { blocked: boolean; notice: string | null } {
  const { isNative, status, nativePrices, plan, cadence, platform, t } = args;
  if (!isNative) return { blocked: false, notice: null };
  if (nativePrices?.[plan]?.[cadence]) return { blocked: false, notice: null };
  const key = status === "unavailable" || status === "ready" ? "elev.storeshell.pw.pricesUnavailable" : "elev.storeshell.pw.pricesLoading";
  return { blocked: true, notice: t(key, { store: t(storeLabelKey(platform)) }) };
}

/** The auto-renewal disclosure paragraph (Apple 3.1.2 / Play). */
export function disclosureText(t: Tr, platform: string, cadence: Cadence): string {
  return t("elev.storeshell.pw.disclosure", { period: t(periodKey(cadence)), store: t(storeLabelKey(platform)) });
}

/**
 * B-SHELL-11 — the paywall sells understanding, per trigger.
 *
 * The eight capability ids a 402 (or a client gate) opens the paywall with.
 * Five of them used to fall through to the one generic "Upgrade to keep going
 * with unlimited coaching, professional reports…" line, so a parent who hit
 * the second-child gate was told about coaching. Each now has its own body.
 * Claim gate: every body names only something that ships (PLAN_LIMITS /
 * the coach meter); no "What changed" / "Snapshot" lines.
 */
export const PAYWALL_FEATURES = [
  "coach_unlimited",
  "professionalReports",
  "advancedPlans",
  "avatarGenerate",
  "heroComic",
  "adventureGenerate",
  "maxChildren",
  "coParentSeats",
  // BD-53: the 14-day trial is over (server TRIAL_ENDED_BODY).
  "trial_ended",
  // BD-53 follow-up: opened from the Shell's pre-expiry notice, so the funnel
  // tells a planned upgrade from a 402 (trialNotice.ts).
  "trial_ending",
  // H12: opened from the day-11 Plus moment on Now and from Settings' "See what Plus adds".
  "plus_moment",
] as const;
export type PaywallFeature = (typeof PAYWALL_FEATURES)[number];

/** Which dictionary a body key lives in: the base i18n (`t`, which fills
 *  `{name}`) or the placeholder-free planclarity module the modal reads
 *  directly. */
export type PaywallBody = { key: string; source: "t" | "planclarity" };

export function paywallBody(feature: string | undefined): PaywallBody {
  switch (feature) {
    case "coach_unlimited": return { key: "pw.bodyCoach", source: "t" };
    // B-CAREPRO-08: the professionalReports gate guards ONE thing — the
    // AI-drafted school note (/api/generate-handoff). Packets and PDFs are free.
    case "professionalReports": return { key: "pw.bodySchoolNotes", source: "planclarity" };
    case "advancedPlans": return { key: "pw.bodyPlans", source: "t" };
    case "trial_ended": return { key: "pw.body.trialEnded", source: "t" };
    case "trial_ending": return { key: "pw.body.trialEnding", source: "t" };
    case "plus_moment": return { key: "elev.plusMoment.sheet.body", source: "t" };
    case "avatarGenerate":
    case "heroComic":
    case "adventureGenerate":
    case "maxChildren":
    case "coParentSeats":
      return { key: `pw.body.${feature}`, source: "t" };
    default: return { key: "pw.body", source: "t" };
  }
}
