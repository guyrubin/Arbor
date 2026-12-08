import { useEffect, useReducer, useRef } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Drama, Hand, Sailboat, Undo2, Clapperboard } from "lucide-react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { knownAgeMonthsOf } from "../../../../lib/age/forChild";
import { STUDIO3_STAGE, studio3Host } from "../../../../lib/studio3Art";
import { kidSfx } from "../../audio/kidAudio";
import { kidMusicPlay, kidMusicStop } from "../../audio/kidMusic";
import { useGameVoice } from "../../game/useGameVoice";
import { onGamePiecePointerDown } from "../../game/gamePiece";
import { studioActivityFits, type StudioActivityId } from "../studioCatalog";
import {
  STAGE_MOMENT_CELL, STAGE_PROP_CELL, STAGE_SPOTS, STAGE_START, canUndo, isKitProp, stageSpotOrder, isOnStage, readStageDraft, settledStage, stageHasProps, stageLines, stagePhase, stageReduce,
  stageTray, storyStageCopy, writeStageDraft, type StageAction, type StagePieceId, type StageState,
} from "./storyStageModel";
import { STUDIO3_ROOMS } from "./studio3Rooms";
import "../studioBase.css";
import "./studio3.css";
import "../games/makers/makerPalette.css";
import "./storyStage.css";

/** The clay maker "Make a puppet" opens (KS-05: Clay Theatre joins the stage, carrying the props). */
export const STORY_STAGE_PUPPET: StudioActivityId = "clay-theatre";
/** The maker "Make a boat" opens (KS-09: The Paper Boat, Book → Play this moment → Make a boat). */
export const STORY_STAGE_BOAT: StudioActivityId = "paper-boat";
/** The theatre's shipped game, the stage's "Watch a story" door (the room's own record of it). */
const theatre = STUDIO3_ROOMS.story.find((s) => s.target.kind === "storyStage")?.target;
export const STORY_STAGE_WATCH: StudioActivityId | null = theatre?.kind === "storyStage" ? theatre.watch : null;

/** One prop, cut from the shipped story-props-v2 sheet (a book moment's piece: from the shipped
 *  canal-pieces-v2 sheet, the same 3 x 2 grid). No new art. */
export function StageProp({ prop }: { prop: StagePieceId }) {
  const [x, y] = isKitProp(prop) ? STAGE_PROP_CELL[prop] : STAGE_MOMENT_CELL[prop];
  return <span className="s3-stage__prop" aria-hidden="true" data-stage-prop={prop}
    style={{ backgroundImage: `url(${isKitProp(prop) ? STUDIO3_STAGE.props : STUDIO3_STAGE.moments})`, backgroundPosition: `${x}% ${y}%` }} />;
}

interface Show { state: StageState; cue: number; shows: number }
function showReduce(s: Show, a: StageAction): Show {
  const state = stageReduce(s.state, a);
  if (state === s.state) return s;
  return { state, cue: s.cue + 1, shows: a.type === "act" ? s.shows + 1 : s.shows };
}

export interface StoryStageProps {
  /** "Make a puppet" (Clay Theatre, with the placed props on its set) and "Watch a story" (Story
   *  Theater). Back from either returns to this stage, as the child left it. */
  onActivity: (id: StudioActivityId) => void;
  /** "Back to the books" (My books; its Back returns here). Drawn only when `fromBooks`: the
   *  pill says "back", so it appears only when the child really came to the stage from the books. */
  onBooks?: () => void;
  /** The child arrived on the stage from My books (a book opened here, then Back). */
  fromBooks?: boolean;
  /** KS-05 joins (A2-09): the child pressed "Play this moment" in a book; "Back to the book" opens
   *  that book again (Read → Play → Make → Return). Takes the place of the other way-back pill. */
  onBook?: () => void;
  /** The title of that book, in the child's language: the guide names it as the book's moment
   *  arrives (A2-09 follow-up: the stage visibly holds the book the child just read). */
  bookTitle?: string;
  /** Otherwise the pill names the place the child really came from (the bar's own Back words):
   *  `label` is that place's "Back to <place>" words (studio3Origin originWords().back). */
  back?: { label: string; onBack: () => void };
  /** Start from a given stage (tests). Otherwise the stage this child left in this tab, or empty. */
  initial?: StageState;
}

/** KS-05 Story Stage (KIDS-07): watch a story, put props on the v30 stage, act it out, make a
 *  puppet, back to the books. The Story room's host guides (one place, one host) in the kid
 *  register with authored lines only; nothing is scored, timed or locked; the microphone is never
 *  used (D7). The picture never mirrors; the tray and buttons follow the child's language.
 *  Reduced motion: no pulse, curtain or wobble (storyStage.css). */
export default function StoryStage({ onActivity, onBooks, fromBooks = false, onBook, bookTitle, back, initial }: StoryStageProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = storyStageCopy(lang);
  const host = studio3Host("story");
  const months = knownAgeMonthsOf(childProfile);
  // KS3-I A10: the same under-five cut the kid bar uses (KidModeOverlay) for the 72 px targets.
  const young = months !== null && months < 60;
  const [{ state, cue, shows }, dispatch] = useReducer(showReduce, null, (): Show => {
    const start = initial ?? readStageDraft(childProfile.id) ?? STAGE_START;
    return { state: start, cue: 0, shows: start.acting ? 1 : 0 };
  });
  // The stage the child leaves (for a puppet, a story or the books) is the stage they come back to.
  useEffect(() => { writeStageDraft(childProfile.id, settledStage(state)); }, [childProfile.id, state]);
  const phase = stagePhase(state);
  const lines = stageLines(state, lang, onBook ? bookTitle : null);
  const { speaking } = useGameVoice({ childId: childProfile.id, lang, text: lines, cueKey: `stage:${cue}` });
  const puppet = studioActivityFits(STORY_STAGE_PUPPET, childProfile, lang);
  // "Make a boat" while the Paper Boat's moment is on this stage (KS-09: Book → Play → Make a boat).
  const boat = state.moment === "boat" && studioActivityFits(STORY_STAGE_BOAT, childProfile, lang);
  // "Back to the book" when a book's "Play this moment" brought the child here; else "Back to the
  // books" only when the child came from the books; otherwise the real origin.
  const book = onBook ?? null;
  const books = !book && fromBooks && onBooks ? onBooks : null;
  const backPill = book || books ? null : back ?? null;
  const watch = STORY_STAGE_WATCH && studioActivityFits(STORY_STAGE_WATCH, childProfile, lang) ? STORY_STAGE_WATCH : null;
  useEffect(() => {
    kidMusicPlay("story");
    return () => kidMusicStop();
  }, []);
  const lastShows = useRef(shows);
  useEffect(() => {
    if (shows > lastShows.current) kidSfx("finish", 0.6);
    lastShows.current = shows;
  }, [shows]);

  return <section className="studio-v2 s3-stage" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-stage={phase} data-young={young} onPointerDownCapture={onGamePiecePointerDown}>
    <div className="s3-stage__view">
      {/* The same plate, blurred, fills any band the picture leaves on a tall or wide screen. */}
      <img className="s3-stage__fill" src={STUDIO3_STAGE.plate.src800} alt="" aria-hidden="true" draggable={false} decoding="async" />
      {/* The picture never mirrors with the language. */}
      <div className="s3-stage__plate" dir="ltr">
        <img src={STUDIO3_STAGE.plate.src800} srcSet={`${STUDIO3_STAGE.plate.src800} 800w, ${STUDIO3_STAGE.plate.srcLarge} ${STUDIO3_STAGE.plate.largeWidth}w`} sizes="(max-width: 640px) 240vw, 110vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
        <div className="s3-stage__map">
          {/* Spots in the child's reading order (HE: right to left) so focus and a screen reader
              cross the stage the way the show narrates it; each keeps its painted place. */}
          {stageSpotOrder(lang).map((i) => {
            const spot = STAGE_SPOTS[i];
            const prop = state.placed[i];
            const name = copy.spotNames[spot.key];
            return <button key={spot.key} type="button" className="s3-stage__spot" data-stage-spot={spot.key} data-filled={!!prop} data-ready={!!state.picked}
              aria-label={prop ? copy.spotWith(name, copy.propNames[prop]) : name} onClick={() => dispatch({ type: "place", spot: i })}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
              <span className="s3-stage__ring" aria-hidden="true" />
              {prop && <span className="s3-stage__actor" key={`${prop}:${shows}`} data-acting={state.acting}><StageProp prop={prop} /></span>}
            </button>;
          })}
          {state.acting && <span className="s3-stage__curtain" key={`curtain:${shows}`} aria-hidden="true" data-stage-curtain=""><i data-side="left" /><i data-side="right" /><b /></span>}
        </div>
      </div>
      {/* KS-05 joins: read or watch → the stage → back to the book. Frosted pills on the picture's foot. */}
      {(watch || book || books || backPill) && <div className="s3-stage__more">
        {watch && <button type="button" className="s3-stage__pill" data-stage-watch="" onClick={() => onActivity(watch)}><Clapperboard size={18} aria-hidden="true" />{copy.watch}</button>}
        {book && <button type="button" className="s3-stage__pill" data-stage-book="" onClick={book}><BookOpen size={18} aria-hidden="true" />{copy.book}</button>}
        {books && <button type="button" className="s3-stage__pill" data-stage-books="" onClick={books}><BookOpen size={18} aria-hidden="true" />{copy.books}</button>}
        {backPill && <button type="button" className="s3-stage__pill" data-stage-back="" onClick={backPill.onBack}>{lang === "he" ? <ArrowRight size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}{backPill.label}</button>}
      </div>}
    </div>
    <div className="s3-tray s3-stage__tray">
      <div className="s3-stage__guide">
        <span className="s3-stage__host" data-speaking={speaking} data-studio3-host={host.crew}><img src={state.acting ? host.cheer : host.src480} alt="" draggable={false} decoding="async" /></span>
        <p className="s3-say" aria-live="polite" key={cue} data-stage-say="">{lines.join(" ")}</p>
      </div>
      <div className="s3-tray__row s3-stage__props" role="group" aria-label={copy.tray}>
        <span className="s3-tray__cap">{copy.tray}</span>
        {stageTray(state).map((p) => {
          const out = isOnStage(state, p);
          return <button key={p} type="button" className="s3-part" data-stage-tray={p} data-out={out || undefined} aria-pressed={state.picked === p}
            aria-hidden={out || undefined} tabIndex={out ? -1 : undefined} aria-label={copy.propNames[p]} onClick={() => dispatch({ type: "pick", prop: p })}>
            <StageProp prop={p} />
          </button>;
        })}
      </div>
      <div className="s3-tray__go s3-stage__go">
        <button type="button" className="s3-tray__undo" data-stage-undo="" disabled={!canUndo(state)} onClick={() => dispatch({ type: "undo" })}><Undo2 size={20} aria-hidden="true" />{copy.undo}</button>
        <button type="button" className="studio-v2__action-button" data-stage-act="" disabled={!stageHasProps(state)} onClick={() => dispatch({ type: "act" })}><Drama size={20} aria-hidden="true" />{copy.act}</button>
        {puppet && <button type="button" className="s3-tray__undo" data-stage-puppet="" onClick={() => onActivity(STORY_STAGE_PUPPET)}><Hand size={20} aria-hidden="true" />{copy.puppet}</button>}
        {boat && <button type="button" className="s3-tray__undo" data-stage-boat="" onClick={() => onActivity(STORY_STAGE_BOAT)}><Sailboat size={20} aria-hidden="true" />{copy.makeBoat}</button>}
      </div>
    </div>
  </section>;
}
export { StoryStage };
