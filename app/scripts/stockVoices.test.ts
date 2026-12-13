import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIBRARY_BOOKS, STOCK_LIBRARY_BOOK_IDS } from "../src/lib/library/books";
import stockPhrases from "../src/lib/library/stockPhrases.json";
import {
  bookNarrationFiles, cueFileOf, sharedNarrationShipped, SHARED_NARRATION_SETS, VOICE_FOLDERS,
} from "../src/lib/library/narrationFiles";

interface Measurement {
  text: string;
  audio: string;
  ms: number;
  lufs: number;
  dbtp: number;
  cues?: Record<string, number>;
}

const hash = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");
const starts: Record<string, number[]> = stockPhrases;

// Keep CI free of models and encoders. Match files to the post-encode measurements
// from render-stock-voices.py and the current words, including choice/repair lines.
describe("stock narration · offline masters", () => {
  for (const id of STOCK_LIBRARY_BOOK_IDS) {
    it(`${id} has a checked recording for every utterance`, () => {
      const book = LIBRARY_BOOKS[id];
      const set = SHARED_NARRATION_SETS[id];
      const shipped = sharedNarrationShipped(book);
      const pages = [book.cover, ...book.pages, ...book.decision.choices.flatMap(c => c.branch)];
      for (const folder of VOICE_FOLDERS) {
        const files = shipped[folder].filter(f => f.endsWith(".mp3"));
        if (!files.length) continue;
        const report: Record<string, Measurement> = JSON.parse(
          readFileSync(join(__dirname, "stock-voices", `${id}.${folder}.json`), "utf8"),
        );
        expect(Object.keys(report).sort()).toEqual(files.sort());
        const dir = join(__dirname, "..", "public", "audio", "books", id, set, folder);
        for (const { file, text, cues } of bookNarrationFiles(book, folder)) {
          if (!files.includes(file)) continue; // Identical Hebrew forms share a recording.
          const measured = report[file];
          expect(hash(text), `Changed words in ${folder}/${file}`).toBe(measured.text);
          expect(hash(readFileSync(join(dir, file))), `Unmeasured audio in ${folder}/${file}`).toBe(measured.audio);
          expect(measured.ms).toBeGreaterThan(350);
          expect(Math.abs(measured.lufs + 18)).toBeLessThanOrEqual(1);
          expect(measured.dbtp).toBeLessThanOrEqual(-1);
          const seek = starts[`/audio/books/${id}/${set}/${folder}/${file}`];
          const parts = text.replace(/[״“”"]/g, "").replace(/…/g, ".").trim().split(/(?<=[.!?])\s+/);
          expect(seek).toHaveLength(parts.length);
          expect(seek[0]).toBe(0);
          expect(seek.every((t, i) => t * 1000 < measured.ms && (!i || t > seek[i - 1]))).toBe(true);
          expect(!!measured.cues).toBe(cues);
          if (measured.cues) {
            const page = pages.find(p => p.id === file.split(".")[0]);
            const keys = page?.artStates?.flatMap(s => s.cueKey ? [s.cueKey] : []);
            expect(Object.keys(measured.cues).sort()).toEqual(keys?.sort());
            expect(JSON.parse(readFileSync(join(dir, cueFileOf(file)), "utf8"))).toEqual(measured.cues);
            for (const ms of Object.values(measured.cues)) {
              expect(ms).toBeGreaterThan(0);
              expect(ms).toBeLessThan(measured.ms);
              expect(seek.some(t => Math.abs(t * 1000 + 65 - ms) < 30)).toBe(true);
            }
          }
        }
      }
    });
  }
});
