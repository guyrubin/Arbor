/**
 * H03 (Arbor 2.0, A-System §5) — the Arbor Line: one bar at the foot of every adult screen.
 * Every control is a 44 px target named by its words; one filled button (the microphone);
 * the field is the conversation's draft; the Knows chip names the child the request carries;
 * the microphone starts the ONE Talk path inside the tap and opens nothing else.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";

const state = vi.hoisted(() => ({ tab: "development", draft: "", crisis: null as null | { childId: string; requestLang: string; at: number } }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  activeTab: state.tab, childProfile: { id: "c1", name: "Dylan Cohen" }, chatInput: state.draft, setChatInput: () => undefined,
  openCaptureSheet: () => undefined, setActiveTab: () => undefined, saveMoment: async () => null, deleteLog: async () => undefined,
}) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: "en", t: (k: string) => k }) }));
vi.mock("../search/useSearchResults", () => ({ useSearchResults: () => ({ ordered: [], kindLabel: () => "" }) }));
vi.mock("../../lib/lineCrisis", () => ({ useLineCrisis: () => state.crisis, clearLineCrisis: () => undefined }));
vi.mock("../../lib/analytics", () => ({ track: () => undefined }));
vi.mock("../../lib/api", () => ({ getAiLanguage: () => "en" }));
import ArborLine from "./ArborLine";
import { isolate, lineCopy } from "./lineCopy";

const render = (lang: "en" | "he", hard = false) => renderToStaticMarkup(React.createElement(ArborLine, {
  uiLang: lang, inputRef: { current: null }, hardMomentDoor: hard,
  onOpen: () => undefined, onSend: () => undefined, onVoice: () => undefined, onHardMoment: () => undefined, onKnows: () => undefined,
}));
const css = readFileSync(new URL("./arborLine.css", import.meta.url), "utf8");
const src = readFileSync(new URL("./ArborLine.tsx", import.meta.url), "utf8");

describe("H03 · the Line's anatomy", () => {
  it.each(["en", "he"] as const)("%s: spark, the place's prompt, Knows: Dylan, the microphone; mirrored in Hebrew", (lang) => {
    const html = render(lang);
    expect(html).toContain('data-testid="line-input"');
    expect(html).toContain('role="combobox"');
    // HEBREW-01: the name sits in its own isolate inside the sentence.
    expect(html).toContain(`placeholder="${translate(lang, "companion.line.placeholder.child", { name: isolate("Dylan") })}"`);
    expect(html).toContain('data-testid="line-knows"');
    // H03 honesty gate (critic S2-C1-03): the chip names only what /chat carries, the child;
    // no place word ("· My child") until the request carries it.
    expect(html).toContain(`aria-label="${translate(lang, "companion.line.knows-aria", { scope: "Dylan" })}"`);
    expect(html).not.toContain("arbor-line-knows-topic");
    expect(html).not.toContain(`· ${translate(lang, "companion.place.child")}`);
    expect(html).toContain(`aria-label="${translate(lang, "companion.line.talk-aria")}"`);
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    expect(html.indexOf("arbor-line-spark")).toBeLessThan(html.indexOf("line-input"));
    expect(html.indexOf("line-input")).toBeLessThan(html.indexOf("line-knows"));
    // polish 2 Dec (AB-Now-D): spark · words · Knows · photo · microphone.
    expect(html.indexOf("line-knows")).toBeLessThan(html.indexOf("line-photo"));
    expect(html.indexOf("line-photo")).toBeLessThan(html.indexOf("line-voice"));
    expect(html).toContain(`aria-label="${translate(lang, "companion.line.photo-aria")}"`);
    // no count, no verdict in the chip
    expect(html.slice(html.indexOf("line-knows"), html.indexOf("line-photo"))).not.toMatch(/\d/);
  });

  it.each(["en", "he"] as const)("WCAG 2.5.3 label in name (%s): the Knows chip's and the hard-moment door's names start with their visible words", (lang) => {
    render(lang, true);
    const visibleKnows = translate(lang, "companion.line.knows", { scope: "Dylan" });
    const knowsName = translate(lang, "companion.line.knows-aria", { scope: "Dylan" });
    expect(knowsName.startsWith(visibleKnows)).toBe(true);
    // NEGATIVE CONTROL: the r1 name ("What Arbor knows here: …") did not carry the visible words.
    expect("What Arbor knows here: Dylan. Open what Arbor uses".startsWith(translate("en", "companion.line.knows", { scope: "Dylan" }))).toBe(false);
    const hardName = translate(lang, "companion.input.hard-moment-aria");
    expect(hardName.startsWith(translate(lang, "companion.input.hard-moment"))).toBe(true);
    // S2 (SHELL-08, A-System §2/§5): the resting bar carries no heart; the door is a quiet
    // option beside Arbor's suggestion, its visible words the start of its name.
    expect(render(lang, true)).not.toContain("launcher-hard-moment");
    expect(src).toMatch(/data-testid="launcher-hard-moment" onClick=\{onHardMoment\} aria-label=\{translate\(uiLang, "companion.input.hard-moment-aria"\)\}>\s*\{translate\(uiLang, "companion.input.hard-moment"\)\}/);
  });

  it("one filled button per state (the microphone, or Keep); the hard-moment door only behind its gate, quiet", () => {
    expect(render("en")).not.toContain("launcher-hard-moment");
    expect(render("en", true)).not.toContain("arbor-line-hard");
    expect(src).toMatch(/\{hardMomentDoor && \(\s*<button type="button" className="arbor-line-hard" data-testid="launcher-hard-moment"/);
    expect(src).toMatch(/\.\.\.\(hardMomentDoor \? \[\{ id: "hard"/);
    const fills = [...css.matchAll(/\{[^}]*background: var\(--arbor-clay\);[^}]*\}/g)];
    expect(fills).toHaveLength(1);
    expect(fills[0][0]).toContain("color: var(--arbor-on-accent)");
    expect(css).toMatch(/\.arbor-line-hard \{[^}]*background: transparent/);
  });

  it("every control is a 44 px target; the bar is 54 px on a phone and 62 px on desktop (polish 2 Dec)", () => {
    for (const cls of ["arbor-line-knows", "arbor-line-hard", "arbor-line-photo", "arbor-line-voice", "arbor-line-crisis-close", "arbor-line-keep", "arbor-line-undo", "arbor-line-more-btn"]) {
      const rule = new RegExp(`\\.${cls} \\{[^}]*(min-)?(inline-size|block-size): 44px`);
      expect(css, cls).toMatch(rule);
    }
    expect(css).toMatch(/\.arbor-line-input \{[^}]*min-block-size: 44px/);
    expect(css).toMatch(/\.arbor-line \{[^}]*min-block-size: 54px/);
    expect(css).toMatch(/min-width: 1024px[\s\S]*\.arbor-line \{[^}]*min-block-size: 62px/);
    expect(css).toMatch(/\.arbor-line-row \{[^}]*min-block-size: 44px/);
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba\(/);
    expect(css).not.toMatch(/\b(left|right):/);
  });
});

describe("H03 · the Line's wiring", () => {
  it("the field is the conversation's draft (one draft, never a second)", () => {
    expect(src).toContain("value={chatInput}");
    expect(src).toContain("setChatInput(e.target.value)");
  });
  it("the microphone hands the tap to the one Talk path; the Line never opens a microphone itself", () => {
    expect(src).toMatch(/data-testid="line-voice" onClick=\{onVoice\}/);
    expect(src).not.toMatch(/getUserMedia|startDictation|createDictationLoop|startGeminiLive|requestLiveMicrophone/);
    const ws = readFileSync(new URL("../companion/CompanionWorkspace.tsx", import.meta.url), "utf8");
    expect(ws).toMatch(/const talkNow = \(\) => \{\s*startConversationVoice\(\{ source: "line-voice" \}\);\s*\};/);
    expect(ws).toContain("onVoice={talkNow}");
  });
  it("Enter asks (send once); an empty Enter opens; the Ask row sends; Keep suggests in the bar; Edit and Write/Say it/Photo open the one capture sheet", () => {
    expect(src).toContain("if (typing) onSend(); else onOpen();");
    expect(src).toContain('if (row.kind === "ask") { onSend(); return; }');
    expect(src).toContain('if (row.kind === "keep") { suggest(term); return; }');
    expect(src).toContain('openCaptureSheet({ mode: "text", initialText: words, initialTextParentWritten: true })');
    expect(src).toMatch(/openCaptureSheet\(\{ mode: "text" \}\)[\s\S]*openCaptureSheet\(\{ mode: "voice" \}\)[\s\S]*openCaptureSheet\(\{ mode: "photo" \}\)/);
  });
  it("the Knows chip opens What Arbor uses (the memory page), never a new data path", () => {
    const ws = readFileSync(new URL("../companion/CompanionWorkspace.tsx", import.meta.url), "utf8");
    expect(ws).toContain("onKnows={() => { closeFocus.current = { childId: childProfile.id, tab: \"memory\" }; opener.current = null; setActiveTab(\"memory\"); }}");
  });
  it("the crisis card shows above the bar when one is raised for this child", () => {
    state.crisis = { childId: "c1", requestLang: "he", at: 1 };
    try {
      const html = render("en");
      expect(html).toContain('data-testid="line-crisis"');
      expect(html).toContain('data-request-lang="he"');
      expect(html.indexOf("line-crisis")).toBeLessThan(html.indexOf('data-testid="arbor-line"'));
    } finally { state.crisis = null; }
  });
});

// polish 2 Dec (A-System §5.2): the listening state — presentation only.
describe("the Line while the conversation listens", () => {
  const listen = (lang: "en" | "he", words: string) => renderToStaticMarkup(React.createElement(ArborLine, {
    uiLang: lang, inputRef: { current: null }, hardMomentDoor: true, listening: { words },
    onOpen: () => undefined, onSend: () => undefined, onVoice: () => undefined, onHardMoment: () => undefined, onKnows: () => undefined,
  }));
  it.each(["en", "he"] as const)("%s: the bars and the parent's words as heard, announced politely; no field, no second draft, no button", (lang) => {
    const html = listen(lang, "He sang the whole bath song");
    expect(html).toContain('data-state="listening"');
    expect(html).toContain("arbor-line-bars");
    expect(html).toMatch(/role="status" aria-live="polite" data-testid="line-heard"/);
    expect(html).toContain("He sang the whole bath song");
    expect(html).not.toContain('data-testid="line-input"');
    expect(html).not.toContain("<button");
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
  });
  it("before the first words it says it is listening, in both languages", () => {
    expect(listen("en", "  ")).toContain(translate("en", "companion.line.listening"));
    expect(listen("he", "")).toContain(translate("he", "companion.line.listening"));
  });
  it("the crisis helplines still wait above the bar while it listens", () => {
    state.crisis = { childId: "c1", requestLang: "en", at: 1 };
    try {
      const html = listen("en", "words");
      expect(html).toContain('data-testid="line-crisis"');
      expect(html.indexOf("line-crisis")).toBeLessThan(html.indexOf("line-heard"));
    } finally { state.crisis = null; }
  });
  it("its bars stop under reduced motion", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.arbor-line-bars i \{ animation: none; \} \}/);
  });
});
