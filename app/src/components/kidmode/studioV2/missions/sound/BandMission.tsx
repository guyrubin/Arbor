import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type ReactNode } from "react";
import { Music, Play, RotateCcw, Shuffle, X } from "lucide-react";
import { STUDIO3_CAST, STUDIO3_ROOM_PLATES, STUDIO3_SPRITES, type Studio3CastId } from "../../../../../lib/studio3Art";
import { useKidReadAloudMuted } from "../../../audio/kidAudio";
import type { KidSoundBank } from "../../../audio/kidSoundBank";
import { useGameVoice } from "../../../game/useGameVoice";
import { useConfirmedStudioCreations } from "../../studioCreations";
import { pendingStrums } from "../../studio3/soundWorkshopModel";
import { bandCopy } from "./bandCopy";
import { BAND_STEP_MS, BAND_STEPS, bandDelayTo, bandHits, bandSchedule, bandShowOver, bandStepOf } from "./bandClock";
import { BAND_LAYERS, bandKeepMix, bandMixFor, bandOwnMelody, bandReady, bandReduce, bandResume, bandTuneFor, type BandAction, type BandLayer, type BandState } from "./bandRules";
import { useMissionEscape, useReturnFocus, useStepFocus } from "../useStepFocus";
import "./band.css";

export interface BandMissionProps {
  lang: "en" | "he";
  childId: string;
  /** The Sound Workshop's file sound bank (Sound off, hidden tab and Kid-Mode-only apply there). */
  bank: MutableRefObject<KidSoundBank | null>;
  /** Leave: back to the Sound Workshop, nothing lost, nothing marked. */
  onClose: () => void;
  /** Valley Missions (missions/discover): shown under the finish's own buttons (next in the valley). */
  next?: ReactNode;
}

/** The band on the show's stage: the Sound Workshop's own cast (plate %, x centre, y feet, h). */
export const BAND_CREW: readonly { who: Studio3CastId; x: number; y: number; h: number; flip?: boolean }[] = [
  { who: "aya", x: 24, y: 96, h: 46 },
  { who: "pep", x: 50, y: 96, h: 34 },
  { who: "gobgob", x: 77, y: 98, h: 70, flip: true },
];

/** Each piece's picture: the room's own looping drum and chimes sprites, and the Sound Orbit
 *  star harp and drum (orbit-instruments-v2: top row at rest, bottom row lit). No new art. */
function BandArt({ layer, hit }: { layer: BandLayer; hit: boolean }) {
  if (layer === "beat" || layer === "sparkle") {
    const sheet = STUDIO3_SPRITES[layer === "beat" ? "drum" : "chimes"];
    return <span className="band-sprite" aria-hidden="true" data-band-art={layer} data-playing={hit || undefined}
      style={{ ["--band-sheet" as string]: `url(${sheet.src})`, ["--band-cell" as string]: sheet.aspect }} />;
  }
  const at = (layer === "melody" ? 0 : 2) + (hit ? 3 : 0);
  return <span className="band-orbit" aria-hidden="true" data-band-art={layer} data-lit={hit || undefined}
    style={{ backgroundPosition: `${(at % 3) * 50}% ${Math.floor(at / 3) * 100}%` }} />;
}

const now = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());

/** The Lost Tune, played over the Sound Workshop: invite → build (bring the four pieces back on one
 *  shared beat clock) → perform (the loop plays for the band, then ends on its own) → finish (play
 *  again, mix it differently, back to the room). A close button on every stage. Nothing auto-plays:
 *  the clock starts on the child's own tap of a piece and stops when every piece rests. Sound off:
 *  the band plays in pictures (the pieces pulse, the dots step, the friends hop) and a chip says so;
 *  reduced motion: no pulse or hop, each hit is a lit picture and a ring instead (band.css). */
export default function BandMission({ lang, childId, bank, onClose, next }: BandMissionProps) {
  const copy = bandCopy(lang);
  const muted = useKidReadAloudMuted(childId);
  const made = useConfirmedStudioCreations(childId);
  const own = bandOwnMelody(made.items);
  // The child's last mix from earlier in this app session (memory only) opens straight back in the
  // build, silent until a tap; otherwise the band starts at its invite.
  const [state, setState] = useState<BandState>(() => bandResume(bandMixFor(childId)));
  useEffect(() => { bandKeepMix(childId, state); }, [childId, state.on, state.tune, state.remix]); // eslint-disable-line react-hooks/exhaustive-deps -- the mix's own parts
  const act = (action: BandAction) => {
    if (action.type === "leave") { onClose(); return; }
    setState((s) => bandReduce(s, action));
  };
  const tune = bandTuneFor(state.tune, !!own);
  const stage = state.stage;

  // ONE clock for every piece: the absolute step since the band started. The pieces and the tune
  // are read at each step (refs), so a piece turned on mid-loop joins on the next step, in time.
  const [n, setN] = useState(-1);
  const onRef = useRef(state.on); onRef.current = state.on;
  const tuneRef = useRef(tune); tuneRef.current = tune;
  const ownRef = useRef(own); ownRef.current = own;
  const mutedRef = useRef(muted); mutedRef.current = muted;
  const [strums] = useState(pendingStrums);
  const clockOn = (stage === "build" && state.on.length > 0 && !state.held) || stage === "perform";
  const sound = (k: number) => {
    // The mute path: Sound off plays nothing (the bank is silent then too); the pictures carry it.
    if (mutedRef.current) return;
    const b = bank.current;
    if (!b) return;
    for (const { hit, at } of bandSchedule(bandHits(onRef.current, bandStepOf(k), tuneRef.current, ownRef.current))) {
      const play = () => bank.current?.play(hit.sfx, { rate: hit.rate, pitched: true, gain: hit.gain });
      if (at === 0) play(); else strums.later(play, at);
    }
  };
  useEffect(() => {
    if (!clockOn) { setN(-1); return; }
    const startedAt = now();
    let k = 0;
    let id: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      // The show ends on its own after its loops: a natural ending, never cut by a timer the child sees.
      if (stage === "perform" && bandShowOver(k)) { setN(-1); setState((s) => bandReduce(s, { type: "end" })); return; }
      setN(k);
      sound(k);
      k += 1;
      id = setTimeout(tick, bandDelayTo(k, startedAt, now(), BAND_STEP_MS));
    };
    tick();
    return () => { if (id !== null) clearTimeout(id); strums.clear(); };
  }, [clockOn, stage, state.take]); // eslint-disable-line react-hooks/exhaustive-deps -- the pieces are read live through refs
  useEffect(() => () => strums.clear(), []); // eslint-disable-line react-hooks/exhaustive-deps -- unmount only

  const step = bandStepOf(n);
  const hitsNow = clockOn && step >= 0 ? bandHits(state.on, step, tune, own) : [];
  const hitOf = (layer: BandLayer) => hitsNow.some((h) => h.layer === layer);
  const toggle = (layer: BandLayer) => { bank.current?.unlock(); act({ type: "toggle", layer }); };

  const last = state.last;
  const line = stage === "invite" ? copy.invite
    : stage === "build" ? (state.held ? copy.build.again : state.remix ? (last ? (last.on ? copy.back[last.layer] : copy.build.rest) : copy.build.remix)
      : bandReady(state.on) ? copy.build.ready : last ? (last.on ? copy.back[last.layer] : copy.build.rest) : copy.build.start)
    : stage === "perform" ? copy.show
    : copy.finish;
  // One voice at a time: the room guide has stepped back (Studio3Room missionUp); the show is
  // music only, so no line is spoken over it.
  useGameVoice({ childId, lang, text: line, cueKey: `${stage}:${state.take}:${line}`, enabled: stage !== "perform" });
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  // A new stage: focus moves to its first control (the first piece, Play again; the close while
  // the band plays), never left on the page body when the old stage's button goes away.
  // Closed: focus goes back to the door in the room that opened it.
  useReturnFocus("[data-band-entry]");
  const rootRef = useRef<HTMLElement | null>(null);
  // Escape closes the mission, also inside Kid Mode (whose page-wide Escape lock would swallow onKeyDown).
  useMissionEscape(rootRef, onClose);
  useStepFocus(rootRef, stage, stage === "perform" ? "[data-band-close]" : ".band__body button");
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };

  const canPerform = stage === "build" && (bandReady(state.on) || (state.remix && state.on.length > 0));
  const plate = STUDIO3_ROOM_PLATES.sound;
  const showsStage = stage === "invite" || stage === "perform" || stage === "finish";
  // The friends hop every other step while the band plays (keyed on the step, so the hop restarts),
  // and once more when the show is over ("everyone is dancing").
  const hop: number | string | null = stage === "perform" && n >= 0 && n % 2 === 0 ? n : stage === "finish" ? `finish:${state.take}` : null;
  const tile = (layer: BandLayer) => {
    const on = state.on.includes(layer), hit = hitOf(layer);
    return <button key={layer} type="button" className="band-tile" data-band-layer={layer} data-on={on || undefined} data-hit={hit || undefined}
      aria-pressed={on} aria-label={copy.layers[layer]} onClick={() => toggle(layer)}>
      <span className="band-tile__art" key={hit ? `hit:${n}` : "rest"}><BandArt layer={layer} hit={hit} /></span>
      <span className="band-tile__name">{copy.layers[layer]}</span>
    </button>;
  };
  const badge = (layer: BandLayer) => {
    const on = state.on.includes(layer), hit = hitOf(layer);
    return <span key={layer} className="band-stage__piece" data-band-piece={layer} data-on={on || undefined} data-hit={hit || undefined}>
      <span className="band-tile__art" key={hit ? `hit:${n}` : "rest"}><BandArt layer={layer} hit={hit} /></span>
    </span>;
  };
  const dots = <div className="band-dots" role="img" aria-label={copy.clock} data-band-clock={step}>
    {Array.from({ length: BAND_STEPS }, (_, s) => <span key={s} data-now={s === step || undefined} />)}
  </div>;

  return <section ref={rootRef} className="band" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"} data-band={stage} data-band-tune={tune} onKeyDown={onKey}>
    <div className="band__bar">
      <h2 className="band__title">{copy.title}</h2>
      <button type="button" ref={closeRef} className="band__close" aria-label={copy.close} data-band-close="" onClick={() => act({ type: "leave" })}><X size={24} aria-hidden="true" /></button>
    </div>
    <div className="band__body">
      {showsStage && <div className="band-stage" role="img" aria-label={copy.stage} data-band-show={stage === "perform" || undefined}>
        {/* The picture never mirrors with the language (the room's own plate and cast). */}
        <img className="band-stage__plate" src={plate.src800} alt="" draggable={false} decoding="async" />
        <div className="band-stage__floor" dir="ltr">
          {BAND_CREW.map((c) => {
            const art = STUDIO3_CAST[c.who];
            return <span key={c.who} className="band-stage__friend" data-band-friend={c.who} data-flip={c.flip ? "" : undefined}
              style={{ left: `${c.x}%`, top: `${c.y}%`, height: `${c.h}%`, aspectRatio: `${art.aspect} / 1` }}>
              <img key={hop ?? "rest"} data-hop={hop !== null ? "" : undefined} src={art.src360} alt="" draggable={false} decoding="async" />
            </span>;
          })}
        </div>
        {stage !== "invite" && <div className="band-stage__pieces">{BAND_LAYERS.map(badge)}</div>}
      </div>}
      {stage === "build" && <>
        <div className="band-tiles" role="group" aria-label={copy.title}>{BAND_LAYERS.map(tile)}</div>
        {dots}
      </>}
      {stage === "perform" && dots}
      {muted && stage !== "invite" && stage !== "finish" && <span className="band__chip" data-band-sound-off="">{copy.soundOff}</span>}
      <p className="band__say" aria-live="polite" key={line} data-band-line="">{line}</p>
      <div className="band__choices">
        {stage === "invite" && <>
          <button type="button" className="band__go band__go--main" data-band-go="build" onClick={() => act({ type: "go" })}><Music size={20} aria-hidden="true" />{copy.buttons.go}</button>
          <button type="button" className="band__go band__go--quiet" data-band-go="leave" onClick={() => act({ type: "leave" })}>{copy.buttons.notNow}</button>
        </>}
        {stage === "build" && <>
          {canPerform && <button type="button" className="band__go band__go--main" data-band-go="perform" onClick={() => { bank.current?.unlock(); act({ type: "perform" }); }}><Play size={20} aria-hidden="true" />{copy.buttons.perform}</button>}
          {state.remix && <button type="button" className="band__go" data-band-go="tune" onClick={() => act({ type: "tune", own: !!own })}>
            <Shuffle size={20} aria-hidden="true" /><span>{copy.buttons.tune}<small data-band-tune-name="">{copy.tunes[tune]}</small></span>
          </button>}
        </>}
        {stage === "finish" && <>
          <button type="button" className="band__go" data-band-go="again" onClick={() => { bank.current?.unlock(); act({ type: "perform" }); }}><RotateCcw size={20} aria-hidden="true" />{copy.buttons.again}</button>
          <button type="button" className="band__go" data-band-go="remix" onClick={() => act({ type: "remix" })}><Shuffle size={20} aria-hidden="true" />{copy.buttons.remix}</button>
          <button type="button" className="band__go band__go--main" data-band-go="leave" onClick={() => act({ type: "leave" })}>{copy.buttons.leave}</button>
        </>}
      </div>
      {stage === "finish" && next}
    </div>
  </section>;
}
