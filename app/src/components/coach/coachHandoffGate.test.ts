/**
 * AI-05 — the two dropped hand-offs on the Ask surface.
 *
 *  (a) TEACHER NOTE. CoachAnswerCards renders the button only when the contract
 *      carries `handoffNotes.teacher`, hands the note text to `onAddToHandoff`,
 *      and CoachTab's callback took NO argument: `() => { setActiveTab("consult") }`.
 *      The parent tapped "Teacher note", landed in Consult, and the composer was
 *      empty — the note existed and was thrown away. AIX-S3(a) already fixed the
 *      identical defect for ArborVision via `requestConsultPrefill`; this is the
 *      same seam.
 *
 *  (b) THE OVERFLOW "LOG". The answer-card path routes an AI-authored draft
 *      through `requestCapture("ai-draft")` — the fail-closed gate that arms the
 *      review flag, stamps 'ai-draft' provenance and opens the Behaviors form
 *      into view (AI-CAP-4). The "…" overflow on a plain (contract-less) answer
 *      wrote `setNewLogNotes(msg.text…)` and then did a BARE `setActiveTab`,
 *      skipping the gate entirely — an AI-authored draft heading for the log
 *      store with none of the review posture the gate exists to enforce.
 *
 * Source-scan tests in the repo's typedCaptureExtraction pattern: `\r\n` is
 * normalised FIRST, every extraction is guarded with toBeTruthy(), and every
 * assertion is proven against the PRE-fix snippet so it cannot pass vacuously.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.join(here, "..", "..");
const coachSrc = readFileSync(path.join(srcRoot, "components", "tabs", "CoachTab.tsx"), "utf8").replace(
  /\r\n/g,
  "\n",
);
const cardsSrc = readFileSync(path.join(here, "CoachAnswerCards.tsx"), "utf8").replace(/\r\n/g, "\n");

/* ── (a) the teacher note ────────────────────────────────────────────────── */

const OLD_HANDOFF = `                      onAddToHandoff={() => {
                        setActiveTab("consult");
                        toast(t("coach.toast.teacherNoteCopied"), "info");
                      }}`;
/** The note must be BOUND (a parameter) and CONSUMED (through the prefill seam). */
// B-CAREPRO-13: the teacher note travels with audience "teacher".
// Parity 9 Oct: the same seam carries the professional / document note, with
// the teacher as the default audience.
const HANDOFF_CONSUMES_NOTE = /onAddToHandoff=\{\(note, audience = "teacher"\) => \{[\s\S]{0,300}?requestConsultPrefill\(\{ note, audience \}\)/;
/** H01 re-pin: the note hand-off stays on the screen. The card's callback
 *  binds the note and audience and hands them to ONE in-place seam,
 *  `handOffInPlace`, which prefills Care › Visits and answers with a receipt. */
const HANDOFF_IN_PLACE = /onAddToHandoff=\{\(note, audience = "teacher"\) => handOffInPlace\(idx, note, audience\)\}/;
const IN_PLACE_SEAM = /const handOffInPlace = \(idx: number, note: string, audience: "teacher" \| "pediatrician"\) => \{([\s\S]{0,700}?)\n  \};/;

describe("AI-05(a) — the teacher note is consumed, not dropped", () => {
  it("negative control: the regex does NOT match the pre-fix zero-argument callback", () => {
    expect(HANDOFF_CONSUMES_NOTE.test(OLD_HANDOFF)).toBe(false);
    // …and the pre-fix snippet really is the shape that shipped: no parameter.
    expect(/onAddToHandoff=\{\(\) =>/.test(OLD_HANDOFF)).toBe(true);
  });

  it("the card still SUPPLIES a real note to the callback (the value exists to drop)", () => {
    expect(cardsSrc).toMatch(/onAddToHandoff\(contract\.handoffNotes\.teacher\)/);
  });

  it("CoachTab binds the note and prefills the Consult composer with it (H01: in place)", () => {
    expect(coachSrc).toMatch(HANDOFF_IN_PLACE);
    const seam = IN_PLACE_SEAM.exec(coachSrc);
    expect(seam).toBeTruthy();
    expect(seam![1]).toContain("requestConsultPrefill({ note, audience });");
    expect(coachSrc).not.toMatch(/onAddToHandoff=\{\(\) =>/);
    // H01: the hand-off never leaves the screen.
    expect(seam![1]).not.toContain("setActiveTab(");
    expect(HANDOFF_IN_PLACE.test(OLD_HANDOFF)).toBe(false);
  });

  it("the receipt says what happened: the note is PREFILLED in Care › Visits, with Open and Undo (H01: a receipt, not a toast)", () => {
    const seam = IN_PLACE_SEAM.exec(coachSrc);
    expect(seam).toBeTruthy();
    expect(seam![1]).toContain('text: t("coach.toast.handoffPrefilled")');
    expect(seam![1]).toContain('href: `#${routeHash("consult")}`');
    expect(seam![1]).toContain("undoThen(() => consumeConsultPrefill(), handoffReceipt.clear)");
    expect(seam![1]).not.toContain("toast(");
    // NEGATIVE CONTROL: the shipped toast claimed a clipboard copy that never happened.
    expect(OLD_HANDOFF).toContain("coach.toast.teacherNoteCopied");
    expect(seam![1]).not.toContain("teacherNoteCopied");
  });

  it("the card offers the professional note through the same seam (pediatrician audience)", () => {
    expect(cardsSrc).toContain('onAddToHandoff(contract.handoffNotes.professional, "pediatrician")');
  });

  it("the unified report has one explicit prefill seam, with no separate Vision handoff", () => {
    expect((coachSrc.match(/requestConsultPrefill\(/g) ?? []).length).toBe(1);
    expect(coachSrc).not.toContain("<ArborVision");
    expect(coachSrc).toMatch(HANDOFF_IN_PLACE);
  });
});

/* ── (b) the overflow "Log" and the ai-draft gate ────────────────────────── */

const OLD_OVERFLOW_LOG = `                            onClick={() => {
                              setNewLogNotes(msg.text.replace(/[#*]/g, "").trim().slice(0, 400));
                              setActiveTab("behaviors");
                              setOpenMenuIdx(null);
                              toast(t("coach.toast.logPrefilled"), "info");
                            }}`;
/** Every branch that writes an AI-authored draft must arm the gate BEFORE the
 *  tab switch — the Behaviors consumer reads pendingCaptureMode on arrival. */
const GATED_OVERFLOW_LOG =
  /setNewLogNotes\(msg\.text[\s\S]{0,900}?openCaptureSheet\(\{ review: "ai-draft" \}\);/;

describe("AI-05(b) — the overflow Log no longer bypasses the fail-closed ai-draft gate", () => {
  it("negative control: the pre-fix snippet writes a draft and switches tab with NO gate", () => {
    expect(GATED_OVERFLOW_LOG.test(OLD_OVERFLOW_LOG)).toBe(false);
    expect(/setNewLogNotes\(msg\.text/.test(OLD_OVERFLOW_LOG)).toBe(true);
    expect(/requestCapture/.test(OLD_OVERFLOW_LOG)).toBe(false);
  });

  it("the overflow Log opens the capture sheet in review ('ai-draft')", () => {
    expect(coachSrc).toMatch(GATED_OVERFLOW_LOG);
  });

  it("NO setNewLog* write in CoachTab reaches the capture sheet without the review gate (B-ASKJB-30)", () => {
    // B-ASKJB-30: capture opens the ONE sheet in place — CoachTab never
    // switches to Behaviors. Every sheet opening that follows a setNewLog*
    // draft write must open in review with 'ai-draft' provenance. Extraction
    // is guarded so an empty match set fails loudly.
    expect(coachSrc).not.toContain('setActiveTab("behaviors")');
    const openings = [...coachSrc.matchAll(/openCaptureSheet\(/g)];
    expect(openings.length).toBeGreaterThan(0);
    for (const at of openings) {
      const before = coachSrc.slice(Math.max(0, at.index! - 900), at.index!);
      const call = coachSrc.slice(at.index!, at.index! + 60);
      if (/setNewLog/.test(before)) {
        expect(call, `a setNewLog* draft reaches the sheet ungated near index ${at.index}`).toMatch(/^openCaptureSheet\(\{ review: "ai-draft" \}\)/);
      }
    }
  });
});
