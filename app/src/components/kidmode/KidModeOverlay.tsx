/**
 * Kid Mode Overlay (AP-048; KS3-I A8/A9).
 *
 * Full-screen child surface. The DEFAULT view is the Studio home: the Kids Studio
 * 3.0 valley (Studio3Home), or the 2.0 home (StudioHome) on a device that opted out
 * with ?studio3=0. Its doors open the Studio views (rooms, Chaos Garage, worlds,
 * games, My creations, the quest) and the existing child surfaces, re-shelled,
 * never forked: HeroJourneyTab (My books) and PracticeHubTab (the arcade). The
 * home's offline warm-up (useKidOfflineWarmup) runs while it is the mounted view.
 *
 * Navigation: ONE Back router for both homes (studio3Origin): a door records
 * where it was opened from, and the bar's Back goes there and says so.
 *
 * Parent gate: hold-to-exit button (3 s hold), on the home's header and on the
 * surface back-bar. Pure friction — no PIN, no Firestore call, no
 * child-data mutation on enter OR exit. Escape is blocked; focus is trapped
 * for real (KID-2): while open, every sibling of the Kid Mode layers in the
 * Shell mount node is made inert + aria-hidden via shieldShellSiblings, so
 * Tab can never walk focus into the invisible parent shell.
 *
 * Styling: TOKEN-ONLY (var(--arbor-*), zero raw hex), RTL-safe (logical CSS
 * properties), scoped under `.arbor-play` for the child type scale.
 */
import React, { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, Sticker } from "lucide-react";
import type { PicnicBookmark } from "./studioV2/studio3/moonPicnic";
import { useKidMode } from "./KidModeContext";
import { shieldShellSiblings } from "./kidModeShield";
import { trapTabKey, type TrapRoot } from "./kidModeFocusTrap";
import { readKidModeState, writeKidModeState } from "../../lib/kidModeGate";
import { markGameDoor } from "../../lib/gameSittings";
import { KidStageFallback } from "./KidStageFallback";
import { useKidSurfaceTitle } from "./kidSurfaceTitle";
import { useLanguage } from "../../context/LanguageContext";

import { HoldExitButton } from "./HoldExitButton";
import { KidErrorBoundary } from "./KidErrorBoundary";
import { ArborMascot } from "../ui/ArborMascot";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { studioActivity, studioActivityFits, studioSurfaceFor, STUDIO_V2_WORLDS, type StudioActivityId, type StudioWorldId } from "./studioV2/studioCatalog";
import { useKidOfflineWarmup } from "./useKidOfflineWarmup";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { studioCopy } from "./studioV2/studioCopy";
import { KidSoundToggle } from "./kidReadAloud";
import { closeKidAudio, kidAudioVisibility, kidHush, setKidAudioChild } from "./audio/kidAudio";
import { installKidVoiceUnlock } from "../../lib/kidVoicePlayer";
import { hydrateHeroRenders } from "../../lib/heroRenderStore";
import { setKidHome, useKidStage, useKidSurfaceBack } from "./kidChrome";
import { KidStage } from "./KidStage";
import "./studioV2/studioBar.css";
import { kidStageFor } from "./kidStageArt";
import { KID_WORLD_NAME_KEY, SNEAK_FREEZE_WORLD, flaggedWorldNameKey, sneakFreezeFlagOn, type KidSurface } from "./kidWorlds";
import { studio3FlagOn } from "./studioV2/studio3/studio3Flag";
import { valleyGame, valleyGamesFor } from "./studioV2/games/valley/valleyGames";
import { isStudio3Room, STUDIO3_ROOMS } from "./studioV2/studio3/studio3Rooms";
import type { BookLabel } from "../../lib/library/types";
import { STAGE_START, isStageScene, readStageDraft, stageKitProps, stageWithBook, stageWithMoment, stageWithScene, storyStageCopy, writeStageDraft, type StageScene } from "./studioV2/studio3/storyStageModel";
import type { StageDoor } from "./studioV2/studio3/stageHandoff";
import { studio3Copy } from "./studioV2/studio3/studio3Copy";
import { beginKidSession, currentKidSession, finishHandover, noteKidPlace, openRooms } from "./kidSession";
import { KidGoodbye, KidHandover, KidSessionSun, useKidSessionClock } from "./KidSessionChrome";
import { ALL_GAMES_SHEET, MAKE_SHEET, backToLabel, bookMomentOrigin, boatMomentReturn, decodeOrigin, encodeOrigin, originFrom, originName, originTarget, originWords, studio3BackOrigin, type StudioOrigin } from "./studioV2/studio3/studio3Origin";
import { launchValleyBookMission, valleyBookCopy, valleyBookHandoff } from "./studioV2/missions/book/valleyBook";
import { roomAllowsActivity, roomAllowsView } from "./studioV2/studio3/studioAccess";

// ── EXISTING surfaces — imported unchanged, never forked ──────────────────────
const StudioHome = lazy(() => import("./studioV2/StudioHome"));
const StudioWorld = lazy(() => import("./studioV2/StudioWorld"));
const StudioGame = lazy(() => import("./studioV2/StudioGame"));
const StudioCollection = lazy(() => import("./studioV2/StudioCollection"));
const StudioQuest = lazy(() => import("./studioV2/StudioQuest"));
// Kids Studio 3.0 (flag studio3, ON by default since 2 Dec 2026; ?studio3=0 opts a device out): the playable valley, its rooms and Chaos Garage.
const HoopHop = lazy(() => import("./studioV2/games/valley/HoopHop"));
const BloomBrook = lazy(() => import("./studioV2/games/valley/BloomBrook"));
const StarStitch = lazy(() => import("./studioV2/games/valley/StarStitch"));
const WoolRun = lazy(() => import("./studioV2/games/valley/WoolRun"));
const shortGames = { "hoop-hop": HoopHop, "bloom-brook": BloomBrook, "star-stitch": StarStitch, "wool-run": WoolRun };
const Studio3Home = lazy(() => import("./studioV2/studio3/Studio3Home"));
const Studio3Room = lazy(() => import("./studioV2/studio3/Studio3Room"));
const ChaosGarage = lazy(() => import("./studioV2/studio3/ChaosGarage"));
const StoryStage = lazy(() => import("./studioV2/studio3/StoryStage"));
const HeroJourneyTab = lazy(() => import("../tabs/HeroJourneyTab"));
const PracticeHubTab = lazy(() => import("../practice/PracticeHubTab"));
const FeelingsLabTab = lazy(() => import("../practice/FeelingsLabTab"));
const KidComicsShelf = lazy(() => import("./KidComicsShelf"));
// B-GAME-07b: the G0 proof game — its chunk loads only when the flagged tile opens it.
const SneakFreeze = lazy(() => import("./games/sneakFreeze/SneakFreeze"));
// B-BOOK release: a library book (lib/library) open full screen over the shell.
const KidBookReaderView = lazy(() => import("./KidBookReaderView"));

// KID-1: labels are i18n keys (kid.* namespace) resolved with t() at render.
const SURFACE_META: Record<KidSurface, { labelKey: string; Comp?: React.ComponentType }> = {
  // B-KID-85: the story surface IS the kid library ("My books").
  journeys: { labelKey: "kidBooks.title", Comp: HeroJourneyTab },
  arcade: { labelKey: "kid.surface.arcade", Comp: PracticeHubTab },
  feelings: { labelKey: "kid.surface.feelings", Comp: FeelingsLabTab },
  comics: { labelKey: "elev.kids.comics.title" },
};

type LegacyView = "home" | KidSurface;
export type StudioView = "studio-world" | "studio-game" | "studio-collection" | "studio-quest" | "studio-room" | "studio-garage" | "studio-stage";
type View = LegacyView | StudioView;
/** KS-05 joins (A2-09): the theatre's game the stage's "Watch a story" opens (the Story room's own record). */
const STAGE_WATCH = (() => { const t = STUDIO3_ROOMS.story.find((s) => s.target.kind === "storyStage")?.target; return t?.kind === "storyStage" ? t.watch : null; })();
const isStudioView = (view: string): view is StudioView => ["studio-world", "studio-game", "studio-collection", "studio-quest", "studio-room", "studio-garage", "studio-stage"].includes(view);
/** KS3-I A8: a saved view restores only if a child door opens it today (the home, a Studio view,
 *  the arcade, My books). Retired doors (comics, feelings) land on the home. */
export function restoredKidView(view?: string, worldId?: string | null): View {
  if (view === "studio-world") return STUDIO_V2_WORLDS.includes(worldId as StudioWorldId) ? view : "home";
  if (view === "studio-game" && valleyGame(worldId)) return studio3FlagOn() ? view : "home";
  if (view === "studio-game") return worldId ? studioSurfaceFor(worldId) ?? "home" : "home";
  if (view === "studio-collection" || view === "studio-quest") return view;
  // Kids Studio 3.0: a room or the garage restores only while the device keeps the switch on.
  if (view === "studio-room") return studio3FlagOn() && isStudio3Room(worldId) ? view : "home";
  if (view === "studio-garage" || view === "studio-stage") return studio3FlagOn() ? view : "home";
  return view === "arcade" || view === "journeys" ? view : "home";
}

/** The home's offline warm-up (KS3-I A8), mounted only while the home is the view. */
function KidOfflineWarmup() {
  useKidOfflineWarmup(true);
  return null;
}

/** B-KID-74 (Fable render, 5 Oct): the ONE top bar names where the child is.
 *  Inside the arcade view with a world open, the title is that world's kid
 *  name, read from the overlay's own state (the world id the home tile
 *  passed) — never the surface label "Playbank", and never dependent on the
 *  world's chunk having mounted. Otherwise the surface's own title (a story
 *  sets it) or the surface label. Pure, so a test reads the home-tile path. */
export function kidBarTitle(
  view: LegacyView,
  arcadeWorldId: string | null,
  surfaceTitle: string | null,
  t: (key: string) => string,
): string | null {
  if (view === "home") return null;
  const worldKey = view === "arcade" && arcadeWorldId ? KID_WORLD_NAME_KEY[arcadeWorldId] ?? flaggedWorldNameKey(arcadeWorldId) : undefined;
  if (worldKey) return t(worldKey);
  return surfaceTitle ?? t(SURFACE_META[view].labelKey);
}

/** B-KID-74 (Fable render, 5 Oct): exactly ONE kid view is mounted at a time
 *  (home | library | reader | one world). The content area is a single keyed
 *  node with an enter-only fade — no exit animation, so no AnimatePresence
 *  keeps a left view (and its world's timers, audio and streams) alive under
 *  the new one. A changed key unmounts the old view in the same commit. */
export function kidViewKey(view: View, arcadeWorldId: string | null): string {
  return view === "arcade" || view === "studio-world" || view === "studio-game" || view === "studio-room" ? `${view}:${arcadeWorldId ?? ""}` : view;
}

/** Where the content scroll lands on arrival: the home RESTORES the position
 *  the child left it at (the tree itself is not kept alive); every other view
 *  arrives at the top. */
export function arrivalScrollTop(view: View, savedHomeScroll: number): number {
  return view === "home" ? Math.max(0, savedHomeScroll) : 0;
}

/** W11 (13 Dec 2026): on a phone held upright (KID_BAR_TITLE_FIT_MEDIA, the bar's 440 px rules in
 *  studioBar.css) a place's long name, e.g. the Hebrew Toybox "בלגן בארגז הצעצועים" at 375 px,
 *  took a second line in the bar. Its type now steps down half a pixel at a time, only as far as
 *  needed for one line and never under KID_BAR_TITLE_MIN_PX, through one custom property that only
 *  that query reads; the name, the bar's height and its 48 px buttons are unchanged. A name that
 *  still needs two lines at the floor keeps them (the bar's existing rule). Tablets and desktop never
 *  match the query: nothing is set there. Returns the size it set, or null. */
export const KID_BAR_TITLE_FIT_MEDIA = "(max-width:440px)";
export const KID_BAR_TITLE_MIN_PX = 14;
export function fitKidBarTitle(el: HTMLElement, win: Pick<Window, "matchMedia" | "getComputedStyle"> = window): number | null {
  // The size changes at once: a transition (even reduced motion's 0.01 ms) would leave the old
  // size in place while the lines are counted.
  el.style.setProperty("transition-property", "none", "important");
  el.removeAttribute("data-kid-bar-title-fit");
  el.style.removeProperty("--kid-bar-title-fit");
  if (!win.matchMedia?.(KID_BAR_TITLE_FIT_MEDIA).matches) return null;
  const base = parseFloat(win.getComputedStyle(el).fontSize);
  if (!(base > KID_BAR_TITLE_MIN_PX) || kidBarTitleLines(el) <= 1) return null;
  let px = base;
  while (px > KID_BAR_TITLE_MIN_PX) {
    px = Math.max(KID_BAR_TITLE_MIN_PX, px - 0.5);
    el.setAttribute("data-kid-bar-title-fit", "");
    el.style.setProperty("--kid-bar-title-fit", `${px}px`);
    if (kidBarTitleLines(el) <= 1) break;
  }
  return px;
}
/** How many lines the bar title's text takes (its text boxes' distinct tops). */
function kidBarTitleLines(el: HTMLElement): number {
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  return new Set(Array.from(range.getClientRects()).filter((r) => r.width > 1).map((r) => Math.round(r.top))).size;
}

/** B-GAME-07c: Sneak & Freeze's bar title on one line (step-down token, capped by the viewport). */
const SNEAK_BAR_TITLE: React.CSSProperties = { fontSize: "min(var(--kid-t-say), 4.6vw)", WebkitLineClamp: 1, whiteSpace: "nowrap" };
/** B-GAME-06b: in Sneak & Freeze (fullBleed) the bar is TRANSPARENT over the
 *  scene: no white slab — the Home toy at the start edge, Sound + the
 *  grown-ups exit at the end edge float as toy buttons with their own soft
 *  shadows (index.css `[data-kid-bar-float]`); the scene runs to the top edge
 *  under them; the bar's empty middle lets presses through to the stage.
 *  Every other view's bar is unchanged. */
const SNEAK_BAR_FLOAT: React.CSSProperties = { position: "absolute", insetBlockStart: 0, insetInline: 0, zIndex: 2, background: "transparent", borderBottom: "none", boxShadow: "none", paddingBlockStart: "max(10px, env(safe-area-inset-top))", pointerEvents: "none" };
/** The title stays for screen readers; nothing of it paints over the scene. */
const SNEAK_BAR_TITLE_UNSEEN: React.CSSProperties = { clipPath: "inset(50%)", pointerEvents: "none" };
/** The Home toy: a round paper button with its own shadow. */
const SNEAK_BAR_HOME: React.CSSProperties = { background: "var(--arbor-paper-elevated)", border: "2px solid var(--arbor-rule-strong)", borderRadius: 999, minHeight: "52px", minWidth: "52px" };

export default function KidModeOverlay() {
  const { isKidModeOpen, closeKidMode } = useKidMode();
  const { childProfile } = useArbor();
  const { user } = useAuth();
  const stageOwner = user?.uid ?? null;
  const scopeKey = JSON.stringify([user?.uid ?? "local-sandbox", childProfile.id]);
  const { t, uiLang } = useLanguage();
  const surfaceTitle = useKidSurfaceTitle();
  // KID-LOCK LEAK 1: rehydrate the surface in view from the persisted state so
  // a reload lands the child on the SAME kid surface (validated against
  // SURFACE_META — a stale/garbage view degrades to the home dashboard).
  const [view, setView] = useState<View>(() => {
    const p = readKidModeState();
    return p.open ? restoredKidView(p.view, p.worldId) : "home";
  });
  // KID-4: when a dashboard game tile opens the arcade, it names the HeroArcade
  // world to pre-select so the tile's title appears verbatim on arrival.
  // OBJ-KID-05: the same channel carries the quest banner's story id into the
  // journeys surface, so "Today's adventure" opens ONE story, not the catalogue.
  // It is persisted under the existing `worldId` field (device-local UI state).
  const [arcadeWorldId, setArcadeWorldId] = useState<string | null>(() => {
    const p = readKidModeState();
    return p.open ? p.worldId ?? null : null;
  });
  // Kids Studio 3.0 (Stream C): the ONE origin record — where the open game, garage, My books or
  // arcade world was opened from. It drives the bar's Back target and label and the finish card.
  const [origin, setOrigin] = useState<StudioOrigin | null>(() => {
    const p = readKidModeState();
    return p.open ? decodeOrigin(p.origin) : null;
  });
  const studio3On = studio3FlagOn();
  const { session: kidSession, left: timeLeftNow, done: timeUp } = useKidSessionClock(isKidModeOpen);
  useEffect(() => { if (timeUp) kidHush(); }, [timeUp]);
  const rooms = openRooms(childProfile, kidSession?.childId === childProfile.id ? kidSession.rooms : null, uiLang === "he" ? "he" : "en");
  // Recheck the requested destination before mounting a lazy game, including a restored
  // short game. Both catalogues use the same parent-selected rooms as the Valley.
  const offeredGames = studio3On ? valleyGamesFor(childProfile, rooms) : [];
  const shortGame = view === "studio-game" ? valleyGame(arcadeWorldId) : undefined;
  const ShortGame = shortGame && offeredGames.includes(shortGame) ? shortGames[shortGame.id] : null;
  const viewAllowed = (!studio3On || roomAllowsView(view, arcadeWorldId, rooms, childProfile))
    && (view !== "studio-game" || (shortGame ? !!ShortGame : !!arcadeWorldId && studioActivityFits(
      arcadeWorldId, childProfile, uiLang === "he" ? "he" : "en", undefined, { sneakEnabled: sneakFreezeFlagOn() },
    )));
  // A stale saved surface must never mount, start a sound or count as a visit.
  useLayoutEffect(() => {
    if (!viewAllowed) { setArcadeWorldId(null); setOrigin(null); setView("home"); }
  }, [viewAllowed]);
  /** The place the child is standing in now: what a door opened from here records as its origin. */
  // On the home it is the valley: the All games sheet's tiles pass their own origin (the sheet's
  // open state lives in the home), so a door opened after the sheet closed never reopens it.
  const here = () => (view === "home" ? { kind: "valley" as const } : originFrom(view, arcadeWorldId));
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  // B-KID-74: the home's scroll position, recorded while the home is the
  // mounted view and restored when the child comes back to it.
  const homeScrollRef = useRef(0);

  // B-KID-124: every tap of a book is a fresh pin (the same book tapped again
  // after Home opens again even if the reader tab stayed mounted).
  const [pinNonce, setPinNonce] = useState(0);
  // B-BOOK release: the library book open over the shell (device-local UI state;
  // its close toy is the one way back, to the kid home).
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  // B-BOOK-46: Together is set only by the door that opened Kid Mode with a
  // book (openKidMode({ book, together })); a child's own tap reads alone.
  const [readTogether, setReadTogether] = useState(false);
  useEffect(() => {
    if (!isKidModeOpen) { setOpenBookId(null); setReadTogether(false); }
  }, [isKidModeOpen]);
  const openSurface = (s: KidSurface, worldId?: string, from: StudioOrigin | null = null) => {
    setOrigin(from);
    setArcadeWorldId(worldId ?? null);
    setPinNonce((n) => n + 1);
    setView(s);
  };

  const openStudio = (next: StudioView, id?: string, from: StudioOrigin | null = null) => {
    if (studio3On && !roomAllowsView(next, id ?? null, rooms, childProfile)) return;
    setOrigin(from); setArcadeWorldId(id ?? null); setView(next);
  };
  /** A door opened from the All games sheet passes its own origin; any other door records here. */
  const openActivity = (id: StudioActivityId, from: StudioOrigin = here()) => {
    if (studio3On && !roomAllowsActivity(id, rooms, childProfile)) return;
    if (!studioActivityFits(id, childProfile, uiLang === "he" ? "he" : "en", undefined, { sneakEnabled: sneakFreezeFlagOn() })) return;
    if (studioSurfaceFor(id) === "arcade") openSurface("arcade", id, from);
    else openStudio("studio-game", id, from);
  };
  const [returnStoryId, setReturnStoryId] = useState<string>();
  useEffect(() => {
    if (!isKidModeOpen || (view !== "journeys" && view !== "studio-collection")) setReturnStoryId(undefined);
  }, [view, isKidModeOpen]);
  const openBooks = () => openSurface("journeys", undefined, here());
  const openGarage = (secret?: boolean, from: StudioOrigin = here()) => openStudio("studio-garage", secret ? "secret" : undefined, from);
  // KS3-I A9: ONE Back router for both homes. Inside an open book, Back first closes the book
  // (My books); otherwise it goes to the recorded origin (studio3Origin), on 2.0 a game with no
  // record goes to its world.
  const surfaceBack = useKidSurfaceBack();
  // A keepsake opened directly from Mine returns there in one step.
  const bookBack = view === "journeys" && !(returnStoryId && origin?.kind === "collection") ? surfaceBack : null;
  const backOrigin = studio3BackOrigin(view, arcadeWorldId, origin, { rooms: studio3On, child: childProfile });
  // Story Stage's "Back to the books" pill is true only when the child arrived on the stage from
  // My books (a book opened on the stage, then Back); any other arrival names the real origin.
  const [stageFromBooks, setStageFromBooks] = useState(false);
  // KS-05 joins (A2-09): the book whose "Play this moment" opened the stage; the stage's "Back to the
  // book" opens it again (Read → Play → Make → Return). It rides along while the child plays from the
  // stage (a puppet, a story) and is forgotten anywhere else.
  // The book's title (EN and HE) rides with it: the stage's guide names the book as its moment arrives.
  const [stageBook, setStageBook] = useState<{ id: string; title: BookLabel } | null>(null);
  // The place the stage itself was opened from, kept while the child plays from the stage (a puppet,
  // a story, the Paper Boat), so a return to the stage (Back, or the boat's Play this moment) still
  // goes back where the stage did.
  const stageFrom = useRef<StudioOrigin | null>(null);
  // Each "Play this moment" is a fresh arrival: the stage under a reopened book mounts again and
  // reads the moment (its piece, or the book's name) instead of keeping the line it had.
  const [stageArrival, setStageArrival] = useState(0);
  useEffect(() => {
    if (view === "studio-stage") stageFrom.current = origin?.kind === "stage" ? null : origin;
    else if (view !== "studio-game") { setStageBook(null); stageFrom.current = null; }
  }, [view, origin]);
  // The Story Theater scene the child last played from the stage: Back puts it on the stage.
  const theatreScene = useRef<StageScene | null>(null);
  useEffect(() => { theatreScene.current = null; }, [view, arcadeWorldId]);
  // Restore the tile only on the return trip. Nothing is written to the family profile.
  const [returnTile, setReturnTile] = useState<string | null>(null);
  const studioBack = () => {
    if (bookBack) { bookBack(); return; }
    const target = originTarget(backOrigin);
    if (studio3On && !roomAllowsView(target.view, target.id, rooms, childProfile)) {
      setOrigin(null); setArcadeWorldId(null); setView("home"); return;
    }
    if (target.view === "studio-stage" && theatreScene.current) {
      writeStageDraft(childProfile.id, stageWithScene(readStageDraft(childProfile.id, stageOwner) ?? STAGE_START, theatreScene.current), stageOwner);
      theatreScene.current = null;
    }
    setStageFromBooks(view === "journeys" && target.view === "studio-stage");
    // Back onto the stage from a game played from it: the stage keeps its own origin.
    setOrigin(target.view === "studio-stage" && view === "studio-game" ? stageFrom.current : null);
    setReturnTile(target.view === "home" && (target.id === ALL_GAMES_SHEET || target.id === MAKE_SHEET)
      ? (view === "studio-garage" ? "chaos-garage" : arcadeWorldId) : null);
    setArcadeWorldId(target.id);
    setView(target.view);
  };
  // The valley is the start of every trip: arriving there forgets the last one.
  useEffect(() => { if (view === "home") setOrigin(null); }, [view]);
  // KS3-I A7: the valley's greeting is spoken once per visit (a Kid Mode sitting for one child), not
  // on every return to the valley: Studio3Home unmounts on each view change, so the guard lives here.
  const homeGreetedRef = useRef(false);
  const picnic = useRef<PicnicBookmark["current"]>(null);
  // KS-Studio §2–3: this sitting began with Sprout's hand-over, so the valley's header is "Where to?".
  const [handedOver, setHandedOver] = useState(false);
  const priorScope = useRef(scopeKey);
  useLayoutEffect(() => {
    if (priorScope.current === scopeKey) return;
    priorScope.current = scopeKey;
    theatreScene.current = null; stageFrom.current = null;
    setStageBook(null); setStageFromBooks(false);
    setReturnStoryId(undefined);
    setReturnTile(null);
    setOpenBookId(null); setArcadeWorldId(null); setOrigin(null); setView("home");
    homeScrollRef.current = 0; homeGreetedRef.current = false; picnic.current = null; setHandedOver(false); kidHush();
  }, [scopeKey]);
  // On a real closed→open transition, arrive where the door asked
  // (B-KID-11: openKidMode({view, worldId}) persisted it a tick ago), validated
  // against SURFACE_META — anything else is the home dashboard. A rehydrated
  // mount (already open) keeps the persisted view instead of snapping back home.
  const wasOpenRef = useRef(isKidModeOpen);
  useEffect(() => {
    if (isKidModeOpen && !wasOpenRef.current) {
      homeScrollRef.current = 0; homeGreetedRef.current = false; picnic.current = null;
      setReturnTile(null);
      // KS-Studio: the sitting the parent planned in the sheet (or an open-ended one from any other door).
      // Sprout's hand-over says hello, so the valley does not say it again this visit.
      const handover = beginKidSession(childProfile.id).handover;
      homeGreetedRef.current = handover;
      setHandedOver(handover);
      const p = readKidModeState();
      const asked = restoredKidView(p.view, p.worldId);
      // B-GAME-18: a grown-up's door landed on a game — that sitting is prompted.
      if ((asked === "studio-game" || asked === "arcade") && p.worldId) markGameDoor(p.worldId);
      setView(asked);
      setArcadeWorldId(asked === "home" ? null : p.worldId ?? null);
      setOrigin(asked === "home" ? null : decodeOrigin(p.origin));
      if (p.book) { setOpenBookId(p.book); setReadTogether(p.together === true); }
    }
    // A reload while open keeps its sitting; one from before sittings existed starts open-ended.
    else if (isKidModeOpen && !currentKidSession()) beginKidSession(childProfile.id);
    wasOpenRef.current = isKidModeOpen;
  }, [isKidModeOpen]); // eslint-disable-line react-hooks/exhaustive-deps -- the transition, not the child

  // B-KID-74: a game's finish screen offers Home through the ONE overlay home.
  useEffect(() => {
    if (!isKidModeOpen) return;
    setKidHome(() => setView("home"));
    return () => setKidHome(null);
  }, [isKidModeOpen]);

  // B-KID-73: the ONE kid audio bus lives while Kid Mode is open — the active
  // child's Sound setting gates every effect; a hidden tab pauses it; closing
  // Kid Mode closes the shared AudioContext and stops the voice.
  useEffect(() => {
    if (!isKidModeOpen) return;
    setKidAudioChild(childProfile.id);
    // B-KID-127: warm the child's kept stories so a tapped book opens on them.
    void hydrateHeroRenders(childProfile.id);
    // iOS: the child's first tap blesses the reused voice channels, so a book
    // page's narration can start after the turn without a gesture of its own.
    const uninstallVoiceUnlock = installKidVoiceUnlock();
    const onVisibility = () => kidAudioVisibility(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      uninstallVoiceUnlock();
      document.removeEventListener("visibilitychange", onVisibility);
      closeKidAudio();
    };
  }, [isKidModeOpen, childProfile.id]);
  // Navigation cancels whatever was being said (the next view speaks its own).
  useEffect(() => { kidHush(); }, [view, arcadeWorldId]);
  // KS-Studio §3–4: the sitting's clock (active time only) and the places the child opened. A place
  // is a room, the garage, a game, a world or a book shelf; My creations and the quest are not.
  useEffect(() => {
    if (!isKidModeOpen || !viewAllowed || view === "home" || view === "studio-collection" || view === "studio-quest") return;
    noteKidPlace(kidViewKey(view, arcadeWorldId));
  }, [isKidModeOpen, viewAllowed, view, arcadeWorldId]);

  // KID-LOCK LEAK 1: persist the current kid surface while open, so the next
  // reload restores it. Device-local UI state only — no child data.
  useEffect(() => {
    if (!isKidModeOpen || !viewAllowed) return;
    writeKidModeState({ open: true, view, worldId: arcadeWorldId, origin: origin ? encodeOrigin(origin) : null });
  }, [isKidModeOpen, viewAllowed, view, arcadeWorldId, origin]);

  // Each destination owns a fresh top-of-page arrival; the home restores where
  // the child left it (B-KID-74). The content div is the actual scroll
  // container, so set it after the next view mounts rather than relying on
  // window.scrollTo.
  useEffect(() => {
    if (!isKidModeOpen) return;
    const frame = window.requestAnimationFrame(() => {
      if (!contentRef.current) return;
      contentRef.current.scrollTop = arrivalScrollTop(view, homeScrollRef.current);
      contentRef.current.scrollLeft = 0;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isKidModeOpen, view, arcadeWorldId]);

  // Block Escape inside Kid Mode — a child must not press Escape to exit. The
  // parent gate (hold button) is the only way out. Install all three lock
  // boundaries in the layout phase: a persisted-open reload already paints
  // the Kid surface on its first frame, before passive effects can run.
  useLayoutEffect(() => {
    if (!isKidModeOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [isKidModeOpen]);

  // KID-2 + KID-LOCK LEAK 6: the keyboard half of the lock. Pointer events are
  // swallowed by the backdrop, but Tab could still walk focus into invisible
  // parent-shell controls (nav, capture, settings, sign-out) behind the
  // overlay. While Kid Mode is open, every sibling of the Kid Mode layers
  // inside the Shell mount node is made inert + aria-hidden
  // (shieldShellSiblings) — and a MutationObserver re-runs the shield whenever
  // the mount node's children change, so LATE-mounting siblings (e.g. a
  // lazily loaded sheet) get inerted too instead of staying tabbable behind
  // a one-shot snapshot. The cleanup restores the shell exactly on close.
  useLayoutEffect(() => {
    if (!isKidModeOpen) return;
    const parent = overlayRef.current?.parentElement;
    if (!parent) return;
    let undo = shieldShellSiblings(Array.from(parent.children));
    const observer = new MutationObserver(() => {
      // Re-snapshot: restore, then shield the CURRENT sibling set. Attribute
      // mutations are not observed (childList only), so this never loops.
      undo();
      undo = shieldShellSiblings(Array.from(parent.children));
    });
    observer.observe(parent, { childList: true });
    return () => {
      observer.disconnect();
      undo();
    };
  }, [isKidModeOpen]);

  // KID-LOCK LEAK 6: real focus trap. The shield covers .arbor-app siblings,
  // but body portals (Modal, toast container) live OUTSIDE the shield. Owning
  // Tab at document capture makes focus wrap within the overlay subtree and
  // recaptures any focus that escaped into a portal — no enumeration of
  // portal classes needed. Escape stays blocked by the capture above.
  useLayoutEffect(() => {
    if (!isKidModeOpen) return;
    const onTab = (e: KeyboardEvent) => {
      const root = overlayRef.current;
      if (!root) return;
      trapTabKey(e, root as unknown as TrapRoot, document.activeElement);
    };
    document.addEventListener("keydown", onTab, true);
    return () => document.removeEventListener("keydown", onTab, true);
  }, [isKidModeOpen]);

  const surface = view === "home" || isStudioView(view) ? null : SURFACE_META[view];
  const studio = studioCopy(uiLang === "he" ? "he" : "en");
  const activity = arcadeWorldId ? studioActivity(arcadeWorldId) : undefined;
  const studioOpen = view === "home" || isStudioView(view);
  const studioSkin = studioOpen || view === "arcade" || view === "journeys";
  // B-KID-133 (D-01): navy behind a stage, so a slow stage image never flashes white.
  // The v30 Studio sits on its own pearl, so no navy band frames it (DESIGN.md §Kid register).
  const kidCanvas = studioSkin ? "var(--studio-pearl, var(--arbor-paper-elevated))" : "var(--arbor-ink)";
  const s3 = studio3Copy(uiLang === "he" ? "he" : "en");
  const barTitle = view === "studio-room" ? (isStudio3Room(arcadeWorldId) ? s3.rooms[arcadeWorldId].title : studio.invitation)
    : view === "studio-garage" ? s3.garage.title
    : view === "studio-stage" ? storyStageCopy(uiLang === "he" ? "he" : "en").title
    : view === "studio-world" ? studio.worlds[arcadeWorldId as StudioWorldId]?.title
    : ShortGame && shortGame ? shortGame.title[uiLang === "he" ? "he" : "en"]
    : view === "studio-game" ? activity ? studio.activities[activity.id].title : studio.invitation
    : view === "studio-collection" ? studio.collection
    : view === "studio-quest" ? studio.questTitle
    : kidBarTitle(view, arcadeWorldId, surfaceTitle, t);
  // B-KID-133 (D-01): the lit stage behind the view — the view's own picture
  // (a mounted game/book page may name a more exact one via setKidStage).
  const stageOverride = useKidStage();
  const stageScene = stageOverride ?? kidStageFor(view, arcadeWorldId);
  // B-GAME-07b (ruling G7): the flagged proof game fills the content area —
  // no padding, no scroll; its scene is the screen under the one top bar.
  const sneakOpen = (view === "arcade" || view === "studio-game") && arcadeWorldId === SNEAK_FREEZE_WORLD.worldId && sneakFreezeFlagOn();
  // W11: the bar title fits one line on a phone (fitKidBarTitle): again on a new name, a new bar
  // (the sun, My creations), a turn or resize of the screen, and once the fonts have loaded.
  const barTitleRef = useRef<HTMLSpanElement | null>(null);
  const barHasSun = timeLeftNow !== null;
  useLayoutEffect(() => {
    const el = barTitleRef.current;
    if (!el || typeof window === "undefined") return;
    let live = true, frame = 0;
    const fit = () => { if (live && barTitleRef.current) fitKidBarTitle(barTitleRef.current); };
    // A turn or resize fits again on the next frame, once the new layout has settled.
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
    fit();
    window.addEventListener("resize", later);
    const bar = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
    // The bar (a button comes or goes) and the title itself (the overlay bar's pill restyles it).
    bar?.observe(el.parentElement ?? el);
    bar?.observe(el);
    // A face that loads later (Heebo's 800 for a Hebrew name) changes the name's width.
    void document.fonts?.ready.then(fit);
    document.fonts?.addEventListener?.("loadingdone", later);
    return () => { live = false; cancelAnimationFrame(frame); window.removeEventListener("resize", later); bar?.disconnect(); document.fonts?.removeEventListener?.("loadingdone", later); };
  }, [barTitle, view, uiLang, barHasSun]);
  // The bar's Back pill names the place Back goes to on both homes (the visible text is that
  // place's own name, the accessible name "Back to <place>"). The finish card's origin words stay
  // a 3.0 feature (the 2.0 finish card is unchanged).
  const kidLang = uiLang === "he" ? "he" : "en";
  const handoverOn = !!kidSession?.handover && kidSession.childId === childProfile.id && !timeUp;
  // While Sprout's hand-over or goodbye covers the screen, nothing under it takes focus or a tap.
  const covered = handoverOn || timeUp;
  const kidFirstName = (childProfile.name || "").trim().split(/\s+/)[0] || null;
  const backName = bookBack ? t("kidBooks.title") : originName(backOrigin, kidLang);
  const backAria = backToLabel(backName, kidLang);
  const gameOrigin = studio3On && view === "studio-game" ? originWords(backOrigin, kidLang) : undefined;
  // KS-05: "Make a puppet" opens Clay Theatre with the props the child placed on Story Stage.
  const stageDraft = studio3On && view === "studio-game" && arcadeWorldId === "clay-theatre" && backOrigin.kind === "stage" ? readStageDraft(childProfile.id, stageOwner) : null;
  const stageProps = stageDraft ? stageKitProps(stageDraft) : undefined;
  // KS-05 joins (A2-09): the stage is a door only while the child's Story room is open (3.0 only).
  const stageOpen = studio3On && rooms.includes("story");
  /** "Play this moment" from a book: onto the stage with the book's piece (the Paper Boat's boat), or
   *  (a library book) with the book's own title in the guide's line. */
  const playMoment = (from: StudioOrigin | null, book: { id: string; title: BookLabel } | null, moment: "boat" | "book") => {
    const draft = readStageDraft(childProfile.id, stageOwner) ?? STAGE_START;
    writeStageDraft(childProfile.id, moment === "boat" ? stageWithMoment(draft, "boat") : stageWithBook(draft), stageOwner);
    setStageBook(book);
    setStageArrival((n) => n + 1);
    setStageFromBooks(false);
    openStudio("studio-stage", undefined, from);
  };
  const stageDoor: StageDoor | undefined = !stageOpen || view !== "studio-game" ? undefined
    // The Paper Boat book: the boat goes onto the stage; the stage's Back goes where the book's did
    // (opened from the stage: where the stage's did, still with the stage's "Back to the book").
    : arcadeWorldId === "paper-boat" ? { playMoment: () => { const to = boatMomentReturn(backOrigin, { from: stageFrom.current, book: stageBook }); playMoment(to.from, to.book, "boat"); } }
    // Story Theater opened from the stage: its scene comes back onto the stage.
    : arcadeWorldId === STAGE_WATCH && backOrigin.kind === "stage" ? { scene: (scene) => { if (isStageScene(scene)) theatreScene.current = scene; } }
    : undefined;
  // A book reopened over the stage (its "Back to the book") keeps the stage's own origin.
  const afterBook = openBookId === "best-thing-ever" ? { id: "tiny-builders", label: kidLang === "he" ? "לבנות בקוביות" : "Build with blocks" } as const
    : openBookId === "a-tiny-seed" ? { id: "stitch-garden", label: kidLang === "he" ? "לרקום גינה" : "Stitch a garden" } as const
    : openBookId === "echo-map" ? { id: "echo-heist", label: kidLang === "he" ? "בעקבות ההד" : "Follow the echo" } as const
    : null;
  const bookMoment = stageOpen && openBookId && !afterBook && openBookId !== "last-little-sound" ? (title: BookLabel) => {
    const id = openBookId;
    setOpenBookId(null); setReadTogether(false);
    playMoment(bookMomentOrigin(view, here(), backOrigin), { id, title }, "book");
  } : undefined;
  // Valley book (missions/book): the Festival of Many Flowers' ending may hand off to the Valley
  // Festival (one optional door, in place of "Play this moment"), only where that mission is open.
  const bookMissionId = studio3On && openBookId ? valleyBookHandoff(openBookId, childProfile, kidLang, rooms) : null;
  const bookMission = bookMissionId ? { label: valleyBookCopy(kidLang).make, onGo: (choice: string | null) => {
    setOpenBookId(null); setReadTogether(false);
    launchValleyBookMission(bookMissionId, childProfile.id, (room) => openStudio("studio-room", room, here()), choice);
  } } : studio3On && afterBook && roomAllowsActivity(afterBook.id, rooms, childProfile)
    && studioActivityFits(afterBook.id, childProfile, kidLang) ? {
      label: afterBook.label,
      onGo: () => { setOpenBookId(null); setReadTogether(false); openActivity(afterBook.id); },
    } : undefined;
  // KS3-I A10: a child under five gets the larger touch size (--kid-touch, studioBar.css).
  const ageMonths = ageMonthsFromProfile(childProfile);
  const young = typeof ageMonths === "number" && ageMonths < 60;
  // KS3-I A10: on a 3.0 room, the garage or Story Stage the bar floats over the picture (frosted pills).
  const barOverlay = studio3On && (view === "studio-room" || view === "studio-garage" || view === "studio-stage");

  return (
    // KID-LOCK LEAK 1: initial={false} — on a rehydrated mount (reload while
    // Kid Mode was open) the overlay renders at full opacity on the FIRST
    // paint, with no enter animation frame exposing the parent app beneath.
    // Later closed→open transitions still animate normally (children absent
    // on first render, so their eventual mount animates as before).
    <AnimatePresence initial={false}>
      {isKidModeOpen && (
        <motion.div
          key="kid-mode-backdrop"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          aria-hidden="true"
          data-kid-mode-layer="true"
          onPointerDown={(e) => e.stopPropagation()}
          // F4: the overlay itself animates with scale, so its margins briefly expose the
          // parent shell during enter/exit. This non-transformed full-viewport backdrop
          // swallows any pointer that lands in those strips — the lock never depends on a
          // completed animation frame.
          // B-KID-133 (D-01): the kid canvas (navy behind a stage, pearl behind the Studio).
          data-kid-studio={studioSkin ? "" : undefined}
          style={{ position: "fixed", inset: 0, zIndex: 69, background: kidCanvas, pointerEvents: "auto" }}
        />
      )}
      {isKidModeOpen && (
        <motion.div
          key="kid-mode-overlay"
          ref={overlayRef}
          data-kid-mode-layer="true"
          initial={{ opacity: 1, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label={t("aria.kidMode")}
          className="arbor-play"
          data-kid-staged=""
          data-kid-studio={studioSkin ? "" : undefined}
          data-kid-young={young ? "" : undefined}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            display: "flex",
            flexDirection: "column",
            background: kidCanvas,
            overflow: "hidden",
          }}
        >
          {/* B-KID-133 (D-01): the Stage — first child, under everything. */}
          {!studioOpen && <KidStage scene={stageScene} />}
          {view === "home" && <KidOfflineWarmup />}
          {/* ── Surface back-bar (only when a surface is open) ──────────────── */}
          {view !== "home" && (
            <header
              inert={covered || undefined}
              className={studioSkin ? "studio-v2-bar" : undefined}
              data-kid-bar-float={sneakOpen || barOverlay ? "" : undefined}
              data-kid-bar-overlay={barOverlay ? "" : undefined}
              style={{
                position: "relative",
                zIndex: 1,
                display: "flex",
                alignItems: "center",
                // B-KID-74: the title takes the remaining width at 375 px.
                gap: "8px",
                paddingInline: "12px",
                paddingBlock: "10px",
                flexShrink: 0,
                background: "var(--arbor-paper-elevated)",
                borderBottom: "1px solid var(--arbor-rule)",
                boxShadow: "var(--shadow-xs)",
                ...(sneakOpen || barOverlay ? SNEAK_BAR_FLOAT : null),
              }}
            >
              <button
                onClick={studioBack}
                aria-label={backAria}
                data-kid-back=""
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  paddingInline: "12px",
                  paddingBlock: "10px",
                  minHeight: "44px",
                  minWidth: "44px",
                  flexShrink: 0,
                  borderRadius: "var(--r)",
                  fontWeight: 800,
                  fontSize: "var(--kid-t-tag)",
                  background: "var(--arbor-paper-deep)",
                  color: "var(--arbor-clay)",
                  border: "1px solid var(--arbor-rule)",
                  cursor: "pointer",
                  ...(sneakOpen ? SNEAK_BAR_HOME : null),
                }}
              >
                <ChevronLeft className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true" />
                {/* B-KID-74: icon-only below sm (the aria-label names it) so the
                    world's name keeps the bar's width. */}
                {/* 3.0: Sneak & Freeze's floating pill hides the bar title, so it keeps its label at every width. */}
                <span className={studio3On && (sneakOpen || barOverlay) ? undefined : "hidden sm:inline"} data-kid-back-label="">{backName}</span>
              </button>
              <span
                ref={barTitleRef}
                data-kid-bar-title=""
                style={{
                  // B-KID-133 (D-03): toy voice (Nunito / Heebo 800 — 900 is not loaded).
                  fontFamily: "var(--font-sans)",
                  fontWeight: 800,
                  // B-KID-53 polish: a story's own title can be long — one step
                  // smaller than the surface label, max 2 lines, then an ellipsis.
                  fontSize: surfaceTitle ? "var(--kid-t-say)" : "var(--kid-t-title)",
                  lineHeight: 1.15,
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 2,
                  overflow: "hidden",
                  color: "var(--arbor-clay)",
                  flex: "1 1 0%",
                  minWidth: 0,
                  // B-GAME-07c: the proof game's name ("Sneak & Freeze" /
                  // "דג מלוח") stays on ONE line at 375 px — the step-down
                  // token, capped by the viewport; other bars unchanged.
                  ...(sneakOpen ? SNEAK_BAR_TITLE : null),
                  ...(sneakOpen ? SNEAK_BAR_TITLE_UNSEEN : null),
                }}
              >
                {/* B-KID-53: inside a world or a story the title is ITS name. */}
                {barTitle}
              </span>
              {/* B-KID-73 (Fable render): the game's hear-it lives in its
                  instruction bubble (GameShell), not here — two speaker buttons
                  side by side were ambiguous and squeezed the title. The bar
                  keeps ONE per-child Sound control (voice + effects), at the
                  far side beside the grown-ups exit. KS3-I A9: one exit label
                  on both homes (the button's own "Hold to exit", as on the valley). */}
              {/* KS-00 §4 / KS-09: My creations is reachable from every room's HUD. */}
              {studio3On && view !== "studio-collection" && (
                <button type="button" data-kid-bar-creations="" aria-label={studio.collection} title={studio.collection} onClick={() => openStudio("studio-collection")}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, minHeight: "44px", minWidth: "44px", borderRadius: "var(--r)", background: "var(--arbor-paper-deep)", color: "var(--arbor-clay)", border: "1px solid var(--arbor-rule)", cursor: "pointer" }}>
                  <Sticker className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
              {timeLeftNow !== null && <KidSessionSun left={timeLeftNow} lang={kidLang} />}
              <KidSoundToggle childId={childProfile.id} lang={uiLang === "he" ? "he" : "en"} />
              <HoldExitButton onExit={closeKidMode} />
            </header>
          )}

          {/* ── Content area ───────────────────────────────────────────────── */}
          <div
            ref={contentRef}
            inert={covered || undefined}
            onScroll={view === "home" ? (e) => { homeScrollRef.current = e.currentTarget.scrollTop; } : undefined}
            style={{
              position: "relative",
              zIndex: 1,
              flex: 1,
              overflowY: "auto",
              overflowX: "hidden",
              paddingInline: "20px",
              paddingBlock: "24px",
              minHeight: 0,
              ...(studioOpen ? { paddingInline: 0, paddingBlock: 0 } : null),
              ...(sneakOpen ? { overflowY: "hidden" as const, paddingInline: 0, paddingBlock: 0, display: "flex", flexDirection: "column" as const } : null),
            }}
          >
            {/* KID-22: Kid Mode's own boundary. It wraps the SURFACE AREA only —
                the hold-to-exit control in the header above stays mounted, so a
                throwing world can never blank the app or weaken the lock. The
                fallback's only action is Home (setView("home")). */}
            <KidErrorBoundary
              onHome={() => setView("home")}
              resetKey={`${scopeKey}:${kidViewKey(view, arcadeWorldId)}`}
              title={t("elev.kid.crash.title")}
              homeLabel={t("elev.kid.crash.home")}
              guide={<ArborMascot size={96} mood="think" />}
            >
              {/* B-KID-74: ONE mounted view. A keyed node with an enter-only fade:
                  the next view mounts at once (B-KID-47: no empty-stage hold) and
                  the left one unmounts in the same commit — no exit animation, so
                  nothing (a world's banner, timers, audio, mic) stays alive
                  underneath. */}
                <motion.div
                  key={`${scopeKey}:${kidViewKey(view, arcadeWorldId)}`}
                  data-kid-view={kidViewKey(view, arcadeWorldId)}
                  initial={{ opacity: 1, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14 }}
                  style={sneakOpen ? { flex: 1, minBlockSize: 0, position: "relative" } : studioOpen ? { minHeight: "100%" } : undefined}
                >
                  {!viewAllowed ? null : view === "home" ? (
                    studio3On ? (
                      <Suspense fallback={<KidStageFallback studio />}><Studio3Home picnic={picnic} returnTile={returnTile} games={offeredGames} onValleyGame={(game, from) => {
                        if (offeredGames.includes(game)) openStudio("studio-game", game.id, from ?? here());
                      }} rooms={rooms} hud={timeLeftNow !== null ? <KidSessionSun left={timeLeftNow} lang={kidLang} /> : null} initialSheetOpen={arcadeWorldId === ALL_GAMES_SHEET} initialMakeOpen={arcadeWorldId === MAKE_SHEET} visitGreeted={homeGreetedRef} handedOver={handedOver} onRoom={(room) => openStudio("studio-room", room)} onGarage={(from) => openGarage(false, from)} onWorld={(id) => openStudio("studio-world", id)} onCollection={() => openStudio("studio-collection")} onBooks={openBooks} onExit={closeKidMode} onQuest={() => openStudio("studio-quest", undefined, here())} onOpenBook={setOpenBookId} onActivity={openActivity} /></Suspense>
                    ) : (
                      <Suspense fallback={<KidStageFallback studio />}><StudioHome onWorld={(id) => openStudio("studio-world", id)} onCollection={() => openStudio("studio-collection")} onQuest={() => openStudio("studio-quest")} onExit={closeKidMode} onOpenBook={setOpenBookId} /></Suspense>
                    )
                  ) : view === "studio-room" && isStudio3Room(arcadeWorldId) ? (
                    <Suspense fallback={<KidStageFallback studio />}><Studio3Room room={arcadeWorldId} onActivity={openActivity} onGarage={(opts) => openGarage(opts?.secret)} onBooks={openBooks} onStage={() => { setStageFromBooks(false); openStudio("studio-stage", undefined, here()); }} valley={{ rooms, openRoom: (room) => openStudio("studio-room", room) }} /></Suspense>
                  ) : view === "studio-stage" ? (
                    <Suspense fallback={<KidStageFallback studio />}><StoryStage key={stageArrival} ownerUid={stageOwner} onActivity={openActivity} onBooks={openBooks} fromBooks={stageFromBooks} onBook={stageBook ? () => setOpenBookId(stageBook.id) : undefined} bookTitle={stageBook?.title[kidLang]} back={{ label: originWords(backOrigin, kidLang).back, onBack: studioBack }} /></Suspense>
                  ) : view === "studio-garage" ? (
                    <Suspense fallback={<KidStageFallback studio />}><ChaosGarage secret={arcadeWorldId === "secret"} onBack={studioBack} backLabel={backAria} /></Suspense>
                  ) : view === "studio-world" ? (
                    <Suspense fallback={<KidStageFallback studio />}><StudioWorld worldId={arcadeWorldId as StudioWorldId} onActivity={openActivity} onBooks={openBooks} onOpenBook={setOpenBookId} /></Suspense>
                  ) : shortGame ? (
                    ShortGame && <Suspense fallback={<KidStageFallback studio />}><ShortGame game={shortGame} lang={kidLang} childId={childProfile.id} onBack={studioBack} /></Suspense>
                  ) : view === "studio-game" ? (
                    <Suspense fallback={<KidStageFallback studio />}><StudioGame activityId={arcadeWorldId as StudioActivityId} onBack={studioBack} origin={gameOrigin} stageProps={stageProps} stageDoor={stageDoor} /></Suspense>
                  ) : view === "studio-collection" ? (
                    <Suspense fallback={<KidStageFallback studio />}><StudioCollection returnStoryId={returnStoryId} onOpenStory={(storyId) => { setReturnStoryId(storyId); openSurface("journeys", storyId, here()); }} onQuest={!studio3On || rooms.includes("cozy") ? () => openStudio("studio-quest", undefined, here()) : undefined} onActivity={openActivity} onOpenBook={setOpenBookId} onHome={() => setView("home")} rooms={studio3On ? rooms : undefined} onBooks={studio3On ? openBooks : undefined} /></Suspense>
                  ) : view === "studio-quest" ? (
                    <Suspense fallback={<KidStageFallback studio />}><StudioQuest onHome={() => setView("home")} /></Suspense>
                  ) : view === "arcade" ? (
                    <Suspense fallback={<KidStageFallback worldId={arcadeWorldId ?? undefined} />}>
                      {/* B-GAME-07b: the flagged proof game, in the arcade's own Suspense. */}
                      {sneakOpen ? <SneakFreeze /> : <PracticeHubTab initialWorldId={arcadeWorldId ?? undefined} />}
                    </Suspense>
                  ) : view === "journeys" ? (
                    <Suspense fallback={<KidStageFallback storyId={arcadeWorldId ?? undefined} />}>
                      <HeroJourneyTab initialStoryId={arcadeWorldId ?? undefined} pinNonce={pinNonce} onOpenLibraryBook={setOpenBookId} />
                    </Suspense>
                  ) : view === "comics" ? (
                    <Suspense fallback={<KidStageFallback />}>
                      <KidComicsShelf key={childProfile.id} childProfile={childProfile} onBack={() => setView("home")} onOpenStories={() => setView("journeys")} />
                    </Suspense>
                  ) : (
                    <Suspense fallback={<KidStageFallback />}>{surface?.Comp ? <surface.Comp /> : null}</Suspense>
                  )}
                </motion.div>
            </KidErrorBoundary>
          </div>
          {/* KS-Studio §2: Hello, from Sprout — once per sitting, before the valley. */}
          {handoverOn && (
            <KidHandover childId={childProfile.id} name={kidFirstName} lang={kidLang} onGo={() => { homeGreetedRef.current = true; finishHandover(); }} />
          )}
          {/* KS-Studio §4: the time is up — Sprout's goodbye, then the grown-up gate. The view under it
              stays mounted, so nothing unsaved is lost if the grown-up dismisses the gate. */}
          {timeUp && <KidGoodbye key={`${scopeKey}:goodbye`} childId={childProfile.id} name={kidFirstName} lang={kidLang} onExit={closeKidMode} />}
          {openBookId && (
            <Suspense fallback={null}>
              <KidBookReaderView key={`${scopeKey}:${openBookId}:${readTogether ? "together" : "child"}`} bookId={openBookId} together={readTogether} onPlayMoment={bookMoment} mission={bookMission} onClose={() => { setOpenBookId(null); setReadTogether(false); }} />
            </Suspense>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
