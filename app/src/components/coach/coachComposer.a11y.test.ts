/**
 * OBJ-ASK-01 / OBJ-ASK-04 / AI-04 — the Ask surface's composer and its chrome.
 *
 * OBJ-ASK-01: the one textarea a parent types their question into had NO
 * accessible name. A placeholder is not a name — it vanishes on the first
 * keystroke and axe reports "form elements must have labels" — so a screen
 * reader announced an unlabelled edit field as the surface's primary move.
 * Around it, the three capture chips rendered at 36 px, "New" at 29 and
 * delete-conversation at 12×23, all under the 44 px floor.
 *
 * OBJ-ASK-04: the five fast-start chips led with emoji glyphs — a register no
 * other parent surface uses, and one that renders differently on every
 * platform. They now use the same Material Symbols set as the rest of the app.
 *
 * AI-04 (verification, not a change): `ConversationProposalTray` IS mounted,
 * unconditionally, at CoachTab's root — the item's stated fix was already in
 * place. What is missing is upstream and is recorded in FOLLOW-UPS: the tray's
 * only feed, `deriveConversationProposals`, is called from the two VOICE paths
 * only, so a typed turn can never fill it. Wiring it would add a model call per
 * typed turn and duplicate the server-side memory proposal already surfaced in
 * Profile › Child Memory — a decision, not a silent edit. This test pins what
 * is true today so the next reader is not told a lie either way.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { coachContractText, en as ccEn, he as ccHe } from "../../lib/i18nElevation/coachcontract";
import { translate } from "../../lib/i18n";

const SRC = path.resolve(__dirname, "..", "..");
const coach = readFileSync(path.join(SRC, "components/tabs/CoachTab.tsx"), "utf8");
const composer = readFileSync(path.join(SRC, "components/companion/CompanionComposer.tsx"), "utf8");
const composerCss = readFileSync(path.join(SRC, "components/companion/companionComposer.css"), "utf8");
const iconManifest = new Set(
  readFileSync(path.join(SRC, "..", "public/fonts/material-symbols-rounded-subset.icons.txt"), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#")),
);

describe("OBJ-ASK-01 · the composer has an accessible name", () => {
  it("the textarea carries aria-label, in both locales", () => {
    const start = composer.indexOf("<textarea");
    expect(start).toBeGreaterThan(-1);
    const textarea = composer.slice(start, composer.indexOf("/>", start) + 2);
    expect(textarea).toContain("aria-label=");
    const key = "companion.input.what-would-you-like-to-share-with-arbor";
    expect(textarea).toContain(`inputText(language, "${key}")`);
    expect(translate("en", key)).not.toBe(key);
    expect(translate("he", key)).toMatch(/[֐-׿]/);
  });

  it("NEGATIVE CONTROL: the pre-fix textarea would fail this check", () => {
    const preFix = `<textarea
      value={chatInput}
      placeholder={t("coach.placeholder", { name: childFirst })}
    />`;
    expect(preFix.includes("aria-label=")).toBe(false);
  });

  it("the chips around it clear the 44 px floor", () => {
    // Photo/file/dictation/live-voice share one 44px CSS rule.
    expect(composer).toContain('className="companion-composer-tools"');
    expect(composerCss).toMatch(/\.companion-composer-tools button\{[^}]*min-height:44px/);
    expect(composerCss).toMatch(/\.companion-input-well>button\{[^}]*width:46px;height:46px/);
    expect(composerCss).toMatch(/\.companion-attachments button\{[^}]*min-width:44px;min-height:44px/);
    expect(composerCss).toContain("outline:2px solid var(--arbor-clay)");
    // F-TALK-1 re-pin: the on-demand history list has no "+ New" (New lives
    // in the panel menu); each row (open) and its delete keep real floors,
    // and the list's close button is 44 x 44.
    expect(coach).not.toContain("onClick={newConversation}");
    expect(coach).toContain('className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl px-2 py-1.5 text-start');
    expect(coach).toMatch(/aria-label=\{inputText\(uiLang, "companion\.history\.delete", \{ title: c\.title \}\)\}\s+className="touch-target /);
    expect(coach).toMatch(/aria-label=\{inputText\(uiLang, "companion\.history\.close"\)\}\s+className="inline-flex min-h-11 min-w-11 /);
  });
});

describe("OBJ-ASK-04 · the fast-start chips are on the parent register", () => {
  it("no emoji reaches the chip row, and every icon ships in the subset", () => {
    const scenarios = coach.slice(coach.indexOf("const SCENARIOS"), coach.indexOf("];", coach.indexOf("const SCENARIOS")));
    // Emoji live above the BMP or in the symbol blocks — none may remain.
    expect(scenarios).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(scenarios).not.toContain("emoji");
    const icons = [...scenarios.matchAll(/icon: "([a-z0-9_]+)"/g)].map((m) => m[1]);
    expect(icons).toHaveLength(5);
    for (const name of icons) {
      // An icon outside the shipped subset renders as its English word.
      expect(iconManifest.has(name), `${name} is not in the shipped font subset`).toBe(true);
    }
    expect(coach).toContain("<Icon name={s.icon}");
  });

  it("NEGATIVE CONTROL: the pre-fix scenario table is caught by the same scan", () => {
    const preFix = '{ emoji: "\u{1F305}", labelKey: "coach.scenario.morning", prompt: "..." }';
    expect(preFix).toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(preFix).toContain("emoji");
  });

  it("the labels are sentence case, not diagnosis-style Title Case", () => {
    const dict = readFileSync(path.join(SRC, "lib/i18n.ts"), "utf8");
    const labels = [...dict.matchAll(/"coach\.scenario\.[a-z]+": "([^"]+)"/g)].map((m) => m[1]);
    expect(labels.length).toBeGreaterThanOrEqual(5);
    for (const label of labels) {
      // Every word after the first is lower case (proper nouns like "iPad"
      // start lower already; nothing here is a proper noun mid-phrase).
      const rest = label.split(" ").slice(1);
      for (const word of rest) {
        expect(/^[A-Z]/.test(word), `"${label}" reads as Title Case`).toBe(false);
      }
    }
  });
});

describe("AI-04 · what is actually wired for a typed turn", () => {
  it("the proposal tray is mounted unconditionally, not behind voice", () => {
    expect(coach).toContain("<ConversationProposalTray");
    // It is not inside a `voicePhase !== "off" &&` branch.
    const mount = coach.indexOf("<ConversationProposalTray");
    const voiceGate = coach.indexOf('{voicePhase !== "off" && (');
    expect(voiceGate).toBeGreaterThan(mount);
  });

  it("its only feed is still voice-only — pinned so the gap stays visible", () => {
    const calls = coach.match(/\bderiveConversationProposals\(/g) ?? [];
    expect(calls).toHaveLength(2); // onTranscript + the live onUserTurn
    expect(coach).toContain("const proposalScreen = deriveConversationProposals(text, attempt)");
    expect(coach).toContain("void deriveConversationProposals(text, attempt)");
    // If a typed-send path ever calls it, this count changes and the reader is
    // sent back to the FOLLOW-UP that explains the cost of doing so.
    const send = coach.slice(coach.indexOf("const handleChatSend"), coach.indexOf("const handleChatSend") + 2000);
    expect(send).not.toContain("deriveConversationProposals");
  });
});

describe("B-ASKJB-07 · the one-time weekly-context notice in the composer", () => {
  // F-TALK-2 re-pin: was "renders inside composerSection after <CompanionComposer>".
  // The notice is now part of the composer's ONE foot line: CoachTab builds it
  // in composerFoot, passes it as footAction, and CompanionComposer renders
  // footAction in its foot row, after the field (critic r2 still holds).
  it("renders inside the composer's foot line, AFTER the field and the capture chips (critic r2), with 44 px Change + dismiss", () => {
    const start = coach.indexOf("const composerFoot");
    const foot = coach.slice(start, coach.indexOf("const composerSection", start));
    const notice = foot.slice(foot.indexOf('data-testid="coach-weekly-notice"'));
    expect(foot.indexOf('data-testid="coach-weekly-notice"')).toBeGreaterThan(-1);
    expect(coach.slice(coach.indexOf("const composerSection"))).toContain("footAction={composerFoot}");
    const composerSrc = readFileSync(path.join(SRC, "components/companion/CompanionComposer.tsx"), "utf8");
    expect(composerSrc.indexOf("{footAction}")).toBeGreaterThan(composerSrc.indexOf("<textarea"));
    expect(composerSrc).toMatch(/<div className="companion-composer-foot-row"><p className="companion-composer-foot">\{inputText\(language, "companion\.input\.foot"\)\}<\/p>\{footAction\}<\/div>/);
    // Only one foot: nothing about data use renders after the composer any more.
    const section = coach.slice(coach.indexOf("const composerSection"), coach.indexOf("{voiceNotice && voicePhase"));
    expect(section).not.toMatch(/coach-weekly-notice|coach-data-use/);
    expect(notice.length).toBeGreaterThan(0);
    for (const id of ["coach-weekly-notice-change", "coach-weekly-notice-dismiss"]) {
      const at = notice.indexOf(`data-testid="${id}"`);
      expect(at).toBeGreaterThan(-1);
      expect(notice.slice(at, at + 900)).toMatch(/min-h-11/);
    }
    // F-TALK-1 re-pin: Change lands on the switch that holds the per-child
    // off, in "What Arbor remembers" (#/memory?section=coach).
    expect(notice).toMatch(/goToRoute\("memory", \{ section: "coach" \}\)/);
    expect(notice).not.toMatch(/setContractOpen/);
    // A quiet line: no fill, no border, --t-xs; never physical padding.
    const open = notice.slice(0, notice.indexOf(">"));
    expect(open).not.toMatch(/background|border/);
    expect(notice).toMatch(/data-testid="coach-data-use" className="[^"]*\bt-xs\b/);
    expect(notice).not.toMatch(/\b(pl|pr|ml|mr)-\d/);
  });

  it("the notice copy exists in EN and HE", () => {
    for (const k of ["elev.coachcontract.notice.body", "elev.coachcontract.notice.change", "elev.coachcontract.notice.dismiss"]) {
      expect(ccEn[k], k).toBeTruthy();
      expect(ccHe[k], k).toBeTruthy();
      expect(ccHe[k]).not.toMatch(/[A-Za-z]/);
    }
    expect(coachContractText("en", "elev.coachcontract.notice.body")).toMatch(/this week's counts/);
  });
});
