import { useEffect, useReducer, useRef } from "react";
import { Drama, Hand, Undo2 } from "lucide-react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { knownAgeMonthsOf } from "../../../../lib/age/forChild";
import { STUDIO3_STAGE } from "../../../../lib/studio3Art";
import { ArborMascot } from "../../../ui/ArborMascot";
import { kidSfx } from "../../audio/kidAudio";
import { kidMusicPlay, kidMusicStop } from "../../audio/kidMusic";
import { useGameVoice } from "../../game/useGameVoice";
import { onGamePiecePointerDown } from "../../game/gamePiece";
import { studioActivityFits, type StudioActivityId } from "../studioCatalog";
import {
  STAGE_PROPS, STAGE_PROP_CELL, STAGE_SPOTS, STAGE_START, canUndo, isOnStage, stageHasProps, stageLines, stagePhase, stageReduce,
  storyStageCopy, type StageAction, type StagePropId, type StageState,
} from "./storyStageModel";
import "../studioBase.css";
import "./studio3.css";
import "../games/makers/makerPalette.css";
import "./storyStage.css";

/** The clay maker "Make a puppet" opens (KS-05: Clay Theatre joins the stage). */
export const STORY_STAGE_PUPPET: StudioActivityId = "clay-theatre";

/** One prop, cut from the shipped story-props-v2 sheet (no new art). */
export function StageProp({ prop }: { prop: StagePropId }) {
  const [x, y] = STAGE_PROP_CELL[prop];
  return <span className="s3-stage__prop" aria-hidden="true" data-stage-prop={prop}
    style={{ backgroundImage: `url(${STUDIO3_STAGE.props})`, backgroundPosition: `${x}% ${y}%` }} />;
}

interface Show { state: StageState; cue: number; shows: number }
function showReduce(s: Show, a: StageAction): Show {
  const state = stageReduce(s.state, a);
  if (state === s.state) return s;
  return { state, cue: s.cue + 1, shows: a.type === "act" ? s.shows + 1 : s.shows };
}

export interface StoryStageProps {
  /** "Make a puppet": opens the clay maker (Back from it returns to the Story room). */
  onActivity: (id: StudioActivityId) => void;
  /** Start from a given stage (tests and the browser check); the child always starts empty. */
  initial?: StageState;
}

/** KS-05 Story Stage (KIDS-07): put props on the v30 stage, act it out, make a puppet. Sprout
 *  guides in the kid register with authored lines only; nothing is scored, timed or locked; the
 *  microphone is never used (D7). The picture never mirrors; the tray and buttons follow the
 *  child's language. Reduced motion: no pulse, curtain or wobble (storyStage.css). */
export default function StoryStage({ onActivity, initial = STAGE_START }: StoryStageProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = storyStageCopy(lang);
  const months = knownAgeMonthsOf(childProfile);
  const young = months !== null && months < 72;
  const [{ state, cue, shows }, dispatch] = useReducer(showReduce, { state: initial, cue: 0, shows: initial.acting ? 1 : 0 });
  const phase = stagePhase(state);
  const lines = stageLines(state, lang);
  const { speaking } = useGameVoice({ childId: childProfile.id, lang, text: lines, cueKey: `stage:${cue}` });
  const puppet = studioActivityFits(STORY_STAGE_PUPPET, childProfile, lang);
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
      {/* The picture never mirrors with the language. */}
      <div className="s3-stage__plate" dir="ltr">
        <img src={STUDIO3_STAGE.plate.src800} srcSet={`${STUDIO3_STAGE.plate.src800} 800w, ${STUDIO3_STAGE.plate.srcLarge} ${STUDIO3_STAGE.plate.largeWidth}w`} sizes="(max-width: 640px) 240vw, 110vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
        <div className="s3-stage__map">
          {STAGE_SPOTS.map((spot, i) => {
            const prop = state.placed[i];
            const name = copy.spotNames[spot.key];
            return <button key={spot.key} type="button" className="s3-stage__spot" data-stage-spot={spot.key} data-filled={!!prop} data-ready={!!state.picked}
              aria-label={prop ? copy.spotWith(name, copy.propNames[prop]) : name} onClick={() => dispatch({ type: "place", spot: i })}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
              <span className="s3-stage__ring" aria-hidden="true" />
              {prop && <span className="s3-stage__actor" key={`${prop}:${shows}`} data-acting={state.acting}><StageProp prop={prop} /></span>}
            </button>;
          })}
          {state.acting && <span className="s3-stage__curtain" key={`curtain:${shows}`} aria-hidden="true" data-stage-curtain=""><i data-side="left" /><i data-side="right" /></span>}
        </div>
      </div>
    </div>
    <div className="s3-tray s3-stage__tray">
      <div className="s3-stage__guide">
        <span className="s3-stage__sprout" data-speaking={speaking}><ArborMascot detailed size={56} mood={state.acting ? "cheer" : phase === "picked" ? "think" : "happy"} /></span>
        <p className="s3-say" aria-live="polite" key={cue} data-stage-say="">{lines.join(" ")}</p>
      </div>
      <div className="s3-tray__row s3-stage__props" role="group" aria-label={copy.tray}>
        <span className="s3-tray__cap">{copy.tray}</span>
        {STAGE_PROPS.map((p) => {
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
      </div>
    </div>
  </section>;
}
export { StoryStage };
