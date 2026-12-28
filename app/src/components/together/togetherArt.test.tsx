import React from "react";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ROUTINES } from "../../lib/routines";
import { DOMAIN_ART, SHELF_ART, TOGETHER_ART, allParentArtFiles } from "../../lib/parentArt";
import { cardForms, routineForm } from "./togetherArt";
import { CardView, type TogetherCard } from "./TogetherFrame";
import { TOGETHER_FRAME_COPY } from "./togetherFrameCopy";
import { GUIDE_TOPICS, guideArtFiles } from "../../lib/guideArt";

/* 25 Dec: Together as an invitation: one lead card, picture tiles, one filled button. */

const card = (key: string, over: Partial<TogetherCard> = {}): TogetherCard => ({ key, areas: ["playing"], meta: "12 min", title: key, count: "Not played yet this week", action: { label: "Play now", onClick: () => {} }, ...over });

describe("Together's pictures", () => {
  it("every ready-made routine has a painting from the art registry or the guides", () => {
    const known = new Set([...allParentArtFiles(), ...GUIDE_TOPICS.flatMap((topic) => guideArtFiles(topic))]);
    for (const r of ROUTINES) expect(known.has(routineForm(r.id).src), r.id).toBe(true);
    // painted home, 28 Dec 2026: the view doors at the foot went (the header holds them), and routines wear the guides' paintings.
    expect(routineForm("answer")).toBe(TOGETHER_ART);
    expect(routineForm("bedtime").src).toBe(guideArtFiles("bedtime")[0]);
  });
  it("three cards of one area wear three different forms, the area's own first; a card's own form wins", () => {
    const forms = cardForms([card("a"), card("b"), card("c")]);
    expect(forms[0]).toBe(DOMAIN_ART.playing);
    expect(new Set(forms.map((f) => f.src)).size).toBe(3);
    expect(cardForms([card("a", { form: SHELF_ART.sleep })])[0]).toBe(SHELF_ART.sleep);
  });
  it("the picture is decoration, and a real cover wins over it", () => {
    const view = (c: TogetherCard) => renderToStaticMarkup(<ul><CardView card={c} form={DOMAIN_ART.playing} lead t={(k) => k} areas={TOGETHER_FRAME_COPY.en.areas} dir="ltr" /></ul>);
    expect(view(card("a"))).toMatch(/data-art="true" aria-hidden="true"[^>]*><img src="[^"]*area-play-480\.webp"[^>]*alt=""/);
    expect(view(card("a", { art: "/cover.webp" }))).not.toContain("is-form");
  });
});

describe("one filled button per page", () => {
  it("only the lead card's action is filled, in sapphire; nothing in the frame is violet", () => {
    const css = readFileSync(new URL("./togetherFrame.css", import.meta.url), "utf8");
    expect(css.match(/background:var\(--sapphire\);color:var\(--card\)/g)).toHaveLength(1);
    expect(css).toMatch(/\.ds \.is-lead \.tgf-act\{background:var\(--sapphire\)/);
    expect(css).not.toMatch(/--k-step|gradient\(/);
  });
});
