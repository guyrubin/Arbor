/**
 * S2 (Arbor Design System 2030, A-System §5 "The Arbor Line, from words to kept") — the bar's
 * four states: Ready, Listening, Arbor suggests (dashed pencil, "A moment for <area>", ONE
 * Keep) and Kept (the dark receipt with Undo). Arbor says where the words belong; nothing is
 * kept until the parent taps Keep. An area name only: never a count, a score or a verdict.
 * Synthetic words only.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";

vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({}) }));
vi.mock("../search/useSearchResults", () => ({ useSearchResults: () => ({ ordered: [], kindLabel: () => "" }) }));
vi.mock("../../lib/lineCrisis", () => ({ useLineCrisis: () => null, clearLineCrisis: () => undefined }));
vi.mock("../../lib/analytics", () => ({ track: () => undefined }));
vi.mock("../../lib/api", () => ({ getAiLanguage: () => "en" }));
import { LineKept, LineSuggest, lineKeepOptions, lineSuggestion } from "./ArborLine";
import { lineCopy } from "./lineCopy";

const noop = () => undefined;
const suggestHtml = (lang: "en" | "he", area: Parameters<typeof LineSuggest>[0]["area"], hard = false) =>
  renderToStaticMarkup(React.createElement(LineSuggest, { uiLang: lang, area, busy: false, hardMomentDoor: hard, onKeep: noop, onEdit: noop, onHardMoment: noop, onDismiss: noop }));
const keptHtml = (lang: "en" | "he", area: Parameters<typeof LineKept>[0]["area"]) =>
  renderToStaticMarkup(React.createElement(LineKept, { uiLang: lang, area, onUndo: noop }));
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/[⁨⁩]/g, "");
const src = readFileSync(new URL("./ArborLine.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("./arborLine.css", import.meta.url), "utf8");

describe("S2 · Arbor suggests where the words belong (on the device, the parent's words only)", () => {
  // Mock fixtures: synthetic parent words → the area the Line proposes.
  const FIXTURES: Array<[string, string | null, string | null]> = [
    ["He said butterfly for the first time", null, "talking"],
    ["She climbed the big slide by herself", null, "moving"],
    ["He zipped his coat today", null, "hands"],
    ["She cried at drop-off and then calmed down", null, "feelings"],
    ["הוא אמר פרפר בפעם הראשונה", null, "talking"],
    ["היא טיפסה על המגלשה לבד", null, "moving"],
    // No cue: the area the page has open, else none.
    ["We had a lovely afternoon", "playing", "playing"],
    ["We had a lovely afternoon", null, null],
  ];
  it.each(FIXTURES)("%s (open area %s) → %s", (words, open, area) => {
    expect(lineSuggestion(`  ${words} `, open as never)).toEqual({ words, area });
  });

  it("Keep files the words on the area's shelf, or nowhere without an area (kept as written)", () => {
    expect(lineKeepOptions("He said butterfly", "talking")).toEqual({ shelf: "words" });
    expect(lineKeepOptions("He slept through", "body")).toEqual({ shelf: "sleep" });
    expect(lineKeepOptions("A lovely afternoon", null)).toEqual({});
    expect(src).toContain("const log = await saveMoment(words, lineKeepOptions(words, area));");
  });
});

describe("S2 · the suggest state (A-System §5.3)", () => {
  it.each(["en", "he"] as const)("%s: 'A moment for <area>' in pencil, ONE Keep, Edit and Not now; names only", (lang) => {
    const html = suggestHtml(lang, "talking");
    expect(html).toContain('data-state="suggest"');
    expect(html).toContain("is-suggest");
    const area = translate(lang, "elev.domains.talking.short");
    expect(text(html)).toContain(lineCopy(lang, "suggest.area", { area }));
    expect((html.match(/data-testid="line-keep"/g) ?? []).length).toBe(1);
    expect(html).toContain(`aria-label="${lineCopy(lang, "suggest.keep-aria", { what: lineCopy(lang, "suggest.area", { area }) })}"`);
    expect(html).toContain(lineCopy(lang, "suggest.edit"));
    expect(html).toContain(lineCopy(lang, "suggest.dismiss"));
    expect(text(html)).not.toMatch(/\d|%/);
    expect(html).toContain(`aria-label="${lineCopy(lang, "suggest.label")}"`);
  });

  it("without an area it offers a plain moment", () => {
    expect(text(suggestHtml("en", null))).toContain("A moment to keep");
    expect(text(suggestHtml("he", null))).toContain(lineCopy("he", "suggest.none"));
  });

  it("the hard-moment door waits beside the suggestion only behind its pilot gate (B-ASKJB-39 moved, not gone)", () => {
    expect(suggestHtml("en", "feelings")).not.toContain("launcher-hard-moment");
    const html = suggestHtml("en", "feelings", true);
    expect(html).toContain('data-testid="launcher-hard-moment"');
    expect(html).toContain(translate("en", "companion.input.hard-moment"));
    expect(suggestHtml("he", "feelings", true)).toContain(translate("he", "companion.input.hard-moment"));
  });

  it("the pencil is dashed and Keep is the state's one filled button", () => {
    expect(css).toMatch(/\.arbor-line\.is-suggest[^{]*\{[^}]*outline: 1\.5px dashed var\(--arbor-pencil\)/);
    expect(css).toMatch(/\.arbor-line-keep, \.arbor-line-voice \{[^}]*background: var\(--arbor-clay\)/);
  });
});

describe("S2 · the Kept receipt (A-System §5.4)", () => {
  it.each(["en", "he"] as const)("%s: dark, 'Kept on <area>', always with Undo, announced", (lang) => {
    const html = keptHtml(lang, "talking");
    expect(html).toContain('data-state="kept"');
    expect(text(html)).toContain(lineCopy(lang, "kept.area", { area: translate(lang, "elev.domains.talking.short") }));
    expect(html).toMatch(/role="status" aria-live="polite" data-testid="line-kept"/);
    expect(html).toContain('data-testid="line-undo"');
    expect(text(html)).toContain(lineCopy(lang, "kept.undo"));
  });
  it("without an area: Kept in Moments", () => {
    expect(text(keptHtml("en", null))).toContain("Kept in Moments");
  });
  it("the receipt is ink, Undo is mint; Undo deletes the one kept row and gives the words back", () => {
    expect(css).toMatch(/\.arbor-line\.is-kept[^{]*\{[^}]*background: var\(--arbor-ink\)/);
    expect(src).toContain("try { await deleteLog(log.id); } catch { return; }");
    expect(src).toContain("setChatInput(words);");
  });
  it("nothing is kept until the parent taps Keep: the Keep row only suggests", () => {
    const suggestFn = src.slice(src.indexOf("const suggest = (words: string) => {"), src.indexOf("const keep = async () => {"));
    expect(suggestFn).not.toMatch(/saveMoment|openCaptureSheet|upsert/);
  });
});

describe("S2 · the resting bar at 390 px (SHELL-05, HEBREW-01/08)", () => {
  it("the Knows chip waits for a long press below 1024 px (focus in the field leaves the prompt its width), and never ellipsizes its words", () => {
    const phone = css.slice(css.indexOf("@media (max-width: 1023.98px) {\n  .arbor-line .arbor-line-knows"));
    const phoneBlock = phone.slice(0, phone.indexOf("\n}") + 2);
    // Hidden visually but still in the tab order: the keyboard can reach it, and it shows itself then.
    expect(phoneBlock).toMatch(/\.arbor-line \.arbor-line-knows \{[^}]*clip-path: inset\(50%\)/);
    expect(phoneBlock).not.toMatch(/display: none/);
    expect(phoneBlock).toMatch(/\.arbor-line\.is-knows \.arbor-line-knows, \.arbor-line \.arbor-line-knows:focus-visible \{[^}]*clip-path: none/);
    // Focus in the field no longer shows the chip on the phone (critic S2-C1-04).
    expect(phoneBlock).not.toContain(":focus-within");
    expect(phoneBlock).not.toMatch(/max-inline-size|text-overflow/);
    const pill = /\.arbor-line-knows-pill \{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(pill).not.toContain("text-overflow");
    expect(/\.arbor-line-knows \{[^}]*\}/.exec(css)?.[0]).toContain("flex: none");
    expect(src).toContain("pressTimer.current = setTimeout(() => setKnowsShown(true), 500);");
  });
  it("an empty field takes the interface's direction, so the Hebrew prompt starts beside the spark", () => {
    expect(src).toContain('dir={chatInput ? "auto" : uiLang === "he" ? "rtl" : "ltr"}');
  });
  it("the resting bar has no heart", () => {
    const ready = src.slice(src.indexOf('data-state="ready"'), src.indexOf('data-testid="line-voice"'));
    expect(ready).not.toContain("arbor-line-hard");
    expect(ready).not.toContain('"favorite"');
  });
});
