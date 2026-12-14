/** Build-time only. Take the unfilled, name-free lines from the reader's own file contract.
 *  No profile, fixture or private-media inputs. */
import { LIBRARY_BOOKS, STOCK_LIBRARY_BOOK_IDS, isStockLibraryBook } from "../src/lib/library/books/index.ts";
import { SHARED_NARRATION_SETS, VOICE_FOLDERS, bookNarrationFiles, isNameBearing, sharedNarrationShipped } from "../src/lib/library/narrationFiles.ts";

const lines = STOCK_LIBRARY_BOOK_IDS.flatMap(id => {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) return [];
  const book = LIBRARY_BOOKS[id];
  if (!book || !isStockLibraryBook(book) || !/^[a-z0-9-]+$/.test(id)) throw Error(`Invalid stock book ${id}`);
  if (SHARED_NARRATION_SETS[id] !== "studio-v1") throw Error(`Unexpected voice edition for ${id}`);
  const shipped = sharedNarrationShipped(book);
  return VOICE_FOLDERS.flatMap(folder => bookNarrationFiles(book, folder).flatMap(f => {
    if (isNameBearing(f) || !f.text.trim() || /[{}]/.test(f.text) || !/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)?\.mp3$/i.test(f.file)) {
      throw Error(`Unsafe or empty stock line ${id}/${folder}/${f.file}`);
    }
    return shipped[folder].includes(f.file) ? [{ id, folder, file: f.file, text: f.text, cues: f.cues }] : [];
  }));
});
process.stdout.write(JSON.stringify(lines, null, 2));
