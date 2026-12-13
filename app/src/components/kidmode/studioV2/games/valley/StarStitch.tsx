import { useState } from "react";
import { kidSfx } from "../../../audio/kidAudio";
import { Rounds, Stage, type RoundProps, type ValleyProps } from "./ValleyGameStage";
import { gameWords } from "./gameCopy";
import { PICTURES, edges, unused, neighbors, nextStar } from "./stars";

function Stitch(props: RoundProps) {
  const { level, lang, replay } = props;
  const words = gameWords[lang];
  const picture = PICTURES[level];
  const points = picture.points.map(([x,y]) => [replay % 2 ? 100 - x : x, y]);
  const [path, setPath] = useState([picture.walk[0]]);
  const [help, setHelp] = useState(false);
  const at = path[path.length - 1];
  const lines = unused(picture, path);
  const complete = !lines.length;
  const possible = neighbors(lines, at);
  const best = nextStar(lines, at);
  const stuck = !complete && best === undefined;
  const line = complete ? picture.name[lang] : stuck ? words.retrace : help ? words.follow : words.trace;
  const undo = () => { setPath(path.slice(0, -1)); setHelp(false); kidSfx("tap"); };
  const connect = (to: number) => {
    if (!possible.includes(to)) return;
    setHelp(false); setPath([...path, to]); kidSfx(lines.length === 1 ? "finish" : "tap");
  };
  return <Stage {...props} complete={complete} line={line} onUndo={path.length > 1 ? undo : undefined}
    onHint={() => { if (stuck) undo(); else setHelp(true); }}
    onReset={() => { setPath([picture.walk[0]]); setHelp(false); }}>
    <div className="vg-chart">
      <svg aria-hidden="true" viewBox="0 0 100 100">
        {[lines, edges(path)].map((group, index) => <g key={index} className={index ? "vg-lit" : "vg-thread"}>
          {group.map(([a,b]) => <line key={a + "-" + b} x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]} />)}
        </g>)}
      </svg>
      {points.map(([x,y], i) => <button key={i} type="button" className="vg-star" data-vg-star={i}
        style={{ left: x + "%", top: y + "%" }} disabled={!possible.includes(i)}
        aria-label={words.star + " " + (i + 1)} data-cue={help && best === i}
        data-current={i === at} data-visited={path.includes(i)} aria-current={i === at ? "step" : undefined}
        onClick={() => connect(i)}><span aria-hidden="true" /></button>)}
    </div>
  </Stage>;
}
export default function StarStitch(props: ValleyProps) { return <Rounds {...props} board={Stitch} />; }
