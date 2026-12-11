/** Chaos Garage → the big track (missions/garage). The build from the existing Chaos Garage
 *  bench drives ONE chapter of the real Wind-up Racer (the Lantern Run's WindupVisit adapter),
 *  its parts turned into the racer's bounded RoverTune (garageDriveRules.ts). While Rover runs,
 *  a part that acts says so on the strip; at the flower the card reads back what each part did
 *  (only what really happened), and the child may change ONE part and drive again, drive the
 *  same build again, or go back to the garage. Leaving mid-run unmounts the racer (loop, timers
 *  and sound stop). No score, time or record: the build stays the garage's session draft. */
import { useEffect, useMemo, useReducer, useRef, useState, type RefObject } from "react";
import { ArrowLeft, ArrowRight, RotateCw } from "lucide-react";
import type { AgedChild } from "../../../../../lib/age/forChild";
import { STUDIO3_CAST, STUDIO3_GARAGE } from "../../../../../lib/studio3Art";
import { useGameVoice } from "../../../game/useGameVoice";
import { WindupRound, type WindupVisit } from "../../games/makers/windupRace/WindupRace";
import type { RunEventKind } from "../../games/makers/windupRace/windupRaceRules";
import { GarageRover } from "../../studio3/ChaosGarage";
import type { GarageBuild } from "../../studio3/garageRules";
import { studio3Copy } from "../../studio3/studio3Copy";
import { fillGarageLine, garageDriveCopy, type GarageDriveCopy } from "./garageDriveCopy";
import {
  garageDriveCourse, garageDriveReduce, garageDriveStart, garageDriveSummary, garageImproveChoices, garageLiveLine, garageTune,
  type GarageDriveState, type GarageImprove, type GarageLiveLine, type GaragePart,
} from "./garageDriveRules";
import { useReturnFocus, useStepFocus } from "../useStepFocus";
import "../../studioGame.css";
import "./garageDrive.css";

/** How long the opening line, and a part's live line, stay over the racer (ms). */
export const GARAGE_DRIVE_HINT_MS = 5000;
export const GARAGE_LIVE_MS = 2800;
const noop = () => {};
const springKey = (winds: number) => (winds === 3 ? "tight" : winds === 1 ? "soft" : "middle") as "tight" | "soft" | "middle";

export interface GarageDriveProps {
  child: (AgedChild & { id?: string }) | null | undefined;
  lang: "en" | "he";
  /** The build on the garage bench. */
  build: GarageBuild;
  /** 7–8: the windy course, three changes and one trade-off (garageDriveOlder). */
  older: boolean;
  /** A changed part goes back to the garage bench (its own session draft). */
  onBuild: (build: GarageBuild) => void;
  onLeave: () => void;
  /** Tests start at a later stage. */
  initial?: Partial<GarageDriveState>;
}

/** The name of a build's part (the garage's own words; the spring's tightness for the winds). */
function partName(lang: "en" | "he", c: GarageDriveCopy, part: GaragePart, build: GarageBuild): string {
  const g = studio3Copy(lang).garage;
  if (part === "wheels") return g.wheelNames[build.wheels];
  if (part === "addon") return g.addonNames[build.addon];
  return c.springNames[springKey(build.winds)];
}
function partHint(c: GarageDriveCopy, part: GaragePart, build: GarageBuild): string {
  if (part === "wheels") return c.wheelHints[build.wheels];
  if (part === "addon") return c.addonHints[build.addon];
  return c.springHints[springKey(build.winds)];
}

export default function GarageDrive({ child, lang, build: bench, older, onBuild, onLeave, initial }: GarageDriveProps) {
  const [state, dispatch] = useReducer(garageDriveReduce, undefined, () => ({ ...garageDriveStart(bench), ...initial }));
  const c = garageDriveCopy(lang);
  const dir = lang === "he" ? "rtl" : "ltr";
  const course = garageDriveCourse(older);
  const tune = useMemo(() => garageTune(state.build), [state.build]);
  const leaving = state.stage === "leave";
  const onLeaveRef = useRef(onLeave); onLeaveRef.current = onLeave;
  useEffect(() => { if (leaving) onLeaveRef.current(); }, [leaving]);
  const onBuildRef = useRef(onBuild); onBuildRef.current = onBuild;
  useEffect(() => { onBuildRef.current(state.build); }, [state.build]);

  // What happened on this drive (the racer's own events), for the read-back at the flower.
  const seen = useRef(new Set<RunEventKind>());
  const [seenAtGoal, setSeenAtGoal] = useState<ReadonlySet<RunEventKind>>(() => new Set());
  const [live, setLive] = useState<GarageLiveLine | null>(null);
  const [hint, setHint] = useState(() => state.stage === "drive");
  useEffect(() => {
    seen.current = new Set(); setLive(null);
    if (state.stage !== "drive") return;
    setHint(true);
    const id = setTimeout(() => setHint(false), GARAGE_DRIVE_HINT_MS);
    return () => clearTimeout(id);
  }, [state.round]); // eslint-disable-line react-hooks/exhaustive-deps -- once per new drive
  useEffect(() => {
    if (!live) return;
    const id = setTimeout(() => setLive(null), GARAGE_LIVE_MS);
    return () => clearTimeout(id);
  }, [live]);

  const summary = useMemo(() => garageDriveSummary(state.build, seenAtGoal, older), [state.build, seenAtGoal, older]);
  const readBack = [...summary.effects.map((e) => c.effects[e]), ...(summary.tradeOff ? [c.tradeOffs[summary.tradeOff]] : [])];
  const arrived = state.stage === "arrival";
  useGameVoice({ childId: child?.id ?? "", lang, text: arrived ? [c.arrival, ...(readBack.length ? readBack : [c.plain])] : "", cueKey: `garage-drive:${state.round}:${state.stage}`, enabled: arrived });

  // Keyboard and screen reader: each new stage (and each fresh drive) puts focus on its own
  // control — on the track the way back (the one control that stays while the racer's own buttons
  // come and go with its phases), Wind again at rest, Drive again at the flower — never on the page
  // body. Also on arrival from the garage bench, whose door this screen replaced.
  // Closed: focus goes back to the door in the room that opened it. Wave 8: in the same commit
  // as the stage swap (sync), so the page body never holds focus at rest or at the flower.
  useReturnFocus("[data-garage-track]");
  const rootRef = useRef<HTMLElement | null>(null);
  useStepFocus(rootRef, `${state.stage}:${state.round}`, state.stage === "rest" ? "[data-garage-drive-wind]" : state.stage === "arrival" ? "[data-garage-drive-again]" : "[data-garage-drive-leave]", true, true);

  const leaveButton = (extra = "") => <button type="button" className={`studio-game-button-v2 garage-drive__leave${extra}`} data-garage-drive-leave="" onClick={() => dispatch({ type: "leave" })}>
    <ArrowLeft size={18} aria-hidden="true" className="garage-drive__back-icon" />{c.backToGarage}
  </button>;

  if (leaving) return null;

  if (state.stage === "drive" || state.stage === "rest") {
    const build = state.build;
    const visit: WindupVisit = {
      chapter: course.chapter, seed: course.seed, tune,
      // Wave 6: Back and Wind again on this bar share focus with the racer, so its next phase
      // (winding after a rest, the run after Go) takes focus on from them too.
      focusScope: "[data-garage-drive-stage]",
      onGoal: () => { setSeenAtGoal(new Set(seen.current)); dispatch({ type: "goal" }); },
      onStop: () => dispatch({ type: "stop" }),
      onEvent: (kind) => {
        seen.current.add(kind);
        const line = garageLiveLine(build, kind);
        if (line) { setLive(line); setHint(false); }
      },
    };
    const opening = state.changed ? fillGarageLine(c.changed, partName(lang, c, state.changed, build)) : c.drive;
    // At rest the way on (Wind again) always shows; a slide back down the ramp says why it stopped.
    const resting = state.stage === "rest";
    const strip = resting ? (live === "steep" ? c.live.steep : c.rest) : live ? c.live[live] : hint ? opening : null;
    return <div ref={rootRef as RefObject<HTMLDivElement>} className="studio-game-view studio-game-view--play garage-drive garage-drive--track" data-garage-drive-stage={state.stage} data-garage-drive-chapter={course.chapter} data-garage-drive-build={`${build.wheels}:${build.winds}:${build.addon}`} role="region" aria-label={c.title} dir={dir}>
      <div className="studio-game-view__mechanic">
        <WindupRound key={state.round} onAgain={noop} mission={visit} />
      </div>
      <div className="garage-drive__bar">
        <span className="garage-drive__build" data-garage-drive-badge=""><GarageRover build={build} alt={c.buildAlt} /></span>
        {strip && <p className="garage-drive__strip" role="status" data-garage-drive-strip={resting ? "rest" : live ?? state.stage}>
          <span>{strip}</span>
          {resting && <button type="button" className="studio-game-button-v2 garage-drive__again" data-garage-drive-wind="" onClick={() => dispatch({ type: "wind" })}><RotateCw size={18} aria-hidden="true" />{c.windAgain}</button>}
        </p>}
        {leaveButton(" garage-drive__leave--track")}
      </div>
    </div>;
  }

  const plate = STUDIO3_GARAGE.plate;
  const choices: GarageImprove[] = garageImproveChoices(state.build, older);
  return <section ref={rootRef} className="studio-game-view garage-drive" data-garage-drive-stage={state.stage} data-garage-drive-build={`${state.build.wheels}:${state.build.winds}:${state.build.addon}`} aria-label={c.title} dir={dir}>
    <div className="studio-game-view__environment" aria-hidden="true"><img src={plate.src800} alt="" draggable={false} decoding="async" /></div>
    <div className="studio-game-card studio-game-card--result">
      <div className="studio-game-card__window garage-drive-scene" dir="ltr" role="img" aria-label={c.sceneArrival}>
        <img className="garage-drive-scene__room" src={plate.src800} alt="" draggable={false} decoding="async" />
        <span className="garage-drive-scene__rover"><GarageRover build={state.build} alt="" /></span>
        <span className="garage-drive-scene__crew" aria-hidden="true">
          <img src={STUDIO3_CAST.bebe.src360} alt="" draggable={false} decoding="async" />
          <img src={STUDIO3_CAST.gobgob.src360} alt="" draggable={false} decoding="async" />
        </span>
      </div>
      <div className="studio-game-card__body">
        <p className="studio-game-card__kicker">{c.title}</p>
        <h2 className="studio-game-card__title garage-drive__line" data-garage-drive-line="">{c.arrival}</h2>
        <div className="garage-drive__story" data-garage-drive-story="">
          {readBack.length ? <>
            <p className="garage-drive__lead">{c.partsDid}</p>
            {summary.effects.map((e) => <p key={e} data-garage-drive-effect={e}>{c.effects[e]}</p>)}
            {summary.tradeOff && <p data-garage-drive-tradeoff={summary.tradeOff}>{c.tradeOffs[summary.tradeOff]}</p>}
          </> : <p>{c.plain}</p>}
        </div>
        <div className="studio-game-card__actions">
          <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" data-garage-drive-again="" onClick={() => dispatch({ type: "again" })}><RotateCw size={20} aria-hidden="true" />{c.again}</button>
          {leaveButton()}
        </div>
        <fieldset className="garage-drive__improve" data-garage-drive-improve="" data-count={choices.length}>
          <legend>{c.improve}</legend>
          {choices.map((choice) => {
            const b = choice.build;
            const pic = choice.part === "wheels" ? STUDIO3_GARAGE.wheels[b.wheels] : choice.part === "addon" ? STUDIO3_GARAGE.addons[b.addon] : null;
            return <button key={choice.part} type="button" className="garage-drive__choice" data-garage-drive-choice={choice.part} data-to={choice.part === "wheels" ? b.wheels : choice.part === "addon" ? b.addon : b.winds} onClick={() => dispatch({ type: "improve", build: b })}>
              <span className="garage-drive__choice-pic" aria-hidden="true">
                {pic ? <img src={pic} alt="" draggable={false} /> : <span className="garage-drive__spring">{[1, 2, 3].map((n) => <i key={n} data-on={n <= b.winds} />)}</span>}
              </span>
              <span className="garage-drive__choice-words"><strong>{partName(lang, c, choice.part, b)}</strong><small>{partHint(c, choice.part, b)}</small></span>
              <ArrowRight size={18} aria-hidden="true" className="garage-drive__choice-go" />
            </button>;
          })}
        </fieldset>
      </div>
    </div>
  </section>;
}
