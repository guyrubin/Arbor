/**
 * H12 — "Fourteen days, one mention." Days 1–10 of the trial say nothing
 * about Plus; after that Plus is named only in the day-11 card, the "What
 * Arbor Plus adds" sheet, Settings, and at the moment an answer is asked for.
 *
 * This guard lists every production file that renders a Plus mention (the
 * PlanBadge chip, the planclarity strings, the paywall's pw.* strings, the
 * School Brief "Plus" chip, the "month of Plus" invite line, the Plus moment's
 * own strings) and asserts each is registered below with WHY it may: an
 * allowed home, an ask-time surface (a limit already reached), or a file that
 * gates the mention on the trial day (inQuietTrialDays / trialReached). A new
 * mention site fails here until it is classified. Comments are stripped, so a
 * note about a key is not a mention.
 *
 * H12 critic (2 Dec 2026): the scan covers .ts as well as .tsx (copy and
 * view-model modules), more key families (set.plan.*, set.referral.*,
 * coach.paywall.*, ac.limit*, elev.storeshell.*, elev.sidebar.plan.*, the
 * sign-in promise, a literal "Arbor Plus"), and the dictionaries themselves:
 * every key whose English says "Plus" must be reached only from a classified
 * file (by its literal key, or by a template family `prefix.${…}`), or be
 * listed as dormant. A "component" file's call sites must be classified too.
 */
import { describe, expect, it } from "vitest";
import { en } from "../../lib/i18n";
import { elevationEn } from "../../lib/i18nElevation";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
function files(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, acc);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) acc.push(p);
  }
  return acc;
}

/** A Plus mention in a source (.ts/.tsx): a key family whose copy names Plus, the badge, or a literal "Arbor Plus". */
const MENTION = new RegExp([
  /<PlanBadge\b|planclarity/.source,
  /["'`]pw\.(?!activat|stillConfirming)/.source,
  /elev\.learnCare\.brief\.plus|elev\.words\.invite\.sub/.source,
  /["'`]elev\.plusMoment\.(?!invite\.trialSub)|["'`]elev\.plan\./.source,
  /["'`]set\.plan\.(?:plus|upgradePlus|familyDesc|trialDesc|manageWeb)|["'`]set\.referral\./.source,
  /["'`]coach\.paywall\.|["'`]ac\.limit|["'`]elev\.storeshell\.(?:pw|ac)\.|["'`]elev\.sidebar\.plan\./.source,
  /["'`]elev\.auth\.trial\.promise/.source,
  /["'`>][^"'`<>\n]*\bArbor Plus\b/.source,
].join("|"));
/** The trial-day gate a file must call when its mention could show on days 1–10. */
const GATE = /\binQuietTrialDays\(|\btrialReached\(/;
/** Where copy is DEFINED or catalogued, not rendered: reached only through keys (the dictionary check below). */
const DEFINITIONS = /^lib\/(?:i18n\.ts|i18nElevation\/)|^lib\/(?:claimAudit|aiEntrySurfaces)\.ts$/;

const ALLOWED: Record<string, "home" | "ask" | "gated" | "component" | "entry"> = {
  "components/billing/PaywallModal.tsx": "home",        // the sheet itself
  "components/billing/paywallModel.ts": "home",         // the sheet's view model (bodies, plan rows)
  "components/billing/PlanPrices.tsx": "home",          // the sheet's and Settings' price rows
  "components/billing/PlusMomentCard.tsx": "home",      // the day-11 card (its own day rule)
  "components/billing/plusMoment.ts": "home",           // the day-11 card's model (shouldShowPlusMoment)
  "components/billing/PlanComparison.tsx": "home",      // the sheet's comparison table
  "components/billing/TrialEndedAskCard.tsx": "ask",    // after the trial, when an answer is asked for
  "components/layout/SettingsModal.tsx": "home",        // Settings shows plans for anyone who looks
  "lib/checkoutActions.ts": "home",                     // Settings' manage/cancel line
  "hooks/useCheckout.ts": "home",                       // checkout, only after a plan was tapped
  "components/billing/ValuePreview.tsx": "ask",         // only on a metered free plan, never during the trial
  "components/profile/AddChildModal.tsx": "ask",        // only once the child limit is reached (asking for a seventh)
  "context/ArborContext.tsx": "ask",                    // the coach-meter bubble, only on a free plan's reached limit (402)
  "server/aiQuota.ts": "ask",                           // a 402/429 body's details, at a reached limit (never rendered: ASK-5)
  "server/entitlements.ts": "ask",                      // the trial_ended 402 body, after the trial
  // The Right-now badge (D3, only on a server-marked answer after the trial — no production client sends
  // a hard-moment seed today, B-ASKJB-31, so it is server-ready, not reachable) and the ask card mount.
  "components/tabs/CoachTab.tsx": "ask",
  "components/auth/LoginScreen.tsx": "entry",           // the sign-up promise, before any trial day exists
  "components/ui/PlanBadge.tsx": "component",           // the chip itself; its call sites are what count
  "components/referral/InviteCard.tsx": "component",    // the "month of Plus" invite; its call sites count
  "components/referral/OfferCodeField.tsx": "component", // the offer-code field; its call sites count
  "components/sections/SchoolBrief.tsx": "gated",       // the AI-draft "Plus" chip
  "components/tabs/WeeklyTab.tsx": "gated",             // the "month of Plus" invite line
};

/** Keys whose English says "Plus" but that no source reaches (dormant copy, pinned by claim/plan tests). */
const DORMANT: Record<string, string> = {
  "elev.sidebar.plan.plus": "the sidebar plan row was retired (sidebarHomes.test pins its absence)",
  "set.plan.plusPitch": "the pre-H12 Settings pitch; claimAudit still audits its claim",
  "pw.bodyReports": "replaced by pw.body.<feature> bodies (planClaims.test pins it unused)",
  "set.referral.sub": "the referral sub-line; claimAudit still audits its offer",
};

const sources = files(SRC)
  .map((f) => ({ rel: path.relative(SRC, f).split(path.sep).join("/"), src: strip(readFileSync(f, "utf8")) }))
  .filter((f) => !DEFINITIONS.test(f.rel));
const sites = sources.filter((f) => MENTION.test(f.src));

/** The sources that can render `key`: by its literal, else by a template family (`a.b.${…}`). */
const reachOf = (key: string): string[] => {
  const literal = sources.filter((f) => [`"${key}"`, `'${key}'`, `\`${key}\``].some((q) => f.src.includes(q)));
  if (literal.length) return literal.map((f) => f.rel);
  const parts = key.split(".");
  const families = parts.slice(1).map((_, i) => `\`${parts.slice(0, parts.length - 1 - i).join(".")}.\${`);
  return sources.filter((f) => families.some((p) => f.src.includes(p))).map((f) => f.rel);
};
const plusKeys = Object.entries({ ...elevationEn, ...en } as Record<string, string>)
  .filter(([, v]) => /\bPlus\b/.test(v))
  .map(([k]) => k);

describe("H12: one mention — every Plus mention site is classified", () => {
  it("finds the known sites (positive control)", () => {
    const found = sites.map((s) => s.rel);
    for (const known of ["components/billing/PaywallModal.tsx", "components/billing/PlusMomentCard.tsx", "components/sections/SchoolBrief.tsx", "components/tabs/WeeklyTab.tsx"]) {
      expect(found, known).toContain(known);
    }
  });

  it("no unclassified file renders a Plus mention", () => {
    const unclassified = sites.map((s) => s.rel).filter((rel) => !(rel in ALLOWED));
    expect(unclassified, "classify each in plusMention.guard.test.ts ALLOWED (home, ask, gated) — days 1–10 say nothing about Plus").toEqual([]);
  });

  it("every dictionary key whose English says Plus is reached only from classified files (or is listed dormant)", () => {
    expect(plusKeys.length).toBeGreaterThan(20); // positive control: the dictionaries were read
    const unclassified: string[] = [];
    const unreached: string[] = [];
    for (const key of plusKeys) {
      const reach = reachOf(key);
      if (!reach.length) unreached.push(key);
      for (const rel of reach) if (!(rel in ALLOWED)) unclassified.push(`${key} ← ${rel}`);
    }
    expect(unclassified, "classify the file in ALLOWED, or keep the key off days 1–10").toEqual([]);
    expect(unreached.sort(), "a reached key leaves DORMANT; a new unreached one is dead copy").toEqual(Object.keys(DORMANT).sort());
  });

  it("every 'component' file is rendered only from classified files", () => {
    for (const [rel, kind] of Object.entries(ALLOWED)) {
      if (kind !== "component") continue;
      const name = path.basename(rel).replace(/\.tsx?$/, "");
      const callers = sources.filter((f) => f.rel !== rel && new RegExp(`<${name}\\b`).test(f.src)).map((f) => f.rel);
      expect(callers.length, `${name} has a call site (positive control)`).toBeGreaterThan(0);
      for (const c of callers) expect(c in ALLOWED, `${name} ← ${c}`).toBe(true);
    }
  });

  it("every 'gated' site calls the trial-day gate", () => {
    for (const s of sites.filter((x) => ALLOWED[x.rel] === "gated")) expect(GATE.test(s.src), s.rel).toBe(true);
  });

  it("the Shell's trial strip stays retired (one mention, not a banner every day)", async () => {
    const { TRIAL_NOTICE_RETIRED } = await import("./trialNotice");
    expect(TRIAL_NOTICE_RETIRED).toBe(true);
  });

  it("negative control: an unregistered mention would be caught", () => {
    expect(MENTION.test('<p>{t("elev.plan.plus.1")}</p>')).toBe(true);
    expect(MENTION.test('<PlanBadge plan="plus" />')).toBe(true);
    expect(MENTION.test('t("elev.plusMoment.invite.trialSub")')).toBe(false);
    expect(MENTION.test('const copy = { title: t("set.plan.upgradePlus") };')).toBe(true); // a .ts view model
    expect(MENTION.test('<p>Try Arbor Plus</p>')).toBe(true);
    expect(reachOf("elev.plan.badge.plus")).toContain("components/ui/PlanBadge.tsx"); // a template family
    expect(GATE.test("const quiet = inQuietTrialDays(entitlement, now);")).toBe(true);
  });
});
