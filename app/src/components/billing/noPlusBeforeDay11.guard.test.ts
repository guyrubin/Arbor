/**
 * H11 (Arbor 2.0): nothing about Plus before day 11 of the 14-day trial.
 *
 * A new family meets Arbor's help first; the first Plus word is the calm
 * pre-expiry notice (TRIAL_NOTICE_DAYS = 3 → day 11), and the day-11 card
 * under the look-back belongs to H12. This guard covers the sign-up surfaces
 * only — the login trial promise, the first run (tap, talk, first answer,
 * three things to notice) and the value preview — never Settings, which
 * legitimately names the plan.
 *
 *  (a) the trial notice is silent from 14 down to 4 days left, and speaks at 3
 *      (negative control: a gate that is always null fails here);
 *  (b) the in-context value preview never shows on a running trial;
 *  (c) every i18n key the sign-up surfaces render, EN and HE, carries no
 *      "Plus", "פלוס", "upgrade" or "שדרוג" (keys found by a static scan);
 *  (d) none of those files imports PlanBadge, ValuePreview, PaywallModal or
 *      openPaywall.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { en as baseEn, he as baseHe } from "../../lib/i18n";
import { elevationEn, elevationHe } from "../../lib/i18nElevation";
import { trialNotice, type TrialFields } from "./trialNotice";
import { decideValuePreview } from "./valuePreviewModel";
import type { EntitlementInfo } from "../../lib/api";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "..", "..");
const SURFACES = [
  "components/auth/OnboardingFlow.tsx",
  "components/auth/StepFirstAnswer.tsx",
  "components/auth/StepNotice.tsx",
  "components/auth/TalkProfilePanel.tsx",
  "components/auth/FamilyOpening.tsx",
  "lib/onboardingFirstAnswer.ts",
  "lib/onboardingFirstRun.ts",
  // Critic round 1: Now and the first evening's close on it (the day-one surface).
  "components/companion/NowView.tsx",
  "components/companion/NowFirstEvening.tsx",
];
const en: Record<string, string> = { ...baseEn, ...elevationEn }, he: Record<string, string> = { ...baseHe, ...elevationHe };
const BANNED = /\bplus\b|פלוס|upgrade|שדרוג/i;
const DAY = 86_400_000;
const END = Date.parse("2026-11-03T12:00:00.000Z");
const trial = (): TrialFields => ({ source: "trial", trialEndsAt: new Date(END).toISOString(), accessEnded: false, isAdmin: false });
const trialEntitlement = (): EntitlementInfo => ({
  plan: "plus", source: "trial", enforced: true, status: "active", trialEndsAt: new Date(END).toISOString(),
  limits: { coachMessagesPerDay: null, maxChildren: 5, professionalReports: true, advancedPlans: true, coParentSeats: 1 },
  usage: { coachMessagesToday: 0 },
} as EntitlementInfo);

/** Literal keys (`t("…")`, `"ob.…"` in tables) plus each `ob.topic.${…}` expansion. */
function renderedKeys(source: string): string[] {
  const keys = new Set<string>();
  for (const m of source.matchAll(/\bt\(\s*"([a-zA-Z0-9_.-]+)"/g)) keys.add(m[1]);
  for (const m of source.matchAll(/"((?:ob|elev\.describe|elev\.auth|elev\.lifecycle)\.[a-zA-Z0-9_.-]+)"/g)) keys.add(m[1]);
  if (source.includes("ob.topic.${")) for (const k of Object.keys(en)) if (k.startsWith("ob.topic.")) keys.add(k);
  return [...keys].filter(key => key in en);
}

describe("H11: nothing about Plus before day 11", () => {
  it("(a) the trial notice is silent from 14 to 4 days left and speaks at 3", () => {
    // H12 retired the strip (TRIAL_NOTICE_RETIRED): silent on every day of a running trial.
    for (let daysLeft = 14; daysLeft >= 0; daysLeft--) expect(trialNotice(trial(), END - daysLeft * DAY)).toBeNull();
    // The kept rule, if the BD-53 reminders come back, still waits for day 11.
    for (let daysLeft = 14; daysLeft >= 4; daysLeft--) expect(trialNotice(trial(), END - daysLeft * DAY, { retired: false })).toBeNull();
    expect(trialNotice(trial(), END - 3 * DAY, { retired: false })).toMatchObject({ kind: "ending", daysLeft: 3 });
  });
  it("(b) the value preview never shows on a running trial", () => {
    for (let daysLeft = 14; daysLeft >= 4; daysLeft--) {
      const decision = decideValuePreview({ entitlement: trialEntitlement(), entitlementLoading: false, threadEmpty: true, surfaceIdle: true, online: true, dismissedOn: null, today: "2026-10-25" });
      expect(decision.show).toBe(false);
    }
  });
  it("(c) the sign-up surfaces' copy carries no Plus or upgrade word, EN and HE", () => {
    const keys = new Set<string>(["elev.auth.trial.promise"]);
    for (const file of SURFACES) for (const key of renderedKeys(readFileSync(path.join(src, file), "utf8"))) keys.add(key);
    expect(keys.size).toBeGreaterThan(60);
    expect(keys.has("ob.tap.show") && keys.has("ob.notice.done") && keys.has("ob.topic.mornings") && keys.has("ob.starts.go")).toBe(true);
    // The first evening on Now: every line of the close, and the note above it.
    for (const key of Object.keys(en).filter(k => k.startsWith("elev.lifecycle.day."))) keys.add(key);
    expect(keys.has("elev.lifecycle.day.title") && keys.has("elev.lifecycle.day.trial") && keys.has("elev.lifecycle.day.end")).toBe(true);
    const offenders = [...keys].flatMap(key => [["en", en[key]], ["he", he[key]]].filter(([, text]) => BANNED.test(text ?? "")).map(([lang]) => `${lang}:${key}`));
    expect(offenders).toEqual([]);
    // Negative control: the scan does catch a Plus word when one is there.
    expect(BANNED.test(en["elev.plan.plusTitleTrial"] ?? "Plus")).toBe(true);
  });
  it("(d) no paywall, plan badge or value preview is imported on the way in", () => {
    for (const file of SURFACES) {
      const source = readFileSync(path.join(src, file), "utf8");
      expect(source, file).not.toMatch(/\b(PlanBadge|ValuePreview|PaywallModal|openPaywall)\b/);
    }
  });
});
