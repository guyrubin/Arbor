/**
 * B-BOOK release — a library book open inside Kid Mode: the child's own hero
 * sheet and narration (lib/bookAssets: the private files through the
 * owner-checked proxy, kept on the device), the book in the child's story
 * language, the Hebrew forms by the profile's gender. Full screen over the
 * kid shell: the reader's own close toy is the ONE way back (to the kid
 * home); no DEV query parameters, no DEV files (dev={false}).
 * Wave 6: Escape closes it too (Kid Mode swallows Escape for the whole page,
 * so the reader listens at the same capture stage, as a mission does), and
 * focus goes back to whatever opened the book.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BookReader } from "../library/BookReader";
import { useReaderOpener } from "../library/useReaderFocus";
import { useMissionEscape } from "./studioV2/missions/useStepFocus";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useAuth } from "../../context/AuthContext";
import { storyLanguage } from "../../lib/heroJourneys";
import { fillSharedNarration, resolveBookAssets, stockBookAssets, type LibraryBookEntry, type ResolvedBookAssets } from "../../lib/bookAssets";
import { heGender } from "../../lib/library/bookText";
import { storyName } from "../../lib/storyName";
import { KidStageFallback } from "./KidStageFallback";
import { useChildLibraryBooks } from "./useChildLibraryBooks";
import { END, initialBookFlow } from "../../lib/library/bookFlow";
import { readingInvitation } from "../../lib/library/readingInvitations";
import { libraryBookArtUrls, libraryBookNarrationUrls, precacheKidArt } from "../../lib/kidOfflineArt";
import { bookEdition } from "../../lib/library/bookBookmarks";
import { heroSheetOwnerKey, subscribeHeroSheetOwner } from "../../lib/heroSheetStore";
import { useBookBookmark } from "../library/useBookBookmark";
import { useKidSouvenirs } from "./rewards/useKidSouvenirs";
import { useChildCollection } from "../../hooks/useChildCollection";
import { BOOK_READS, bookReadRow, catalogueBookId, type BookRead } from "../../lib/bookReads";
import { trackBookFinished, trackBookOpened } from "../../lib/kpiEvents";
import { readModeFor, type ReadMode } from "../../lib/library/readMode";
import { storyStageCopy } from "./studioV2/studio3/storyStageModel";
import type { BookLabel } from "../../lib/library/types";

/** `onPlayMoment` (KS-05 joins, A2-09): the END screen's "Play this moment" opens Story Stage, whose
 *  "Back to the book" opens this book again. It hands over the book's own title (EN and HE), which
 *  the stage's guide names as the moment arrives, so every book kind brings a visible piece of
 *  itself onto the stage. Absent where the stage is not open to this child. */
/** `mission` (Valley book, 7 Dec 2026): a book's ONE optional hand-off on its true ending, in place
 *  of "Play this moment" (The Festival of Many Flowers → the Valley Festival). The reader never
 *  shows it at bedtime (the goodnight ending only closes); the caller passes it only where the
 *  mission is open to this child. */
export default function KidBookReaderView({ bookId, onClose, together = false, onPlayMoment, mission }: { bookId: string; onClose: () => void; together?: boolean; onPlayMoment?: (title: BookLabel) => void; mission?: { label: string; onGo: (choiceId: string | null) => void } }) {
  const { childProfile } = useArbor();
  const { uiLang, aiLang } = useLanguage();
  const { user, firebaseEnabled } = useAuth();
  const lang = storyLanguage(uiLang, aiLang) === "he" ? "he" : "en";
  const entries = useChildLibraryBooks(childProfile.id, childProfile);
  const entry = entries.find((e) => e.book.id === bookId) ?? null;
  const owner = useSyncExternalStore(subscribeHeroSheetOwner, heroSheetOwnerKey, heroSheetOwnerKey);
  const edition = useMemo(() => entry ? bookEdition(entry.book, entry.doc) : "", [entry]);
  const recordOwner = firebaseEnabled ? user?.uid ?? "signed-out" : "local-sandbox";
  useReaderOpener(`button[data-kid-library-book=${JSON.stringify(bookId)}]`);
  if (!entry || owner !== recordOwner || owner === "signed-out") {
    return <div className="arbor-play" style={{ position: "fixed", inset: 0, zIndex: 80 }}>
      <KidStageFallback />
      <button type="button" onClick={onClose} data-book-close="" style={{ position: "absolute", insetInlineEnd: 16, top: "calc(env(safe-area-inset-top) + 12px)", minHeight: 48, minWidth: 80, borderRadius: 24, background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)" }}>
        {lang === "he" ? "חזרה" : "Back"}
      </button>
    </div>;
  }
  return <OwnedBookReader key={JSON.stringify([owner, childProfile.id, bookId, edition, lang, childProfile.gender])} entry={entry} edition={edition} owner={owner} lang={lang} onClose={onClose} together={together} onPlayMoment={onPlayMoment} mission={mission} />;
}

function OwnedBookReader({ entry, edition, owner, lang, onClose: close, together, onPlayMoment, mission }: { entry: LibraryBookEntry; edition: string; owner: string; lang: "en" | "he"; onClose: () => void; together: boolean; onPlayMoment?: (title: BookLabel) => void; mission?: { label: string; onGo: (choiceId: string | null) => void } }) {
  const { childProfile } = useArbor();
  // One close per opening: Escape is heard here (Kid Mode's capture lock) and, where no lock
  // stops it, by the reader's own key handler too.
  const closed = useRef(false);
  const closeRef = useRef(close);
  closeRef.current = close;
  const onClose = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    closeRef.current();
  }, []);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useMissionEscape(rootRef, onClose);
  // B-BOOK-45 / B-BOOK-46: the read's mode is fixed at open — Together when a
  // grown-up's door asked for it, else bedtime by the parent's time, else alone.
  const [readMode] = useState<ReadMode>(() => readModeFor({ together, bedtimeFrom: childProfile.bedtimeFrom, now: new Date() }));
  const progress = useBookBookmark(childProfile.id, entry.book, edition, owner);
  const reading = useMemo(() => readingInvitation(entry.book, progress.initialState, readMode), [entry.book, progress.initialState, readMode]);
  const start = progress.initialState?.at === END ? initialBookFlow() : progress.initialState;
  const souvenirs = useKidSouvenirs(childProfile.id);
  // B-BOOK-51: one open event per opening, one finish per true ending (the
  // reader fires onComplete only through lib/bookReads trueEndingGate: at most
  // once per opening, never from a resumed END), and the one read ledger.
  // Catalogue ids only: never the child, never the path chosen.
  const reads = useChildCollection<BookRead>(childProfile.id, BOOK_READS);
  const readsRef = useRef(reads);
  readsRef.current = reads;
  const bookEvent = useMemo(() => ({ bookId: catalogueBookId(entry.book), lang, hero: entry.stock ? "stock" as const : "own" as const }), [entry.book, entry.stock, lang]);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    trackBookOpened(bookEvent);
  }, [bookEvent]);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const folder = lang === "he" ? (heGender(childProfile.gender) === "f" ? "he-f" : "he-m") : "en";
  const [resolved, setResolved] = useState<ResolvedBookAssets | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const doc = entry.doc;
  // PR C: a plan book's narration (the child's own set under the pattern) rides beside the shared plan sheet
  const narration = entry.narration ?? null;
  useEffect(() => {
    let live = true;
    let got: ResolvedBookAssets | null = null;
    setResolved(null);
    setUnavailable(false);
    // Render immediately. A cue sheet may arrive later without restarting the reader.
    if (entry.stock) {
      const stock = stockBookAssets(entry.book.id, folder);
      setResolved(stock);
      const cues: ResolvedBookAssets["narration"]["cues"] = {};
      void fillSharedNarration(entry.book.id, folder, {}, cues).then(() => {
        if (live && progressRef.current.current() && Object.keys(cues).length)
          setResolved({ ...stock, narration: { ...stock.narration, cues } });
      });
      const warm = setTimeout(() => {
        if (live && progressRef.current.current()) precacheKidArt([...libraryBookArtUrls(entry.book), ...libraryBookNarrationUrls(entry.book, lang)]);
      }, 800);
      return () => { live = false; clearTimeout(warm); };
    }
    // K2: a file that arrives late (a passing failure, retried) re-renders the page with it
    resolveBookAssets(childProfile.id, doc, folder, { narration, isCurrent: () => live && progressRef.current.current(), onLate: (next) => { if (live && progressRef.current.current()) setResolved(next); } })
      .then((r) => {
        got = r;
        if (live && progressRef.current.current()) setResolved(r);
        else r.revoke();
      })
      .catch(() => live && progressRef.current.current() && setUnavailable(true));
    return () => {
      live = false;
      got?.revoke();
    };
  }, [childProfile.id, doc, narration, folder, entry.stock, entry.book, lang]);
  // A book that cannot open goes back home rather than showing a broken page.
  useEffect(() => {
    if (unavailable) onClose();
  }, [unavailable, onClose]);
  const child = useMemo(
    // B-KID-168: an English book names the child in English letters when the parent saved them.
    () => ({ id: childProfile.id, name: storyName(childProfile, lang), gender: childProfile.gender, heroSheetId: entry.stock ? null : doc?.sheetId ?? null }),
    [childProfile.id, childProfile.name, childProfile.nameLatin, lang, childProfile.gender, doc?.sheetId, entry.stock],
  );
  return (
    <div ref={rootRef} className="arbor-play" data-kid-library-book={entry.book.id} style={{ position: "fixed", inset: 0, zIndex: 80 }}>
      {resolved && start ? (
        <BookReader book={reading} lang={lang} child={child} onClose={onClose} dev={false} readMode={readMode} sheet={resolved.sheet} assets={resolved.narration} voiceSet={entry.doc.setId} initialState={start} onProgress={progress.save} playMoment={mission ? { label: mission.label, onPlay: mission.onGo } : onPlayMoment ? { label: storyStageCopy(lang).playMoment, onPlay: () => onPlayMoment(entry.book.title) } : undefined} onComplete={() => {
          if (progress.current() && souvenirs.loaded && souvenirs.isCurrent()) void souvenirs.awardOnce("book", entry.book.id).catch(() => undefined);
          if (progress.current()) {
            trackBookFinished(bookEvent);
            const row = bookReadRow(bookEvent.bookId, lang, new Date());
            if (row) void readsRef.current.upsert(row).catch(() => undefined);
          }
        }} progressNotice={progress.status === "error" ? <button type="button" onClick={progress.retry} aria-label={lang === "he" ? "הסימנייה לא נשמרה. נסו שוב" : "Bookmark not saved. Retry"} style={{ minHeight: 44, maxWidth: "100%", padding: "4px 8px", borderRadius: 12, background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)", fontSize: 16 }}>
          {lang === "he" ? "סימנייה · נסו שוב" : "Bookmark · Retry"}
        </button> : null} />
      ) : (
        <KidStageFallback />
      )}
    </div>
  );
}
