import { useState } from "react";
import { useConfirmedStudioCreations } from "../../studioCreations";
import { FlowerSwatch } from "../makers/stitchGarden/StitchArt";
import { studioBopArt } from "../../../../../lib/kidThemeManifest";
import { kidSfx } from "../../../audio/kidAudio";
import { Rounds, Stage, type RoundProps, type ValleyProps } from "./ValleyGameStage";
import { gameWords } from "./gameCopy";
import { N, E, S, W, brook, turn, flow } from "./brook";

const dirs = [N,E,S,W];
const ends = ["50 0", "100 50", "50 100", "0 50"];

function Channel({ mask }: { mask: number }) {
  const branches = ends.filter((_,i) => mask & dirs[i]);
  const d = branches.length === 2 ? "M " + branches[0] + " Q 50 50 " + branches[1]
    : branches.map(end => "M " + end + " L 50 50").join(" ");
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d={d} className="vg-bank" /><path d={d} className="vg-water" /><path d={d} className="vg-ripples" />
  </svg>;
}

function Garden(props: RoundProps) {
  const { level, replay, lang } = props;
  // Both activities live in Cozy. Only the signed-in child's acknowledged stitches
  // can appear here, and only while that same creation remains available.
  const { items } = useConfirmedStudioCreations(props.childId);
  const kept = items.find(item => item.creation.kind === "textile")?.creation;
  const cloth = kept?.kind === "textile" ? kept : null;
  const bed = brook(level, replay);
  const words = gameWords[lang];
  const [tiles, setTiles] = useState(bed.start);
  const [history, setHistory] = useState<number[][]>([]);
  const [help, setHelp] = useState(false);
  const { wet, distance, blooming, hint, complete } = flow(tiles, bed);
  const column = (cell: number) => ((cell % bed.size + .5) / bed.size * 100) + "%";
  const grown = cloth ? (lang === "he" ? "הפרחים שרקמנו פרחו!" : "Your stitched flowers bloomed!") : words.grow;
  return <Stage {...props} complete={complete} line={complete ? grown : help ? words.bend : words.water}
    onHint={() => setHelp(true)}
    onUndo={history.length ? () => {
      setTiles(history[history.length - 1]); setHistory(history.slice(0, -1));
      setHelp(false); kidSfx("tap");
    } : undefined}
    onReset={() => { setTiles(bed.start); setHistory([]); setHelp(false); }}>
    <div className="vg-garden">
      <div className="vg-bed" style={{ gridTemplateColumns: "repeat(" + bed.size + ", 1fr)" }}>
        <div className="vg-source" style={{ left: column(bed.source) }} aria-hidden="true">
          <img src={studioBopArt("item-can")} alt="" draggable={false} />
        </div>
        {tiles.map((mask, i) => mask ?
          <button key={i} type="button" className="vg-tile" disabled={complete} data-vg-turn={i}
            style={{ "--flow-delay": (distance.get(i) ?? 0) * 54 + "ms" } as React.CSSProperties}
            data-turned={history.at(-1)?.[i] !== undefined && history.at(-1)?.[i] !== mask}
            data-wet={wet.has(i)} data-cue={help && hint === i}
            aria-label={[words.tile(Math.floor(i / bed.size) + 1, i % bed.size + 1),
              ...words.sides.filter((_,j) => mask & dirs[j]), wet.has(i) ? words.wet : words.dry].join(", ")}
            onClick={() => {
              const next = tiles.map((tile, j) => i === j ? turn(tile) : tile);
              const result = flow(next, bed);
              kidSfx(result.complete ? "finish" : result.wet.size > wet.size ? "correct" : "tap");
              setHistory(previous => [...previous.slice(-31), tiles]);
              setTiles(next); setHelp(false);
            }}><Channel key={mask} mask={mask} /></button>
          : <div key={i} className="vg-grass" aria-hidden="true"><i /><i /><i /></div>)}
        {bed.flowers.map((cell, index) => {
          const open = blooming.includes(cell);
          if (open && cloth) {
            const motif = cloth.motifs[(index + level + replay) % cloth.motifs.length];
            return <span key={cell} className="vg-bloom vg-embroidery" aria-hidden="true" data-bloom="true"
              data-kept-flower={motif.flower} style={{ left: column(cell) }}>
              <FlowerSwatch cloth={cloth.cloth} flower={motif.flower} thread={motif.thread} />
            </span>;
          }
          return <img key={cell} className="vg-bloom" alt="" data-bloom={open} draggable={false}
            src={studioBopArt(open ? "flower-open" : "flower-folded")} style={{ left: column(cell) }} />;
        })}
      </div>
    </div>
  </Stage>;
}

export default function BloomBrook(props: ValleyProps) { return <Rounds {...props} board={Garden} />; }
