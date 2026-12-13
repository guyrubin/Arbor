import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { KID_SHELF_STORIES } from "../../lib/heroJourneys";
import { stockBookDoc } from "../../lib/bookAssets";
import { fiveSmoothStones } from "../../lib/library/books/fiveSmoothStones";
import type { ChildProfile } from "../../types";
import KidLibrary from "./KidLibrary";
import { kidIsolate } from "./kidText";

vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "local-sandbox" } }) }));
vi.mock("./KidComicsShelf", () => ({ default: () => null }));
vi.mock("./hero/useHeroSheet", () => ({
  useHeroSheetState: ({ id }: ChildProfile) => ({
    ready: id !== "pending",
    from: id === "proof" ? "proof" : "child",
    sheet: { poses: { idle: { url: "synthetic-idle" }, tiptoe: { url: "synthetic-tiptoe" } } },
  }),
}));

const story = (id: string) => KID_SHELF_STORIES.find(s => s.id === id)!;
const jonah = story("jonah-and-the-great-fish");
const jacob = story("jacob-wrestling-the-angel");
const stock = { book: fiveSmoothStones, doc: stockBookDoc(fiveSmoothStones.id), stock: true as const };
function shelf(lang: "en" | "he", id = "ready", includeStock = false) {
  return renderToStaticMarkup(<KidLibrary
    books={[{ story: jonah, state: "finished" }, { story: jacob, state: "started" }]}
    libraryBooks={includeStock ? [stock] : []} readLibraryBooks={new Set([stock.book.id])}
    onOpenLibraryBook={() => {}} onOpen={() => {}} loadingId={null} theme="storybook" lang={lang}
    childProfile={{ id, age: 7, name: "Synthetic", languages: [lang], schoolContext: "", strengths: [], challenges: [] }}
  />);
}

describe("My books", () => {
  it.each(["en", "he"] as const)("shows each %s scene title once below the picture with a read mark only for finished books", lang => {
    const html = shelf(lang);
    for (const book of [jonah, jacob]) {
      const title = kidIsolate(lang === "he" ? book.titleHe : book.title);
      expect(html.split(title)).toHaveLength(2);
      expect(html.indexOf(title)).toBeGreaterThan(html.indexOf(`data-kid-book-scene="${book.id}"`));
    }
    expect(html).not.toContain("data-kid-book-title-plate");
    expect(html).not.toContain('data-kid-book-caption="named"');
    expect(html.match(/data-kid-book-read=/g)).toHaveLength(1);
  });

  it("uses the current drawing's matching pose or idle, never a proof or pending drawing", () => {
    const html = shelf("he");
    expect(html).toContain('src="synthetic-tiptoe"');
    expect(html).toContain('src="synthetic-idle"');
    for (const id of ["proof", "pending"]) expect(shelf("he", id)).not.toContain("data-kid-book-own-figure");
  });

  it("keeps the illustrated edition first with its own read mark and opener", () => {
    const html = shelf("en", "ready", true);
    expect(html).toContain(`data-kid-library-book="${stock.book.id}"`);
    expect(html.indexOf("data-kid-library-book=")).toBeLessThan(html.indexOf("data-kid-book="));
    expect(html.match(/data-kid-book-read=/g)).toHaveLength(2);
  });
});
