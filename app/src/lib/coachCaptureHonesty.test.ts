import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

/**
 * Next-level Wave-2 guard — COACH-4 + COACH-8 (2026-07-25).
 *
 * COACH-4: CoachTab is ONE conversation canvas. The wave-2 draft had two
 * mirrored composers (hero + in-thread) bound to the same chatInput — two send
 * buttons, two mics, three photo entries — and the answer streamed into a
 * fixed-height inner-scroll card below the fold. The consolidation keeps the
 * hero composer as the single input and lets the thread flow with the page.
 * Firewall CONDITIONS (CODEX-9 lesson): coach.aiDisclosure (EU AI-Act Art. 50)
 * and the photo/voice entry points MUST survive. A fresh thread must not reserve
 * a tall empty transcript viewport; a settled answer still flows with the page.
 *
 * COACH-8: the Behaviors capture bar must be a REAL input (honest affordance),
 * not a button styled as a text field — typing prefills newLogTrigger and
 * moves focus into the existing form. Zero new capture paths.
 *
 * SOURCE-BASED (same form as clinicalFirewall.wave3.test.ts) so a future
 * re-introduction of the duplicate composer or the fake-affordance bar is
 * caught at CI time.
 */

const SRC_ROOT = path.resolve(__dirname, "..");
function read(rel: string): string {
  return fs.readFileSync(path.join(SRC_ROOT, rel), "utf8");
}
function count(code: string, needle: string): number {
  return code.split(needle).length - 1;
}

describe("COACH-4 — CoachTab is one composer + one flowing thread", () => {
  const code = read("components/tabs/CoachTab.tsx");
  const composer = read("components/companion/CompanionComposer.tsx");

  it("has exactly one shared text input bound to the conversation draft", () => {
    expect(count(code, "<textarea")).toBe(0);
    expect(count(code, "<CompanionComposer ")).toBe(1);
    expect(count(composer, "<textarea")).toBe(1);
    expect(composer).toContain("value={value}");
    expect(composer).toContain("onChange(event.target.value)");
    expect(count(code, "value={chatInput}")).toBe(1);
    // The deleted bottom capsule input must not come back.
    expect(code).not.toContain("<input");
  });

  it("has exactly one mic, one photo and one document entry point (firewall condition: they survive)", () => {
    expect(count(composer, "onClick={onVoice}")).toBe(1);
    expect(count(composer, 'addFiles(event.target.files, "photo")')).toBe(1);
    expect(count(composer, 'addFiles(event.target.files, "document")')).toBe(1);
    expect(code).toContain("onVoice={() => void toggleVoice()}");
    expect(code).not.toContain("<ArborVision");
  });

  // F-TALK-1 re-pin: the disclosure is the composer foot, which now also says
  // "not a doctor" and when files are analysed (EN + HE, one line).
  it("renders the EU AI-Act Art. 50 disclosure line (firewall condition: it survives)", async () => {
    const { translate } = await import("./i18n");
    expect(count(composer, 'inputText(language, "companion.input.foot")')).toBe(1);
    expect(translate("en", "companion.input.foot")).toMatch(/AI companion/);
    expect(translate("he", "companion.input.foot")).toContain("בינה מלאכותית");
  });

  // F-TALK-1 re-pin: Talk is a panel over the place, so it carries no page
  // <h1> (the place keeps its own); a fresh panel opens on the welcome h3.
  it("keeps one fresh welcome heading and its count-aware context without a duplicate composer title", () => {
    expect(count(code, "<h1")).toBe(0);
    expect(count(code, 'inputText(uiLang, "companion.talk.welcome")')).toBe(1);
    expect(code).not.toContain("coach.empty.title");
    expect(code).toContain("elev.aihonesty.memory.none");
    expect(code).toContain("elev.aihonesty.memory.some");
  });

  it("fresh Ask reserves no tall empty transcript while answer flow remains unbounded", () => {
    expect(code).not.toMatch(/(?:min-)?h-\[min\(70dvh/);
    // Only the urgent directory can scroll inside the composer. The transcript
    // still flows with the page, including when that directory is open.
    expect(count(code, "overflow-y-auto")).toBe(1);
    expect(code).toMatch(/\{visible && voiceCrisis && !voiceReviewOpen && \(\s*<div className="arbor-line-crisis mt-2 max-h-\[38dvh\] overflow-y-auto">\s*<UrgentSupport testId="voice-crisis-support"/);
    expect(code).toContain('data-module="coach-thread" className={`${cardCls} flex min-w-0 flex-col overflow-hidden`}');
    expect(code).toContain("{chatMessages.map((msg, idx) => (");
  });

  // F-TALK-2 re-pin: the specialist handoff left the row under the thread
  // (mock L417: the composer follows the thread directly) for the answer's
  // actions, next to Teacher note. Same destination, same toast.
  it("keeps Council, and the specialist handoff inside the answer's actions", () => {
    expect(code).toContain("handleCouncilSend");
    // NEGATIVE: the old row's lead line and stethoscope are gone from the thread.
    expect(code).not.toContain('t("coach.specialist.lead")');
    expect(code).not.toContain('name="stethoscope"');
    // H01: the same destination as a real address (Back returns), no toast.
    expect(code).toContain('onPrepareVisit={() => goToRoute("consult")}');
    expect(code).not.toContain('toast(t("coach.specialist.toast")');
    const cards = read("components/coach/CoachAnswerCards.tsx");
    expect(cards).toContain('data-testid="coach-prepare-visit"');
    expect(cards).toContain('{t("coach.specialist.cta")}');
  });
});

describe("COACH-8 — Behaviors capture is an honest launcher (critic r2)", () => {
  const code = read("components/tabs/BehaviorsTab.tsx");

  // W2-ASKJB critic r2 (behaviors P1 G1): the "real input" became a trap —
  // onChange opened the inline form on EVERY keystroke, moved focus away and
  // cleared the text, so the parent's typing landed in a different field. The
  // honest affordance now is a launcher: Today's QuickCaptureBar, every tile
  // opening the ONE capture sheet in place (its text field is where typing
  // happens and stays). No field on the hub swallows keystrokes.
  it("the hub's capture is one button opening the one sheet — no hub field that moves the parent's typing", () => {
    // v10.1: voice and photo moved to the dock (the same sheet, those modes).
    expect(code).toContain('data-testid="behaviors-log-hard" onClick={() => openCaptureSheet({ mode: "text" })}');
    // N-Hard V77: "A hard moment?" is the dock's (same handler, same guide gate); the page keeps one way to log.
    expect(code).not.toContain('data-testid="behaviors-hard-now"');
    // H03 re-pin: the dock is the Arbor Line; its door keeps the testid and opens the ONE sheet.
    expect(read("components/companion/CompanionWorkspace.tsx")).toContain("onHardMoment={() => openHardMomentNow()}");
    expect(read("components/line/ArborLine.tsx")).toContain('data-testid="launcher-hard-moment" onClick={onHardMoment}');
    expect(code).not.toContain('id="behaviors-capture-text"');
    expect(code).not.toMatch(/onChange=\{\(e\) => \{ setBarText\(e\.target\.value\); openFromBar/);
    // NEGATIVE CONTROL (B-INF-13): the shipped r1 trap, put back into the real BehaviorsTab
    // source, is caught by the same check (not a literal tested against itself).
    const r1 = `<input onChange={(e) => { setBarText(e.target.value); openFromBar(e.target.value); }} />`;
    const trapped = code.replace('<button type="button" data-testid="behaviors-log-hard"', `${r1}\n          <button type="button" data-testid="behaviors-log-hard"`);
    expect(trapped).not.toBe(code);
    expect(trapped).toMatch(/onChange=\{\(e\) => \{ setBarText\(e\.target\.value\); openFromBar/);
  });

  it("the shared sheet owns the immediately editable input without a hub focus jump", () => {
    const modal = read("components/overview/QuickLogModal.tsx");
    expect(code).not.toMatch(/openFromBar|triggerInputRef|<form|<motion\.form/);
    expect(modal).toContain('id="quick-log-moment"');
    expect(modal).toContain('value={newLogTrigger}');
    expect(modal).toContain('onChange={(e) => changeTrigger(e.target.value)}');
    expect(modal).toMatch(/const changeTrigger = \(text: string\) => \{\s*stopCaptureWork\(\);\s*setNewLogTrigger\(text\);/);
  });

  /** One write seam: submit only opens review, and the sheet calls handleAddLog exactly once. */
  const oneWriteSeam = (modal: string) => {
    const submit = /const submit = [\s\S]*?\n  };/.exec(modal)?.[0] ?? "";
    return !!submit && submit.includes("setReviewing(true)") && !submit.includes("handleAddLog") && count(modal, "handleAddLog(") === 1;
  };

  it("zero duplicate writers — the sheet confirms through the existing one write seam", () => {
    const modal = read("components/overview/QuickLogModal.tsx");
    expect(code).not.toMatch(/handleAddLog\(|addMoment\(/);
    expect(count(modal, "handleAddLog(e, { callerShowsFailure: true, ...contentProvenance, ...correctedDay })")).toBe(1);
    expect(modal).toContain('onConfirm={confirm}');
    expect(oneWriteSeam(modal)).toBe(true);
  });

  it("NEGATIVE CONTROL (B-INF-13 r2): the real submit, turned into a second writer, breaks the seam", () => {
    const modal = read("components/overview/QuickLogModal.tsx");
    const submit = /const submit = [\s\S]*?\n  };/.exec(modal)?.[0] ?? "";
    expect(submit).toContain("setReviewing(true)");
    // The retired direct-submit shape: the real submit body writes instead of opening review.
    const writing = modal.replace(submit, submit.replace("setReviewing(true)", "void handleAddLog(e)"));
    expect(writing).not.toBe(modal);
    expect(oneWriteSeam(writing)).toBe(false);
  });
});

/**
 * Critic r2 (W2-ASKJB coach P1 G1): the subtitle promised "and Arbor remembers
 * for next time" 60 px above the data-use line "Arbor will ask before
 * remembering anything new". Under the contract nothing is kept without Keep
 * this — the subtitle promises only the job; memory is said once, in the
 * data-use line.
 */
// F-TALK-1 re-pin: the page subtitle left with the page header; the line
// that sits under every input is the composer foot, so the no-memory-promise
// rule now binds that line.
describe("critic r2 — Ask's standing line promises the job, never memory", () => {
  it("the composer foot in EN and HE carries no remember verb", async () => {
    const { translate } = await import("./i18n");
    expect(read("components/tabs/CoachTab.tsx")).not.toContain("coach.subtitle");
    const en = translate("en", "companion.input.foot");
    const he = translate("he", "companion.input.foot");
    expect(en).toBe("Arbor is an AI companion, not a doctor. Files are analysed only when sent.");
    expect(en).not.toMatch(/remember|memor|keep|save/i);
    expect(he).not.toMatch(/יזכור|זוכר|לזכור|זיכרון|ישמור|שומר/);
    expect(he).not.toMatch(/[A-Za-z]/);
  });
});
