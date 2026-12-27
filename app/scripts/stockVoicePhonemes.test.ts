import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIBRARY_BOOKS, STOCK_LIBRARY_BOOK_IDS } from "../src/lib/library/books";
import { bookNarrationFiles, sharedNarrationShipped, VOICE_FOLDERS } from "../src/lib/library/narrationFiles";

const dictionary: Record<string, string> = JSON.parse(
  readFileSync(join(__dirname, "stock-voices", "hebrew.json"), "utf8"),
);

// Match render-stock-voices.py::phrases: the renderer looks up exact, normalized
// Hebrew sentences, not whole pages. This guard requires no model or audio calls.
function phrases(text: string): string[] {
  return text.replace(/[״“”"]/g, "").replace(/’/g, "'").replace(/…/g, ".")
    .replace(/[\u0591-\u05bd\u05bf-\u05c7]/g, "").trim().split(/(?<=[.!?])\s+/);
}

describe("stock Hebrew narration · phoneme source (B-BOOK-84)", () => {
  it("never writes ASCII g into the Hebrew phoneme dictionary", () => {
    const affected = Object.entries(dictionary).filter(([, value]) => value.includes("g"));
    expect(affected.map(([sentence]) => sentence)).toEqual([]);
  });

  for (const id of STOCK_LIBRARY_BOOK_IDS) {
    it(id + " resolves every shipped Hebrew recording to a nonempty IPA source", () => {
      const book = LIBRARY_BOOKS[id];
      const shipped = sharedNarrationShipped(book);
      let checked = 0;
      for (const folder of VOICE_FOLDERS) {
        if (!folder.startsWith("he")) continue;
        for (const { file, text } of bookNarrationFiles(book, folder)) {
          if (!shipped[folder].includes(file)) continue;
          for (const sentence of phrases(text)) {
            const value = dictionary[sentence];
            const label = id + "/" + folder + "/" + file + ": " + sentence;
            expect(typeof value === "string" && value.trim().length > 0, label).toBe(true);
            expect(value, label).not.toContain("g");
          }
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(0);
    });
  }
});
