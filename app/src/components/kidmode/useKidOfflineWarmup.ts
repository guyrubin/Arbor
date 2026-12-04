/**
 * useKidOfflineWarmup — KS3-I A8: Kid Mode's ONE offline warm-up, moved out of the retired
 * kid dashboard screen (its only home was a screen that no longer renders). The overlay calls it while
 * the home is the mounted view, on both homes (3.0 valley and the 2.0 ?studio3=0 home).
 *
 * B-KID-78: tonight's cover, the last three opened books and this theme's tile art stay in the
 * service worker's kid-art cache, so books work offline. B-BOOK-27 (T15) + H31: tonight's library
 * book and the three the child finished last keep their shared plates, overlays and the shared
 * narration in the reading language, one bounded message per book. Device cache only: no child
 * data is written, and nothing happens without a service worker (precacheKidArt).
 */
import { useEffect, useMemo } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useKidTheme } from "../../hooks/useKidTheme";
import { useChildCollection } from "../../hooks/useChildCollection";
import { storyCoverArt } from "../../lib/kidThemeManifest";
import { aimVirtues, loadCharter } from "../../lib/becoming";
import { loadShowAllAges } from "../../lib/ageFilter";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { storyLanguage } from "../../lib/heroJourneys";
import { BOOK_READS, type BookRead } from "../../lib/bookReads";
import { kidOfflineArtUrls, libraryBookArtUrls, libraryBookNarrationUrls, offlineLibraryBooks, precacheKidArt, recentlyOpenedStoryIds } from "../../lib/kidOfflineArt";
import { dayKey } from "../../practice/signals";
import type { HeroJourneyRun } from "../../types";
import { kidShelfFor } from "./kidBooks";
import { chooseTonightsStory } from "./tonightsStory";
import { useChildLibraryBooks } from "./useChildLibraryBooks";

/** `active`: the overlay's home is the mounted view. Off, the hook reads but sends nothing. */
export function useKidOfflineWarmup(active: boolean): void {
  const { childProfile } = useArbor();
  const { uiLang, aiLang } = useLanguage();
  const kidTheme = useKidTheme();
  const today = dayKey(new Date());
  const heroRunsCol = useChildCollection<HeroJourneyRun>(childProfile.id, "heroRuns");
  const bookReadsCol = useChildCollection<BookRead>(childProfile.id, BOOK_READS);
  const libraryBooks = useChildLibraryBooks(childProfile.id);
  const kidShelf = useMemo(() => kidShelfFor(libraryBooks), [libraryBooks]);
  const lang = storyLanguage(uiLang, aiLang);
  const bookLang: "en" | "he" = lang === "he" ? "he" : "en";
  const heroReadIds = useMemo(() => heroRunsCol.items.map((r) => r.storyId), [heroRunsCol.items]);
  // The same choice the Stories cover and HeroJourneyTab make (B-PLAY-16): same day key, same seed.
  const tonightsStoryId = useMemo(
    () => chooseTonightsStory(today, childProfile.id, {
      readIds: heroReadIds,
      aims: aimVirtues(loadCharter()),
      ageMonths: ageMonthsFromProfile(childProfile),
      showAllAges: loadShowAllAges("hero-journeys"),
      prefer: (s) => storyCoverArt(kidTheme, s.id) !== null,
      lang,
      stories: kidShelf,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today, childProfile.id, heroReadIds, kidTheme, lang, kidShelf],
  );
  const offlineArtKey = useMemo(
    () => kidOfflineArtUrls(kidTheme, tonightsStoryId, recentlyOpenedStoryIds(heroRunsCol.items)).join("|"),
    [kidTheme, tonightsStoryId, heroRunsCol.items],
  );
  const offlineBooksKey = useMemo(
    () => offlineLibraryBooks(libraryBooks, bookReadsCol.items).map((e) => [...libraryBookArtUrls(e.book), ...libraryBookNarrationUrls(e.book, bookLang)].join("|")).join("\n"),
    [libraryBooks, bookReadsCol.items, bookLang],
  );
  useEffect(() => {
    if (!active) return;
    precacheKidArt(offlineArtKey ? offlineArtKey.split("|") : []);
  }, [active, offlineArtKey]);
  useEffect(() => {
    if (!active) return;
    for (const list of offlineBooksKey ? offlineBooksKey.split("\n") : []) precacheKidArt(list ? list.split("|") : []);
  }, [active, offlineBooksKey]);
}
