import type { FestivalMotif } from "../../../../../lib/library/books/festivalOfManyFlowers";
import { FestivalBookHoop } from "./FestivalBookHoop";
import { STUDIO3_CAST, STUDIO3_ROOM_PLATES, type Studio3CastId } from "../../../../../lib/studio3Art";
import { TextileScene } from "../../games/makers/stitchGarden/StitchArt";
import type { FestivalBanner } from "./festivalRules";
import type { FestivalSpot } from "./festivalImprove";

/** The festival's one stage renderer: the Story room's own plate, framed on its puppet stage, with
 *  ONE banner slot (a confirmed cloth or the ready-made banner, drawn by Stitch Garden's shipped
 *  TextileScene) and the pack's three friends in front. `show` plays the moment once (the banner
 *  drops in, the friends hop); a new `take` plays it again. Reduced motion shows the last frame.
 *  The picture never mirrors with the language. Plate crop: x 22–78 %, y 14–76 % of the plate. */
const CROP = { x0: 22, w: 56, y0: 14, h: 62 } as const;
/** The plate's box inside the crop window: fixed authored geometry, never a child's record. */
const PLATE_BOX = { width: `${(100 / CROP.w) * 100}%`, left: `${(-CROP.x0 / CROP.w) * 100}%`, top: `${(-CROP.y0 / CROP.h) * 100}%` } as const;
const FRIENDS: readonly { who: Studio3CastId; x: number; h: number; flip?: boolean }[] = [
  { who: "aya", x: 13, h: 44 },
  { who: "gobgob", x: 74, h: 50, flip: true },
  { who: "bebe", x: 89, h: 62, flip: true },
];

export interface FestivalStageProps {
  banner: FestivalBanner | null;
  bookMotif?: FestivalMotif;
  lang: "en" | "he";
  label: string;
  show?: boolean;
  take?: number;
  /** Where on the puppet stage the banner hangs (festivalImprove.ts); the curtain by default. */
  spot?: FestivalSpot;
}

export default function FestivalStage({ banner, bookMotif, lang, label, show = false, take = 0, spot = "curtain" }: FestivalStageProps) {
  const plate = STUDIO3_ROOM_PLATES.story;
  const design = banner?.source === "ready" ? bookMotif : undefined;
  return <div className="fest-stage" dir="ltr" role="img" aria-label={label} data-festival-stage={banner ? banner.source : "plain"} data-show={show ? "" : undefined} key={take}
    style={{ aspectRatio: `${(CROP.w * plate.aspect) / CROP.h}` }}>
    <img className="fest-stage__plate" src={plate.src800} srcSet={`${plate.src800} 800w, ${plate.srcLarge} ${plate.largeWidth}w`} sizes="(max-width: 640px) 180vw, 900px" alt="" draggable={false} decoding="async"
      style={PLATE_BOX} />
    {banner && <div className="fest-stage__banner" data-festival-banner={banner.source} data-spot={spot} data-cloth={banner.cloth.cloth} data-motifs={design ? undefined : banner.cloth.motifs.length}>
      <span className="fest-stage__cords" aria-hidden="true" />
      <span className="fest-stage__hoop">
        {design ? <FestivalBookHoop motif={design} /> : <TextileScene cloth={banner.cloth.cloth} motifs={banner.cloth.motifs.map((motif) => ({ motif }))} view="keptHoop" held={2} lang={lang} />}
      </span>
    </div>}
    {FRIENDS.map((f, i) => {
      const art = STUDIO3_CAST[f.who];
      return <span key={f.who} className="fest-stage__friend" data-festival-friend={f.who} data-flip={f.flip ? "" : undefined} aria-hidden="true"
        style={{ left: `${f.x}%`, height: `${f.h}%`, aspectRatio: `${art.aspect} / 1`, animationDelay: `${0.5 + i * 0.18}s` }}>
        <img src={art.src360} srcSet={`${art.src360} 1x, ${art.src} 2x`} alt="" draggable={false} decoding="async" />
      </span>;
    })}
  </div>;
}
