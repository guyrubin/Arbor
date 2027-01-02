import { useState, type ReactNode } from "react";
import { ArrowRight, Lightbulb, RotateCcw, Undo2, Check, Volume2, Flower2 } from "lucide-react";
import { studioMakerArt } from "../../../../../lib/kidThemeManifest";
import { studio3Poster } from "../../../../../lib/studio3Art";
import { kidSfx } from "../../../audio/kidAudio";
import { useGameVoice } from "../../../game/useGameVoice";
import { gameWords } from "./gameCopy";
import type { GameLanguage, ValleyGame } from "./valleyGames";
import "../../studioBase.css";
import "../makers/makerPalette.css";
import "./valleyPlay.css";

export interface ValleyProps {
  game: ValleyGame;
  lang: GameLanguage;
  childId: string;
  onBack: () => void;
}
export interface RoundProps extends ValleyProps {
  level: number;
  replay: number;
  advance: () => void;
}

export function Rounds({ board: Board, ...props }: ValleyProps & { board: React.ComponentType<RoundProps> }) {
  const [index, setIndex] = useState(0);
  return <Board {...props} key={index} level={index % 4} replay={Math.floor(index / 4)} advance={() => setIndex(index + 1)} />;
}

const hosts = { pep: "kit-pep-playful", aya: "kit-aya-inquisitive", chock: "kit-chock-attentive" };
const skies = { pep: "paper-boat-s3-sky", aya: "tiny-builders-valley", chock: "fox-trail-sky-night" };

interface StageProps extends RoundProps {
  children: ReactNode;
  line: string;
  complete: boolean;
  onHint?: () => void;
  onReset: () => void;
  onUndo?: () => void;
  main?: ReactNode;
  busy?: boolean;
  /** How many hills this game has (four unless it says so). */
  steps?: number;
  /** The meadow stays open after the last hill. */
  freePlay?: boolean;
  /** Who is talking, when it is not the game's own host. */
  face?: keyof typeof hosts;
  /** A game's own sky picture. */
  sky?: { src: string; src800: string };
  /** What waits after the last round, when it is not the first round again. */
  after?: string;
}

export function Stage({ game, lang, childId, level, advance, children, line, complete, onHint, onReset, onUndo, main, onBack, busy, steps = 4, freePlay, sky, after, face = game.host }: StageProps) {
  const words = gameWords[lang];
  const voice = useGameVoice({ childId, lang, text: line, cueKey: game.id + level + line, enabled: !busy });
  const last = level === steps - 1;
  const completed = freePlay ? steps : level + Number(complete);
  const rtl = lang === "he";
  const progress = rtl ? `הושלמו ${completed} מתוך ${steps} שלבים` : `${completed} of ${steps} levels complete`;
  return <section className="studio-v2 vg" data-world={studio3Poster(game.id).world} data-valley-play={game.id} data-complete={complete}
    dir={rtl ? "rtl" : "ltr"} aria-label={game.title[lang]}>
    {sky ? <img className="vg-sky" src={sky.src} srcSet={sky.src800 + " 800w, " + sky.src + " 1600w"} sizes="100vw" alt="" draggable={false} />
      : <img className="vg-sky" src={studioMakerArt(skies[game.host])} alt="" draggable={false} />}
    {game.host === "chock" && <img className="vg-hills" src={studioMakerArt("fox-trail-terrace-night")} alt="" draggable={false} />}
    {game.host === "pep" && <img className="vg-hills" src={studioMakerArt("paper-boat-s1-hills")} alt="" draggable={false} />}
    <div className="vg-guide">
      <img src={studioMakerArt(hosts[face] + "-480")} alt="" draggable={false} />
      <div>
        <div className="vg-steps" role="progressbar" aria-label={game.title[lang]}
          aria-valuemin={0} aria-valuemax={steps} aria-valuenow={completed} aria-valuetext={progress}>
          {Array.from({ length: steps }, (_, step) => <i key={step} data-lit={step < completed} data-current={!freePlay && step === level} />)}
        </div>
        <p role="status" aria-atomic="true">{line}</p>
      </div>
      {!voice.muted && <button type="button" className="vg-read" disabled={busy} onClick={voice.replay}
        aria-label={rtl ? REPEAT.he : REPEAT.en}><Volume2 size={21} aria-hidden="true" /></button>}
    </div>
    <div className="vg-field" dir="ltr">{children}</div>
    <div className="vg-tools">
      {complete ? <>
        <button type="button" className="vg-tool" onClick={onBack}><Check aria-hidden="true" />{words.back}</button>
        <button type="button" className="studio-v2__action-button" data-vg-next="" autoFocus onClick={() => { kidSfx("tap"); advance(); }}>
          {last ? after ?? words.again : words.next}{last ? after ? <Flower2 aria-hidden="true" /> : <RotateCcw aria-hidden="true" /> : <ArrowRight aria-hidden="true" style={rtl ? { transform: "scaleX(-1)" } : undefined} />}
        </button>
      </> : <>
        <button type="button" className="vg-tool" aria-label={words.reset} disabled={busy} onClick={onReset}><RotateCcw aria-hidden="true" /></button>
        {onUndo && <button type="button" className="vg-tool" aria-label={words.undo} disabled={busy} onClick={onUndo}><Undo2 aria-hidden="true" /></button>}
        {onHint && <button type="button" className="vg-tool" data-vg-hint="" disabled={busy} onClick={onHint}><Lightbulb size={21} aria-hidden="true" />{words.hint}</button>}
        {main}
      </>}
    </div>
  </section>;
}
const REPEAT = { en: "Hear it again", he: "לשמוע שוב" };
