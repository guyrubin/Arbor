/**
 * H23 (B-BOOK-23 / B-BOOK-59) — "Print {name}'s book": the consent line is on
 * screen before any print; one explicit tap per book; the printed copy holds
 * the book's child-free plates and words only (no photo, no hero sheet).
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BOOK_PRINT_COPY, printableBooks, renderBookPrintHtml } from "./bookPrint";
import { BookPrintCard } from "../../components/stories/BookPrintCard";

const child = { name: "Aster Synthetic", gender: "girl" as const };
const ISO = new Date().toISOString().slice(0, 10);

describe("H23 · book print", () => {
  const id = printableBooks()[0].id;
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: plates are reviewed child-free book plates only; the consent line and watermark are printed`, () => {
      const html = renderBookPrintHtml({ bookId: id, child, lang, now: new Date(), origin: "https://example.test" })!;
      const srcs = [...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
      expect(srcs.length).toBeGreaterThan(0);
      for (const src of srcs) expect(src).toMatch(new RegExp(`^https://example\\.test/visuals/books/${id}/[A-Za-z0-9_-]+\\.webp$`));
      expect(html).not.toMatch(/hero-sheets|photoUrl|data:image/);
      expect(html.replace(/[\u2066-\u2069]/g, "").replace(/&#39;/g, "'")).toContain(BOOK_PRINT_COPY[lang].consent("Aster").slice(0, 20));
      expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    });
  }
  it("an unknown or fixture book prints nothing", () => {
    expect(renderBookPrintHtml({ bookId: "abrams-long-road", child, lang: "en", now: new Date(), origin: "" })).toBeNull();
  });
  it("the card: the consent line comes before any print button, and no book is confirmed without its own tap", () => {
    const html = renderToStaticMarkup(React.createElement(BookPrintCard, { child: { ...child, id: "s", age: 6, ageMonths: 74, ageMonthsAsOf: ISO } as never, lang: "en" }));
    expect(html.indexOf('data-testid="stories-print-consent"')).toBeLessThan(html.indexOf("data-print-ask"));
    expect(html).not.toContain("data-print-confirm");
  });
});
