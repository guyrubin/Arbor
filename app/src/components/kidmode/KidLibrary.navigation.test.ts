import type { KeyboardEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { navigateBookShelf } from "./KidLibrary";

function shelf(direction = "ltr") {
  vi.stubGlobal("getComputedStyle", () => ({ direction }));
  const books = Array.from({ length: 8 }, () => ({ focus: vi.fn(), scrollIntoView: vi.fn() }));
  const ownerDocument = { activeElement: books[0] };
  const grid = { ownerDocument, getAttribute: () => "false", querySelectorAll: () => books };
  function press(index: number, key: string, changes = {}) {
    ownerDocument.activeElement = books[index];
    const event = { key, currentTarget: grid, target: books[index], preventDefault: vi.fn(), ...changes };
    navigateBookShelf(event as unknown as KeyboardEvent<HTMLUListElement>, 3);
    return event.preventDefault;
  }
  return { books, press, grid };
}

afterEach(() => vi.unstubAllGlobals());

describe("My books shelf keyboard navigation", () => {
  it.each(["ltr", "rtl"])("follows the visual row in %s without wrapping", direction => {
    const { books, press } = shelf(direction);
    const next = direction === "ltr" ? "ArrowRight" : "ArrowLeft";
    const back = direction === "ltr" ? "ArrowLeft" : "ArrowRight";
    expect(press(3, next)).toHaveBeenCalled();
    expect(books[4].focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(books[4].scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    expect(press(3, back)).not.toHaveBeenCalled();
    expect(press(5, next)).not.toHaveBeenCalled();
    expect(press(7, next)).not.toHaveBeenCalled();
  });

  it("reaches the closest cover in a short last row and the ends of long shelves", () => {
    const { books, press } = shelf();
    press(5, "ArrowDown");
    expect(books[7].focus).toHaveBeenCalledOnce();
    press(7, "ArrowUp");
    expect(books[4].focus).toHaveBeenCalledOnce();
    press(4, "Home");
    expect(books[0].focus).toHaveBeenCalledOnce();
    press(0, "End");
    expect(books[7].focus).toHaveBeenCalledTimes(2);
  });

  it("preserves native activation, tab, shortcuts, dialogs and busy shelves", () => {
    const { books, grid, press } = shelf();
    for (const key of ["Tab", "Enter", " ", "Escape"]) expect(press(1, key)).not.toHaveBeenCalled();
    expect(press(1, "End", { ctrlKey: true })).not.toHaveBeenCalled();
    expect(press(1, "End", { target: {} })).not.toHaveBeenCalled();
    grid.getAttribute = () => "true";
    expect(press(1, "End")).not.toHaveBeenCalled();
    expect(books.every(book => !book.focus.mock.calls.length)).toBe(true);
  });
});
