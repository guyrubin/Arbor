import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ChildCollection } from "../../hooks/useChildCollection";
import { bookEdition, bookmarkFor, type BookBookmark } from "../../lib/library/bookBookmarks";
import { festivalOfManyFlowers as book } from "../../lib/library/books/festivalOfManyFlowers";
import { stockBookDoc } from "../../lib/bookAssets";
import { COVER, END } from "../../lib/library/bookFlow";
import { BookReturn, BookReturns, libraryReturn, shelfRows } from "./BookReturn";
import { StoryProp, StoryPropPlay } from "./StoryProp";
import { KID_SHELF_STORIES } from "../../lib/heroJourneys";

const rows = vi.hoisted(() => [] as BookBookmark[]);
vi.mock("../../hooks/useChildCollection", () => ({
  useChildCollection: (_child: string, key: string) => ({ items: key === "bookBookmarks" ? rows : [], loaded: true, isCurrent: () => true }),
}));
vi.mock("../../lib/heroSheetStore", () => ({
  subscribeHeroSheetOwner: () => () => {}, heroSheetOwnerKey: () => "local-sandbox",
}));

const doc = stockBookDoc(book.id);
const entry = { book, doc, stock: true as const };
const edition = bookEdition(book, doc);
const progress = bookmarkFor(book, edition, { at: book.pages[0].id, choiceId: null });
const completed = bookmarkFor(book, edition, { at: END, choiceId: book.decision.choices[0].id });

describe("My books and Mine return to the same approved edition", () => {
  it("only offers Continue for a real page in the committed branch, even on a reread", () => {
    expect(libraryReturn(entry, [progress], true)).toBe("continue");
    const choice = book.decision.choices[0];
    const branch = { ...progress, pageId: choice.branch[0].id, branchId: choice.id };
    expect(libraryReturn(entry, [branch], false)).toBe("continue");
    for (const invalid of [
      { ...progress, pageId: COVER }, { ...progress, edition: "old" }, { ...progress, id: "other" },
      { ...branch, branchId: null }, { ...branch, branchId: book.decision.choices[1].id },
      { ...progress, pageId: "gone" }, { ...progress, branchId: "unknown" },
    ]) expect(libraryReturn(entry, [invalid], false)).toBeNull();
    expect(libraryReturn(entry, [completed], false)).toBeNull();
    expect(libraryReturn(entry, [completed], true)).toBe("again");
    expect(libraryReturn(entry, [], true)).toBe("again");
  });
  it("never renders a foreign snapshot, error fallback or stale same-device result", () => {
    const remote = { loaded: true, remote: true, ownerUid: "a", items: [progress], isCurrent: () => false } as ChildCollection<BookBookmark>;
    expect(shelfRows(remote, "a")).toEqual([progress]);
    expect(shelfRows(remote, "b")).toEqual([]);
    expect(shelfRows(remote, "signed-out")).toEqual([]);
    expect(shelfRows({ ...remote, error: true }, "a")).toEqual([]);
    expect(shelfRows({ ...remote, loaded: false }, "a")).toEqual([]);
    expect(shelfRows({ ...remote, remote: false }, "local-sandbox")).toEqual([]);
  });
  it.each(["en", "he"] as const)("names the real next action in %s, never the choice", lang => {
    const action = () => renderToStaticMarkup(<BookReturns childId="synthetic" finished={new Set([book.id])}>
      <BookReturn id={book.id} entry={entry} lang={lang}/>
    </BookReturns>);
    rows.splice(0, rows.length, progress);
    expect(action()).toContain(lang === "he" ? "להמשיך" : "Continue");
    rows.splice(0, rows.length, completed);
    expect(action()).toContain(lang === "he" ? "לקרוא שוב" : "Read again");
    expect(action()).not.toContain("branch");
  });
});

describe("legacy book objects", () => {
  it.each(["en", "he"] as const)("matches each cover to exactly one optional action in %s", lang => {
    const names = new Set<string>();
    for (const story of KID_SHELF_STORIES) {
      const cover = renderToStaticMarkup(<StoryProp id={story.id}/>);
      const name = cover.match(/data-story-prop="([^"]+)"/)?.[1];
      expect(name, story.id).toBeTruthy();
      names.add(name!);
      const pages = story.beats.map(beat => renderToStaticMarkup(<StoryPropPlay id={story.id} beat={beat.id} lang={lang}/>)).filter(Boolean);
      expect(pages).toHaveLength(1);
      expect(pages[0]).toContain(`data-story-prop="${name}"`);
      expect(pages[0]).toMatch(lang === "he" ? /aria-label="[א-ת]/ : /aria-label="[A-Z]/);
      expect(pages[0]).not.toContain("<img");
    }
    expect([...names].sort()).toEqual(["ark", "coat", "fish", "night-path", "pouch", "riverbank"]);
  });
});
