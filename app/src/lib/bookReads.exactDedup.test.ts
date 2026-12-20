import { describe, expect, it } from "vitest";
import { ledgerFinishes, lastFinishByBook, lastReadSince, bookReadRow } from "./bookReads";

const bookId = "five-smooth-stones";
const instant = "2026-11-20T10:00:00.000Z";
const now = Date.parse("2026-11-21T00:00:00Z");

describe("B-BOOK-51 exact duplicate finished reads", () => {
  it("collapses pre-fix copies, including equivalent timezone spellings, without changing stored rows", () => {
    const canonical = bookReadRow(bookId, "en", new Date(instant))!;
    const legacy = { bookId, finishedAt: instant };
    const copied = { ...canonical, id: "old-copy", finishedAt: "2026-11-20T11:00:00+01:00" };
    const rows = [canonical, legacy, copied];
    const original = JSON.stringify(rows);
    const finishes = ledgerFinishes(rows, now);
    expect(finishes).toHaveLength(1);
    expect(finishes[0].row).toBe(canonical);
    expect(finishes[0].lang).toBe("en");
    expect(JSON.stringify(rows)).toBe(original);
  });

  it("retains genuine rereads even one millisecond apart and different books at the same instant", () => {
    const a = bookReadRow(bookId, "en", new Date(instant))!;
    const b = bookReadRow(bookId, "he", new Date(Date.parse(instant) + 1))!;
    const other = bookReadRow("festival-of-many-flowers", "en", new Date(instant))!;
    const rows = [a, { ...a }, b, other];
    expect(ledgerFinishes(rows, now).map(f => f.row)).toEqual([a, b, other]);
    expect(lastFinishByBook(rows, now).get(bookId)).toBe(Date.parse(instant) + 1);
    expect(lastReadSince(rows, Date.parse(instant), now)).toBe(b);
  });

  it("does not let malformed or future copies suppress a valid finish", () => {
    const a = bookReadRow(bookId, "en", new Date(instant))!;
    const rows = [
      { ...a, finishedAt: "2026-02-30T10:00:00Z" },
      { ...a, finishedAt: "2026-11-22T10:00:00Z" },
      { ...a, bookId: "child-123" },
      a,
      { ...a },
    ];
    expect(ledgerFinishes(rows, now).map(f => f.row)).toEqual([a]);
  });
  it("refuses invalid or pre-epoch finish instants without throwing or inventing a row", () => {
    expect(bookReadRow(bookId, "en", new Date(NaN))).toBeNull();
    expect(bookReadRow(bookId, "he", new Date(-1))).toBeNull();
    expect(bookReadRow(bookId, "he", new Date(0))).toEqual({
      id: bookId + "--0", bookId, lang: "he", finishedAt: "1970-01-01T00:00:00.000Z",
    });
  });
});
