/**
 * B-TODAY-07 — FirstStepsRail sends the first capture to the moment sheet on
 * Today, not to the Behaviors incident form.
 *
 * The rail ordered avatar → coach → capture → comic, and the capture step's
 * `tab: "behaviors"` left Today for a 7-field incident form while the capture
 * bar on the same screen opened the one-field moment sheet. Source guard with
 * the pre-fix STEPS row as the negative control.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { todayLiveSource } from "../../testTodaySource";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(here, rel), "utf8").replace(/\r\n/g, "\n");
const rail = read("FirstStepsRail.tsx");
const overview = todayLiveSource();
const steps = rail.slice(rail.indexOf("const STEPS"), rail.indexOf("export interface FirstStepsRailState"));

/** The pre-fix capture row, verbatim — the negative control. */
const PRE_FIX_CAPTURE = `{ id: "capture", labelKey: "elev.rail.step.capture", tab: "behaviors", tone: "sky", Glyph: Camera },`;

describe("B-TODAY-07 · rail order and capture target", () => {
  it("found the STEPS table (guard stays honest)", () => {
    expect(steps).toContain('id: "capture"');
    expect(steps).toContain('id: "comic"');
  });

  it("negative control: the pre-fix capture row targeted the behaviors tab", () => {
    expect(/tab: "behaviors"/.test(PRE_FIX_CAPTURE)).toBe(true);
    expect(rail.includes(PRE_FIX_CAPTURE)).toBe(false);
  });

  it("no step in STEPS targets the behaviors tab", () => {
    expect(steps).not.toMatch(/tab: "behaviors"/);
  });

  it("order is capture → coach → avatar → comic", () => {
    const order = [...steps.matchAll(/\{ id: "(\w+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["capture", "coach", "avatar", "comic"]);
  });

  it("capture opens in place through onCapture; the labels keep their elev.rail.step.* keys", () => {
    expect(rail).toContain("if (tab === null) onCapture();");
    expect(steps).toContain('labelKey: "elev.rail.step.capture"');
  });

  it("F-TALK-1: the coach step opens the conversation panel over the place, never the coach page", () => {
    expect(rail).toContain('else if (id === "coach") requestCompanionConversation({ source: "first-steps" });');
    const open = rail.slice(rail.indexOf("const openStep"), rail.indexOf("[setActiveTab, onCapture]"));
    expect(open.indexOf('id === "coach") requestCompanionConversation')).toBeLessThan(open.indexOf("else setActiveTab(tab);"));
    expect(rail).not.toContain('setActiveTab("coach")');
  });

  it("Today keeps capture in place through the shared launcher (H03: the Arbor Line's Write row)", () => {
    // B-TODAY-19 (07fea27): every capture door on Today goes through the ONE
    // in-place opener, startCapture(mode, promptKey?, hard?) — the same seam
    // the QuickCapture bar uses — which opens QuickLogModal on #/overview.
    // P5 r1 pass A5: the rail is superseded on Today by the B-LOOP-07 three
    // blocks (practice · notice · tonight are the first steps); it is no
    // longer mounted there. The capture seam it used stays pinned below.
    expect(overview).not.toContain("<FirstStepsRail");
    // Parity 9 Oct: Now's capture doors open the ONE sheet in place through the
    // context seam (openCaptureSheet) — the route stays #/overview.
    // Arbor 2.0 H03: the companion launcher's capture <details> menu is gone;
    // the shared text-capture door is now the Arbor Line's Write row
    // (data-line-quick="write"), which opens the same sheet in place.
    const line = read("../line/ArborLine.tsx");
    const quick = line.slice(line.indexOf('{ id: "write"'), line.indexOf('{ id: "voice"'));
    expect(quick).toContain('openCaptureSheet({ mode: "text" })');
    expect(quick).not.toContain("setActiveTab(");
    expect(line).toContain("data-line-quick={row.id}");
    expect(overview).not.toContain('setActiveTab("behaviors")');
    expect(overview).not.toMatch(/FirstStepsRail onCapture=\{\(\) => setActiveTab\(/);
  });

  it("negative control (H03): a Write row that routed to a tab would fail the guard", () => {
    const line = read("../line/ArborLine.tsx");
    const mutated = line.replace('go: () => openCaptureSheet({ mode: "text" })', 'go: () => setActiveTab("behaviors")');
    const quick = mutated.slice(mutated.indexOf('{ id: "write"'), mutated.indexOf('{ id: "voice"'));
    expect(quick).not.toContain('openCaptureSheet({ mode: "text" })');
    expect(quick).toContain("setActiveTab(");
  });
});
