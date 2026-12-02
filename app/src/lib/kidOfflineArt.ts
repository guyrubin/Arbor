/**
 * kidOfflineArt — B-KID-78 (KB-42): the art a child needs to read offline.
 *
 * The kid home asks the service worker (public/sw.js, "kid-art-precache") to
 * keep: Tonight's cover, the covers of the last 3 books the child opened, and
 * the home tile art of the active theme. Web-sized webp only (the 480 px
 * derivatives; a book cover also its large derivative, which the reader's
 * full-bleed page uses). Device-local cache, no child data leaves the page —
 * the message carries art paths only.
 */
import { KID_WORLD_TILE_IDS, kidArt, storyCoverArt, worldTileKey, type KidArt, type KidThemeId } from "./kidThemeManifest";
import { allBookPages } from "./library/bookShape";
import { bookPlatesFor } from "./library/books";
import { isPlanBook, type AnyBook } from "./library/types";
import { lastFinishByBook } from "./bookReads";
import { sharedNarrationUrls, type VoiceFolder } from "./library/narrationFiles";
import { offlineKeepingOn } from "./offline/offlineKeeping";

export const KID_RECENT_BOOKS = 3;
/** The most art URLs the worker warms from one message (public/sw.js ART_MAX). */
export const KID_ART_MESSAGE_MAX = 40;

const webp = (u: string | undefined): u is string => !!u && u.startsWith("/visuals/") && u.endsWith(".webp");

/** Only an actual, non-future event can establish recency. A corrupted or
 * future clock must not displace the last book we know the child opened.
 * This is read-only filtering of existing records, not a new child event. */
function validArtHistoryTime(stamp: string | undefined, nowMs: number): number | null {
  if (typeof stamp !== "string" || !stamp.trim()) return null;
  const ms = Date.parse(stamp);
  return Number.isFinite(ms) && ms <= nowMs ? ms : null;
}

/** The last `n` distinct stories the child opened, newest first.
 * Reject malformed/future timestamps; a valid completion time may recover a
 * legacy row whose start time was not recorded correctly. */
export function recentlyOpenedStoryIds(
  runs: readonly { storyId: string; startedAt?: string; completedAt?: string }[],
  n = KID_RECENT_BOOKS,
  nowMs = Date.now(),
): string[] {
  if (!Number.isFinite(nowMs) || n <= 0) return [];
  const ranked = runs.flatMap((r) => {
    const id = typeof r.storyId === "string" ? r.storyId.trim() : "";
    const when = validArtHistoryTime(r.startedAt, nowMs) ?? validArtHistoryTime(r.completedAt, nowMs);
    return id && when !== null ? [{ id, when }] : [];
  }).sort((a, b) => b.when - a.when);
  const out: string[] = [];
  for (const r of ranked) {
    if (!out.includes(r.id)) out.push(r.id);
    if (out.length >= n) break;
  }
  return out;
}

/** The art paths to keep offline for this theme (deduped, webp only). */
export function kidOfflineArtUrls(theme: KidThemeId, tonightStoryId: string | null | undefined, recentStoryIds: readonly string[]): string[] {
  const urls: string[] = [];
  const cover = (a: KidArt | null) => { if (a) urls.push(a.src480, a.src); };
  if (tonightStoryId) cover(storyCoverArt(theme, tonightStoryId));
  for (const id of recentStoryIds.slice(0, KID_RECENT_BOOKS)) cover(storyCoverArt(theme, id));
  for (const id of KID_WORLD_TILE_IDS) {
    const tile = kidArt(theme, worldTileKey(id));
    if (tile) urls.push(tile.src480);
  }
  return [...new Set(urls.filter(webp))];
}

const kidAudio = (u: string): boolean => /^\/audio\/[\w/.-]+\.(?:mp3|m4a|wav|json)$/.test(u) && !u.includes("..");

/** Hand the list to the active service worker (no-op without one). Art goes to
 *  the kid-art cache; H31 (Kids T15): narration and cue sidecars (/audio/…) go
 *  to the kid-audio cache, which also answers the reader's range requests.
 *  Nothing is warmed while Settings › On your phone › offline is off. */
export function precacheKidArt(urls: readonly string[]): void {
  try {
    const controller = (globalThis.navigator as Navigator | undefined)?.serviceWorker?.controller;
    if (!controller || urls.length === 0 || !offlineKeepingOn()) return;
    const art = urls.filter(webp);
    const audio = urls.filter(kidAudio);
    if (art.length) controller.postMessage({ type: "kid-art-precache", urls: art });
    if (audio.length) controller.postMessage({ type: "kid-audio-precache", urls: audio });
  } catch {
    /* no service worker: the art simply loads online */
  }
}

/**
 * H31 (Kids T15, B-BOOK-35): a library book's SHARED narration for the
 * child's language — every name-free page file and its cue sidecar
 * (lib/library/narrationFiles). Name-bearing files are never public; they
 * stay in the child's private device copy (lib/bookAssetStore).
 */
export function libraryBookNarrationUrls(book: AnyBook, lang: "en" | "he"): string[] {
  const folders: VoiceFolder[] = lang === "he" ? ["he-m", "he-f"] : ["en"];
  return [...new Set(folders.flatMap((f) => Object.values(sharedNarrationUrls(book, f))))].filter(kidAudio);
}

/**
 * B-BOOK-27 (T15): every SHARED art file a library book reads — the plate of
 * each page and art state, and each overlay — as public webp paths, in the
 * order a read meets them. Never a sprite, print or narration: those are the
 * child's private files, kept on this device (IndexedDB arbor-book-assets,
 * lib/bookAssetStore) by the book's first open. A plan plate painted in
 * product reads through the signed-in route and is not a /visuals path, so
 * it is left out (the worker never caches /api).
 */
export function libraryBookArtUrls(book: AnyBook): string[] {
  const table = bookPlatesFor(book);
  const urls: string[] = [];
  for (const page of allBookPages(book)) {
    const plates = [page.plateId, ...(page.artStates ?? []).map((st) => st.plateId).filter((id): id is string => !!id)];
    for (const id of plates) if (Object.prototype.hasOwnProperty.call(table, id)) urls.push(table[id].file);
    for (const o of page.overlays ?? []) urls.push(o.file);
  }
  return [...new Set(urls.filter(webp))];
}

/**
 * B-BOOK-27 (T15): the library books to keep offline — Tonight's (the shelf's
 * first entry) and up to `n` other books the child finished most recently
 * (the one read ledger, bookReads; a plan book is read under its pattern id).
 */
export function offlineLibraryBooks<T extends { book: AnyBook }>(
  entries: readonly T[],
  reads: readonly { bookId: string; finishedAt?: string }[],
  n = KID_RECENT_BOOKS,
  nowMs = Date.now(),
): T[] {
  if (!entries.length) return [];
  const [tonight, ...rest] = entries;
  if (!Number.isFinite(nowMs) || n <= 0) return [tonight];
  const readId = (e: T) => (isPlanBook(e.book) ? e.book.pattern : e.book.id);
  // B-BOOK-51: the ledger's one reader decides which rows are finishes.
  const last = lastFinishByBook(reads, nowMs);
  const recent = rest.filter((e) => last.has(readId(e)))
    .sort((a, b) => last.get(readId(b))! - last.get(readId(a))!);
  return [tonight, ...recent.slice(0, n)];
}
