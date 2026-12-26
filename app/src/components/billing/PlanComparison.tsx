import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import * as planclarity from "../../lib/i18nElevation/planclarity";
import "./plusMoment.css";

/**
 * H12 — "What Arbor Plus adds": Free and Plus side by side (board AB-Plus,
 * screen 2). Replaces the paywall's two bullet lists on every trigger.
 *
 * CLAIM GATE: every row maps to something that ships today, named in `basis`
 * and pinned by PlanComparison.test.ts against the code that grants it. The
 * board's "Routines that adjust from Sunday" and "Visit screens" stay off
 * until they ship (H21). Nothing here claims anything about Kids Studio
 * heroes (B-GAME-16 is undecided).
 *
 * A mark is a dot or a dash plus sr-only text ("Included" / "Not included"),
 * never colour alone: the dash differs in shape from the dot.
 */

export type ComparisonRow = {
  /** i18n key (t), or a planclarity key read directly (source "planclarity"). */
  key: string;
  source: "t" | "planclarity";
  free: boolean;
  /** What makes the row true in the shipped code. */
  basis: string;
};

export const COMPARISON_ROWS: readonly ComparisonRow[] = [
  { key: "elev.plusMoment.row.free.kept", source: "t", free: true, basis: "saved data stays readable after the trial; export is lib/childData CHILD_SUBCOLLECTIONS (no gate)" },
  { key: "elev.plusMoment.row.free.stories", source: "t", free: true, basis: "/api/tts is outside requireActiveAccess (createApp modelRoutes)" },
  { key: "elev.plusMoment.row.free.sharing", source: "t", free: true, basis: "PLAN_LIMITS coParentSeats equal on every plan, /carer/invitations grants only one task" },
  { key: "elev.plusMoment.row.free.byHand", source: "t", free: true, basis: "manual capture writes Firestore directly, no model route" },
  { key: "elev.plusMoment.row.free.rightNow", source: "t", free: true, basis: "D3: safety/gatePassThrough.ts — crisis turns get the helplines before any trial 402 and governed Right-now turns pass the gate; the guides are static" },
  { key: "elev.plusMoment.row.plus.answers", source: "t", free: false, basis: "/api/chat, /api/council (createCoachGate) and /api/voice (requireActiveAccess) answer 402 after the trial" },
  { key: "elev.plusMoment.row.plus.schoolDates", source: "t", free: false, basis: "/api/family-plan/extract is trial-gated, unlike entering a date by hand" },
  { key: "elev.plusMoment.row.plus.newStory", source: "t", free: false, basis: "/api/generate-bedtime-story is trial-gated, unlike reading a saved story aloud" },
  { key: "elev.plusMoment.row.plus.notice", source: "t", free: false, basis: "/api/todays-focus is a model route (requireActiveAccess)" },
  { key: "elev.plan.plus.2", source: "planclarity", free: false, basis: "/api/generate-handoff: requirePlusFeature professionalReports" },
  { key: "elev.plan.plus.3", source: "planclarity", free: false, basis: "/api/generate-plan: requirePlusFeature advancedPlans" },
  { key: "elev.plan.plus.4", source: "planclarity", free: false, basis: "PLAN_LIMITS.plus.maxChildren 6 vs free 1" },
];

/** Board AB-Plus screen 2: a kind dot (Free green, Plus blue; a column
 * colour, never a verdict) or a short dash, with the sr-only label. */
function Mark({ on, label, column }: { on: boolean; label: string; column: "free" | "plus" }) {
  return (
    <span className="plan-compare-mark" data-included={on ? "true" : "false"} data-column={column}>
      <span className="plan-compare-dot" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export default function PlanComparison({ name }: { name: string }) {
  const { t, uiLang } = useLanguage();
  const pc = (k: string) => (uiLang === "he" ? planclarity.he : planclarity.en)[k] ?? "";
  const text = (row: ComparisonRow) => (row.source === "planclarity" ? pc(row.key) : t(row.key, { name }));
  const yes = t("elev.plusMoment.sheet.included");
  const no = t("elev.plusMoment.sheet.notIncluded");
  return (
    <div role="table" className="plan-compare" data-testid="plan-comparison" aria-label={t("elev.plusMoment.sheet.caption")} dir={uiLang === "he" ? "rtl" : "ltr"}>
      <div role="row" className="plan-compare-row plan-compare-head">
        {/* JOURNEY-08: an in-flow (empty-looking) first cell, so FREE and PLUS sit over their own columns. */}
        <span role="columnheader" className="plan-compare-feature"><span className="sr-only">{t("elev.plusMoment.sheet.col.feature")}</span></span>
        <span role="columnheader" className="plan-compare-col" data-column="free">{t("elev.plusMoment.sheet.col.free")}</span>
        <span role="columnheader" className="plan-compare-col" data-column="plus">{t("elev.plusMoment.sheet.col.plus")}</span>
      </div>
      {COMPARISON_ROWS.map((row) => (
        <div role="row" key={row.key} className="plan-compare-row" data-row={row.key} data-free={row.free ? "true" : "false"}>
          <span role="cell" className="plan-compare-label" dir="auto">{text(row)}</span>
          <span role="cell" className="plan-compare-col"><Mark on={row.free} label={row.free ? yes : no} column="free" /></span>
          <span role="cell" className="plan-compare-col"><Mark on label={yes} column="plus" /></span>
        </div>
      ))}
    </div>
  );
}
