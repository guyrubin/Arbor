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
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
function files(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, acc);
    else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) acc.push(p);
  }
  return acc;
}

/** A rendered Plus mention in a component (.tsx) source. */
const MENTION = /<PlanBadge\b|planclarity|["'`]pw\.(?!activat|stillConfirming)|elev\.learnCare\.brief\.plus|elev\.words\.invite\.sub|["'`]elev\.plusMoment\.(?!invite\.trialSub)|["'`]elev\.plan\./;
/** The trial-day gate a file must call when its mention could show on days 1–10. */
const GATE = /\binQuietTrialDays\(|\btrialReached\(/;

const ALLOWED: Record<string, "home" | "ask" | "gated" | "component"> = {
  "components/billing/PaywallModal.tsx": "home",        // the sheet itself
  "components/billing/PlusMomentCard.tsx": "home",      // the day-11 card (its own day rule)
  "components/billing/PlanComparison.tsx": "home",      // the sheet's comparison table
  "components/billing/TrialEndedAskCard.tsx": "ask",    // after the trial, when an answer is asked for
  "components/layout/SettingsModal.tsx": "home",        // Settings shows plans for anyone who looks
  "components/billing/ValuePreview.tsx": "ask",         // only on a metered free plan, never during the trial
  "components/profile/AddChildModal.tsx": "ask",        // only once the child limit is reached (asking for a seventh)
  "components/tabs/CoachTab.tsx": "ask",                // the Right-now badge (D3, only on a server-marked answer after the trial) and the ask card mount
  "components/ui/PlanBadge.tsx": "component",           // the chip itself; its call sites are what count
  "components/sections/SchoolBrief.tsx": "gated",       // the AI-draft "Plus" chip
  "components/tabs/WeeklyTab.tsx": "gated",             // the "month of Plus" invite line
};

const sites = files(SRC)
  .map((f) => ({ rel: path.relative(SRC, f).split(path.sep).join("/"), src: strip(readFileSync(f, "utf8")) }))
  .filter((f) => MENTION.test(f.src));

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
    expect(GATE.test("const quiet = inQuietTrialDays(entitlement, now);")).toBe(true);
  });
});
