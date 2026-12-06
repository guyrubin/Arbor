/**
 * KS-09 KS-11 (KIDS-04): the parent hand-back card is counts only — three plain numbers, the
 * footnote, one filled button — in English and Hebrew. No score, percent, grade or verdict word.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { KidsStudioHandBackView } from "./KidsStudioHandBackCard";
import { handBackWorthShowing, madeSince, studioHandBackMatchesScope, type KidsStudioHandBack } from "./kidsStudioHandBack";
import type { StudioCreation } from "./studioV2/studioCreations";

vi.mock("./studioV2/StudioCreationResult", () => ({ CreationPreview: () => null }));

const card: KidsStudioHandBack = { scope: '["local-sandbox","c-test"]', childId: "c-test", name: "Sam", gender: "girl", minutes: 15, places: 3, made: 1, creation: null, ledgerLine: null };
const noop = () => {};

describe("KidsStudioHandBackView", () => {
  it.each(["en", "he"] as const)("%s: three counts, the footnote, and nothing that grades play", (lang) => {
    const html = renderToStaticMarkup(<KidsStudioHandBackView card={card} lang={lang} status="idle" onKeep={noop} onShare={noop} onClose={noop} />);
    expect(html.match(/data-ks-count=/g)?.length).toBe(3);
    expect(html).toContain("data-ks-handback-keep");
    expect(html).toContain("data-ks-handback-share");
    expect(html).toContain("data-ks-handback-close");
    if (lang === "en") expect(html).toContain("Counts only.");
    else { expect(html).toMatch(/[֐-׿]/); expect(html).toContain('dir="rtl"'); }
    // The footnote names what Arbor does NOT do ("does not score play"); everything else is counts.
    const text = html.replace(/<span class="ks-handback__foot">[^<]*<\/span>/, "").replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/%|score|percentile|grade|great job|well done|behind|ahead|ציון|אחוז/i);
  });
});

describe("hand-back rules", () => {
  it("is worth showing for a timed sitting or anything opened, made or counted", () => {
    expect(handBackWorthShowing({ timed: false, places: 0, made: 0, ledgerLine: null })).toBe(false);
    expect(handBackWorthShowing({ timed: true, places: 0, made: 0, ledgerLine: null })).toBe(true);
    expect(handBackWorthShowing({ timed: false, places: 1, made: 0, ledgerLine: null })).toBe(true);
  });
  it("counts as made only what is new or changed since the sitting began", () => {
    const a = { kind: "car", parts: [1] } as unknown as StudioCreation;
    const b = { kind: "song", notes: [2] } as unknown as StudioCreation;
    const before = new Map([["car", JSON.stringify(a)]]);
    expect(madeSince(before, [{ creation: a }, { creation: b }])).toEqual([b]);
    const a2 = { ...a, parts: [1, 2] } as unknown as StudioCreation;
    expect(madeSince(before, [{ creation: a2 }])).toEqual([a2]);
  });
  it("never shows under another account or child, and unknown auth fails shut", () => {
    expect(studioHandBackMatchesScope(card, card.scope)).toBe(true);
    expect(studioHandBackMatchesScope(card, '["local-sandbox","c-other"]')).toBe(false);
    expect(studioHandBackMatchesScope(card, null)).toBe(false);
    expect(studioHandBackMatchesScope(null, card.scope)).toBe(false);
  });
});
