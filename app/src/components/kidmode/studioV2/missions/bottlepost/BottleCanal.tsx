/** The Bottle Post's one scene: the Mystery Trail room's own plate, cropped to its canal (the
 *  bridge's end, the stone bank and the water running to the right), with Chock at the bridge
 *  and Bebe down the water (the trail's own cast cut-outs). `show` floats the bottle once from
 *  the bridge to Bebe; a new `take` floats it again. On `finish`, Bebe holds up the opened
 *  message, and crosses toward the bridge when the message asks to come. Reduced motion shows the
 *  last frame. The picture never mirrors with the language. Plate crop: x 38–100 %, y 44–100 %. */
import { STUDIO3_CAST, STUDIO3_ROOM_PLATES, type Studio3CastId } from "../../../../../lib/studio3Art";
import BottleFloat, { NotePicture } from "./BottleFloat";
import { BOTTLE_POST_NOTES, type BottlePostBottle, type BottlePostNote } from "./bottlePostRules";

const CROP = { x0: 38, w: 62, y0: 44, h: 56 } as const;
const PLATE_BOX = { width: `${(100 / CROP.w) * 100}%`, left: `${(-CROP.x0 / CROP.w) * 100}%`, top: `${(-CROP.y0 / CROP.h) * 100}%` } as const;
/** Plate percentages → crop percentages (fixed authored geometry, never a child's record). */
const at = (x: number, y: number) => ({ x: ((x - CROP.x0) / CROP.w) * 100, y: ((y - CROP.y0) / CROP.h) * 100 });
const hOf = (h: number) => (h / CROP.h) * 100;

/** Where the friends stand (plate %: x centre, y feet, h height) and where the bottle floats. */
export const BOTTLE_POST_PLACES = {
  chock: { ...at(44, 88), h: hOf(25) },
  bebe: { ...at(92, 99.5), h: hOf(36) },
  /** Bebe, having crossed toward the bridge to answer a "come" message. */
  bebeCame: { ...at(58, 90), h: hOf(30) },
  start: at(52, 95.5),
  end: at(82, 96.5),
} as const;

const FRIEND: Record<"chock" | "bebe", Studio3CastId> = { chock: "chock", bebe: "bebe" };

export interface BottleCanalProps {
  bottle: BottlePostBottle | null;
  note: BottlePostNote | null;
  stage: "invite" | "float" | "finish";
  label: string;
  take?: number;
}

export default function BottleCanal({ bottle, note, stage, label, take = 0 }: BottleCanalProps) {
  const plate = STUDIO3_ROOM_PLATES.trail;
  const p = BOTTLE_POST_PLACES;
  const floating = stage !== "invite" && !!bottle;
  const came = stage === "finish" && !!note && BOTTLE_POST_NOTES[note].comes;
  const bebe = came ? p.bebeCame : p.bebe;
  return <div className="bp-canal" dir="ltr" role="img" aria-label={label} data-bottle-post-scene={stage} data-show={stage === "float" ? "" : undefined} data-came={came ? "" : undefined} key={take}
    style={{ aspectRatio: `${(CROP.w * plate.aspect) / CROP.h}` }}>
    <img className="bp-canal__plate" src={plate.src800} srcSet={`${plate.src800} 800w, ${plate.srcLarge} ${plate.largeWidth}w`} sizes="(max-width: 640px) 170vw, 1100px" alt="" draggable={false} decoding="async" style={PLATE_BOX} />
    {(["chock", "bebe"] as const).map((who, i) => {
      const art = STUDIO3_CAST[FRIEND[who]];
      const place = who === "bebe" ? bebe : p.chock;
      return <span key={who} className="bp-canal__friend" data-bottle-post-friend={who} data-flip={who === "bebe" ? "" : undefined} aria-hidden="true"
        style={{ left: `${place.x}%`, top: `${place.y}%`, height: `${place.h}%`, aspectRatio: `${art.aspect} / 1`, animationDelay: `${i * 0.2}s` }}>
        <img src={art.src360} srcSet={`${art.src360} 1x, ${art.src} 2x`} alt="" draggable={false} decoding="async" />
      </span>;
    })}
    {floating && bottle && <span className="bp-canal__bottle" data-bottle-post-float={bottle.source} aria-hidden="true"
      style={{ ["--bp-from" as string]: `${p.start.x}%`, ["--bp-to" as string]: `${p.end.x}%`, left: `${p.end.x}%`, top: `${p.end.y}%` }}>
      <span className="bp-canal__bob"><BottleFloat bottle={bottle.bottle} note={stage === "finish" ? null : note} capped lying /></span>
    </span>}
    {stage === "finish" && note && <span className="bp-canal__opened" data-bottle-post-opened={note} aria-hidden="true"
      style={{ left: `${bebe.x}%`, top: `${bebe.y - bebe.h - 2}%` }}>
      <NotePicture note={note} />
    </span>}
  </div>;
}
