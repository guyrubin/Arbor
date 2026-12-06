import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { Play, Shuffle, Square } from "lucide-react";
import { useKidReadAloudMuted } from "../../audio/kidAudio";
import type { KidSoundBank } from "../../audio/kidSoundBank";
import { studio3BeatSound } from "./studio3Sfx";
import {
  BEAT_ROWS, BEAT_START, BEAT_STEPS, BEAT_STEP_MS, BEAT_STOPPED, BEAT_TEMPOS, beatHits, beatStepMs, nextBeatStep, remixBeat, soundWorkshopCopy, toggleBeat,
  type BeatGrid, type BeatRow, type BeatTempo,
} from "./soundWorkshopModel";
import "./soundWorkshop.css";

/** Two notes on the same clip in one step: the star harp follows the chimes by this much (a harp
 *  strum), past the sound bank's 60 ms de-dupe of one clip. */
export const BEAT_STRUM_MS = 70;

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

/** KS-06 Sound Workshop (KS-05-Worlds, KS-Prototype): the room is the instrument. The crew cards
 *  stand over the room and squash on their hit; the tray below holds the 3 × 8 grid with its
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
  const strum = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sound = (rows: readonly BeatRow[]) => {
    const b = bank.current;
    if (!b) return;
    let chimes = false;
    // The star harp last, so it strums after the chimes when both are on this step.
    for (const row of [...rows.filter((r) => r !== "star"), ...rows.filter((r) => r === "star")]) {
      const s = studio3BeatSound(row);
      if (s.sfx === "chimes" && chimes) {
        strum.current = setTimeout(() => bank.current?.play(s.sfx, { rate: s.rate, pitched: true }), BEAT_STRUM_MS);
        continue;
      }
      if (s.sfx === "chimes") chimes = true;
      b.play(s.sfx, { rate: s.rate, pitched: true });
    }
  };

  // The playhead: one step per tick; each step plays its hits (silent with Sound off: the bank).
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const next = nextBeatStep(stepRef.current);
      stepRef.current = next;
      setStep(next);
      setTick((n) => n + 1);
      sound(beatHits(gridRef.current, next));
    }, stepMs);
    return () => clearInterval(id);
  }, [playing, stepMs]);
  useEffect(() => () => { if (strum.current) clearTimeout(strum.current); onPlaying(false, stepMs); }, []);

  const togglePlay = () => {
    bank.current?.unlock();
    // The room hears it in the same render (its loop rests, the visitor hops).
    if (playing) { setStep(BEAT_STOPPED); onPlaying(false, stepMs); return; }
    onPlaying(true, stepMs);
    setStep(0);
    setTick((n) => n + 1);
    sound(beatHits(grid, 0));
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
      style={{ ["--s3-beat-ms" as string]: `${stepMs}ms` }}>
      <div className="s3-beat__grid" role="group" aria-label={copy.grid}>
        {BEAT_ROWS.map((row, r) => <div key={row} className="s3-beat__row" role="group" aria-label={copy.names[row]} data-beat-row={row}>
          <BeatInstrument row={row} />
          {Array.from({ length: BEAT_STEPS }, (_, s) => {
            const on = !!grid[r][s];
            return <button key={s} type="button" className="s3-beat__pad" data-beat-pad={`${row}:${s}`} data-on={on || undefined} data-col={step === s || undefined}
              aria-pressed={on} aria-label={copy.pad(copy.names[row], s + 1)} onClick={() => setGrid((g) => toggleBeat(g, r, s))} />;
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
