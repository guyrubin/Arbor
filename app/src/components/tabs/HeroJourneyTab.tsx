import { createPortal } from "react-dom";
import { useDialog } from "../../hooks/useDialog";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { celebrate } from "../../lib/celebrate";
import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { latestNotedMoment } from "../../lib/bedtimeStories";
import { storyBuildsShort } from "../../lib/storyBuildsShort";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { Receipt } from "../ui/Receipt";
import { useChildCollection } from "../../hooks/useChildCollection";
import { api } from "../../lib/api";
import { aiFailureMessage } from "../../lib/aiErrorCopy";
import { normalizeAvatarStyle } from "../../lib/avatarStyle";
import { isolate } from "../../lib/i18n";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { isolateNameIn, langDir } from "../../lib/bidi";
import {
  HERO_STORIES,
  PACKS,
  getStorySpec,
  storiesForLanguage,
  storiesInPack,
  storyHasLanguage,
  storyLanguage,
} from "../../lib/heroJourneys";
import type {
  DevelopmentMetricId,
  HeroChoiceRender,
  HeroJourneyRender,
  HeroJourneyRun,
  HeroPackId,
  HeroSceneRender,
  HeroStorySpec,
} from "../../types";
import { loadCharter, aimVirtues } from "../../lib/becoming";
// W0.7 — age-fit filtering (shared helper; banding reused from playbank/stages)
import { filterByAge, loadShowAllAges, saveShowAllAges, windowFromRange } from "../../lib/ageFilter";
import { agefilterText } from "../../lib/i18nElevation/agefilter";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { track } from "../../lib/analytics";
import { HeroScenePlayer } from "../stories/HeroScenePlayer";
import { ProvenanceBadge } from "../ui/ProvenanceBadge";
import { STORY_COMIC, clearJourneyPageFailure, generateJourneyPage, journeyPageKey, shelveBookPages, toSavedComicMeta, type SavedComicMeta } from "../../lib/heroComics";
import { useKidSafeNav } from "../kidmode/useKidSafeNav";
import { isKidModeActive, noteKidActivity, subscribeKidMode } from "../../lib/kidModeGate";
import { trackBookFinished, trackBookOpened } from "../../lib/kpiEvents";
import { BOOK_READS, bookReadRow, type BookRead } from "../../lib/bookReads";
import { ComicPage, usePrefersReducedMotion } from "../ui/playkit";
import { statesText } from "../../lib/i18nElevation/states";
import { HeroAvatar, resolveHeroUrl } from "../ui/HeroAvatar";
import HeroCreateDialog from "../profile/HeroCreateDialog";
import TonightFromToday from "../stories/TonightFromToday";
import { consumeTonightMode, type TonightMode } from "../../lib/tonightMode";
import { useKidTheme } from "../../hooks/useKidTheme";
import { kidArtSrcSet, storyCoverArt } from "../../lib/kidThemeManifest";
import { storyBookArt, storyPageArt } from "../../lib/storyPlateArt";
import { StoryArtwork } from "../stories/StoryArtwork";
import { StoryCard, STORY_PACK_LABEL, STORY_PACK_SOFT } from "../stories/StoryCard";
import TogetherFrame, { type TogetherCard } from "../together/TogetherFrame";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import { storyAreas, storyNights } from "../together/togetherFrameModel";
import { consumeStoryOpen } from "../../lib/storyOpenRequest";
import { setKidSurfaceTitle } from "../kidmode/kidSurfaceTitle";
import { setKidSurfaceBack } from "../kidmode/kidChrome";
import { pickTonightsStory, TONIGHT_AIM_REASON_KEY } from "../kidmode/tonightsStory";
import { dayKey } from "../../practice/signals";
import { cardCls } from "../ui/kit";
import { T, METRIC_VARS } from "../../lib/tokens";
import { kidsStoriesText } from "../../lib/i18nElevation/kidsStories";
import { authoredChoice, authoredScene, completeRender, type StoryHero } from "../../lib/heroJourneyRender";
import { storyName } from "../../lib/storyName";
import KidLibrary from "../kidmode/KidLibrary";
import { kidBookOpenable, kidBooks, kidShelfFor } from "../kidmode/kidBooks";
import { useChildLibraryBooks } from "../kidmode/useChildLibraryBooks";
import { adoptSavedRender, hydrateHeroRenders, resolvePersonalisedRender, type SavedHeroRender } from "../../lib/heroRenderStore";
import { KidBookTitleCard } from "../kidmode/KidBookCover";
import { useLegacyNarration } from "../kidmode/useLegacyNarration";
import { legacyPageUnits } from "../../lib/library/legacyNarration";
import { kidSfx } from "../kidmode/audio/kidAudio";
import { KidFinishMoment } from "../kidmode/rewards/KidSouvenir";
import { stopVoice } from "../../lib/voice";
import { KID_BOOK_ART_CLASS, KID_BOOK_SIDE_CLASS, KID_BOOK_SPREAD_CLASS } from "../stories/HeroScenePlayer";
import { DecisionChoices } from "../stories/DecisionChoices";
import { asksForHero } from "../../lib/childPicture";
import { DsRoot, Guide, Route, RouteSection, scrollToSection, Token } from "../../design/primitives";
import { Draw, FrameFigure, FrameHead, RailTile, ReadGuide } from "../moments/v10/frame";
import "../moments/mychild.css";
import { useComposition } from "../../design/useComposition";
import { useShortViewport } from "../together/useShortViewport";
import { ChainStrip } from "../together/ChainStrip";
import { TOGETHER_COPY } from "../together/togetherCopy";
import StoriesPlanBook from "../together/StoriesPlanBook";
import "../together/together.css";
import NowWorthKnowing from "../companion/now10/NowWorthKnowing";
import { NOW_COPY } from "../companion/nowViewCopy";
import "../companion/now10/nowV10.css";
import { storiesWorthCardId, storiesWorthKicker } from "../together/storiesWorth";
import { BookPrintCard } from "../stories/BookPrintCard";

// v10.1: Hero Comics and the family ritual are sections of Stories (embedded, no route stamps).
const EmbeddedComics = React.lazy(() => import("./ComicsTab"));
const EmbeddedFamilyRitual = React.lazy(() => import("../sections/FamilyFormation"));

/** B-KID-81 (KB-14): the pack tint + label tables live in ONE module
 *  (components/stories/StoryCard: STORY_PACK_SOFT, STORY_PACK_LABEL), shared
 *  with #/comics. The per-story emoji/SFX motif table left with the last card
 *  that drew it (the library cards show the book's own cover). */

/** Authored, provider-free render. Kid Mode always uses this story; the parent
 * door also uses it when personalization is unavailable. */
export function authoredJourneyRender(story: HeroStorySpec, lang: "en" | "he", artTheme?: string, hero?: StoryHero): HeroJourneyRender {
  const he = lang === "he";
  const decision = story.beats.find((beat) => beat.id === "decision");
  return {
    storyId: story.id,
    title: he ? story.titleHe : story.title,
    // B-KID-76 (a): the authored words name the child as the hero.
    scenes: story.beats.map((beat) => authoredScene(beat, lang, artTheme, hero)),
    choices: (decision?.choices ?? []).map((choice) => authoredChoice(choice, lang, hero)),
    reflection: {
      practiced: he ? (story.parentReflection.practicedHe ?? story.parentReflection.practiced) : story.parentReflection.practiced,
      questions: he ? (story.parentReflection.questionsHe ?? story.parentReflection.questions) : story.parentReflection.questions,
    },
  };
}

/**
 * KID-25 — the same story, twice in one evening, cost two generations.
 *
 * Tapping Play always POSTed to /generate-hero-journey. A child who backs out
 * of a story and opens it again waits for a model round-trip a second time,
 * gets DIFFERENT text for the story they had just started, and the family pays
 * twice. The render is deterministic per (child, story, day) by intent — that
 * is exactly what a memo key is.
 *
 * Module-scoped so it survives a tab unmount inside one session (which is what
 * "back out and open it again" does); the day key is part of the key, so it
 * self-expires overnight without a timer. Never persisted: a render is model
 * output about a child, and this cache is a within-session cost guard, not
 * storage. Completed runs are already persisted properly, in `heroRuns`.
 */
const journeyMemo = new Map<string, HeroJourneyRender>();

/** `childId|storyId|lang|YYYY-MM-DD` — language is in the key because the same
 *  story in Hebrew is a different render, not the same one. */
export function journeyMemoKey(childId: string, storyId: string, lang: string, day: string): string {
  return `${childId}|${storyId}|${lang}|${day}`;
}

/** B-KID-168: the names each child's memoed renders were written with. */
const journeyMemoNames = new Map<string, string>();

/** Test seam — the map is module state by design. */
export function clearJourneyMemo(): void {
  journeyMemo.clear();
  journeyMemoNames.clear();
}

/** B-KID-168: today's memo holds words written with the child's names of that
 *  moment. Once the profile name or the name in English letters changes, this
 *  child's memoed renders go, so the next Play writes the new name. */
export function forgetRenamedJourneys(childId: string, names: string): void {
  const before = journeyMemoNames.get(childId);
  journeyMemoNames.set(childId, names);
  if (before === undefined || before === names) return;
  for (const key of [...journeyMemo.keys()]) if (key.startsWith(`${childId}|`)) journeyMemo.delete(key);
}

/** Remember today's personalised render (key carries the story language). */
export function rememberJourney(key: string, render: HeroJourneyRender): void {
  journeyMemo.set(key, render);
}

/** B-KID-121: a saved run is restored only in the language it was written in.
 *  A story read in English and reopened with the app in Hebrew does not show
 *  the English run: the book opens in Hebrew (authored text at once in Kid
 *  Mode; a parent can request a personalized run in that language). */
export function runRestorable(run: { language?: string }, storyLang: "en" | "he"): boolean {
  return (run.language === "he" ? "he" : "en") === storyLang;
}

/** B-KID-124: the reader's pin identity - the story id AND the overlay's per-tap
 *  nonce, so a second book, or the same book tapped again, is a new pin. */
export function kidPinKey(storyId: string, nonce: number): string {
  return `${storyId}#${nonce}`;
}

/** B-BOOK-28: child reads never consult parent-kept renders or the generation
 * memo. Authored words are stable on every open, including every choice. The
 * legacy arguments stay compatible with callers, but never enable live art. */
export function kidBookOpening(
  story: HeroStorySpec,
  _childId: string,
  lang: "en" | "he",
  _artTheme: string | undefined,
  hero: StoryHero,
  _day: string,
): { render: HeroJourneyRender; personalised: false } {
  return { render: authoredJourneyRender(story, lang, undefined, hero), personalised: false };
}

const METRIC_COLORS: Record<DevelopmentMetricId, string> = METRIC_VARS;


export default function HeroJourneyTab({ initialStoryId, pinNonce = 0 }: {
  initialStoryId?: string;
  /** B-KID-124: a fresh value on every tap of a cover, so the SAME book tapped
   *  again (after Home) opens again even when this tab stayed mounted. */
  pinNonce?: number;
} = {}) {
  const { childProfile, behaviorLogs } = useArbor();
  // B-PLAY-15: the hero-first gate opens the shared create dialog in place.
  const [heroDialogOpen, setHeroDialogOpen] = useState(false);
  // B-PLAY-14: the Tonight cover's two options. The evening entry points ask
  // for "today" through lib/tonightMode (one-shot); otherwise the hero story.
  // W2-SHELLPLAY critic r2: the default stays the cover (it carries the route's
  // one stamp); with no hero, the cover's FIRST act is the in-place hero row in
  // its art band, Play second — and the shell drops "starring".
  const [tonightMode, setTonightMode] = useState<TonightMode>(() => consumeTonightMode() ?? "hero");
  // An evening entry that asks for "today" lands on A story of your own (V77: its own section).
  useEffect(() => {
    if (tonightMode !== "today") return;
    const id = window.setTimeout(() => scrollToSection("own"), 120);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // KID-05: hub tiles navigate the PARENT shell — rendered only while the
  // shell is reachable (null inside Kid Mode, where the call would be a
  // silent no-op and a dead button in front of the child).
  const kidNav = useKidSafeNav();
  const { aiLang, t, uiLang } = useLanguage();
  const { toast } = useToast();
  // v10.1: Stories' composition and its words.
  const composition = useComposition();
  // Under the boards' height the band goes compact ("Read it together" above the Ask bar).
  const shortViewport = useShortViewport();
  // A phone under the boards' height: the cover's spacing tightens too (SHIP-FIX: Read it together above the Ask bar).
  const phoneShort = shortViewport && composition === "phone";
  const tCopy = TOGETHER_COPY[uiLang === "he" ? "he" : "en"];
  // Stories › Worth knowing: one reviewed read by the child's whole years (none outside the bands).
  const childAgeMonths = ageMonthsFromProfile(childProfile);
  const worthCard = storiesWorthCardId(childAgeMonths);
  // OBJ-KID-04: ToastContext QUEUES toasts while kid-locked, so a failed start
  // inside Kid Mode was silent — the child tapped Play and nothing moved. Branch
  // at the call site (never in ToastContext, which the parent shell relies on).
  const kidMode = useSyncExternalStore(subscribeKidMode, isKidModeActive, isKidModeActive);

  const runsCol = useChildCollection<HeroJourneyRun>(childProfile.id, "heroRuns");
  // B-BOOK-51: the one finished-book ledger (a Kid Mode finish, once per opening).
  const readsCol = useChildCollection<BookRead>(childProfile.id, BOOK_READS);
  const finishedOpening = useRef<string | null>(null);
  // B-BOOK-28: kept renders belong only to the parent door. An empty child
  // scope disables useChildCollection's device read and account subscription.
  const rendersCol = useChildCollection<SavedHeroRender>(kidMode ? "" : childProfile.id, "heroRenders");
  useEffect(() => { if (!kidMode && !isKidModeActive()) void hydrateHeroRenders(childProfile.id); }, [childProfile.id, kidMode]);
  useEffect(() => {
    if (kidMode || isKidModeActive()) return;
    for (const doc of rendersCol.items) adoptSavedRender({ ...doc, childId: childProfile.id });
  }, [rendersCol.items, childProfile.id, kidMode]);
  // Retire pending parent work on any gate change or unmount, even if the
  // parent door opens again before that earlier request finishes.
  const parentRequestEpoch = useRef(0);
  useEffect(() => {
    const unsubscribe = subscribeKidMode(() => {
      parentRequestEpoch.current += 1;
      setLoadingId(null);
      setRewriting(false);
    });
    return () => { parentRequestEpoch.current += 1; unsubscribe(); };
  }, []);
  /** Kept render (device, then account), else one parent-requested generation. */
  const personalisedFor = (story: HeroStorySpec, lang: "en" | "he", fresh = false) => {
    const epoch = parentRequestEpoch.current;
    return resolvePersonalisedRender({
      childId: childProfile.id,
      story,
      lang,
      // B-KID-168: the story's language picks the name (English letters for an
      // English story when the parent saved them); a new name is a new render.
      firstName: storyName(childProfile, lang).split(" ")[0] ?? "",
      remote: rendersCol.items,
      generate: (beforeDispatch) => api.generateHeroJourney({ storyId: story.id, childName: storyName(childProfile, lang), age: childProfile.age, language: lang }, beforeDispatch),
      persistRemote: (doc) => { void rendersCol.upsert(doc).catch(() => { /* the device copy stands */ }); },
      fresh,
      isCurrent: () => !isKidModeActive() && parentRequestEpoch.current === epoch,
    });
  };
  const runs = runsCol.items;
  // K2: one David book per child - a child who has Five Smooth Stones no longer
  // sees the legacy story on the kid shelf or as Tonight's story
  const libraryBooks = useChildLibraryBooks(childProfile.id);
  const kidShelf = useMemo(() => kidShelfFor(libraryBooks), [libraryBooks]);
  // B-KID-46 (KB-03): the language a story is told in. A story that cannot be
  // told in it (no Hebrew beats) is not listed — catalogue and Tonight pick
  // alike (the read-runs shelf applies the same rule on #/comics, B-PLAY-12);
  // the pick's order is language → age → illustrated.
  const storyLang = storyLanguage(uiLang, aiLang);
  // G2 (22 Sep 2026): every story read with a hero is a comic. Page keys are
  // collected as the child turns pages (cover = 0, beats = 1..N); a complete
  // set is saved as a book on the child's shelf when the story finishes.
  const savedComicsCol = useChildCollection<SavedComicMeta>(childProfile.id, "savedComics");
  const comicPageKeys = useRef<Map<number, string>>(new Map());
  const [comicSaved, setComicSaved] = useState(false);
  // M2: the kid ending line and the parent toast read ONE saved state. The ref
  // is the synchronous twin of `comicSaved` (a setState is not readable inside
  // the same async handler); `markComicSaved` is the only writer of either.
  const comicSavedRef = useRef(false);
  const markComicSaved = (value: boolean) => { comicSavedRef.current = value; setComicSaved(value); };
  // M2: the cover is generated today but was never SHOWN. It is now the
  // reader's opening page — same ComicPage primitive, same framed loading and
  // smudged/Redraw states as a beat, and it never blocks: the child can turn
  // past a cover that is still drawing.
  // B-KID-124: a pinned book in Kid Mode is open on the FIRST paint - the
  // authored text in the story language,
  // never the catalogue grid while a model call runs. Computed once per mount.
  // B-KID-121: a book is told in the STORY language (Hebrew when the UI or the
  // story language is Hebrew) - the same language that lists it - so a Hebrew
  // UI never opens an English run.
  const kidTellLang: "en" | "he" = storyLang;
  // Use the same saved identity as the profile. Only an inline generated hero
  // may be sent for new art; a raw photo or remote URL is not a generation input.
  const canonicalHeroUrl = resolveHeroUrl(childProfile);
  const heroAvatarUrl = canonicalHeroUrl?.startsWith("data:image/") ? canonicalHeroUrl : undefined;
  const kidTheme = useKidTheme();
  // A reviewed static cover is a real page even without an inline hero.
  // Parent generation and every other legacy book retain their prior rule.
  const canShowCover = (storyId: string | undefined) => Boolean(heroAvatarUrl || (kidMode && storyBookArt(kidTheme, storyId)));
  const kidArtTheme = (story: HeroStorySpec) =>
    heroAvatarUrl ? (STORY_COMIC[story.id]?.theme ?? story.theme) : undefined;
  const kidPinInit = useRef<{ story: HeroStorySpec; refused: boolean; render?: HeroJourneyRender; personalised?: boolean; lang: "en" | "he" } | null | undefined>(undefined);
  if (kidPinInit.current === undefined) {
    const story = isKidModeActive() && initialStoryId ? getStorySpec(initialStoryId) : undefined;
    if (!story) kidPinInit.current = null;
    else if (!kidBookOpenable(story, { lang: storyLang, ageMonths: ageMonthsFromProfile(childProfile), showAllAges: loadShowAllAges("hero-journeys") })) kidPinInit.current = { story, refused: true, lang: kidTellLang };
    else {
      const opening = kidBookOpening(story, childProfile.id, kidTellLang, kidArtTheme(story), { name: childProfile.name, nameLatin: childProfile.nameLatin, gender: childProfile.gender }, dayKey(new Date()));
      kidPinInit.current = { story, refused: false, render: opening.render, personalised: opening.personalised, lang: kidTellLang };
    }
  }
  const kidPinOpen = kidPinInit.current && !kidPinInit.current.refused ? kidPinInit.current : null;
  const [coverArt, setCoverArt] = useState<{ url?: string; loading: boolean; error: boolean }>({ loading: false, error: false });
  const [onCover, setOnCover] = useState(() => Boolean(kidPinOpen && canShowCover(kidPinOpen.story.id)));
  const coverRun = useRef(0);
  // R2: the shelf entry belongs to reading the book to its end, not to the
  // Finish button (a re-read has none). These three keep that idempotent.
  const reducedMotion = usePrefersReducedMotion();
  const reachedEnding = useRef(false);
  const shelvingRef = useRef(false);
  const coverRetried = useRef(false);
  const heroAvatarStyle = normalizeAvatarStyle(childProfile.avatar?.style);
  // B-KID-70 (R-4): a story's cover in the child's ONE theme (manifest), or null
  // — then today's rendering (emoji motif / SVG hills) stays; never another theme's file.
  const storyCover = (id: string) => storyCoverArt(kidTheme, id);
  // B-KID-01: the fallback-page cameo is the generated hero or Sprout — a
  // photo-only child (photoUrl, no avatar) resolves to null here, never the photo.
  const heroCameoUrl = resolveHeroUrl(childProfile) ?? undefined;
  const heroName = childProfile.name?.split(" ")[0] || (aiLang === "he" ? "הילד/ה" : "your child");


  const [packFilter, setPackFilter] = useState<HeroPackId | "all">("all");
  // W0.7 — default the story catalog to the child's age band; "Show all ages"
  // (persisted per surface) keeps every story reachable (UC-1 rule).
  const [showAllAges, setShowAllAges] = useState<boolean>(() => loadShowAllAges("hero-journeys"));
  const childMonths = ageMonthsFromProfile(childProfile);
  const toggleShowAllAges = () => {
    setShowAllAges((prev) => {
      const next = !prev;
      saveShowAllAges("hero-journeys", next);
      track("agefilter_toggle", { surface: "hero-journeys", showAll: next });
      return next;
    });
  };
  const [activeStory, setActiveStory] = useState<HeroStorySpec | null>(() => kidPinOpen?.story ?? null);
  const reviewedKidCoverAvailable = kidMode && Boolean(storyBookArt(kidTheme, activeStory?.id));
  const [storedRender, setRender] = useState<HeroJourneyRender | null>(() => kidPinOpen?.render ?? null);
  // Gate switches cannot flash an earlier parent's personalized words while
  // effects settle. The child branch derives its authored render synchronously.
  const render = useMemo(() => kidMode && activeStory
    ? authoredJourneyRender(activeStory, storyLang, undefined, { name: childProfile.name, nameLatin: childProfile.nameLatin, gender: childProfile.gender })
    : storedRender, [kidMode, activeStory, storyLang, childProfile.name, childProfile.nameLatin, childProfile.gender, storedRender]);
  // B-KID-124: a pinned book the gate refuses lands on ITS cover with Read,
  // never on a bare grid.
  const [refusedPin, setRefusedPin] = useState<HeroStorySpec | null>(() => (kidPinInit.current?.refused ? kidPinInit.current.story : null));
  // B-KID-120: the language the open render is WRITTEN in. The page text, the
  // title, the Decision question and the choices take lang + dir from it
  // (never dir="auto"), and the child's name inside it is isolated.
  const [storedRenderLang, setRenderLang] = useState<"en" | "he">(() => kidPinOpen?.lang ?? "en");
  const renderLang = kidMode ? storyLang : storedRenderLang;
  const [sceneIndex, setSceneIndex] = useState(0);
  const [choiceId, setChoiceId] = useState<string | undefined>(undefined);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);
  const immersiveTriggerRef = useRef<HTMLButtonElement>(null);
  const wasImmersive = useRef(false);
  useLayoutEffect(() => {
    // Child immersion stays in Kid Mode's existing focus boundary. Restore its
    // invoking control after removal without registering a second parent trap.
    if (!kidNav && wasImmersive.current && !immersive) {
      immersiveTriggerRef.current?.focus({ preventScroll: true });
    }
    wasImmersive.current = immersive;
  }, [immersive, kidNav]);
  const { ref: dialogRef, requestClose } = useDialog({ open: Boolean(kidNav) && immersive && Boolean(activeStory && render), onClose: () => setImmersive(false), returnFocusRef: immersiveTriggerRef });
  const [questionsChecked, setQuestionsChecked] = useState<Record<number, boolean>>({});
  const [saved, setSaved] = useState(false);
  // B-STATUS-01: the parent's "journey complete" is the ONE receipt line where
  // the finish button was (the comic's shelf named when it landed there).
  const [savedOnShelf, setSavedOnShelf] = useState(false);
  // B-KID-127: the parent's explicit "Write a new version" (the only way a kept
  // story is written again; never in Kid Mode, never automatic).
  const [rewriting, setRewriting] = useState(false);
  // B-KID-76 (b): the Kid Mode book's ending page (after the last beat).
  const [atEnd, setAtEnd] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const finishingRef = useRef(false);
  const startedAtRef = useRef<string>("");

  // Scenes aligned to the fixed spine order, with a graceful fallback if the
  // model drops or reorders a beat.
  // B-KID-23 F-1: a beat or choice the model dropped is filled from the
  // authored story in the render's language (aiLang), never the English spine.
  // B-KID-76 (a): the child the authored text names as its hero.
  const storyHero = useMemo<StoryHero>(() => ({ name: childProfile.name, nameLatin: childProfile.nameLatin, gender: childProfile.gender }), [childProfile.name, childProfile.nameLatin, childProfile.gender]);
  const { scenes, choices } = useMemo(
    () => (activeStory && render ? completeRender(activeStory, render, renderLang, storyHero) : { scenes: [] as HeroSceneRender[], choices: [] as HeroChoiceRender[] }),
    [activeStory, render, renderLang, storyHero],
  );

  const beat = activeStory?.beats[sceneIndex];
  const isDecision = beat?.id === "decision";
  const isConsequence = beat?.id === "consequence";
  const isReflection = beat?.id === "reflection";
  const chosen = choices.find((c) => c.id === choiceId);

  // On the consequence beat, show the chosen choice's tailored outcome text.
  const displayScene: HeroSceneRender | undefined = scenes[sceneIndex]
    ? isConsequence && chosen
      ? { ...scenes[sceneIndex], narration: chosen.consequence }
      : scenes[sceneIndex]
    : undefined;

  // B-BOOK-73 (Guy, 10 Oct 2026 evening: "This is not the voice ... the
  // rhythm"): a legacy book reads aloud only from the child's own files in the
  // narrator he chose (Sulafat, the books standard section 6, the performed
  // render): each page, then on the Decision page the question and each answer.
  // No files = silence; never the runtime voice (Chirp3 Sulafat is the same
  // timbre, not the performed reading). B-BOOK-28 stands: nothing is generated
  // or synthesized while a child reads. Files play on the blessed page channel
  // an iPhone allows outside the tap (lib/kidVoicePlayer). Turning the page,
  // closing the book or leaving Kid Mode stops it (and any parent narration).
  const legacyVoice = useLegacyNarration(kidMode ? childProfile.id : null, kidMode ? activeStory?.id ?? null : null, renderLang, childProfile.gender);
  useEffect(() => {
    stopVoice();
    const stop = kidMode && activeStory && legacyVoice.status === "recorded"
      ? legacyVoice.play(legacyPageUnits({ onCover, atEnd, beatId: beat?.id, choiceId, choiceIds: choices.map((c) => c.id) }))
      : () => {};
    return () => { stop(); stopVoice(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kidMode, activeStory?.id, sceneIndex, onCover, atEnd, choiceId, legacyVoice.status, legacyVoice.play]);
  useEffect(() => { setAtEnd(false); }, [activeStory?.id]);

  const visibleStories = storiesForLanguage(
    packFilter === "all" ? HERO_STORIES : storiesInPack(packFilter),
    storyLang,
  );

  const startJourney = async (story: HeroStorySpec) => {
    if (isKidModeActive()) { openKidBook(story, true); return; }
    const epoch = ++parentRequestEpoch.current;
    setLoadingId(story.id);
    try {
      // KID-25: a second Play of tonight's story makes NO network call.
      // B-KID-121: the memo, the request and the render all carry the story language.
      const memoKey = journeyMemoKey(childProfile.id, story.id, storyLang, dayKey(new Date()));
      forgetRenamedJourneys(childProfile.id, `${childProfile.name ?? ""}|${childProfile.nameLatin ?? ""}`);
      const memoed = journeyMemo.get(memoKey);
      // B-KID-127: a kept render opens with zero network; only a story never
      // written for this child is generated (and then kept).
      const r = memoed ?? (await personalisedFor(story, storyLang)).render;
      if (isKidModeActive() || parentRequestEpoch.current !== epoch) return;
      if (!memoed) rememberJourney(memoKey, r);
      startedAtRef.current = new Date().toISOString();
      setActiveStory(story);
      setRender(r);
      setRenderLang(storyLang);
      setSceneIndex(0);
      setChoiceId(undefined);
      setQuestionsChecked({});
      setSaved(false);
      setFinishing(false);
      finishingRef.current = false;
    } catch (e) {
      if (isKidModeActive() || parentRequestEpoch.current !== epoch) return;
      // B-AIOPS-01 follow-up: classified, localized parent copy — never the
      // server's code (quota_unavailable, image_resting…) or English details.
      const msg = aiFailureMessage(e, t);
      // B-KID-45 (KB-02): a child with a hero keeps the page art on the
      // authored fallback (the story's comic theme + the beat spine).
      const fallback = authoredJourneyRender(story, storyLang, heroAvatarUrl ? (STORY_COMIC[story.id]?.theme ?? story.theme) : undefined, storyHero);
      // B-KID-33: the fallback is NOT memoised for the day — the next open asks
      // again (one call), it never replays a refusal or a crash.
      startedAtRef.current = new Date().toISOString();
      setActiveStory(story);
      setRender(fallback);
      setRenderLang(storyLang);
      setSceneIndex(0);
      setChoiceId(undefined);
      setQuestionsChecked({});
      setSaved(false);
      setFinishing(false);
      finishingRef.current = false;
      if (!kidMode) toast(msg, "error");
    } finally {
      if (parentRequestEpoch.current === epoch) setLoadingId(null);
    }
  };

  // B-KID-42: tonight's banner pins ONE story — open THAT book on arrival
  // (one tap from the kid home), once per mount; never a one-card catalogue.
  // B-KID-53: in Kid Mode an open book's own title is the overlay title, and
  // the overlay's Home is the one back (the reader drops its own back + title).
  const kidStoryTitle = kidMode && activeStory && render ? (uiLang === "he" ? activeStory.titleHe : activeStory.title) : null;
  useEffect(() => {
    setKidSurfaceTitle(kidStoryTitle);
    return () => setKidSurfaceTitle(null);
  }, [kidStoryTitle]);
  // Kids Studio 3.0: inside an open book, the bar's Back returns to My books (the overlay reads this).
  const exitJourneyRef = useRef<() => void>(() => {});
  const bookOpenInKidMode = Boolean(kidStoryTitle);
  useEffect(() => {
    if (!bookOpenInKidMode) return;
    const back = () => exitJourneyRef.current();
    setKidSurfaceBack(back);
    return () => setKidSurfaceBack(null);
  }, [bookOpenInKidMode]);

  // ── B-KID-124 (P0): a tapped book always opens THAT book, at once ─────────
  // The pin is keyed by story id + the overlay's per-tap nonce (it was a
  // once-per-mount boolean: only the first pinned book of a mounted tab ever
  // opened, and the grid stayed behind every later tap). In Kid Mode the book
  // opens on authored text in the same frame. There is no background rewrite.
  const pinKey = initialStoryId ? kidPinKey(initialStoryId, pinNonce) : null;
  const pinRef = useRef<string | null>(kidPinInit.current ? pinKey : null);
  const openKidBook = (story: HeroStorySpec, gated: boolean) => {
    parentRequestEpoch.current += 1;
    if (gated && !kidBookOpenable(story, { lang: storyLang, ageMonths: childMonths, showAllAges })) {
      exitJourney();
      setRefusedPin(story);
      return;
    }
    const opening = kidBookOpening(story, childProfile.id, kidTellLang, kidArtTheme(story), storyHero, dayKey(new Date()));
    startedAtRef.current = new Date().toISOString();
    // B-BOOK-51: catalogue id, language, own|stock hero — never the child or a choice.
    trackBookOpened({ bookId: story.id, lang: kidTellLang, hero: heroAvatarUrl ? "own" : "stock" });
    setRefusedPin(null);
    setActiveStory(story);
    setRender(opening.render);
    setRenderLang(kidTellLang);
    setSceneIndex(0);
    setChoiceId(undefined);
    setQuestionsChecked({});
    setSaved(false);
    setFinishing(false);
    finishingRef.current = false;
    setAtEnd(false);
    setOnCover(canShowCover(story.id));
  };
  useEffect(() => {
    if (!initialStoryId || !pinKey) return;
    const story = getStorySpec(initialStoryId);
    if (!story) return;
    if (pinRef.current === pinKey) {
      if (kidPinInit.current && !kidPinInit.current.refused && !startedAtRef.current) startedAtRef.current = new Date().toISOString();
      return;
    }
    pinRef.current = pinKey;
    if (kidMode) { openKidBook(story, true); return; }
    // Parent door: unchanged - B-KID-46 language gate, W0.7 age view, then
    // the generate-then-open flow.
    if (!storyHasLanguage(story, storyLang)) return;
    if (!showAllAges && filterByAge([story], (s) => windowFromRange(s.ageRange), childMonths).visible.length === 0) return;
    void startJourney(story);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinKey]);

  // B-KID-87 (KB-29): a cover tapped in "Our books" (#/comics) opens THAT book
  // here, once, through the parent door's own generate-then-open path (the
  // same language gate as the catalogue). Kid Mode never reads the request.
  useEffect(() => {
    if (isKidModeActive()) return;
    const requested = consumeStoryOpen();
    const story = requested ? getStorySpec(requested) : undefined;
    if (story && storyHasLanguage(story, storyLang)) void startJourney(story);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseOption = (id: string) => {
    setChoiceId(id);
    // B-BOOK-60: a choice is not an achievement — no confetti on a choice.
    setSceneIndex((i) => Math.min(scenes.length - 1, i + 1));
  };

  // R2 (critic P2): declared ABOVE its only caller. `drawCover` closed over a
  // const declared 26 lines later — safe while the only call sites were an
  // effect and an onRetry, one synchronous call away from a TDZ white screen.
  const coverPageArgs = () => !isKidModeActive() && activeStory && render && heroAvatarUrl ? {
    storyId: activeStory.id,
    lang: renderLang,
    heroName: childProfile.name?.split(" ")[0] ?? "",
    heroDataUrl: heroAvatarUrl,
    style: heroAvatarStyle,
    childId: childProfile.id,
    childIdentity: childProfile.id,
    pageIndex: 0,
    cover: true as const,
    // B-KID-55 (KB-05): the cover's title is the DOM overlay (always shown, in
    // the story's language) — never lettered into the image.
    theme: `${render.title || activeStory.title} — ${activeStory.theme}`,
    sfx: [] as string[],
  } : undefined;

  // G2: the cover page (index 0) is drawn once per story start; the queue
  // (sceneCache MAX_CONCURRENT) keeps it behind the first beat's page.
  // M2: the SAME call now also feeds the reader's opening page — one
  // generation path (generateJourneyPage / journeyPageKey), never a second.
  // `Redraw` on the cover re-enters here rather than through an effect dep, so
  // a retry costs exactly one call and the story-start effect stays keyed to
  // the story.
  const drawCover = () => {
    if (isKidModeActive()) return;
    const epoch = parentRequestEpoch.current;
    const cover = coverPageArgs();
    if (!cover) return;
    // Story start and Redraw are both deliberate requests; the session failure
    // guard only suppresses the automatic re-requests a remount would make.
    clearJourneyPageFailure(journeyPageKey(cover));
    const run = ++coverRun.current;
    setCoverArt({ loading: true, error: false });
    generateJourneyPage(cover)
      .then(({ key, url }) => {
        if (isKidModeActive() || parentRequestEpoch.current !== epoch) return;
        comicPageKeys.current.set(0, key);
        if (coverRun.current === run) setCoverArt({ url, loading: false, error: false });
      })
      .catch(() => { if (!isKidModeActive() && parentRequestEpoch.current === epoch && coverRun.current === run) setCoverArt({ loading: false, error: true }); });
  };

  useEffect(() => {
    comicPageKeys.current = new Map();
    markComicSaved(false);
    coverRun.current += 1;
    reachedEnding.current = false;
    coverRetried.current = false;
    setCoverArt({ loading: false, error: false });
    // A child's inline hero or a reviewed static kid cover can open the book.
    setOnCover(Boolean(activeStory && render && canShowCover(activeStory.id)));
    if (kidMode || !activeStory || !render || !heroAvatarUrl) return;
    drawCover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory?.id, heroAvatarUrl, renderLang, kidMode, reviewedKidCoverAvailable]);

  const saveStoryAsComic = async () => {
    if (isKidModeActive() || !activeStory || !render || !heroAvatarUrl) return;
    const epoch = parentRequestEpoch.current;
    const expected = 1 + scenes.filter((scene) => scene.imagePrompt).length;
    // A cover that failed at story start gets ONE more try at the end (bounded:
    // one call), so a single busy moment does not cost the child their book.
    if (!comicPageKeys.current.has(0)) {
      // R2: the shelf attempt now runs on the ending as well as on Finish, so
      // the "one more try" is bounded per STORY, not per attempt.
      if (coverRetried.current) return;
      coverRetried.current = true;
      const cover = coverPageArgs();
      if (cover) {
        clearJourneyPageFailure(journeyPageKey(cover));
        await generateJourneyPage(cover).then(({ key }) => {
          if (!isKidModeActive() && parentRequestEpoch.current === epoch) comicPageKeys.current.set(0, key);
        }).catch(() => {});
      }
    }
    if (isKidModeActive() || parentRequestEpoch.current !== epoch) return;
    const keys = [...comicPageKeys.current.entries()].sort((a, b) => a[0] - b[0]).map(([, key]) => key);
    if (keys.length !== expected) return; // incomplete art → no shelf entry (never a book that cannot open)
    await savedComicsCol.upsert(toSavedComicMeta({
      id: activeStory.id,
      adventureId: activeStory.id,
      // M3: the read-along comic is its OWN shelf book (doc id
      // `<storyId>:journey`) — it no longer overwrites a parent-built book.
      kind: "journey",
      title: render.title || activeStory.title,
      lang: renderLang,
      pageUrls: [],
      createdAt: new Date().toISOString(),
      pageKeys: keys,
    }));
    // B-KID-49: a shelved book's pages are evicted from the device store last.
    if (isKidModeActive() || parentRequestEpoch.current !== epoch) return;
    shelveBookPages(childProfile.id, keys);
    markComicSaved(true);
  };

  /**
   * R2 (critic FAIL — the re-read path). Shelving hung off the Finish button,
   * and a story that already has a run has no Finish button (`saved` is true
   * from `replay`). The child read the cover and all eight pages, the ending
   * claimed the story was saved, and `savedComics` stayed empty.
   *
   * The shelf entry now belongs to READING the book to its end: once the last
   * beat is on screen and the cover + every illustrated beat has resolved, the
   * book is shelved exactly once. Idempotent (`comicSavedRef` + an in-flight
   * guard) and still refuses an incomplete page set, so no book that cannot
   * open ever reaches the shelf.
   */
  const shelveWhenComplete = async () => {
    if (isKidModeActive() || !reachedEnding.current || comicSavedRef.current || shelvingRef.current) return;
    shelvingRef.current = true;
    try { await saveStoryAsComic(); } catch { /* best-effort: the run itself is saved */ }
    finally { shelvingRef.current = false; }
  };

  const finishJourney = async () => {
    if (!activeStory || !render || finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    // B-BOOK-60: a story choice is never evidence about the child — the run
    // keeps which page the child chose (for the echo) and writes no metrics.
    const run: HeroJourneyRun = {
      id: `run-${Date.now()}`,
      storyId: activeStory.id,
      title: render.title || activeStory.title,
      language: renderLang,
      startedAt: startedAtRef.current || new Date().toISOString(),
      completedAt: new Date().toISOString(),
      choiceId,
      render,
    };
    try {
      await runsCol.upsert(run);
      await saveStoryAsComic().catch(() => { /* the story itself is saved; the shelf entry is best-effort */ });
      // M2: one saved state, two registers. The child hears "your comic is on
      // your shelf" (kid copy, rendered below); the parent gets the same fact
      // in parent copy. Neither register borrows the other's words.
      const shelved = comicSavedRef.current;
      // N1-01-R5: a finished story is one completed kid activity. A COUNT — the
      // story, its title and the child's choice never leave this function.
      // A no-op outside Kid Mode.
      noteKidActivity();
      // B-BOOK-51: ONE finish per opening, in Kid Mode, into the one read ledger.
      if (kidMode && finishedOpening.current !== run.startedAt) {
        finishedOpening.current = run.startedAt;
        trackBookFinished({ bookId: activeStory.id, lang: renderLang, hero: heroAvatarUrl ? "own" : "stock" });
        const row = bookReadRow(activeStory.id, renderLang, new Date(run.completedAt!));
        if (row) void readsCol.upsert(row).catch(() => undefined);
      }
      setSaved(true);
      celebrate({ kind: "complete" });
      if (!kidMode) setSavedOnShelf(shelved);
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  };

  // R2: reaching the last beat IS "finished reading". The attempt repeats from
  // `onPageResolved` because the last page is usually still drawing when the
  // child gets here; both paths funnel through the same idempotent writer.
  useEffect(() => {
    if (!isReflection || !activeStory || !render) return;
    reachedEnding.current = true;
    void shelveWhenComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReflection, activeStory?.id]);

  // B-KID-121: the app language changed under an open book - its words are in
  // the old language, so the book reopens in the story language (Kid Mode: at
  // once on the authored text; parent: generate-then-open as before).
  useEffect(() => {
    if (!activeStory || !render || renderLang === storyLang) return;
    if (kidMode) openKidBook(activeStory, false);
    else void startJourney(activeStory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyLang]);

  const rewriteStory = async () => {
    if (!activeStory || rewriting || kidMode || isKidModeActive()) return;
    const epoch = ++parentRequestEpoch.current;
    setRewriting(true);
    try {
      const { render: r } = await personalisedFor(activeStory, storyLang, true);
      if (isKidModeActive() || parentRequestEpoch.current !== epoch) return;
      rememberJourney(journeyMemoKey(childProfile.id, activeStory.id, storyLang, dayKey(new Date())), r);
      setRender(r);
      setRenderLang(storyLang);
      setSceneIndex(0);
      setChoiceId(undefined);
      setSaved(false);
    } catch (e) {
      if (!isKidModeActive() && parentRequestEpoch.current === epoch) toast(aiFailureMessage(e, t), "error");
    } finally {
      if (parentRequestEpoch.current === epoch) setRewriting(false);
    }
  };

  const exitJourney = () => {
    parentRequestEpoch.current += 1;
    setLoadingId(null);
    setRewriting(false);
    setRefusedPin(null);
    setActiveStory(null);
    setRender(null);
    setAtEnd(false);
    setImmersive(false);
    setFinishing(false);
    finishingRef.current = false;
  };
  exitJourneyRef.current = exitJourney;

  // ── Shared player pieces ───────────────────────────────────────────────────
  const renderChoices = () =>
    isDecision &&
    !choiceId && (
      <div className="space-y-2 w-full max-w-xl mx-auto" data-kid-question={kidMode ? "" : undefined}>
        <p lang={renderLang} dir={langDir(renderLang)} className="text-[12px] uppercase tracking-widest font-bold text-center" style={{ color: "var(--arbor-green-ink)" }}>
          {/* B-KID-168: the question is part of the story — English asks in English letters. */}
          {kidsStoriesText("journey.decision", renderLang, { name: isolate(storyName(childProfile, renderLang), renderLang) })}
        </p>
        {kidMode
          ? <div data-kid-choices="" className="space-y-2"><DecisionChoices choices={choices} lang={renderLang} heroName={childProfile.name?.split(" ")[0]} onChoose={chooseOption} /></div>
          : <DecisionChoices choices={choices} lang={renderLang} heroName={childProfile.name?.split(" ")[0]} onChoose={chooseOption} />}
      </div>
    );

  const canAdvance = !isDecision || !!choiceId;
  // M2: the cover is a PAGE, not a beat. It sits before beat 1 and the counter
  // says so ("Cover", then "1 / 8") — the eight beats keep their own numbers.
  const hasCoverPage = canShowCover(activeStory?.id);
  const atFirstPage = onCover || (sceneIndex === 0 && !hasCoverPage);
  const goBack = () => {
    if (onCover) return;
    kidSfx("pageTurn"); // B-KID-73: silent outside Kid Mode / with Sound off
    if (sceneIndex === 0) { if (hasCoverPage) setOnCover(true); return; }
    setSceneIndex((i) => Math.max(0, i - 1));
  };
  // Turning off the cover never waits for its art: a cover still drawing is a
  // framed loading page the child can read past.
  const goNext = () => {
    if (onCover || canAdvance) kidSfx("pageTurn"); // B-KID-73
    if (onCover) { setOnCover(false); return; }
    if (canAdvance) setSceneIndex((i) => Math.min(scenes.length - 1, i + 1));
  };
  const renderNav = () => (
    <div className="flex items-center justify-between w-full max-w-xl mx-auto pt-2">
      <button
        onClick={goBack}
        disabled={atFirstPage}
        className="touch-target disabled:opacity-30 flex items-center gap-1 text-sm"
        style={{ color: "var(--arbor-muted)" }}
      >
        <Icon name="chevron_left" size={16} /> {kidsStoriesText("journey.back", aiLang)}
      </button>
      <span className="text-[12px] uppercase tracking-wider" style={{ color: "var(--arbor-faint)" }}>
        {onCover
          ? kidsStoriesText("journey.cover", aiLang)
          : activeStory && `${sceneIndex + 1} / ${activeStory.beats.length}`}
      </span>
      {onCover || sceneIndex < scenes.length - 1 ? (
        <button
          onClick={goNext}
          disabled={!onCover && !canAdvance}
          className="touch-target disabled:opacity-30 flex items-center gap-1 text-sm font-bold"
          style={{ color: "var(--arbor-green-ink)" }}
        >
          {kidsStoriesText("journey.next", aiLang)} <Icon name="chevron_right" size={16} />
        </button>
      ) : (
        <span className="text-[12px] uppercase tracking-wider font-bold" style={{ color: "var(--arbor-green-ink)" }}>{kidsStoriesText("journey.end", aiLang)}</span>
      )}
    </div>
  );

  // ── Catalog view (comic "story worlds" — the child is the hero of each) ──────
  if (!activeStory || !render) {
    const he = aiLang === "he";
    // E8/F-10: the display copy below bidi-isolates each interpolation of the
    // name so a Hebrew name can't reorder the English headline copy (e.g.
    // `${name}'s Story Quests`).
    const name = childProfile.name?.split(" ")[0] || (he ? "הגיבור" : "your hero");
    // "Aim at the highest good": the family's Charter values steer which stories
    // surface first, and the aim is made visible to the child + parent.
    const charter = loadCharter();
    const aims = aimVirtues(charter);
    const isAimed = (s: HeroStorySpec) => aims.includes(s.primaryMetric);
    const orderedStories = aims.length
      ? [...visibleStories].sort((a, b) => (isAimed(b) ? 1 : 0) - (isAimed(a) ? 1 : 0))
      : visibleStories;
    // W0.7 — age gate AFTER pack filter + aim ordering (never re-ranks). Each
    // story carries its own band (B-KID-52: 3–5 … 6–8); a child no story is
    // written for gets the honest empty state with the "Show all ages" door,
    // not a grid of content written for someone else's age.
    const { visible: ageVisibleStories, hidden: ageHiddenStories } = filterByAge(
      orderedStories,
      (s) => windowFromRange(s.ageRange),
      childMonths,
    );
    // B-KID-70 (R-4b): illustrated stories (a cover in the child's theme) lead
    // the catalogue; a stable partition, so the aim order holds inside each half.
    const illustratedFirst = (list: HeroStorySpec[]) => [...list.filter((s) => storyCover(s.id)), ...list.filter((s) => !storyCover(s.id))];
    const ageCandidates = illustratedFirst(showAllAges ? orderedStories : ageVisibleStories);
    // OBJ-KID-05 / KID-25: the kid home's "Today's adventure" banner names ONE
    // story. Pin the catalog to it — but only after the age view has run, so a
    // child the canon is not written for still gets the honest empty state
    // rather than a story meant for someone else (W0.7 is not bypassed).
    const pinned = initialStoryId ? ageCandidates.find((s) => s.id === initialStoryId) : undefined;
    const displayStories = pinned ? [pinned] : ageCandidates;
    // §3f row 3 — tonight's ONE story for the parent door. Same helper, same
    // local day key and same per-child seed Kid Mode uses (useKidOfflineWarmup),
    // so both surfaces name the same story all day. A pinned request (the kid
    // banner deep-link) wins; otherwise the day pick, and only if it survives
    // this surface's own age view — never a story written for another age.
    // B-PLAY-16: the pick comes from the family — age view, unread first
    // (heroRuns), the charter's aims, then the day hash — with the SAME inputs
    // the kid home passes, so both name the same story. The reason is shown.
    const tonightPick = pickTonightsStory(dayKey(new Date()), childProfile.id, {
      readIds: runs.map((r) => r.storyId), aims, ageMonths: childMonths, showAllAges,
      prefer: (s) => storyCover(s.id) !== null,
      lang: storyLang,
      stories: kidShelf,
    });
    const tonightStory = pinned ?? tonightPick.story ?? undefined;
    const tonightCover = tonightStory ? storyCover(tonightStory.id) : null;
    const tonightReason = pinned ? null : tonightPick.reason;
    const unreadReason = t("elev.stories.tonight.reason.unread", { name });
    const tonightReasonLine =
      tonightReason?.kind === "aim" ? t(TONIGHT_AIM_REASON_KEY[tonightReason.metric])
      : tonightReason?.kind === "unread" ? (uiLang === "he" ? resolveHebrewSlash(unreadReason, childProfile.gender) : unreadReason)
      : "";
    // W2-SHELLPLAY critic r1: the cover's "Builds · Ask after" well, in the UI
    // language only — a Hebrew row with no Hebrew text is not drawn.
    const tonightObjective = tonightStory ? (uiLang === "he" ? tonightStory.learningObjectiveHe : tonightStory.learningObjective) ?? "" : "";
    // W2-SHELLPLAY critic r2: the glanceable phrase (<= 6 words) when the story
    // has one; the full sentence stays on the row's title.
    const tonightBuildsShort = storyBuildsShort(tonightStory?.id, uiLang === "he" ? "he" : "en");
    // A Hebrew cover with no long objective still shows the short phrase
    // (already written in Hebrew). It never falls back to the English sentence.
    const tonightBuilds = tonightObjective || tonightBuildsShort || "";
    // W2-SHELLPLAY critic r2 (B-SHELL-NEW-2d): the parent's own words from today
    // or yesterday, quoted once above the cover; absent when there are none.
    const notedMoment = latestNotedMoment(behaviorLogs ?? [], new Date());
    const tonightAskAfter = tonightStory
      ? (uiLang === "he" ? tonightStory.parentReflection.questionsHe?.[0] : tonightStory.parentReflection.questions[0]) ?? ""
      : "";
    const hiddenAgeMin = ageHiddenStories.length
      ? Math.min(...ageHiddenStories.map((s) => s.ageRange[0]))
      : null;
    const hiddenAgeMax = ageHiddenStories.length
      ? Math.max(...ageHiddenStories.map((s) => s.ageRange[1]))
      : null;
    // IA-08 / RUN-12 (law 2): #/stories is ONE route with two audiences. The
    // comic wash (`.arbor-play`) is the child's register and mounts only while
    // Kid Mode is on; the parent standing at the door gets the parent register
    // — kit spacing, no play wash. The catalogue body itself is shared.
    // §3f rows 3–4 / IA-08: the two registers now differ in CONTENT, not only
    // in the wrapper. Kid Mode keeps the comic academy (crest, mascot, world
    // grid). The parent door opens on ONE cover for tonight, with the shelf and
    // the library below it as their own modules (moduleBudget 3).
    // B-KID-124: a refused pin shows THAT book's cover with Read (never the grid).
    if (refusedPin) {
      const cover = storyCover(refusedPin.id);
      const pinTitle = uiLang === "he" ? refusedPin.titleHe : refusedPin.title;
    return kidMode ? (
        // B-KID-172: the refused pin wears the Studio look: the cover (its own, else the kit's reading room), Studio type and the Studio action button.
        <div className="arbor-play flex flex-col items-center gap-4 text-center" data-kid-book-pin-cover={refusedPin.id} data-kid-studio="" style={{ marginInline: -20, marginBlockStart: -24, fontFamily: "var(--studio-font)", color: "var(--studio-graphite)" }}>
          <div className={KID_BOOK_ART_CLASS} style={{ background: "var(--studio-mist)", border: "1px solid var(--studio-line)" }}>
            {cover
              ? <img src={cover.src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: cover.objectPosition }} />
              : <KidBookTitleCard title={pinTitle} pack={refusedPin.pack} theme={kidTheme} titleSize={24} />}
          </div>
          <p lang={uiLang === "he" ? "he" : "en"} dir={langDir(uiLang === "he" ? "he" : "en")} className="font-black px-5" style={{ margin: 0, fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: 26, lineHeight: 1.2, color: "var(--studio-graphite)" }}>{pinTitle}</p>
          <div className="flex w-full max-w-md flex-col gap-3 px-5 pb-5">
            <button type="button" data-kid-book-pin-read="" onClick={() => openKidBook(refusedPin, false)} style={{ minBlockSize: 56, borderRadius: 16, fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: 20, border: "1px solid transparent", cursor: "pointer", background: "var(--studio-action)", color: "var(--studio-action-ink)" }}>{kidsStoriesText("shelf.read", uiLang === "he" ? "he" : "en")}</button>
            <button type="button" onClick={() => setRefusedPin(null)} style={{ minBlockSize: 56, borderRadius: 16, fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: 20, border: "1px solid var(--studio-line)", cursor: "pointer", background: "var(--studio-surface)", color: "var(--studio-graphite)" }}>{kidsStoriesText("kidBooks.title", uiLang === "he" ? "he" : "en")}</button>
          </div>
        </div>
      ) : null;
    }
    // The page's one move: read tonight's story. V77: it sits in the header band beside the story's title.
    const readTonight = (
    <button
      type="button"
      data-primary-move="read-tonights-story"
      onClick={() => { if (!loadingId && tonightStory) void startJourney(tonightStory); }}
      disabled={!tonightStory || !!loadingId}
      className="btn primary nowrap disabled:opacity-60"
    >
      {tonightStory && loadingId === tonightStory.id
        ? <><Icon name="autorenew" size={16} className="motion-safe:animate-spin" /> {statesText("elev.states.hero.opening", he)}</>
        : <><Icon name="play_arrow" size={16} fill={1} /> {t("elev.stories.tonight.cta")}</>}
    </button>
    );
    const tonightTitle = tonightStory ? (he ? tonightStory.titleHe : tonightStory.title) : null;
    // H19: tonight's book first, then two more from the shelf, as Together cards.
    const cardCopy = TOGETHER_FRAME_COPY[he ? "he" : "en"].card;
    const cardNow = new Date();
    const storyCards: TogetherCard[] = [...(tonightStory ? [tonightStory] : []), ...displayStories.filter((st) => st.id !== tonightStory?.id)].slice(0, 3).map((st) => {
      const read = storyNights(runs, st.id, cardNow);
      const isTonight = st.id === tonightStory?.id;
      return {
        key: st.id,
        areas: storyAreas(st.primaryMetric),
        meta: isTonight ? cardCopy.tonightPick : (he ? STORY_PACK_LABEL[st.pack].he : STORY_PACK_LABEL[st.pack].en),
        title: he ? st.titleHe : st.title,
        art: storyCover(st.id)?.src,
        count: cardCopy.nights(read.nights, read.thisWeek),
        action: { label: isTonight ? cardCopy.readToday : cardCopy.read, disabled: !!loadingId, onClick: () => { if (!loadingId) void startJourney(st); }, testId: "together-card-story" },
      };
    });
    // B-PLAY-14: "From today" · "A hero adventure" — the two-option switch. V77: it sits in
    // the header band, where the board draws it (above the figure); "From today" takes you to
    // A story of your own (the shared bedtime body, generate-and-discard).
    const tonightSwitch = (
      <div role="group" aria-label={t("elev.stories.tonight.mode.label")} data-testid="stories-tonight-mode" className="inline-flex items-center gap-1 rounded-xl p-1" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
        {(["today", "hero"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={tonightMode === m}
            onClick={() => { setTonightMode(m); if (m === "today") scrollToSection("own"); }}
            data-testid={`stories-tonight-mode-${m}`}
            className="px-3 min-h-11 rounded-lg text-[13px] font-bold transition"
            style={tonightMode === m ? { background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)", boxShadow: "var(--shadow-xs)" } : { color: "var(--arbor-muted)" }}
          >
            {m === "today" ? t("elev.stories.tonight.mode.today") : t("elev.stories.tonight.mode.hero")}
          </button>
        ))}
      </div>
    );
    // The chain strip (desk only): on a phone the cover already carries the note, the reason and Ask after (size pass).
    const storiesChain = (
      <ChainStrip
          composition={composition}
          line={shortViewport}
          label={tCopy.chainLabel(name)}
          // The strip starts from what you noted; without a note it would only repeat the cover's title.
          nodes={!notedMoment ? [] : [
            ...(notedMoment ? [{ kind: "you" as const, tag: tCopy.chainNoted, text: t("elev.loop.ms.quoted", { text: notedMoment.text }), said: true }] : []),
            ...(tonightStory ? [{ kind: "arbor" as const, tag: tCopy.arborSuggests, text: tCopy.chainTonight, sub: tonightReasonLine || undefined }] : []),
            ...(tonightAskAfter ? [{ kind: "back" as const, tag: t("elev.stories.tonight.askAfter"), text: tonightAskAfter }] : []),
          ]}
        />
    );
    return kidMode ? (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="arbor-play space-y-6"
      >
        {/* B-KID-85 (KB-28 + KA-04): the kid catalogue is "My books" — ONE
            cover grid (KidLibrary) over the one list the home row reads
            (kidBooks: story language, age view, opened first, illustrated
            first), then the saved comics ("Made before"). The crest, the
            Sprout bubble, the pack filter chips, the age switch, the ribbons,
            the virtue chips and the separate Library shelf are gone from the
            kid register; the parent branch below is unchanged. */}
        <KidLibrary
          books={kidBooks({ lang: storyLang, ageMonths: childMonths, showAllAges, hasCover: (id) => storyCover(id) !== null, runs, reads: readsCol.items, stories: kidShelf })}
          theme={kidTheme}
          lang={uiLang === "he" ? "he" : "en"}
          childProfile={childProfile}
          loadingId={loadingId}
          onOpen={(story) => { openKidBook(story, false); }}
        />
      </motion.div>
    ) : (
      <DsRoot composition={composition} className="ds-mychild stories-v10" data-testid="stories-screen" dir={he ? "rtl" : "ltr"}>
      <div className="tg-stack" style={{ gap: composition === "phone" ? 8 : 16 }}>
        {/* H19: Tonight first, then this tab's cards and the seven days. */}
        <TogetherFrame tab="stories" cards={storyCards} />
        <Guide
          label={tCopy.onThisPage}
          mini={composition === "phone"}
          stops={[
            { id: "tonight", title: tCopy.stopTonight, sub: tCopy.stopTonightSub },
            { id: "own", title: tCopy.stopOwn, sub: tCopy.stopOwnSub },
            { id: "family", title: tCopy.stopRitual, sub: tCopy.stopRitualSub },
            { id: "pictures", title: tCopy.stopPictures, sub: tCopy.stopPicturesSub },
          ]}
        />
        <Route composition={composition}>
        <RouteSection id="tonight" n={1} on>
        {/* V77: the header band, as on Now and My child — the page's h1, the books figure and (desk) the chain. */}
        <div className={shortViewport ? "scene now compact-band" : "scene now"} style={{ padding: composition === "phone" ? (shortViewport ? "10px 12px 8px" : "14px 14px 12px") : (shortViewport ? "16px 24px 14px" : "22px 28px 18px"), gap: shortViewport ? 6 : composition === "phone" ? 10 : 16 }}>
          <i className="orb" aria-hidden="true" data-art="living-forms" style={{ width: 360, height: 360, right: -170, top: -230, opacity: 0.55 }} />
          <FrameHead
            phone={composition === "phone"}
            kicker={tCopy.storiesKicker}
            switcher={composition === "desk" ? tonightSwitch : undefined}
            startHere={tCopy.startHere}
            title={tonightTitle ?? t("elev.stories.tonight.h1")}
            sub={tonightStory ? `${tCopy.chainTonight} · ${he ? STORY_PACK_LABEL[tonightStory.pack].he : STORY_PACK_LABEL[tonightStory.pack].en}` : undefined}
            action={readTonight}
            figure={!showAllAges && displayStories.length > 0
              ? <FrameFigure n={displayStories.length} unit={tCopy.booksUnit(name)} sub={ageHiddenStories.length > 0 ? tCopy.booksMore(ageHiddenStories.length) : undefined} />
              : undefined}
          />
          {composition === "desk" && storiesChain}
        </div>
        <div className={composition === "phone" ? "tg-stack" : "rowa"} style={phoneShort ? { gap: 6, marginTop: -6 } : undefined}>
        <div className={composition === "phone" ? undefined : "stg"}>
        <div className={composition === "phone" ? (phoneShort ? "space-y-2" : "space-y-3") : shortViewport ? "mcst space-y-3" : "mcst space-y-6"} style={composition === "desk" && shortViewport ? { padding: "14px 18px 12px", gap: 10 } : undefined}>
        {/* W2-SHELLPLAY critic r1: the H1 names tonight, not the catalogue ("Starring" only once
            the child has a hero). V77: it is the header band's h1 above. */}
        {/* §3f row 3 — ONE dominant cover, above the fold. The parent door used
            to open on a comic hero banner, a mascot bubble in the kid's voice,
            two in-hub tiles and a filter row, so the FIRST story card rendered
            at 1,151 px: an evening surface that made you scroll past four
            things before it offered a story. chooseTonightsStory() (built for
            the kid home in 02e04b42, reused verbatim) already picks ONE story
            per local day, so the kid banner and this cover name the same one. */}
        <section data-module="stories-tonight">
          {/* Phone: the switch opens the stage card, as N-Stories-M draws it (desk: in the band). */}
          {composition === "phone" && <div className={phoneShort ? "mb-1.5" : "mb-3"}>{tonightSwitch}</div>}
          {/* W2-SHELLPLAY critic r1: the cover is a card, not one 586 px
              button — the declared move is stamped on the ONE control that
              plays it. Phone: a 112 px art band (avatar only), title, the
              family's reason, one recessed "Builds · Ask after" well and Play,
              all inside 812 px. ≥1024: two columns, art at inline-start, the
              text column held to 60ch. The archetype essay lives in the reader
              (reflection beat), not on the cover. */}
          {/* V77: "From today" is its own section below (A story of your own, drawn
              once); the switch takes you there and the cover stays tonight's story. */}
          {(
          <div data-testid="stories-cover" className={`${cardCls} w-full overflow-hidden p-0 lg:grid lg:grid-cols-[2fr_3fr]`}>
            {/* SHIP-FIX (W2-SHELLPLAY r3 F1): below sm the art band is ONE row —
                avatar at inline-start, the hero row beside it (100 px, was a
                148 px column) — so Play clears the fixed bottom nav at 375. */}
            <div
              className={`flex flex-row sm:flex-col items-center justify-center gap-3 sm:gap-1 w-full ${phoneShort ? "min-h-[56px] py-1" : "min-h-[96px] py-2"} sm:min-h-[168px] lg:h-full lg:min-h-[220px] px-3`}
              style={{ background: tonightStory ? STORY_PACK_SOFT[tonightStory.pack] : "var(--arbor-paper-deep)" }}
            >
              {/* B-KID-87 (KB-29): the cover shows the BOOK — its own cover in
                  the child's one kid theme (the same file the kid banner and
                  the reader show); the avatar bust only for a book with no
                  cover in that theme. 3:4, 96 px tall in the phone row. */}
              <span aria-hidden="true">
                {tonightCover ? (
                  <img
                    src={tonightCover.src480}
                    srcSet={kidArtSrcSet(tonightCover)}
                    sizes="(max-width: 639px) 72px, (max-width: 1023px) 132px, 200px"
                    width={tonightCover.width}
                    height={Math.round((tonightCover.width * 4) / 3)}
                    alt=""
                    decoding="async"
                    fetchPriority="high"
                    data-testid="stories-tonight-book-cover"
                    className={`block ${phoneShort ? "w-[48px]" : "w-[72px]"} sm:w-[132px] lg:w-[200px] aspect-[3/4] rounded-xl object-cover`}
                    style={{ objectPosition: tonightCover.objectPosition, border: "1px solid var(--arbor-rule)" }}
                  />
                ) : <HeroAvatar size={phoneShort ? 56 : 84} ring animate={false} />}
              </span>
              {/* W2-SHELLPLAY critic r2: hero-first is ONE quiet 44 px text row
                  inside the art band (was a kid-register PlayPanel/PlayButton
                  below the cover, heavier than Play). "Read it together" stays
                  the page's only filled button. */}
              {/* B-SHELL-27: asked only when the child has no picture at all. */}
              {!kidMode && asksForHero(childProfile) && (
                <button
                  type="button"
                  data-testid="hero-first-gate"
                  onClick={() => setHeroDialogOpen(true)}
                  className="inline-flex min-h-11 items-center gap-1 px-2 t-sm font-bold text-start"
                  style={{ color: "var(--arbor-clay-ink)" }}
                  dir="auto"
                >
                  {t("elev.stories.tonight.heroRow", { name: heroName })}
                  <Icon name="arrow_forward" size={15} style={he ? { transform: "scaleX(-1)" } : undefined} />
                </button>
              )}
            </div>
            <div className="p-4 sm:p-5 lg:max-w-[60ch]">
              {/* W2-SHELLPLAY critic r2 (B-SHELL-NEW-2d) → SHIP-FIX r3 F1/F2: ONE
                  moment line — the parent's own words from today or yesterday,
                  the screen's one warm accent — now INSIDE the cover text column
                  (the 108 px band above the cover pushed Play under the nav).
                  Peach inline-start rule, quote in the editorial face with its
                  glyphs inside the <bdi>. No link: the "From today" switch is the
                  one door into that mode. Absent with no moment. */}
              {!kidMode && notedMoment && (
                <p data-testid="stories-tonight-noted" className="m-0 mb-2 ps-2.5 t-sm leading-snug line-clamp-2" style={{ borderInlineStart: "3px solid var(--arbor-peach-ink)", color: "var(--arbor-ink)" }}>
                  <span className="t-xs font-bold" style={{ color: "var(--arbor-peach-ink)" }}>
                    {t(notedMoment.from === "today" ? "elev.stories.tonight.noted" : "elev.stories.tonight.noted.yesterday")}
                  </span>{" "}
                  <bdi dir="auto" style={{ fontFamily: "var(--font-editorial)" }}>{t("elev.loop.ms.quoted", { text: notedMoment.text })}</bdi>
                </p>
              )}
              {/* V77: the story's title is the header band's h1 (said once). */}
              {/* B-PLAY-16: why THIS story tonight — from the family's own record. */}
              {tonightReasonLine && (
                <p data-testid="stories-tonight-reason" className="mt-1.5 text-[12px] font-bold" style={{ color: "var(--arbor-green-ink)" }} dir="auto">
                  {tonightReasonLine}
                </p>
              )}
              {/* B-PLAY-11 + W2-SHELLPLAY critic r1: what this story builds and
                  the one thing to ask after — read BEFORE reading, in the UI
                  language. A row with no text in that language is not drawn
                  (never English in the Hebrew UI). */}
              {(tonightBuilds || tonightAskAfter) && (
                <dl data-testid="stories-tonight-insight" className={phoneShort ? "mt-2 rounded-[14px] p-3 space-y-1 text-[13px]" : "mt-3 rounded-[14px] p-4 space-y-1.5 text-[13px]"} style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
                  {tonightBuilds && (
                    <div className="flex gap-2">
                      <dt className="font-extrabold flex-shrink-0" style={{ color: "var(--arbor-ink)" }}>{t("elev.stories.tonight.builds")} ·</dt>
                      {/* W2-SHELLPLAY critic r2: two lines at most below sm, so
                          Play stays clear of the bottom nav at 375. */}
                      <dd className="m-0 line-clamp-2 sm:line-clamp-none" title={tonightBuilds} style={{ color: "var(--arbor-ink-soft)" }} dir="auto">{tonightBuildsShort ?? tonightBuilds}</dd>
                    </div>
                  )}
                  {tonightAskAfter && (
                    <div className="flex gap-2">
                      <dt className="font-extrabold flex-shrink-0" style={{ color: "var(--arbor-ink)" }}>{t("elev.stories.tonight.askAfter")} ·</dt>
                      <dd className="m-0 t-base leading-relaxed" style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-sans)", fontStyle: "normal" }} dir="auto">{tonightAskAfter}</dd>
                    </div>
                  )}
                </dl>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {tonightStory && (
                  <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--arbor-paper-deep)", color: STORY_PACK_LABEL[tonightStory.pack].ink }}>
                    {he ? STORY_PACK_LABEL[tonightStory.pack].he : STORY_PACK_LABEL[tonightStory.pack].en}
                  </span>
                )}
              </div>
            </div>
          </div>
          )}
        </section>

        {/* RUN-08 — the counts that used to be a chip reading "0 stories done"
            plus six virtue counters all showing 0 on day 0: a wall of zeros on
            the first evening. One quiet line, rendered only once there IS
            something to count. Counts, never verdicts (law 1). */}
        {/* B-PLAY-11: the six virtue tallies ("Courage 3") are gone from the
            parent page — a running per-virtue count of the child reads as a
            measurement (law 1). The one count kept is the shared-reading line. */}
        {runs.length > 0 && (
          <p className="text-[12px] px-1" style={{ color: "var(--arbor-muted)" }}>
            {t(runs.length === 1 ? "elev.stories.counts.stories.one" : "elev.stories.counts.stories", { n: runs.length })}
          </p>
        )}

        {/* G1 hero-first (22 Sep 2026): a child without a generated hero gets one
            parent-side step here, never a story starring the raw photo.
            B-PLAY-11: it stays OUT of the "More stories" disclosure so it is
            never collapsed away. */}
        {!kidMode && !childProfile.avatar && (
          <HeroCreateDialog
            open={heroDialogOpen}
            childId={childProfile.id}
            childName={heroName}
            onClose={() => setHeroDialogOpen(false)}
          />
        )}
        {/* The running Challenge plan's book, read together (program flag). */}
        <StoriesPlanBook />
        </div>
        </div>
        <div className={composition === "phone" ? undefined : "rlc"}>
          <RailTile icon="grid_view" title={tCopy.howToRead}>
            <ReadGuide
              phone={composition === "phone"}
              steps={[
                { drawing: Draw.cards(), label: tCopy.stopTonight },
                { drawing: Draw.list(), label: tCopy.stopOwn },
                { drawing: Draw.pick(6), label: tCopy.stopPictures },
              ]}
              keyItems={[
                { mark: <span className="ds-pencil" style={{ padding: "0 6px" }} aria-hidden="true"><Icon name="edit" size={14} /></span>, label: tCopy.arborSuggests },
                { mark: <Token kind="moment" size="sm" label="" />, label: tCopy.chainRead },
              ]}
            />
          </RailTile>
        </div>
        </div>
        </RouteSection>
        {/* V77: A story of your own (the bedtime story from a moment you kept), where the board draws it. */}
        <RouteSection id="own" n={2} aria-labelledby="stories-own-title">
          <section className="vt" data-testid="stories-own" style={{ borderRadius: 18, gap: 10, padding: composition === "phone" ? "12px 12px 14px" : "16px 20px" }}>
            <div className="line" style={{ gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
              <h2 className="kicker" id="stories-own-title" style={{ margin: 0 }}>{tCopy.stopOwn}</h2>
              <span className="small">{tCopy.stopOwnSub}</span>
            </div>
            <TonightFromToday />
          </section>
        </RouteSection>
        <RouteSection id="family" n={3}>
          {/* N-Stories-D/M: the ritual, and beside it (under it on a phone) one reviewed read on reading and stories. */}
          <div className={composition === "phone" || !worthCard ? "tg-stack" : "rowa"} style={composition === "phone" ? { gap: 16 } : undefined}>
            <div className={composition === "phone" || !worthCard ? undefined : "stg"}>
              <React.Suspense fallback={null}><EmbeddedFamilyRitual embedded /></React.Suspense>
            </div>
            {worthCard && (
              <div className={composition === "phone" ? "tg-know" : "rlc tg-know"} data-testid="stories-worth-knowing">
                <NowWorthKnowing lang={uiLang === "he" ? "he" : "en"} kicker={storiesWorthKicker(childAgeMonths, uiLang)} readMinutes={NOW_COPY[uiLang === "he" ? "he" : "en"].readMinutes}
                  cardId={worthCard} composition="phone" now={new Date()} source="stories-worth-knowing" />
              </div>
            )}
          </div>
        </RouteSection>
        <RouteSection id="pictures" n={4}>
        <div className="space-y-6">
          <React.Suspense fallback={null}><EmbeddedComics embedded /></React.Suspense>
        {/* B-PLAY-11: the pack filter and the whole catalogue sit behind ONE
            collapsed "More stories" disclosure (R25: a demoted module inside a
            data-module-disclosure), so above the fold is cover + insight + Play. */}
        <details data-module-disclosure="stories-more" className="group" data-testid="stories-more" open={pinned ? true : undefined}>
        <summary className="list-none cursor-pointer inline-flex items-center gap-1.5 min-h-11 px-1 text-[13px] font-extrabold" style={{ color: "var(--arbor-ink)" }}>
          <Icon name="expand_more" size={18} className="transition group-open:rotate-180" />
          {t("elev.stories.more")}
        </summary>
        <section data-module="stories-catalogue" data-module-demoted className="space-y-6 mt-3">
        {/* H23 (B-BOOK-23): print a shelf book — the consent line first, one tap per book.
            Parent register only: never in front of the child in Kid Mode. */}
        {!kidMode && !isKidModeActive() && <BookPrintCard child={childProfile} lang={he ? "he" : "en"} />}
        {/* PACK FILTER — comic chips. Absent while the catalog is pinned to
            tonight's single story: there is nothing to filter. */}
        {!pinned && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={he ? "סינון לפי כוח" : "Filter by power"}>
          {[{ id: "all" as const, label: he ? "הכול" : "All" }, ...PACKS.map((p) => ({ id: p.id, label: he ? p.titleHe : p.title }))].map((p) => {
            const active = packFilter === p.id;
            const w = p.id === "all" ? null : STORY_PACK_LABEL[p.id as HeroPackId];
            return (
              <button
                key={p.id}
                role="tab"
                aria-selected={active}
                onClick={() => setPackFilter(p.id as HeroPackId | "all")}
                className="px-3.5 py-2.5 min-h-[44px] rounded-full text-[13px] font-black transition"
                style={
                  active
                    ? { background: w ? STORY_PACK_SOFT[p.id as HeroPackId] : "var(--arbor-clay-soft)", color: w ? w.ink : "var(--arbor-clay-deep)", border: "1px solid var(--arbor-rule-strong)", boxShadow: "var(--shadow-sm)" }
                    : { background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink-soft)", border: "1px solid var(--arbor-rule)" }
                }
              >
                {p.label}
              </button>
            );
          })}
        </div>
        )}

        {/* STORY WORLDS — each card is an illustrated world starring the hero */}
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-3">
            <h2 className="font-black" style={{ fontFamily: "var(--font-display)", fontSize: "clamp(18px,3.4vw,24px)" }} dir="auto">
              {kidMode ? (he ? "בחרו את הסיפור שלכם" : "Choose your story") : t("elev.stories.catalogue.title")}
            </h2>
            {/* W0.7 — "Show all ages" toggle (comic register), shown only when
                the child's-age view actually hides stories or it's already on. */}
            {(ageHiddenStories.length > 0 || showAllAges) && (
              <span className="ms-auto inline-flex items-center gap-2">
                {!showAllAges && ageHiddenStories.length > 0 && (
                  <span className="text-[12px] font-black" style={{ color: "var(--arbor-muted)" }} dir="auto">
                    {agefilterText("elev.agefilter.hiddenCount", he, { n: ageHiddenStories.length })}
                  </span>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={showAllAges}
                  onClick={toggleShowAllAges}
                  data-testid="agefilter-toggle-hero-journeys"
                  className="inline-flex items-center gap-1 rounded-full px-3 py-2.5 min-h-[44px] text-[12px] font-black"
                  style={{
                    background: showAllAges ? "var(--arbor-yellow)" : "var(--arbor-paper-elevated)",
                    border: "1px solid var(--arbor-rule-strong)",
                    color: "var(--arbor-ink)",
                  }}
                >
                  <Icon name={showAllAges ? "check" : "unfold_more"} size={14} />
                  {agefilterText("elev.agefilter.showAll", he)}
                </button>
              </span>
            )}
          </div>
          {/* W0.7 — honest empty state: the catalog is written for older ages. */}
          {displayStories.length === 0 && ageHiddenStories.length > 0 && (
            <div className={`${cardCls} p-5 text-center`} data-testid="agefilter-empty-hero-journeys">
              <p className="text-[14px] font-black" dir="auto" style={{ color: "var(--arbor-ink)" }}>
                {agefilterText("elev.agefilter.empty", he, {
                  min: hiddenAgeMin ?? "",
                  max: hiddenAgeMax ?? "",
                  name,
                })}
              </p>
              <button
                type="button"
                onClick={toggleShowAllAges}
                className="mt-3 inline-flex items-center gap-1 rounded-full px-3.5 py-2.5 min-h-[44px] text-[12px] font-black"
                style={{ background: "var(--arbor-yellow)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
              >
                <Icon name="unfold_more" size={15} /> {agefilterText("elev.agefilter.showAll", he)}
              </button>
            </div>
          )}
          {/* B-KID-87 (KB-29): "More stories" is the library grid — the same
              books, each on its own cover from the child's kid theme (StoryCard,
              zero scene calls; KB-08), the parent's filters above it (pack, age). */}
          <div className="grid gap-3 sm:gap-4" data-testid="stories-library-grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))" }}>
            {displayStories.map((story) => {
              const isLoading = loadingId === story.id;
              const label = STORY_PACK_LABEL[story.pack];
              return (
                <StoryCard
                  key={story.id}
                  story={story}
                  lang={he ? "he" : "en"}
                  theme={kidTheme}
                  disabled={!!loadingId}
                  onOpen={() => { void startJourney(story); }}
                  ribbon={isAimed(story) ? (
                    <span
                      className="text-[12px] font-black px-2.5 py-1 inline-flex items-center gap-1"
                      style={{ background: "var(--arbor-yellow)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)", borderStartStartRadius: 12, borderEndEndRadius: 12 }}
                    >
                      ★ {he ? "המטרה שלכם" : "Your aim"}
                    </span>
                  ) : story.origin === "original" ? (
                    <span
                      className="text-[12px] font-black px-2.5 py-1 inline-block"
                      style={{ background: "var(--arbor-paper-elevated)", color: "var(--arbor-pink-ink)", border: "1px solid var(--arbor-rule)", borderStartStartRadius: 12, borderEndEndRadius: 12 }}
                    >
                      {he ? "מקורי" : "ORIGINAL"}
                    </span>
                  ) : undefined}
                >
                  <span className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="inline-block text-[12px] font-black px-2 py-0.5 rounded-full" style={{ border: "1px solid var(--arbor-rule-strong)", color: label.ink }}>
                      {he ? label.he : label.en}
                    </span>
                    <span className="text-[12px] font-bold" style={{ color: "var(--arbor-muted)" }}>
                      {he ? "גיל" : "Age"} {story.ageRange[0]}–{story.ageRange[1]}
                    </span>
                    <span className="ms-auto inline-flex items-center gap-1 min-h-[28px] text-[13px] font-black" style={{ color: label.ink }}>
                      {isLoading ? (
                        /* Press feedback while the story opens — keyed label. */
                        <><Icon name="autorenew" size={16} className="motion-safe:animate-spin" /> {statesText("elev.states.hero.opening", he)}</>
                      ) : (
                        <>{he ? "שחקו" : "Play"} <Icon name="play_arrow" size={16} fill={1} /></>
                      )}
                    </span>
                  </span>
                </StoryCard>
              );
            })}
          </div>
        </div>

        </section>
        </details>

        </div>
        </RouteSection>
        </Route>
      </div>
      </DsRoot>
    );
  }

  // ── Player view ────────────────────────────────────────────────────────────
  // M2: the opening page of the book. Same ComicPage primitive the beats use
  // (frame, page-flip, loading, smudged + Redraw); no page number, because the
  // cover is not one of the eight beats. The title the model lettered into the
  // art is repeated as text so the page still names the story while the art is
  // drawing, smudged, or read by a screen reader.
  const coverPage = (immersiveMode: boolean) => (
    <div className="flex flex-col items-center text-center gap-5">
      {/* R2 (critic P0/P1): no "COVER" eyebrow. The nav counter already says
          Cover, and the model letters the title INTO the art — a second grey
          label above an untitled-looking picture is what stopped this reading
          as a cover. */}
      <div className="relative w-full max-w-3xl mx-auto">
        <ComicPage
          src={coverArt.url}
          alt={kidsStoriesText("journey.coverAlt", aiLang, { title: render.title || activeStory.title })}
          loading={!coverArt.url && coverArt.loading}
          error={!coverArt.url && !coverArt.loading && coverArt.error}
          rtl={uiLang === "he"}
          contentFit="contain"
          onImageError={() => setCoverArt({ loading: false, error: true })}
          onRetry={drawCover}
          errorLabel={kidsStoriesText("page.smudged", aiLang)}
          retryLabel={kidsStoriesText("page.redraw", aiLang)}
          loadingLabel={kidsStoriesText("page.drawing", aiLang)}
        />
        {/* R2 (critic P1): the front page is the one whose job is "this book is
            about you", and it was the only page without the child. Same cameo
            strip the beats carry (HeroScenePlayer), over the cover frame. */}
        {heroAvatarUrl && (
          <div
            className="absolute bottom-2 h-[38%] max-h-40 rounded-2xl p-1"
            style={{ insetInlineStart: "5%", background: "var(--arbor-paper-elevated)", outline: "2px solid var(--comic-ink)", boxShadow: "var(--comic-pop)" }}
          >
            <img
              src={heroAvatarUrl}
              alt={heroName
                ? kidsStoriesText("journey.heroAlt", aiLang, { name: isolate(heroName, aiLang) })
                : kidsStoriesText("journey.heroAltUnnamed", aiLang)}
              className="h-full w-auto rounded-xl object-contain"
            />
          </div>
        )}
      </div>
      {/* S4: the badge labels GENERATED art only — a cover that is still
          drawing or smudged has no art to attribute. */}
      {coverArt.url && <ProvenanceBadge lang={uiLang === "he" ? "he" : "en"} className="-mt-2" />}
      {/* R2 (critic P0): the lettered art carries the title. The text title is
          the FALLBACK — it renders only while there is no art to letter it
          (drawing / smudged), and the alt text carries it for a screen reader. */}
      {!coverArt.url && (
        <h3
          lang={renderLang}
          dir={langDir(renderLang)}
          className={`font-extrabold tracking-tight ${immersiveMode ? "text-xl" : "text-lg"}`}
          style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-display), Georgia, serif" }}
        >
          {isolateNameIn(render.title || activeStory.title, childProfile.name?.split(" ")[0], renderLang)}
        </h3>
      )}
    </div>
  );

  // R2 (critic G2): the turn off the cover. AnimatePresence wrapped ONE static
  // key before, so nothing animated — the cover simply vanished. Cover and beat
  // are now the two presence states of the same slot: `mode="wait"` plays the
  // cover's flip-out to completion, then beat 1 mounts and ComicPage plays its
  // own flip-in. Reduced motion collapses both to a cross-fade, exactly as the
  // shared primitive does.
  const playerBody = (immersiveMode: boolean) => (
    <div className="space-y-6">
      <div style={reducedMotion ? undefined : { perspective: 1600 }}>
        <AnimatePresence mode="wait" initial={false}>
          {onCover ? (
            <motion.div
              key="journey-cover"
              exit={reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, rotateY: uiLang === "he" ? -16 : 16, x: uiLang === "he" ? 28 : -28 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.42, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: uiLang === "he" ? "right center" : "left center" }}
            >
              {coverPage(immersiveMode)}
            </motion.div>
          ) : displayScene ? (
            <motion.div key={`journey-beat-${displayScene.beatId}`}>
              <HeroScenePlayer
                scene={displayScene}
                storyId={activeStory.id}
                seed={`${activeStory.id}-${displayScene.beatId}-${childProfile.name}`}
                beatNumber={sceneIndex + 1}
                beatTotal={activeStory.beats.length}
                cameoUrl={heroCameoUrl}
                heroAvatarUrl={heroAvatarUrl}
                heroAvatarStyle={heroAvatarStyle}
                heroName={childProfile.name?.split(" ")[0]}
                childIdentity={childProfile.id}
                childId={childProfile.id}
                onPageResolved={({ beatNumber, key }) => { comicPageKeys.current.set(beatNumber, key); void shelveWhenComplete(); }}
                immersive={immersiveMode}
                fallbackArtUrl={storyCover(activeStory.id)?.src}
                fallbackArtHasHero={storyCover(activeStory.id)?.hasHero ?? false}
                metaAction={kidMode && !immersiveMode ? immersiveButton : undefined}
                textLang={renderLang}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {!onCover && renderChoices()}

      {/* Reflection / completion */}
      {!onCover && isReflection && (
        <div className="w-full max-w-xl mx-auto space-y-4">
          {kidMode ? (
            <div className="rounded-2xl p-4 space-y-3 text-center" style={{ background: "var(--arbor-green-soft)", border: "1px solid rgba(52,178,119,0.25)" }}>
              <p className="font-black" style={{ color: "var(--arbor-green-ink)" }}>{kidsStoriesText("journey.childEndingTitle", aiLang)}</p>
              <p className="text-sm" style={{ color: "var(--arbor-ink-soft)" }}>{kidsStoriesText("journey.childEndingBody", aiLang)}</p>
              {comicSaved && <p className="text-sm font-black" style={{ color: "var(--arbor-green-ink)" }} data-testid="journey-comic-saved">{kidsStoriesText("journey.comicSaved", aiLang)}</p>}
              {render.reflection.questions[0] && (
                <button
                  type="button"
                  aria-expanded={Boolean(questionsChecked[0])}
                  onClick={() => setQuestionsChecked((state) => ({ ...state, 0: !state[0] }))}
                  className="w-full rounded-xl p-3 min-h-[44px] text-start"
                  style={{ background: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-rule)", color: "var(--arbor-ink)" }}
                >
                  <span className="block text-xs font-black">{kidsStoriesText("journey.childReflection", aiLang)}</span>
                  {questionsChecked[0] && <span dir="auto" className="mt-2 block text-sm">{render.reflection.questions[0]}</span>}
                </button>
              )}
            </div>
          ) : (
            <>
              {activeStory.parentInsight && (
                <div className="rounded-2xl p-4 space-y-1.5" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
                  <p className={uiLang === "he" ? "text-[13px] font-bold" : "text-[12px] uppercase tracking-widest font-bold"} style={{ color: "var(--arbor-muted)" }}>
                    {uiLang === "he" ? "למבוגרים · למה הסיפור הזה" : "For grown-ups · Why this story"}
                  </p>
                  <p dir="auto" className="text-[13px] leading-relaxed" style={{ color: "var(--arbor-ink-soft)" }}>
                    {/* B-PLAY-11: the grown-up insight is parent chrome → uiLang. */}
                    {uiLang === "he" ? activeStory.parentInsight.he : activeStory.parentInsight.en}
                  </p>
                </div>
              )}
              <div className="rounded-2xl p-4 space-y-2" style={{ background: "var(--arbor-green-soft)", border: "1px solid rgba(52,178,119,0.25)" }}>
                <p className={aiLang === "he" ? "text-[13px] font-bold" : "text-[12px] uppercase tracking-widest font-bold"} style={{ color: "var(--arbor-green-ink)" }}>{aiLang === "he" ? "מה תרגלנו היום" : "Today we practiced"}</p>
                <div className="flex flex-wrap gap-2">
                  {render.reflection.practiced.map((p, i) => (
                    <span key={i} className="text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1" style={{ color: "var(--arbor-green-ink)", background: "var(--arbor-paper-elevated)" }}>
                      <Icon name="check" size={12} /> {p}
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <p className={aiLang === "he" ? "text-[13px] font-bold" : "text-[12px] uppercase tracking-widest font-bold"} style={{ color: "var(--arbor-green-ink)" }}>{aiLang === "he" ? "דברו על זה יחד" : "Talk about it together"}</p>
                {render.reflection.questions.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => setQuestionsChecked((state) => ({ ...state, [i]: !state[i] }))}
                    className="w-full text-start p-2.5 min-h-[44px] rounded-xl transition flex items-start gap-2"
                    style={questionsChecked[i]
                      ? { background: "var(--arbor-green-soft)", border: "1px solid rgba(52,178,119,0.30)", color: "var(--arbor-green-ink)" }
                      : { background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)", color: "var(--arbor-ink)" }}
                  >
                    {/* CR-01: explicit checked/unchecked pair so the white mark's fill is provable (same pixels as the ternary it replaces). */}
                    {questionsChecked[i]
                      ? <span className="mt-0.5 w-4 h-4 rounded flex items-center justify-center flex-shrink-0 text-white" style={{ background: "var(--arbor-clay)" }}><Icon name="check" size={12} /></span>
                      : <span className="mt-0.5 w-4 h-4 rounded flex-shrink-0" style={{ background: "var(--arbor-rule-strong)" }} aria-hidden="true" />}
                    <span dir="auto" className="text-xs">{q}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {!saved ? (
            <button
              onClick={finishJourney}
              disabled={finishing}
              className="w-full py-3 text-white font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 active:scale-[0.98]"
              style={{ background: T.gradientCta }}
            >
              <Icon name="emoji_events" size={16} /> {kidMode
                ? kidsStoriesText("journey.finish", aiLang)
                : aiLang === "he" ? `סיימו ושמרו את הסיפור של ${isolate(childProfile.name)}` : `Finish & save ${isolate(childProfile.name)}'s story`}
            </button>
          ) : kidMode ? (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="text-sm font-bold inline-flex items-center gap-2" style={{ color: "var(--arbor-green-ink)" }}>
                <Icon name="check" size={16} /> {kidsStoriesText("journey.saved", aiLang)}
              </span>
              <button type="button" onClick={exitJourney} className="touch-target min-h-[44px] rounded-xl px-4 text-sm font-black" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}>
                {kidsStoriesText("journey.backStories", aiLang)}
              </button>
            </div>
          ) : (
            <Receipt testId="journey-saved-receipt" tone="ink" strong className="flex justify-center">
              {savedOnShelf
                ? (aiLang === "he" ? "המסע הושלם — הסיפור נשמר והקומיקס על המדף" : "Journey complete — story saved and the comic is on the shelf")
                : (aiLang === "he" ? `המסע הושלם — נשמר לסיפור של ${isolate(childProfile.name)}` : `Journey complete — saved to ${isolate(childProfile.name)}'s story`)}
            </Receipt>
          )}
        </div>
      )}

      {!immersiveMode && renderNav()}
    </div>
  );

  // Kid Mode owns its own trap and Escape gate. Keep the child view inside
  // that subtree; only the parent view portals out of the transformed tab.
  // B-KID-53 polish: ONE full-screen control. The parent keeps it in the reader's
  // top row; Kid Mode has no top row (the overlay carries back + title), so the
  // control sits in the page's own meta row beside Read aloud.
  const immersiveButton = (
        <button
          ref={immersiveTriggerRef}
          onClick={() => setImmersive(true)}
          className="inline-flex items-center justify-center gap-1.5 text-sm font-bold px-2 min-h-[44px]"
          style={{ color: "var(--arbor-muted)", minWidth: "var(--touch-min)" }}
          aria-label={t("elev.stories.reader.immersive")}
        >
          <Icon name="fullscreen" size={16} /> <span className="hidden sm:inline">{t("elev.stories.reader.immersive")}</span>
        </button>
  );
  const immersiveDialog = (
        <div ref={dialogRef} tabIndex={-1} data-arbor-dialog-layer role="dialog" aria-modal="true" aria-label={render.title} className="fixed inset-0 z-[60] flex flex-col" style={{ background: "var(--arbor-paper)" }}>
          <div className="flex items-center justify-between px-6 py-4">
            <span className="text-xs font-bold tracking-wider uppercase" style={{ color: "var(--arbor-muted)" }}>{render.title}</span>
            <button onClick={kidNav ? requestClose : () => setImmersive(false)} className="touch-target" aria-label={t("aria.exitImmersive")} style={{ minWidth: "var(--touch-min)", minHeight: "var(--touch-min)", color: "var(--arbor-muted)" }}>
              <Icon name="close" size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto flex items-center justify-center px-6 py-8">
            <div className="max-w-3xl w-full">{playerBody(true)}</div>
          </div>
          <div className="px-6 py-5">{renderNav()}</div>
        </div>
  );

  // ── B-KID-76 (b): the Kid Mode reader is a picture book ─────────────────────
  // Full-bleed art on the top ~55 % (HeroScenePlayer layout="book"), the words
  // below at the kid scale, ONE big Next (56 px, full width) and a smaller
  // Back; the Decision page keeps its large stacked cards; the last beat's Next
  // is "The End" and opens the ending page: the cover, "The End", Read again /
  // My books — and reaching it marks the book read (finishJourney). No
  // Immersive control: the reader is already full-bleed. Parent reader below
  // is unchanged.
  if (kidMode) {
    const bookArt = storyCover(activeStory.id)?.src;
    const authoredCover = storyBookArt(kidTheme, activeStory.id)?.cover;
    // B-BOOK-26: no shared picture (B-BOOK-31 dropped the reference family's
    // cover) -> the book's title card with the child's OWN portrait, the shelf
    // tile's composition scaled up. On a short landscape screen the title
    // moves onto the facing page, leaving room for the same own portrait.
    // The title is visible once. A hero-less child: the complete card.
    const coverHero = heroAvatarUrl ? <HeroAvatar size={150} mood="wave" animate={false} ring={false} badge={false} decorative /> : undefined;
    const bookArtBox = (
      <div className={KID_BOOK_ART_CLASS} data-kid-book-art="" style={{ background: "var(--arbor-paper-deep)" }}>
        {authoredCover
          ? <StoryArtwork art={authoredCover} lang={renderLang} heroUrl={heroAvatarUrl ?? heroCameoUrl} heroName={childProfile.name?.split(" ")[0]} />
          : bookArt
          ? <img src={bookArt} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: storyCover(activeStory.id)?.objectPosition }} />
          : <KidBookTitleCard title={isolateNameIn(render.title || activeStory.title, childProfile.name?.split(" ")[0], renderLang)} pack={activeStory.pack} hero={coverHero} heroSize={162} titleSize={28} theme={kidTheme} />}
      </div>
    );
    const isLastBeat = !onCover && sceneIndex === scenes.length - 1;
    const toEnding = () => {
      setAtEnd(true);
      if (!saved) void finishJourney();
      kidSfx("finish"); // B-KID-94: the ONE finish sound
    };
    const readAgain = () => {
      setAtEnd(false);
      setChoiceId(undefined);
      setSceneIndex(0);
      setOnCover(canShowCover(activeStory.id));
    };
    const bigButton = { minBlockSize: 56, borderRadius: 16, fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: 20, border: "1px solid var(--studio-line)", cursor: "pointer" } as const;
    // B-KID-128: the page's controls sit under the words - on the wide spread
    // that is the text column beside the picture, never under a giant image.
    const bookNav = (
          <div className="flex items-stretch gap-3 px-5 pb-5 pt-4" data-kid-book-nav="">
            <button
              type="button"
              onClick={goBack}
              disabled={atFirstPage}
              aria-label={kidsStoriesText("journey.back", uiLang === "he" ? "he" : "en")}
              className="disabled:opacity-30"
              style={{ inlineSize: 48, minBlockSize: 48, alignSelf: "center", display: "grid", placeItems: "center", borderRadius: 999, background: "var(--studio-surface)", color: "var(--studio-graphite)", border: "1px solid var(--studio-line)", cursor: "pointer", flexShrink: 0 }}
            >
              <Icon name="chevron_left" size={24} style={uiLang === "he" ? { transform: "scaleX(-1)" } : undefined} />
            </button>
            {/* The Decision page moves on by its answers (a tap turns the
                page); a Next that cannot work until then is not shown. */}
            {(onCover || canAdvance) && <button
              type="button"
              onClick={isLastBeat ? toEnding : goNext}
              disabled={!onCover && !canAdvance}
              data-kid-book-next=""
              className="disabled:opacity-40"
              style={{ ...bigButton, flex: 1, background: "var(--studio-action)", color: "var(--studio-action-ink)" }}
            >
              {isLastBeat ? kidsStoriesText("journey.end", uiLang === "he" ? "he" : "en") : kidsStoriesText("journey.next", uiLang === "he" ? "he" : "en")}
            </button>}
          </div>
    );
    const bookSide = (
      <>
        {!onCover && <div className="px-5 pt-4" data-kid-book-choice-panel="">{renderChoices()}</div>}
        {bookNav}
      </>
    );
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-kid-book-reader="" data-kid-studio="" data-story-authored={authoredCover ? activeStory.id : undefined} dir={langDir(renderLang)} lang={renderLang} style={{ marginInline: -20, marginBlockStart: -24 }}>
        <AnimatePresence mode="wait" initial={false}>
          {atEnd ? (
            <motion.div key="kid-book-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-kid-book-ending="">
              {/* B-KID-94: the ONE finish moment — the hero cheers and the child
                  keeps this book's sticker (its cover, die-cut), earned once. */}
              <div className="pt-4" data-kid-book-ending-keepsake=""><KidFinishMoment childId={childProfile.id} kind="book" refId={activeStory.id} lang={uiLang === "he" ? "he" : "en"} /></div>
              <div className="flex flex-col items-center gap-4 px-5 pt-5 text-center" data-kid-book-ending-actions="">
                <p lang={uiLang === "he" ? "he" : "en"} dir={langDir(uiLang === "he" ? "he" : "en")} data-kid-book-end-title="" className="font-black" style={{ margin: 0, fontFamily: "var(--studio-font)", fontSize: 32, color: "var(--studio-graphite)" }}>{kidsStoriesText("journey.end", uiLang === "he" ? "he" : "en")}</p>
                <div className="flex w-full max-w-md flex-col gap-3">
                  <button type="button" onClick={readAgain} style={{ ...bigButton, background: "var(--studio-action)", color: "var(--studio-action-ink)" }}>{kidsStoriesText("reader.again", uiLang === "he" ? "he" : "en")}</button>
                  <button type="button" onClick={exitJourney} style={{ ...bigButton, background: "var(--studio-surface)", color: "var(--studio-graphite)" }}>{kidsStoriesText("kidBooks.title", uiLang === "he" ? "he" : "en")}</button>
                </div>
              </div>
            </motion.div>
          ) : onCover ? (
            <motion.div key="kid-book-cover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-kid-book-cover="" className={KID_BOOK_SPREAD_CLASS}>
              {bookArtBox}
              <div className={KID_BOOK_SIDE_CLASS}>
              <p lang={renderLang} dir={langDir(renderLang)} data-kid-book-title="" data-kid-book-fallback-title={!bookArt ? "" : undefined} className="font-black px-5 pt-4 text-center" style={{ margin: 0, fontFamily: "var(--studio-font)", fontSize: 26, lineHeight: 1.2, color: "var(--studio-graphite)" }}>{isolateNameIn(render.title || activeStory.title, childProfile.name?.split(" ")[0], renderLang)}</p>
              {bookSide}
              </div>
            </motion.div>
          ) : displayScene ? (
            <motion.div key={`kid-book-${displayScene.beatId}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <HeroScenePlayer
                layout="book"
                scene={displayScene}
                storyId={activeStory.id}
                seed={`${activeStory.id}-${displayScene.beatId}-${childProfile.name}`}
                beatNumber={sceneIndex + 1}
                beatTotal={activeStory.beats.length}
                cameoUrl={heroCameoUrl}
                heroAvatarUrl={heroAvatarUrl}
                heroAvatarStyle={heroAvatarStyle}
                heroName={childProfile.name?.split(" ")[0]}
                childIdentity={childProfile.id}
                childId={childProfile.id}
                fallbackArtUrl={storyCover(activeStory.id)?.src}
                fallbackArtHasHero={storyCover(activeStory.id)?.hasHero ?? false}
                authoredArt={storyPageArt(kidTheme, activeStory.id, displayScene.beatId)}
                textLang={renderLang}
                aside={bookSide}
                decision={isDecision && !choiceId}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
      {/* B-KID-53 polish: Kid Mode has no reader top row (the overlay carries
          back + title; full screen sits in the page meta row). */}
      {!kidMode && (
      <div className="flex items-center justify-between">
        {/* §3f row 4 — these two measured 20 px and 16 px tall: the way out of a
            story and the way into full screen, both under the touch floor. Both
            now clear 44 px, and both are keyed (they were English literals). */}
        {!kidMode && (<button
          onClick={exitJourney}
          className="inline-flex items-center gap-1.5 text-sm font-bold px-2 min-h-[44px]"
          style={{ color: "var(--arbor-muted)" }}
        >
          {/* R2: the child's way out of a book is not "All journeys" — that is
              the parent's word for a catalogue. Kid Mode gets the kid-register
              line it already has; the parent door keeps its own. */}
          <Icon name="arrow_back" size={16} style={uiLang === "he" ? { transform: "scaleX(-1)" } : undefined} />{" "}
          {kidMode ? kidsStoriesText("journey.backStories", aiLang) : t("elev.stories.reader.back")}
        </button>)}
        {!kidMode && <span className="text-sm font-extrabold" style={{ color: "var(--arbor-ink)" }}>{render.title}</span>}
        <div className="flex items-center gap-1">
          {!kidMode && (
            <button
              type="button"
              data-testid="stories-rewrite"
              onClick={() => { void rewriteStory(); }}
              disabled={rewriting}
              aria-busy={rewriting || undefined}
              className="inline-flex items-center text-sm font-bold px-2 min-h-[44px] disabled:opacity-50"
              style={{ color: "var(--arbor-muted)" }}
            >
              {t("elev.stories.reader.rewrite")}
            </button>
          )}
          {immersiveButton}
        </div>
      </div>
      )}

      <div className="rounded-3xl p-6 md:p-8" style={{ background: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-rule)", boxShadow: "var(--shadow-md)" }}>
        {playerBody(false)}
      </div>

      {/* Immersive fullscreen overlay */}
      {immersive && (kidNav ? createPortal(
        <div className="arbor-app arbor-parent" style={{ display: "contents" }}>{immersiveDialog}</div>, document.body,
      ) : immersiveDialog)}
    </motion.div>
  );
}
