/** The Valley Lantern Run (pack `valley-missions-proof`, mission `lantern-relay`): Pep needs a
 *  lantern at the workshop, and Rover carries it. invite -> bench (pick a road where the age
 *  allows) -> drive (ONE chapter of the real Wind-up Racer, pinned seed) -> retry from rest ->
 *  arrival (the chapter's own flower: the lantern is lit, the story is read back) -> leave.
 *  Every stage has a way back to the Toybox; leaving mid-run unmounts the racer, which stops
 *  its loop, timers and sound. No score, timer or record: state lives in this component only. */
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { ArrowRight, RotateCw } from "lucide-react";
import type { AgedChild } from "../../../../../lib/age/forChild";
import { STUDIO3_CAST, STUDIO3_GARAGE, STUDIO3_ROOM_PLATES } from "../../../../../lib/studio3Art";
import { useGameVoice } from "../../../game/useGameVoice";
import { WindupRound, type WindupVisit } from "../../games/makers/windupRace/WindupRace";
import type { PlaceId } from "../../games/makers/windupRace/windupRaceRules";
import { lanternCopy, lanternReadBack } from "./lanternCopy";
import { LanternGlyph } from "./LanternGlyph";
import { lanternRoute, lanternRoutesFor, lanternStart, type LanternAction, type LanternRouteId, type LanternState } from "./lanternRules";
import { lanternImproveWords, lanternRunReduce, lanternSeedOf, type LanternImprove, type LanternRunAction } from "./lanternImprove";
import { LanternImproveChoices } from "./LanternImproveChoices";
import "../../studioGame.css";
import "./lanternStages.css";

/** How long the drive's opening line stays over the racer before it steps back (ms). */
export const LANTERN_DRIVE_HINT_MS = 5000;
const noop = () => {};

export interface LanternRunProps {
  child: (AgedChild & { id?: string }) | null | undefined;
  lang: "en" | "he";
  onLeave: () => void;
  /** Tests start at a later stage; the Toybox always starts at the invite. */
  initial?: Partial<LanternState>;
  /** Valley Missions (missions/discover): shown under the arrival's own buttons (next in the valley). */
  next?: ReactNode;
}

export default function LanternRun({ child, lang, onLeave, initial, next }: LanternRunProps) {
  const routes = useMemo(() => lanternRoutesFor(child), [child]);
  const [state, dispatch] = useReducer((s: LanternState, a: LanternRunAction) => lanternRunReduce(s, a, routes), undefined, () => ({ ...lanternStart(routes), ...initial }));
  const c = lanternCopy(lang);
  const dir = lang === "he" ? "rtl" : "ltr";
  const route = lanternRoute(state.route);
  const shown = route.id === "wind-explorer" ? "wind-explorer" : "gentle";

  // The change chosen after an arrival (lanternImprove.ts): its line leads the next drive's strip.
  const [changed, setChanged] = useState<LanternImprove | null>(null);
  const leaving = state.stage === "leave";
  const onLeaveRef = useRef(onLeave); onLeaveRef.current = onLeave;
  useEffect(() => { if (leaving) onLeaveRef.current(); }, [leaving]);

  // The drive's line shows for a moment at each new drive, then steps back; the retry line stays
  // until the child winds again (or Rover reaches the flower).
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (state.stage !== "drive" || !state.round) return;
    setHint(true);
    const id = setTimeout(() => setHint(false), LANTERN_DRIVE_HINT_MS);
    return () => clearTimeout(id);
  }, [state.round]); // eslint-disable-line react-hooks/exhaustive-deps -- once per new drive, not on "Wind again"

  const readBack = lanternReadBack(lang, state.route, state.stops);
  const spoken = state.stage === "invite" ? c.invite : state.stage === "bench" ? c.bench : state.stage === "arrival" ? [c.arrival, ...readBack] : "";
  useGameVoice({ childId: child?.id ?? "", lang, text: spoken, cueKey: `lantern:${state.stage}:${state.round}`, enabled: !!spoken });

  const go = (action: LanternAction) => { if (action.type !== "drive") setChanged(null); dispatch(action); };
  const improve = (choice: LanternImprove) => { setChanged(choice); dispatch({ type: "improve", choice }); };
  const leaveButton = (extra = "") => <button type="button" className={`studio-game-button-v2 lantern-leave${extra}`} data-lantern-leave="" onClick={() => go({ type: "leave" })}>{c.leave}</button>;

  if (leaving) return null;

  if (state.stage === "drive" || state.stage === "retry") {
    const visit: WindupVisit = {
      chapter: route.chapter, seed: lanternSeedOf(state),
      onGoal: () => go({ type: "goal" }),
      onStop: (place: PlaceId) => go({ type: "stop", place }),
    };
    const strip = state.stage === "retry" ? c.retry : hint ? (changed ? lanternImproveWords(lang, changed).line : c.drive[shown]) : null;
    return <div className="studio-game-view studio-game-view--play lantern lantern-drive" data-lantern-stage={state.stage} data-lantern-route={route.id} data-lantern-chapter={route.chapter} data-lantern-seed={lanternSeedOf(state)} role="region" aria-label={c.title} dir={dir}>
      <div className="studio-game-view__mechanic">
        <WindupRound key={state.round} onAgain={noop} mission={visit} />
      </div>
      <div className="lantern-drive__bar">
        {strip && <p className="lantern-strip" role="status" data-lantern-strip={state.stage}>
          <LanternGlyph className="lantern-glyph lantern-strip__glyph" />
          <span>{strip}</span>
          {state.stage === "retry" && <button type="button" className="studio-game-button-v2 lantern-strip__again" data-lantern-wind-again="" onClick={() => go({ type: "drive" })}><RotateCw size={18} aria-hidden="true" />{c.windAgain}</button>}
        </p>}
        {leaveButton(" lantern-leave--drive")}
      </div>
    </div>;
  }

  const plate = STUDIO3_ROOM_PLATES.toybox, pep = STUDIO3_CAST.pep;
  const lit = state.stage === "arrival";
  return <section className="studio-game-view lantern" data-lantern-stage={state.stage} data-lantern-route={route.id} aria-label={c.title} dir={dir}>
    <div className="studio-game-view__environment" aria-hidden="true"><img src={plate.src800} alt="" draggable={false} decoding="async" /></div>
    <div className={`studio-game-card${lit ? " studio-game-card--result" : ""}`}>
      <div className="studio-game-card__window lantern-scene" dir="ltr" data-lit={lit ? "" : undefined} role="img" aria-label={lit ? c.scene.arrival : c.scene.invite}>
        <img className="lantern-scene__room" src={plate.src800} alt="" draggable={false} decoding="async" />
        <img className="lantern-scene__rover" src={STUDIO3_GARAGE.rover} alt="" draggable={false} decoding="async" />
        <LanternGlyph lit={lit} className="lantern-glyph lantern-scene__lantern" />
        <img className="lantern-scene__pep" src={pep.src360} alt="" draggable={false} decoding="async" style={{ aspectRatio: `${pep.aspect} / 1` }} />
      </div>
      <div className="studio-game-card__body">
        <p className="studio-game-card__kicker">{c.title}</p>
        {state.stage === "invite" && <>
          <h2 className="studio-game-card__title lantern-line" data-lantern-line="">{c.invite}</h2>
          <div className="studio-game-card__actions">
            {leaveButton()}
            <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" data-lantern-go="" onClick={() => go({ type: "go" })}>{c.letsGo}<ArrowRight size={22} aria-hidden="true" /></button>
          </div>
        </>}
        {state.stage === "bench" && <>
          <h2 className="studio-game-card__title lantern-line" data-lantern-line="">{c.bench}</h2>
          {routes.length > 1 && <fieldset className="lantern-routes" data-lantern-routes="">
            <legend>{c.whichWay}</legend>
            {routes.map((r) => {
              const words = c.routes[r.id === "wind-explorer" ? "wind-explorer" : "gentle"];
              return <button key={r.id} type="button" className="lantern-route" data-lantern-route-choice={r.id} aria-pressed={state.route === r.id} onClick={() => go({ type: "route", route: r.id as LanternRouteId })}>
                <strong>{words.name}</strong><small>{words.line}</small>
              </button>;
            })}
          </fieldset>}
          <div className="studio-game-card__actions">
            {leaveButton()}
            <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" data-lantern-drive="" onClick={() => go({ type: "drive" })}>{c.driveButton}<ArrowRight size={22} aria-hidden="true" /></button>
          </div>
        </>}
        {state.stage === "arrival" && <>
          <h2 className="studio-game-card__title lantern-line" data-lantern-line="">{c.arrival}</h2>
          <div className="lantern-story" data-lantern-story="">{readBack.map((line) => <p key={line}>{line}</p>)}</div>
          <div className="studio-game-card__actions">
            <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" data-lantern-again="" onClick={() => go({ type: "again" })}><RotateCw size={20} aria-hidden="true" />{c.again}</button>
            {leaveButton()}
          </div>
          <LanternImproveChoices lang={lang} current={{ route: state.route, seed: lanternSeedOf(state) }} routes={routes} onChoose={improve} />
          {next}
        </>}
      </div>
    </div>
  </section>;
}
