import { moveOnBoard } from "./workshopNav";
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { Play, Shuffle, Square } from "lucide-react";
import { useKidReadAloudMuted } from "../../audio/kidAudio";
import { runBeatClock } from "../../audio/beatClock";
import type { KidSoundBank } from "../../audio/kidSoundBank";
import { ROOM_CUE_PART, studio3BeatSound } from "./studio3Sfx";
import {
  BEAT_ROWS, BEAT_START, BEAT_STEPS, BEAT_STEP_MS, BEAT_STOPPED, BEAT_TEMPOS, beatHits, beatStepMs, remixBeat, soundWorkshopCopy, toggleBeat,
  type BeatGrid, type BeatRow, type BeatTempo,
} from "./soundWorkshopModel";
import { STUDIO3_ROOM_FELT } from "../../../../lib/studio3Art";
import "./soundWorkshop.css";

/** The bench and its stitched pads (studio3Art), carried to soundWorkshop.css as custom properties. */
const FELT = {
  "--s3-oak": `url(${STUDIO3_ROOM_FELT.bench})`, "--s3-pad": `url(${STUDIO3_ROOM_FELT.pads.rest})`,
  "--s3-pad-star": `url(${STUDIO3_ROOM_FELT.pads.star})`, "--s3-pad-chimes": `url(${STUDIO3_ROOM_FELT.pads.chimes})`, "--s3-pad-drum": `url(${STUDIO3_ROOM_FELT.pads.drum})`,
} as Record<string, string>;

/** One crew instrument, cut from the shipped orbit-instruments-v2 sheet (top row at rest, bottom
 *  row lit). No new art. */
export function BeatInstrument({ row, lit = false }: { row: BeatRow; lit?: boolean }) {
  const at = BEAT_ROWS.indexOf(row) + (lit ? 3 : 0);
  return <span className="s3-beat__inst" aria-hidden="true" data-beat-inst={row} data-lit={lit || undefined}
    style={{ backgroundPosition: `${(at % 3) * 50}% ${Math.floor(at / 3) * 100}%` }} />;
}

export interface SoundWorkshopProps {
  lang: "en" | "he";
  childId: string;
  /** Ages 5–8: the tempo control (soundWorkshopModel beatTempoOffered). */
  tempoOffered: boolean;
  /** The room's file sound bank (Sound off, hidden tab and Kid-Mode-only all apply there). */
  bank: MutableRefObject<KidSoundBank | null>;
  /** A room object that is also a crew instrument was touched (its card jumps). */
  spotHit: { row: BeatRow; n: number } | null;
  /** The beat started or stopped (the room rests its loop; the visitor hops in time). */
  onPlaying: (playing: boolean, stepMs: number) => void;
}

/** KS-06 Sound Workshop (KS-05-Worlds, KS-Prototype): the room is the instrument. The crew instruments
 *  hang in the window and swing on their hit; the oak bench below holds the 3 × 8 grid with its
 *  playhead, Play/Stop and Mix it up (and, for ages 5–8, the speed). Sound off: the playhead,
 *  the lit pads and the jumping crew carry every beat, and a chip says so. Reduced motion: no
 *  squash or hop; each hit is a lit picture and a ring instead (soundWorkshop.css). */
export default function SoundWorkshop({ lang, childId, tempoOffered, bank, spotHit, onPlaying }: SoundWorkshopProps) {
  const copy = soundWorkshopCopy(lang);
  const muted = useKidReadAloudMuted(childId);
  const [grid, setGrid] = useState<BeatGrid>(BEAT_START);
  const [step, setStep] = useState(BEAT_STOPPED);
  const [tick, setTick] = useState(0);
  const [tempo, setTempo] = useState<BeatTempo>(BEAT_STEP_MS);
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const stepRef = useRef(step);
  stepRef.current = step;
  const playing = step !== BEAT_STOPPED;
  const stepMs = beatStepMs(tempo, tempoOffered);
  const mixes = useRef(0);
  const takes = useRef({ star: 0, chimes: 0, drum: 0 });
  const hit = (row: BeatRow, at?: number) => {
    const voice = studio3BeatSound(row, takes.current[row]++);
    bank.current?.play(voice.sfx, { rate: voice.rate, gain: voice.gain, pitched: true, part: row, at });
  };

  useEffect(() => {
    if (!playing) return;
    const first = stepRef.current;
    return runBeatClock({
      bank: bank.current, stepMs,
      play: (n, at) => {
        for (const row of beatHits(gridRef.current, (first + n) % BEAT_STEPS)) hit(row, at);
      },
      draw: (n) => {
        setStep((first + n) % BEAT_STEPS);
        setTick((t) => t + 1);
      },
    });
  }, [playing, stepMs]);
  useEffect(() => () => { onPlaying(false, stepMs); }, []);

  const togglePlay = () => {
    bank.current?.stopNotes?.();
    if (!playing) bank.current?.unlock();
    onPlaying(!playing, stepMs);
    setStep(playing ? BEAT_STOPPED : 0);
  };

  const toggle = (row: BeatRow, r: number, s: number) => {
    if (!playing && !grid[r][s]) {
      bank.current?.stopNotes?.(ROOM_CUE_PART);
      bank.current?.unlock();
      hit(row);
    }
    setGrid((g) => toggleBeat(g, r, s));
  };

  // The tray's height leaves the room above it (the plate, the guide and the arrows stand clear).
  const tray = useRef<HTMLDivElement | null>(null);
  const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useLayout(() => {
    const el = tray.current, room = el?.closest<HTMLElement>(".s3-room");
    if (!el || !room) return;
    const set = () => room.style.setProperty("--s3-beat-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => { ro?.disconnect(); room.style.removeProperty("--s3-beat-h"); };
  }, []);

  const hitsNow = beatHits(grid, step);
  const [tapped, setTapped] = useState<{ row: BeatRow; n: number } | null>(null);
  useEffect(() => {
    if (!spotHit) return;
    setTapped(spotHit);
    const id = setTimeout(() => setTapped(null), 500);
    return () => clearTimeout(id);
  }, [spotHit?.n]);

  return <>
    <div className="s3-beat__crew" aria-hidden="true" data-beat-crew="">
      {BEAT_ROWS.map((row) => {
        const hit = hitsNow.includes(row) || tapped?.row === row;
        return <span key={row} className="s3-beat__card" data-beat-card={row} data-hit={hit || undefined}>
          <span className="s3-beat__jump" key={hit ? `${tick}:${tapped?.row === row ? tapped.n : 0}` : "rest"}><BeatInstrument row={row} lit={hit} /></span>
        </span>;
      })}
    </div>
    <div className="s3-tray s3-beat" ref={tray} dir={lang === "he" ? "rtl" : "ltr"} data-beat-playing={playing || undefined}
      style={{ ["--s3-beat-ms" as string]: `${stepMs}ms`, ...FELT }}>
      <div className="s3-beat__grid" onKeyDown={moveOnBoard} role="group" aria-label={copy.grid}>
        {BEAT_ROWS.map((row, r) => <div key={row} className="s3-beat__row" role="group" aria-label={copy.names[row]} data-beat-row={row}>
          <BeatInstrument row={row} />
          {Array.from({ length: BEAT_STEPS }, (_, s) => {
            const on = !!grid[r][s];
            return <button key={s} type="button" className="s3-beat__pad" data-kid-material-sound="" data-beat-pad={`${row}:${s}`} data-on={on || undefined} data-col={step === s || undefined}
              aria-pressed={on} aria-label={copy.pad(copy.names[row], s + 1)} onClick={() => toggle(row, r, s)} />;
          })}
        </div>)}
      </div>
      {muted && <span className="s3-beat__chip" data-beat-sound-off="">{copy.soundOff}</span>}
      <div className="s3-beat__go">
        <button type="button" className="studio-v2__action-button" data-beat-play="" aria-pressed={playing} onClick={togglePlay}>
          {playing ? <Square size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}{playing ? copy.stop : copy.play}
        </button>
        <button type="button" className="s3-tray__undo" data-beat-remix="" onClick={() => { setGrid((g) => remixBeat(g, mixes.current)); mixes.current += 1; }}><Shuffle size={18} aria-hidden="true" />{copy.remix}</button>
        {tempoOffered && <div className="s3-beat__tempo" role="group" aria-label={copy.speed} data-beat-tempo="">
          {BEAT_TEMPOS.map((t) => <button key={t} type="button" aria-pressed={tempo === t} data-beat-speed={t} onClick={() => { setTempo(t); onPlaying(playing, beatStepMs(t, tempoOffered)); }}>{copy.speeds[t]}</button>)}
        </div>}
      </div>
    </div>
  </>;
}
export { SoundWorkshop };
