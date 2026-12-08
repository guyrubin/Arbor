/**
 * H05 (ADR 0008): whether a thrown read failure is the connection, not the
 * picture. Offline on the first pick, the reader's own lazy chunk cannot load
 * and import() rejects before readNoteImage's online check can run. The error
 * text is only matched here, never shown.
 */

/** Browsers' messages for a lazy chunk that did not load (Chromium, Safari, Firefox; Vite's preload). */
const CHUNK_LOAD = /dynamically imported module|Importing a module script failed|Unable to preload|Failed to fetch|ChunkLoadError|Loading chunk/i;

/** True when the device says it is offline, or the error is a failed chunk / dynamic-import load. */
export function isOfflineOrChunkLoad(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const e = err as { name?: unknown; message?: unknown } | null;
  const name = typeof e?.name === "string" ? e.name : "";
  const detail = typeof e?.message === "string" ? e.message : typeof err === "string" ? err : "";
  return CHUNK_LOAD.test(`${name} ${detail}`);
}
