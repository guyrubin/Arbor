/**
 * BookReader — B-BOOK-04/12: the new kid book reader (lane C §2, §4, §6;
 * RULINGS BR3/BR6/BR8; fix round 1 of the rendered pass). It renders ONE
 * resolved book with zero model calls:
 *
 *   cover (the book's front: title in the plate's calm band, ONE Open toy;
 *   tap the picture to hear the title) → pages → the decision page (three
 *   LARGE picture cards on the text page: a tap selects + speaks the card,
 *   "This one!" commits; no timer, no grade) → the chosen branch → a repair
 *   page holds until the child has tapped each piece, in order where the book
 *   says so (only the next piece glows; nothing can fail) → the rejoin page
 *   with the path's echo line → p9's fall (ordered ART STATES, v2: the dust
 *   on the narration cue, then "the soldiers rise" ~2 s later; a Next press
 *   brings the next state; 1.5 s of stillness after the last) → the last
 *   page → Next → the END screen ("The End", the frame line, Read again /
 *   close, the grown-up's panel behind a small control). No "Another way?".
 *
 * - Wide (>= 900 px, landscape): an open book — every story page is FACING
 *   (the whole plate on a paper art page beside the paper text page); a
 *   spread is honoured only when its words fit the plate's calm rect. Hebrew
 *   puts the text page on the left and turns the other way; the art is not
 *   mirrored. Narrow / portrait: a 3:4 window (>= 300 px wide) on top, the
 *   words on a paper sheet below, a big next control.
 * - Page turn: a paper leaf folds toward the spine (transform + opacity only);
 *   reduced motion = a 200 ms cross-fade.
 * - Read-aloud: pre-rendered whole-page FILES (narration.ts); the one
 *   per-child Sound toggle silences them. No file = silence, never TTS.
 * - Keyboard: ← / → turn pages (mirrored in Hebrew), Space turns forward,
 *   Esc closes.
 * - Optional private resume callbacks carry only a page and committed branch;
 *   repair taps stay in memory, nothing describes the child, no number is shown.
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LargePrint } from "./LargePrint";
import { KidToy } from "../kidmode/KidToy";
import { kidSfx, useKidReadAloudMuted } from "../kidmode/audio/kidAudio";
import { Icon } from "../ui/Icon";
import { BookPage, type BookPageItem, type BookPageOverlay } from "./BookPage";
import { BookCredits, BookEnd, BookReplay, BookSoundToggle, PointingHand } from "./BookParts";
import { bookNotes, REVEAL_NOTE, useBookFoley } from "./bookFoley";
import { useNarration } from "./useNarration";
import { ART_STATE_HOLD_MS, audioStage, cuesPath, nextIntent, overlayHiddenAt, pageArtStates, readCues, stagedOverlayIds, statePlateAt, statePoseAt, timerDelay, type CueTimes, type NarrationClock } from "../../lib/library/bookArtStates";
import { loadStaticJson } from "../../lib/library/staticJson";
import {
  bookFlowReducer,
  canTurnForward,
  COVER,
  currentPage,
  END,
  initialBookFlow,
  isDecision,
  isEnding,
  nextRepairItem,
  readPath,
  repairDone,
  repairedItems,
  type BookFlowState,
} from "../../lib/library/bookFlow";
import { computeBookPageLayout, overlayRect, type Box, type LayoutContent, type Rect } from "../../lib/library/bookPageLayout";
import { focusBackground, overlaySources, plateSources, type BookPlate, type PlateTable } from "../../lib/library/bookPlates";
import { bookPlatesFor } from "../../lib/library/books";
import { bookChoices, decisionOf, narrationBookId } from "../../lib/library/bookShape";
import { pictureDescription } from "../../lib/library/pictureDescriptions";
import { bookString } from "../../lib/library/bookStrings";
import { TURN_GLYPHS } from "../../lib/library/bookGlyphs";
import { fillHero, heGender, heroDisplayName, heroParts, labelFor, lineFor, pageParagraphs, paragraphChars, repairStateParagraphs } from "../../lib/library/bookText";
import { choicePictureSources, heroPrint, heroSpriteUrl, resolveHeroSheet, resolvePose, sheetAnchorOf, type HeroSheet } from "../../lib/library/heroSheet";
import { declaredAudio, DEV_NARRATION_ROOT, NARRATION_ROOT, narrationKey, narrationSetsPath, pageNarrationSrc, pickNarrationSet } from "../../lib/library/narration";
import type { AnyBook, BookLang, BookReaderChild, Page, PageOverlay } from "../../lib/library/types";
import "./bookReader.css";
import { useBookProgress } from "./useBookProgress";
import { useReaderFocus } from "./useReaderFocus";
import { usePlanPlatePicture, usePlanPlateSrcs } from "../../lib/plans/planPlateSource";
import { BEDTIME_PLAYBACK_RATE, BEDTIME_SFX_GAIN, TOGETHER_TYPE_SCALE, togetherPrompt, type ReadMode } from "../../lib/library/readMode";
import type { BookProgressPosition } from "../../lib/library/bookBookmarks";

export interface BookReaderProps {
  /** A canonical book or a composed PLAN book (B-BOOK-75). */
  book: AnyBook;
  lang: BookLang;
  child: BookReaderChild;
  /** Close returns to wherever the reader was opened. */
  onClose: () => void;
  /** The book's plate table (default: the registry's). */
  plates?: PlateTable;
  /** DEV placeholders + DEV hero sheets + DEV narration root. */
  dev?: boolean;
  /** "probe" = try the conventional file path; "declared" = only files the
   *  book names; "off" = silent (tests). */
  narration?: "probe" | "declared" | "off";
  /** Test / resume seam. */
  initialState?: BookFlowState;
  /** Meaningful navigation only; never card selection or repair taps. */
  onProgress?: (position: BookProgressPosition) => void;
  /** Only an actual last-page → END transition, never a resumed END. */
  onComplete?: () => void;
  /** Optional private-save retry, fitted between the existing close/sound toys. */
  progressNotice?: ReactNode;
  /** KS-05 joins (A2-09): the END screen's "Play this moment" (kid mode, Story room open). */
  playMoment?: { label: string; onPlay: (choiceId: string | null) => void };
  /** Test seam: the stage size before it is measured. */
  initialBox?: Box;
  /** The child's hero sheet with its manifest read (loadHeroSheet); default =
   *  the sync resolver (no manifest: no anchors, no prints). */
  sheet?: HeroSheet | null;
  /** Show the sheet's printed pages where it has them (default on). */
  prints?: boolean;
  /** A costume variant for pages that author one (`heroAlt`, e.g. "tunic"). */
  costume?: string | null;
  /** Test seam: the page opens at this art stage (true = every state shown). */
  initialRevealed?: boolean | number;
  /** Test seam: the decision page opens in its cards state. */
  initialChoosing?: boolean;
  /** The narration set (folder) to read from; default = the hero sheet id,
   *  else the child id. DEV review: `&voice=dylan-v2-expressive`. */
  voiceSet?: string | null;
  /** Production (B-BOOK release): the child's own narration as `blob:` URLs
   *  keyed `<en|he-m|he-f>/<file>` (+ the cue sidecars), from lib/bookAssets.
   *  When given, every narration path resolves through it and nothing else
   *  is asked for. */
  assets?: { files: Record<string, string>; cues: Record<string, CueTimes> } | null;
  /** B-BOOK-45 / B-BOOK-46 (lib/library/readMode): "bedtime" = night stage,
   *  0.92x narration, half-gain sounds, a Goodnight ending; "together" =
   *  narration off until turned on, larger type, parent-register prompts. */
  readMode?: ReadMode;
}

/** `<root>/<book>/<set>/<folder>/<file>` → the `<folder>/<file>` key. */
const assetKey = (path: string) => path.split("/").slice(-2).join("/");

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const BAR_WIDE = 72;
const BAR_NARROW = 56;
const isWide = (w: number, h: number) => w >= 900 && w >= h;
/** After the last art state: stillness before Next is enabled (ruling 5). */
export const AFTER_REVEAL_HOLD_MS = ART_STATE_HOLD_MS;
export { nextIntent };

function viewportBox(): Box {
  if (typeof window === "undefined") return { width: 1920, height: 1080 - BAR_WIDE };
  const w = window.innerWidth;
  const h = window.innerHeight;
  return { width: w, height: h - (isWide(w, h) ? BAR_WIDE : BAR_NARROW) };
}

const px = (n: number) => `${Math.round(n * 10) / 10}px`;
const rectStyle = (r: Rect): CSSProperties => ({ left: px(r.x), top: px(r.y), width: px(r.w), height: px(r.h) });

/** On short screens the cards can fill the page. Put each design on its card
 *  using the same uncropped pieces as the large preview, in both directions. */
function CardPreview({ plate, pieces, width, height, children }: {
  plate: BookPlate;
  pieces: readonly PageOverlay[];
  width: number;
  height: number;
  children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{children}</>;
  const w = height * plate.width / plate.height;
  const frame = { x: (width - w) / 2, y: 0, w, h: height };
  return (
    <span className="bk-card-pic" aria-hidden="true" data-card-art="" data-card-preview="" style={{ position: "relative" }}>
      <img src={plate.file} alt="" draggable={false} onError={() => setFailed(true)} />
      {pieces.map((o) => (
        <img key={o.id} src={o.file} alt="" draggable={false} onError={() => setFailed(true)}
          style={{ position: "absolute", ...rectStyle(overlayRect(o, frame)), objectFit: "contain" }} />
      ))}
    </span>
  );
}

/** A choice card's picture (fix round 2, ruling 2): the dedicated 4:3 files
 *  (the child's own first, then the book's scene picture); when none loads,
 *  the plate's focus crop (or the icon). */
function CardPicture({ srcs, fallback }: { srcs: readonly string[]; fallback: ReactNode }) {
  const [i, setI] = useState(0);
  const key = srcs.join("|");
  useEffect(() => setI(0), [key]);
  if (i >= srcs.length) return <>{fallback}</>;
  return (
    <span className="bk-card-pic" aria-hidden="true" data-card-art="">
      <img key={srcs[i]} src={srcs[i]} alt="" draggable={false} decoding="async" onError={() => setI(i + 1)} />
    </span>
  );
}

function Words({ text, name }: { text: string; name: string }) {
  return (
    <>
      {heroParts(text, name).map((part, i) => (part.hero ? <bdi key={i} data-book-name="">{part.text}</bdi> : <Fragment key={i}>{part.text}</Fragment>))}
    </>
  );
}

export function BookReader({
  book,
  lang,
  child,
  onClose,
  plates,
  dev = import.meta.env.DEV,
  narration = "probe",
  initialState,
  onProgress,
  onComplete,
  progressNotice,
  playMoment,
  initialBox,
  sheet: sheetProp,
  prints = true,
  costume = null,
  initialRevealed = false,
  initialChoosing = false,
  voiceSet = null,
  assets = null,
  readMode = "alone",
}: BookReaderProps) {
  const plateTable = plates ?? bookPlatesFor(book);
  const choices = bookChoices(book);
  const decisionPageId = decisionOf(book)?.pageId ?? null;
  const [state, dispatch] = useReducer((s: BookFlowState, a: Parameters<typeof bookFlowReducer>[2]) => bookFlowReducer(book, s, a), initialState ?? initialBookFlow());
  useBookProgress(book, state, onProgress, onComplete);
  const gender = heGender(child.gender);
  const name = heroDisplayName(child) || bookString(gender === "f" ? "name.fallback.f" : "name.fallback.m", lang);
  const resolved = useMemo(() => resolveHeroSheet(child, { dev }), [child, dev]);
  const sheet = sheetProp !== undefined ? sheetProp : resolved;
  const anchorOf = useMemo(() => sheetAnchorOf(sheet), [sheet]);
  const childMuted = useKidReadAloudMuted(child.id);
  // B-BOOK-46: Together starts silent (the grown-up reads); its Sound toy turns
  // the narration on for this read only — even when the child muted their own
  // reader — and never changes the child's setting.
  const [togetherSound, setTogetherSound] = useState(false);
  const muted = readMode === "together" ? !togetherSound : childMuted;
  const sfxGain = readMode === "bedtime" ? BEDTIME_SFX_GAIN : 1;
  const foley = useBookFoley(book, lang, state.at, muted || narration === "off", sfxGain);
  const dir = lang === "he" ? "rtl" : "ltr";

  // ── the stage box ──────────────────────────────────────────────────────────
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<Box>(() => initialBox ?? viewportBox());
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setBox((b) => (Math.abs(b.width - r.width) < 1 && Math.abs(b.height - r.height) < 1 ? b : { width: r.width, height: r.height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const wide = isWide(box.width, box.height);

  // ── what is on screen ──────────────────────────────────────────────────────
  const atEnd = state.at === END;
  const onCover = state.at === COVER;
  // The END screen is the book's LAST page (fix round 2): the last story
  // page's art on the art page, "The End" on the paper page.
  const lastPage = readPath(book, state.choiceId).slice(-1)[0] ?? book.pages[book.pages.length - 1];
  const page: Page = onCover ? book.cover : atEnd ? lastPage : currentPage(book, state) ?? book.cover;
  const story = !onCover && !atEnd;
  const plate = plateTable[page.plateId];
  const done = repairedItems(story ? page : null, state);
  const repaired = repairDone(story ? page : null, state);
  const decision = story && isDecision(book, state);
  const ending = story && isEnding(book, state);
  const repair = story ? page.repair : undefined;
  const pending = !!repair && !repaired;
  const nextItem = story ? nextRepairItem(page, state) : null;
  const doneOrder = useMemo(() => state.repaired.filter((k) => k.startsWith(`${page.id}:`)).map((k) => k.slice(page.id.length + 1)), [state.repaired, page.id]);
  const paras = story ? pageParagraphs(page, { lang, gender, choiceId: state.choiceId, repaired: doneOrder }) : [];
  // ── art states (v3): stage 0 = the page as authored; the narration's
  // position cues the next ones (lib/library/bookArtStates) ──────────────
  const artStates = useMemo(() => (story ? pageArtStates(page, (id) => !!plateTable[id]) : []), [story, page, plateTable]);
  const staged = artStates.length > 0;
  const [stageRec, setStageRec] = useState<{ at: string; n: number }>(() => ({
    at: (initialState ?? initialBookFlow()).at,
    n: initialRevealed === true ? Number.MAX_SAFE_INTEGER : typeof initialRevealed === "number" ? initialRevealed : 0,
  }));
  const stage = stageRec.at === state.at ? Math.min(stageRec.n, artStates.length) : 0;
  const allShown = staged && stage >= artStates.length;
  const advance = useCallback((to: number) => setStageRec((r) => ({ at: state.at, n: Math.max(r.at === state.at ? r.n : 0, to) })), [state.at]);
  const baseSlot = (costume && page.heroAlt?.[costume]) || page.hero;
  const repairSlot = repaired && repair?.heroAfter ? repair.heroAfter : baseSlot;
  // an art state may set the hero's pose (p9's `sling-release` in flight)
  const stagePose = statePoseAt(artStates, stage);
  const authoredSlot = repairSlot && stagePose ? { ...repairSlot, pose: stagePose } : repairSlot;
  // Use only this edition's own poses and anchors, including when a pose
  // exists in the manifest but its image could not be decoded.
  const [failedPose, setFailedPose] = useState<string | null>(null);
  const preferredPose = authoredSlot ? resolvePose(sheet, authoredSlot.pose, book.poseFallbacks) : null;
  const useIdle = preferredPose && sheet?.poses.idle &&
    (!sheet.poses[preferredPose] || failedPose === sheet.poses[preferredPose]);
  const shownPose = useIdle ? "idle" : preferredPose;
  const slot = authoredSlot && shownPose !== authoredSlot.pose ? { ...authoredSlot, pose: shownPose! } : authoredSlot;

  // The decision page's second state (its cards) is laid out on its own: on a
  // phone the picture yields room so the cards stay large and "This one!"
  // stays on screen.
  const [choosingAt, setChoosingAt] = useState<string | null>(() => (initialChoosing || (decision && state.selected) ? state.at : null));
  const endFrame = atEnd && lastPage.closing ? lineFor(lastPage.closing, lang, gender) : "";
  const content: LayoutContent = atEnd
    ? { paras: paragraphChars([endFrame || " "], name), title: bookString(readMode === "bedtime" ? "goodnight" : "theEnd", lang).length, ending: true, actions: readMode === "bedtime" ? 1 : playMoment ? 3 : 2 }
    : onCover
    ? {
        paras: [book.coverLine[lang].length, ...(book.coverNameLine ? [book.coverNameLine[lang].length + name.length] : [])],
        title: book.title[lang].length,
      }
    : {
        paras: paragraphChars(paras, name),
        choices: decision ? choices.length : undefined,
        choosing: decision && choosingAt === state.at,
        prompt: pending,
        // wave 9: one picture through the repair (no shift when a flower is sewn on)
        ...(repair ? { repairStates: repairStateParagraphs(page, { lang, gender, choiceId: state.choiceId }).map((s) => ({ paras: paragraphChars(s.paras, name), prompt: s.prompt })) } : {}),
      };

  // ── narration ──────────────────────────────────────────────────────────────
  const root = dev ? DEV_NARRATION_ROOT : NARRATION_ROOT;
  // the book's preferred narration set (sets.json, read once at open); the
  // `voiceSet` prop (&voice=) overrides it; without either, the hero sheet id
  const [preferredSet, setPreferredSet] = useState<string | null>(null);
  useEffect(() => {
    if (narration === "off" || voiceSet || assets) return;
    const path = narrationSetsPath(book.id, root);
    if (!path) return;
    let live = true;
    void loadStaticJson(path).then((raw) => live && setPreferredSet(pickNarrationSet(raw)));
    return () => {
      live = false;
    };
  }, [book.id, root, narration, voiceSet, assets]);
  const voiceKey = voiceSet?.trim() || preferredSet || child.heroSheetId?.trim() || child.id;
  // a plan book's name-free narration is shared per pattern (bookShape.narrationBookId)
  const keyBase = { bookId: narrationBookId(book), lang, gender, voiceKey };
  const probe = narration === "probe";
  // With the child's own files (production), a path resolves to its blob URL
  // (.mp3, else the set's .wav) or to nothing.
  const via = (path: string | null | undefined): string | null => {
    if (!path || !assets) return path ?? null;
    const k = assetKey(path);
    return assets.files[k] ?? assets.files[k.replace(/\.mp3$/, ".wav")] ?? null;
  };
  // The cover is read only when the child taps the picture (ruling 9).
  const pagePath =
    narration === "off" || !story
      ? null
      : repaired && repair
        ? declaredAudio(repair.audio, lang, gender) ?? (probe ? narrationKey({ ...keyBase, pageId: `${page.id}-after` }, root) : null)
        : pageNarrationSrc(page, { ...keyBase, choiceId: state.choiceId }, { probe, root });
  const pageSrc = via(pagePath);
  const showKey = `${state.at}|${repaired ? "after" : "before"}`;

  // ── art states: the narration's position cues the next one ───────────────
  // the per-voice cue sidecar next to the page's file (`p9.cues.json`)
  const wantsCues = staged && artStates.some((s) => s.cueKey);
  const [cues, setCues] = useState<{ src: string; times: CueTimes } | null>(null);
  useEffect(() => {
    if (!wantsCues || !pageSrc || assets) return;
    let live = true;
    void loadStaticJson(cuesPath(pageSrc)).then((raw) => live && setCues({ src: pageSrc, times: readCues(raw) }));
    return () => {
      live = false;
    };
  }, [wantsCues, pageSrc]);
  const cueTimes = useRef<CueTimes>({});
  cueTimes.current = assets
    ? (pagePath && assets.cues[assetKey(pagePath).replace(/\.(mp3|wav)$/, "")]) || {}
    : cues && cues.src === pageSrc ? cues.times : {};
  const onClock = useCallback(
    (c: NarrationClock) => {
      if (!staged) return;
      setStageRec((r) => {
        const cur = r.at === state.at ? r.n : 0;
        const n = audioStage(artStates, cur, c, cueTimes.current);
        return n > cur ? { at: state.at, n } : r;
      });
    },
    [staged, artStates, state.at],
  );
  const voice = useNarration(pageSrc, { showKey, muted, enabled: narration !== "off", onClock, rate: readMode === "bedtime" ? BEDTIME_PLAYBACK_RATE : 1 });
  // Sound off / no file: the states' silent timings; with audio, timed cues
  const silent = muted || narration === "off" || !pageSrc || (voice.settled && !voice.heard);
  const waitingForTap = !!artStates[stage]?.waitForTap;
  const audioPending = !silent && !voice.settled && !voice.heard;
  useEffect(() => {
    if (!staged || (audioPending && artStates[stage]?.cue !== "start")) return;
    const d = timerDelay(artStates, stage, silent);
    if (d == null) return;
    const t = setTimeout(() => advance(stage + 1), d);
    return () => clearTimeout(t);
  }, [staged, artStates, stage, silent, audioPending, advance]);
  // after the last state: stillness before Next (ruling 5)
  const [holdUntil, setHoldUntil] = useState(0);
  const [, setTick] = useState(0);
  const skipHold = useRef(allShown);
  useEffect(() => {
    if (!allShown) return;
    if (skipHold.current) {
      skipHold.current = false;
      return;
    }
    setHoldUntil(Date.now() + AFTER_REVEAL_HOLD_MS);
    const t = setTimeout(() => setTick((n) => n + 1), AFTER_REVEAL_HOLD_MS + 20);
    return () => clearTimeout(t);
  }, [allShown, state.at]);
  const holding = allShown && Date.now() < holdUntil;

  // Repair prompt (`<page>-prompt`) once the page is ready (ruling 9).
  const prompted = useRef<string | null>(null);
  useEffect(() => {
    if (!pending || !voice.settled || prompted.current === state.at || !probe) return;
    prompted.current = state.at;
    voice.playClip(via(narrationKey({ ...keyBase, pageId: `${page.id}-prompt` }, root)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, voice.settled, state.at]);

  // A print replaces plate + sprite — unless a costume variant is shown or an
  // art state has come (the live composite returns under the dust / the
  // state plate). The layout ALWAYS uses the plate's own size: no frame jump.
  // Repair pages need live layers throughout. A print bakes the initial
  // props and pose into the page, even after a child has changed them.
  const print = story || onCover || atEnd ? (prints && !repair && !(costume && page.heroAlt?.[costume]) && !(staged && stage > 0) ? heroPrint(sheet, page.id) : null) : null;
  // ── the words fit (DOM safety net over the layout's estimate) ──────────────
  // Wave 6: on a phone the picture gives the measured overflow first (down to
  // its short floor), then the type steps down to 18 px; only then does the
  // complete paper page scroll.
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLElement | null>(null);
  const fitKey = `${state.at}|${box.width}x${box.height}|${paras.join("|")}|${choosingAt === state.at ? "pick" : "read"}`;
  const [fit, setFit] = useState({ key: fitKey, shrink: 0, scroll: false, give: 0, over: 0, widen: 0, endCompact: false });
  const shrink = fit.key === fitKey ? fit.shrink : 0;
  const [largePrint, setLargePrint] = useState(false);

  // Wave 9: the picture's give is the page's, not one repair state's — a
  // flower sewn on (new words, same page) keeps the picture where it was.
  const giveKey = `${state.at}|${box.width}x${box.height}|${choosingAt === state.at ? "pick" : "read"}`;
  const [pageGive, setPageGive] = useState({ key: giveKey, give: 0 });
  const ownGive = fit.key === fitKey ? fit.give : 0;
  const artGive = Math.max(ownGive, pageGive.key === giveKey ? pageGive.give : 0);
  const widen = fit.key === fitKey ? fit.widen : 0;
  const endCompact = fit.key === fitKey && fit.endCompact;
  const layout = computeBookPageLayout(page, box, lang, { plate, slot, content, anchorOf, cover: onCover, artGive, widen });
  const coverFront = onCover && layout.mode === "wide" && layout.pageType === "cover";

  // ── the decision page (fix round 2): the same book as every page; its cards
  // sit below the words ("below") or fill the text page in a second state
  // ("second": the words first with a Choose toy, then the cards) ───────────
  const plan = decision ? layout.choicePlan : null;
  const twoState = plan?.mode === "second";
  const choosing = twoState && choosingAt === state.at;
  // coming back to the decision page with a choice made: show the cards
  useEffect(() => {
    if (decision && state.selected && twoState) setChoosingAt(state.at);
  }, [decision, state.at, state.selected, twoState]);
  const showCards = !!plan && (!twoState || choosing);
  const showWords = !choosing;
  const enlargeWords = largePrint && story && showWords && !progressNotice;
  const scrollReading = enlargeWords || (fit.key === fitKey && fit.scroll);
  useIsoLayoutEffect(() => {
    if (textRef.current) textRef.current.scrollTop = 0;
  }, [enlargeWords]);

  // ── page-turn cue ──────────────────────────────────────────────────────────
  const lastAt = useRef(state.at);
  useEffect(() => {
    if (!muted && narration !== "off" && lastAt.current !== state.at && state.dir !== 0) kidSfx("pageTurn", sfxGain);
    lastAt.current = state.at;
  }, [state.at, state.dir, muted, narration]);

  // ── actions ────────────────────────────────────────────────────────────────
  const reveal = useCallback(() => {
    const upcoming = artStates[stage];
    if (!upcoming) return;
    const note = upcoming.sound ?? (upcoming.waitForTap ? REVEAL_NOTE : undefined);
    if (!muted && narration !== "off" && !foley(note, voice.playing)) kidSfx("tap", sfxGain);
    advance(stage + 1);
  }, [advance, stage, artStates, muted, narration, foley, voice.playing, sfxGain]);

  /** Next: while an art state is still to come, a press brings it; while the
   *  stillness after the last holds, nothing. */
  const next = useCallback(() => {
    if (twoState && !choosing) {
      setChoosingAt(state.at);
      return;
    }
    const intent = nextIntent(staged, allShown, holding);
    if (intent === "reveal") reveal();
    else if (intent === "turn") dispatch({ type: "next" });
  }, [staged, allShown, holding, reveal, state.at, twoState, choosing]);
  /** Back from the cards state returns to the words of the same page. */
  const back = useCallback(() => {
    if (choosing) setChoosingAt(null);
    else dispatch({ type: "back" });
  }, [choosing]);
  const tapItem = (id: string) => {
    if (done.has(id) || (nextItem && nextItem !== id)) return;
    const item = repair?.items.find((it) => it.id === id);
    const sample = bookNotes(item?.sound).length > 0;
    const clip = (!sample && item?.sound) || via(probe && item?.line ? narrationKey({ ...keyBase, pageId: `${page.id}-${id}` }, root) : null);
    if (!muted && narration !== "off" && !foley(item?.sound, !!clip || voice.playing)) kidSfx("tap", sfxGain);
    if (clip) voice.playClip(clip);
    dispatch({ type: "repair", itemId: id });
  };
  const choose = (choiceId: string) => {
    const c = choices.find((x) => x.id === choiceId);
    const clip = declaredAudio(c?.audio, lang, gender) ?? via(probe && decisionPageId ? narrationKey({ ...keyBase, pageId: `${decisionPageId}-choice`, choiceId }, root) : null);
    if (!muted && narration !== "off" && !foley(c?.sound, !!clip)) kidSfx("tap", sfxGain);
    voice.playClip(clip);
    // a tap selects (and speaks); "This one!" commits (ruling 2)
    if (state.selected !== choiceId) dispatch({ type: "choose", choiceId });
  };
  const coverClip = onCover && !muted && narration !== "off"
    ? declaredAudio(book.cover.audio, lang, gender) ?? via(probe ? narrationKey({ ...keyBase, pageId: "cover" }, root) : null)
    : null;

  // ── focus: into the reader on open, onto the new page's main control on a turn ──
  const readerRef = useRef<HTMLDivElement | null>(null);
  // An art state's hold disables Next under the child's finger: the hold is a step too (focus goes to
  // the words while Next waits, and back to Next when it is ready).
  useReaderFocus(readerRef, stageRef, `${state.at}:${choosing ? "pick" : "read"}:${holding ? "hold" : "go"}:${done.size}:${waitingForTap ? stage : ""}`);

  // ── keyboard: arrows (mirrored in HE), Space, Esc ──────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || t?.closest?.("dialog, input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const forward = (e.key === "ArrowRight") === (dir === "ltr");
        if (forward) next();
        else back();
      } else if (e.key === " " && !(t && t.tagName === "BUTTON")) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dir, onClose, next, back]);

  const typePx = Math.max(18, Math.round(layout.typePx * (readMode === "together" ? TOGETHER_TYPE_SCALE : 1)) - shrink);
  useIsoLayoutEffect(() => {
    if (scrollReading) return;
    const el = wordsRef.current;
    const sheet = textRef.current;
    const wordsOver = el ? el.scrollHeight - el.clientHeight : 0;
    // the END screen and a cover sheet overflow the paper page itself
    const sheetOver = sheet ? sheet.scrollHeight - sheet.clientHeight : 0;
    // an END action wider than its paper page overflows sideways
    const sheetWide = atEnd && sheet ? sheet.scrollWidth - sheet.clientWidth : 0;
    const over = Math.max(wordsOver, sheetOver, sheetWide);
    if (over <= 1) return;
    const room = layout.artGiveRoom ?? 0;
    // a give that did not shrink the overflow (it is not the sheet's height) is not repeated
    const lastOver = fit.key === fitKey ? fit.over : 0;
    const helps = ownGive === 0 || over < lastOver;
    const was = { key: fitKey, shrink, scroll: false, give: artGive, over, widen, endCompact };
    // Wave 7: a wide END whose actions do not fit its paper page (a 1024x768
    // tablet) sets them as the compact column; a wide page whose words run
    // taller than the estimate (a Hebrew title wrapping word by word on a
    // phone held sideways) first takes a wider text page.
    if (atEnd && layout.mode === "wide" && box.height >= 500 && !endCompact) setFit({ ...was, endCompact: true });
    else if (!atEnd && layout.mode === "wide" && layout.pageType === "facing" && (layout.widenRoom ?? 0) > 0) setFit({ ...was, widen: (layout.widthStep ?? widen) + 1 });
    else if (layout.mode === "stacked" && room > 0 && helps) {
      const give = artGive + Math.min(room, Math.ceil(over));
      setFit({ ...was, give });
      setPageGive({ key: giveKey, give });
    }
    else if (atEnd && layout.mode === "stacked" && !endCompact) setFit({ ...was, endCompact: true });
    else if (wordsOver > 1 && typePx > 18) setFit({ ...was, shrink: shrink + 1 });
    else if (wordsOver > 1) setFit({ ...was, scroll: true });
  });

  // ── art inputs ─────────────────────────────────────────────────────────────
  // B-BOOK-75 plates: a plan plate in shared storage is read with the app's
  // auth and shown as a blob: URL (lib/plans/planPlateSource); static plates pass through.
  const picture = usePlanPlatePicture(print ? [print.url] : plate ? plateSources(plate, { dev }) : []);
  const plateSrcs = picture.sources;
  const statePlateId = staged ? statePlateAt(artStates, stage) : null;
  const statePlate = statePlateId ? plateTable[statePlateId] : undefined;
  const statePlateSrcsRaw = usePlanPlateSrcs(statePlate ? plateSources(statePlate, { dev }) : []);
  const statePlateSrcs = statePlate ? statePlateSrcsRaw : null;
  const heroSrc = heroSpriteUrl(sheet, slot?.pose);
  // Only the next piece glows and can be tapped (ordered repairs, ruling 4).
  const items: BookPageItem[] = pending && repair
    ? repair.items
        .filter((it) => !done.has(it.id) && (!nextItem || it.id === nextItem))
        .map((it) => ({ id: it.id, x: it.x, y: it.y, done: false, label: it.label ? labelFor(it.label, lang) : bookString("repair.tap", lang) }))
    : [];
  // The card is just a preview. Returning to the question hides it, even when
  // an earlier choice is still committed. Keep the final design on the END frame.
  const artChoice = decision ? (showCards ? state.selected : null) : state.choiceId;
  // On a print only the staged overlays draw (the rest are baked in).
  const stagedIds = stagedOverlayIds(artStates);
  const overlays: BookPageOverlay[] = (page.overlays ?? [])
    .filter((o) => story || onCover || (atEnd && o.forChoices))
    .filter((o) => !o.forChoices || (artChoice !== null && o.forChoices.includes(artChoice)))
    .filter((o) => !print || stagedIds.has(o.id))
    .map((o) => ({
      ...o,
      srcs: overlaySources(book.id, o, { dev }),
      hidden: overlayHiddenAt(artStates, stage, o.id) || (!!o.showWhen && done.has(o.showWhen.item) !== o.showWhen.done),
      hop: !!o.showWhen?.done && done.has(o.showWhen.item),
    }));

  const pictured = overlays.some((o) => o.forChoices && !o.hidden) ? choices.find((c) => c.id === artChoice) : undefined;
  const activeArt = artStates[stage - 1];
  const description = activeArt?.description ?? (repaired ? repair?.description : undefined)
    ?? pictureDescription(book, page, activeArt?.id ?? (repaired ? "after" : undefined));
  const scene = description ? fillHero(labelFor(description, lang), name, lang)
    : onCover ? book.title[lang] : bookString("picture", lang);
  const pictureLabel = pictured ? `${scene} — ${labelFor(pictured.label, lang)}` : scene;

  // ── the turn ───────────────────────────────────────────────────────────────
  const turnClass = state.dir === 1 ? "fwd" : state.dir === -1 ? "back" : "none";
  const leaf = layout.mode === "wide" && layout.pageType === "facing" && state.dir !== 0 && !atEnd ? leafFor(layout, state.dir) : null;

  // ── the text page ──────────────────────────────────────────────────────────
  const pad = choosing && plan?.pad ? plan.pad : layout.pad;
  const textStyle: CSSProperties = {
    ...rectStyle(layout.textPage),
    paddingInline: px(pad.inline),
    paddingBlock: px(pad.block),
  };
  const wordsStyle: CSSProperties = { fontSize: px(enlargeWords ? Math.max(30, Math.round(typePx * 1.3)) : typePx), lineHeight: layout.lineHeight };
  const decisionPlate = plateTable[book.pages.find((p) => p.id === decisionPageId)?.plateId ?? ""];

  const forward = (() => {
    if (onCover) {
      return (
        <KidToy tone="go" size="l" glyph="auto_stories" data-book-open="" aria-label={bookString("open", lang)} onClick={() => dispatch({ type: "open" })} className="bk-wide-toy">
          {bookString("open", lang)}
        </KidToy>
      );
    }
    if (decision && twoState && !choosing) {
      return (
        <KidToy tone="go" size="l" glyphEnd={TURN_GLYPHS.next} data-book-choose="" onClick={() => setChoosingAt(state.at)} className={layout.mode === "wide" ? undefined : "bk-grow"}>
          {bookString("choose", lang)}
        </KidToy>
      );
    }
    if (decision) {
      return (
        <KidToy tone="go" size="l" glyph="check" data-book-go="" disabled={!state.selected} onClick={() => dispatch({ type: "go" })}>
          {bookString("go", lang)}
        </KidToy>
      );
    }
    if (pending) return null;
    if (!canTurnForward(book, state) && !ending) return null;
    const label = bookString(waitingForTap ? "picture.reveal" : "next", lang);
    return layout.mode === "wide" ? (
      <KidToy tone="go" size="l" shape="round" glyph={TURN_GLYPHS.next} data-book-next="" data-holding={holding ? "" : undefined} disabled={holding} aria-label={label} onClick={next} />
    ) : (
      <KidToy tone="go" size="l" glyphEnd={TURN_GLYPHS.next} data-book-next="" data-holding={holding ? "" : undefined} disabled={holding} aria-label={label} onClick={next} className="bk-grow" />
    );
  })();

  const cards = showCards && plan && (
    <div
      className="bk-choices"
      role="group"
      aria-label={bookString("choices.aria", lang)}
      data-arrangement={plan.arrangement}
      data-plan={plan.mode}
      style={{ gap: px(plan.gap), "--card-count": choices.length, "--card-w": px(plan.cardW), "--pic-w": px(plan.picW), "--pic-h": px(plan.picH) } as CSSProperties}
    >
      {choices.map((c, i) => {
        const focus = decisionPlate?.focus?.[c.id];
        const bg = focus && decisionPlate ? focusBackground(decisionPlate, focus, plan.picW, plan.picH) : null;
        const srcs = decisionPlate ? plateSources(decisionPlate, { dev }) : [];
        const selected = state.selected === c.id;
        const pieces = page.overlays?.filter((o) => o.forChoices?.includes(c.id));
        const cardPicture = (
          <CardPicture
            srcs={choicePictureSources(sheet, decisionOf(book)?.choiceArt, c.id)}
            fallback={
              bg ? (
                <span
                  className="bk-card-pic"
                  aria-hidden="true"
                  style={{
                    backgroundImage: srcs.map((u) => `url("${u}")`).join(", "),
                    backgroundSize: srcs.map(() => bg.size).join(", "),
                    backgroundPosition: srcs.map(() => bg.position).join(", "),
                  }}
                />
              ) : (
                <span className="bk-card-pic bk-card-icon" aria-hidden="true">
                  <Icon name={c.icon ?? "auto_stories"} size={Math.round(Math.min(plan.picH * 0.6, 72))} fill={1} />
                </span>
              )
            }
          />
        );
        return (
          <button
            key={c.id}
            type="button"
            className="bk-card"
            data-choice-card={c.id}
            data-tone={i % 3}
            data-selected={selected ? "" : undefined}
            data-dimmed={state.selected && !selected ? "" : undefined}
            aria-pressed={selected}
            onClick={() => choose(c.id)}
          >
            {decisionPlate && pieces?.length && !sheet?.choices?.[c.id] ? (
              <CardPreview plate={decisionPlate} pieces={pieces} width={plan.picW} height={plan.picH}>
                {cardPicture}
              </CardPreview>
            ) : cardPicture}
            <span className="bk-card-label">{labelFor(c.label, lang)}</span>
          </button>
        );
      })}
    </div>
  );

  // B-BOOK-46: the grown-up's prompt for this screen (Together only; parent register).
  const together = atEnd ? null : togetherPrompt(readMode, book, state);
  const togetherNote = together ? (
    <aside className="bk-together" data-book-together-prompt="" role="note">
      <strong>{bookString("together.label", lang)}</strong> <span>{"key" in together ? bookString(together.key, lang) : labelFor(together.label, lang)}</span>
    </aside>
  ) : null;

  return (
    <div ref={readerRef} className="bk-reader" data-book-reader="" data-kid-studio="" data-read-mode={readMode} data-mode={layout.mode} data-tablet={layout.tablet ? "" : undefined} data-page-type={atEnd ? "end" : layout.pageType} dir={dir} lang={lang} role="region" aria-label={bookString("reader.aria", lang, { title: book.title[lang] })}>
      <header className="bk-bar" style={{ blockSize: px(wide ? BAR_WIDE : BAR_NARROW) }}>
        <KidToy tone="paper" shape="round" size="s" glyph="close" data-book-close="" aria-label={bookString("close", lang)} onClick={onClose} />
        <span className="bk-bar-fill" style={progressNotice ? { minWidth: 0, textAlign: "center" } : undefined}>
          {progressNotice ?? (story && showWords && paras.length > 0 && (
            <LargePrint lang={lang} large={largePrint} onChange={setLargePrint} />
          ))}
        </span>
        {onCover && book.credits && <BookCredits credits={book.credits} lang={lang} />}
        {!muted && pageSrc && <BookReplay lang={lang} failed={voice.settled && !voice.heard}
          onReplay={voice.replay} onReplayPhrase={voice.hasPhrases ? voice.replayPhrase : undefined} />}
        <BookSoundToggle childId={child.id} lang={lang} {...(readMode === "together" ? { muted, onToggle: () => setTogetherSound((on) => !on) } : {})} />
      </header>
      <div className="bk-stage" ref={stageRef}>
        {(
          <div key={state.at} className="bk-turn" data-turn={turnClass} data-book-page={atEnd ? "end" : page.id}>
            {layout.mode === "wide" && <div className={coverFront ? "bk-frame" : "bk-book"} aria-hidden="true" style={rectStyle(layout.book)} />}
            {layout.mode === "wide" && !coverFront && <div className="bk-artpage" aria-hidden="true" style={rectStyle(layout.artPage)} />}
            <BookPage
              layout={layout}
              plateSrcs={plateSrcs}
              pictureRecovery={print || plate ? { pending: picture.pending, attempt: picture.attempt, unavailableLabel: bookString("picture.unavailable", lang), retryLabel: bookString("picture.retry", lang), onRetry: picture.retry } : undefined}
              printed={!!print}
              statePlateSrcs={statePlateSrcs}
              statePlateKey={statePlateId ?? undefined}
              tint={slot?.tint}
              occluders={page.occluders}
              fgSrc={plate?.fg}
              heroSrc={heroSrc}
              onHeroFailed={shownPose !== "idle" && sheet?.poses.idle ? setFailedPose : undefined}
              heroKey={`${page.id}|${slot?.pose ?? ""}`}
              overlays={overlays}
              items={items}
              onItem={tapItem}
              onArtTap={coverClip ? () => voice.playClip(coverClip) : staged && !allShown ? reveal : undefined}
              artTapLabel={bookString(onCover ? "hearTitle" : "picture.reveal", lang)}
              waitingForTap={waitingForTap}
              pictureLabel={pictureLabel}
            />
            {coverFront ? (
              <>
                <div className="bk-cover-title" data-book-text="" data-kind="cover" style={{ ...rectStyle(layout.textPage), padding: px(layout.pad.block) }}>
                  <h1 className="bk-title" style={{ fontSize: px(layout.titlePx) }}>
                    {book.title[lang]}
                  </h1>
                  {book.coverNameLine && (
                    <p className="bk-name-line" style={{ fontSize: px(Math.round(layout.titlePx * 0.5)) }}>
                      <Words text={book.coverNameLine[lang]} name={name} />
                    </p>
                  )}
                  <p className="bk-cover-line" style={{ fontSize: px(layout.typePx) }}>
                    {book.coverLine[lang]}
                  </p>
                  {togetherNote}
                </div>
                {layout.openRect && (
                  <div className="bk-open-row" style={rectStyle(layout.openRect)}>
                    {forward}
                  </div>
                )}
              </>
            ) : (
              <section
                ref={textRef}
                className="bk-text"
                tabIndex={-1}
                data-book-text=""
                data-end={atEnd ? "" : undefined}
                data-end-fit={atEnd && endCompact && layout.mode === "wide" ? "" : undefined}
                data-kind={layout.pageType === "spread" ? "panel" : layout.mode === "wide" ? "page" : "sheet"}
                data-choosing={choosing ? "" : undefined}
                data-reading-scroll={scrollReading ? "" : undefined}
                data-spine={layout.spine}
                style={textStyle}
              >
                {atEnd ? (
                  <BookEnd book={book} lang={lang} gender={gender} name={name} titlePx={layout.titlePx} typePx={typePx}
                    compact={layout.mode === "stacked" || box.height < 500 || endCompact}
                    shortPage={layout.mode === "stacked" && (endCompact || (!!playMoment && layout.textPage.h < 360))}
                    onReadAgain={() => {
                    // A fresh read begins with its question and first picture
                    // state, and may speak its repair prompts again.
                    setChoosingAt(null);
                    setStageRec({ at: COVER, n: 0 });
                    setHoldUntil(0);
                    prompted.current = null;
                    dispatch({ type: "toCover" });
                  }} onClose={onClose} goodnight={readMode === "bedtime"} playMoment={playMoment && { label: playMoment.label, onPlay: () => playMoment.onPlay(state.choiceId) }} />
                ) : onCover ? (
                  <div className="bk-cover-words" ref={wordsRef}>
                    <h1 className="bk-title" style={{ fontSize: px(layout.titlePx) }}>
                      {book.title[lang]}
                    </h1>
                    {book.coverNameLine && (
                      <p className="bk-name-line" style={{ fontSize: px(Math.round(typePx * 1.1)) }}>
                        <Words text={book.coverNameLine[lang]} name={name} />
                      </p>
                    )}
                    <p className="bk-cover-line" style={wordsStyle}>
                      {book.coverLine[lang]}
                    </p>
                  </div>
                ) : showWords ? (
                  <div className="bk-words" data-large-print={enlargeWords ? "" : undefined} ref={wordsRef} style={wordsStyle}>
                    {paras.map((p, i) => (
                      <p key={i} data-book-para={i}>
                        <Words text={p} name={name} />
                      </p>
                    ))}
                  </div>
                ) : null}
                {cards}
                {!coverFront && togetherNote}
                {pending && repair && (
                  <p className="bk-hint" data-book-repair-prompt="">
                    <PointingHand />
                    <span>{labelFor(repair.promptLabel, lang)}</span>
                  </p>
                )}
                {!atEnd && <nav className="bk-nav" data-compact={layout.compactNav ? "" : undefined} style={{ minBlockSize: px(layout.compactNav ? 56 : Math.min(layout.navPx, 96) - 8) }}>
                  {!onCover ? <KidToy tone="paper" shape="round" glyph={TURN_GLYPHS.back} data-book-back="" aria-label={bookString("back", lang)} onClick={back} /> : <span />}
                  {forward}
                </nav>}
              </section>
            )}
            {leaf && <div className="bk-leaf" data-dir={state.dir === 1 ? "fwd" : "back"} aria-hidden="true" style={{ ...rectStyle(leaf.rect), transformOrigin: leaf.origin, "--leaf-rot": leaf.rot } as CSSProperties} />}
          </div>
        )}
      </div>
    </div>
  );
}

/** The paper leaf of a facing turn: forward = the text page folds toward the
 *  spine; back = the art page folds toward it. */
function leafFor(layout: ReturnType<typeof computeBookPageLayout>, d: 1 | -1): { rect: Rect; origin: string; rot: string } {
  const textSpine = layout.spine; // the text page's spine side
  const artSpine = textSpine === "left" ? "right" : "left";
  const rect = d === 1 ? layout.textPage : layout.artPage;
  const side = d === 1 ? textSpine : artSpine;
  return { rect, origin: `${side} center`, rot: side === "left" ? "-92deg" : "92deg" };
}

export default BookReader;
