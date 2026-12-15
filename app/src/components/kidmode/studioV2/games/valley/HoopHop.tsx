import { useEffect, useRef, useState } from "react";
import { ChevronsUp, ChevronUp, Minus, Play } from "lucide-react";
import { STUDIO3_TOYS } from "../../../../../lib/studio3Art";
import { studioBopArt, studioMakerArt } from "../../../../../lib/kidThemeManifest";
import { kidSfx } from "../../../audio/kidAudio";
import { Rounds, Stage, type RoundProps, type ValleyProps } from "./ValleyGameStage";
import { gameWords } from "./gameCopy";
import { FLOOR, HEIGHT, firstMiss, flight, hoopPattern, nearestHeight, padX } from "./hoops";

import { FlightRing } from "./FlightRing";

const pads = ["pad-blue", "pad-amber", "pad-teal"];
const arrows = [Minus, ChevronUp, ChevronsUp];

function Hops(props: RoundProps) {
  const { level, replay, lang } = props;
  const words = gameWords[lang];
  const rings = hoopPattern(level, replay);
  const initial = () => rings.map((h, i) => (h + 2 - i % 2) % 3);
  const [aim, setAim] = useState(initial);
  const [marked, setMarked] = useState(-1);
  const [phase, setPhase] = useState<"aim" | "fly" | "miss" | "catch">("aim");
  const ball = useRef<HTMLImageElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ pointer: number; y: number; moved: boolean } | null>(null);
  const miss = firstMiss(aim, rings);
  const busy = phase === "fly", complete = phase === "catch";
  const line = complete ? words.caught : busy ? words.flight : miss < 0 ? words.ready
    : phase === "miss" ? (aim[miss] > rings[miss] ? words.tall : words.short)
    : marked >= 0 ? words.tryPad : words.aim;

  useEffect(() => {
    if (!busy) return;
    const run = flight(aim, hoopPattern(level, replay));
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const animation = reduced ? undefined : ball.current?.animate?.(run.frames.map(({ x, y, ms }) => ({
      left: x + "%", top: y + "%", offset: ms / run.duration, rotate: ms / 2 + "deg",
    })), { duration: run.duration, fill: "forwards" });
    const shade = reduced ? undefined : shadow.current?.animate?.(run.frames.map(({ x, y, ms }) => ({
      left: x + "%", offset: ms / run.duration, opacity: .1 + .48 * y / FLOOR, scale: .48 + .52 * y / FLOOR,
    })), { duration: run.duration, fill: "forwards" });
    const timer = window.setTimeout(() => {
      setMarked(run.miss);
      setPhase(run.miss < 0 ? "catch" : "miss");
      kidSfx(run.miss < 0 ? "finish" : "tap");
    }, reduced ? 0 : run.duration);
    return () => { window.clearTimeout(timer); animation?.cancel(); shade?.cancel(); };
  }, [busy, aim, level, replay]);

  const setLift = (index: number, setting: number) => {
    if (aim[index] === setting) return;
    setAim(aim.map((height, j) => j === index ? setting : height));
    setPhase("aim"); setMarked(-1);
    kidSfx(setting === rings[index] ? "correct" : "tap");
  };
  const missed = phase === "miss" && miss >= 0;
  const ballX = missed ? padX(miss + .5, rings.length) : complete ? 87 : 12;
  const ballY = missed ? FLOOR - HEIGHT[aim[miss]] : FLOOR;
  return <Stage {...props} complete={complete} busy={busy} line={line}
    onHint={() => setMarked(miss)}
    onReset={() => { setAim(initial()); setPhase("aim"); setMarked(-1); }}
    main={<button className="studio-v2__action-button" type="button" disabled={busy} data-vg-bounce=""
      onClick={() => { setPhase("fly"); setMarked(-1); kidSfx("tap"); }}><Play size={20} aria-hidden="true" />{words.hop}</button>}>
    <div className="vg-jump">
      <img className="vg-cloud" src={studioMakerArt("paper-boat-cloud-a-480")} alt="" draggable={false} />
      <img className="vg-cloud vg-cloud-far" src={studioMakerArt("paper-boat-cloud-b-480")} alt="" draggable={false} />
      {Array.from({ length: rings.length + 1 }, (_,i) =>
        <img key={i} className="vg-landing" src={studioMakerArt("paper-boat-cloud-b-480")} alt="" draggable={false}
          style={{ left: padX(i, rings.length) + "%" }} />)}
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        {aim.map((h,i) => {
          const x = padX(i, aim.length), end = padX(i + 1, aim.length);
          const d = "M " + x + " " + FLOOR + " Q " + (x + end)/2 + " " + (FLOOR - HEIGHT[h]*2) + " " + end + " " + FLOOR;
          return <g key={i}><path d={d} className="vg-track" /><path d={d} className="vg-flight" /></g>;
        })}
      </svg>
      {rings.map((target, i) => {
        const Arrow = arrows[aim[i]];
        return <div key={i}>
          <FlightRing aligned={aim[i] === target} x={padX(i + .5, rings.length)} y={FLOOR - HEIGHT[target]} />
          <button type="button" data-vg-pad={i} data-cue={i === marked} disabled={busy || complete}
            className="vg-pad" style={{ left: padX(i, rings.length) + "%" }}
            aria-label={[words.pads[i], words.heights[aim[i]], words.heights[target]].join(" → ")}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              drag.current = { pointer: event.pointerId, y: event.clientY, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              const gesture = drag.current;
              if (!gesture || gesture.pointer !== event.pointerId || !event.buttons) return;
              if (!gesture.moved && Math.abs(event.clientY - gesture.y) < 10) return;
              gesture.moved = true;
              const field = event.currentTarget.closest(".vg-jump")!.getBoundingClientRect();
              setLift(i, nearestHeight(100 * (event.clientY - field.top) / field.height));
            }}
            onPointerCancel={() => { drag.current = null; }}
            onKeyDown={event => {
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              setLift(i, Math.min(2, Math.max(0, aim[i] + (event.key === "ArrowUp" ? 1 : -1))));
            }}
            onClick={event => {
              if (!drag.current?.moved || !event.detail) setLift(i, (aim[i] + 1) % 3);
              drag.current = null;
            }}>
            <img src={studioBopArt(pads[aim[i]])} alt="" draggable={false} />
            <Arrow aria-hidden="true" />
          </button>
        </div>;
      })}
      <img className="vg-dog" src={studioBopArt(complete ? "pep-happy" : "pep-idle")} alt="" draggable={false} />
      <span ref={shadow} className="vg-ball-shadow" aria-hidden="true" style={{left: ballX + "%"}} />
      <img ref={ball} className="vg-ball" src={STUDIO3_TOYS.ball} draggable={false} alt=""
        style={{ left: ballX + "%", top: ballY + "%" }} />
    </div>
  </Stage>;
}

export default function HoopHop(props: ValleyProps) { return <Rounds {...props} board={Hops} />; }
