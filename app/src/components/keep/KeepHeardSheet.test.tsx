/**
 * H30 (board CAP-Device 1) — the "Keep in Arbor" sheet, rendered (node,
 * static markup) in EN and HE: the words exactly as heard, in pencil, Arbor's
 * area guess and the time, ONE filled button (Keep), Another area, the family
 * plan way out, the privacy line; nothing graded about the child.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ addMoment: async () => null, deleteLog: async () => undefined }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang, k, v), uiLang: h.lang }) };
});
// The sheet portals to <body>; render its body inline.
vi.mock("../ui/Sheet", () => ({ useCompactSurface: () => true, Sheet: ({ title, children }: { title: string; children: React.ReactNode }) => <div data-sheet={title}>{children}</div> }));
vi.mock("../ui/Modal", () => ({ Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import { KeepHeardSheet } from "./KeepHeardSheet";
import { keepCopy } from "./keepCopy";

const AT = new Date(2026, 10, 16, 10, 12).getTime();
const render = (words: string, lang: "en" | "he" = "en") => {
  h.lang = lang;
  return renderToStaticMarkup(<KeepHeardSheet words={words} at={AT} onClose={() => {}} onToPlan={() => {}} />);
};

describe("H30 KeepHeardSheet", () => {
  it("shows the words as heard, in pencil, with the area guess and the time", () => {
    const html = render("he jumped with both feet off the bench at the park");
    expect(html).toContain("he jumped with both feet off the bench at the park");
    expect(html).toContain(keepCopy.en.pencil);
    expect(html).toMatch(/Moving[^<]*· today 10:12/);
    expect(html).toContain(keepCopy.en.foot);
    expect(html).toContain(keepCopy.en.toPlan);
  });
  it("has one filled button (Keep) and Another area beside it", () => {
    const html = render("she said three new words");
    expect(html.match(/class="btn primary"/g)).toHaveLength(1);
    expect(html).toContain(`>${keepCopy.en.keep}</button>`);
    expect(html).toContain(`>${keepCopy.en.another}</button>`);
  });
  it("words that name no area still wait in pencil, unfiled", () => {
    expect(render("a lovely morning")).toContain(keepCopy.en.noArea("today 10:12"));
  });
  it("Hebrew: the words keep their own direction, the copy is Hebrew", () => {
    const html = render("הוא קפץ מהספסל בגן", "he");
    expect(html).toContain('dir="auto"');
    expect(html).toContain(keepCopy.he.keep);
    expect(html).toContain(keepCopy.he.foot);
  });
  it("nothing graded about the child", () => {
    const html = render("he jumped off the bench").toLowerCase();
    for (const banned of ["score", "percent", "%", "behind", "delay", "on track"]) expect(html).not.toContain(banned);
  });
});
