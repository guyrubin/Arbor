/** The Bottle Post's bottle: a kept (or the ready-made) Bottle Lab bottle drawn with Bottle Lab's
 *  own shipped layers (its glass, refraction bands, stickers, lamp light and cap), out of its room:
 *  no backdrop, no table, no water, so it reads on the canal. A picture message can ride inside
 *  (Bottle Lab's own sticker picture on a small paper roll) and the cap goes on before the water.
 *  `lying` lays it on its side to float, cap first, downstream. */
import { useId } from "react";
import "../../games/makers/makerPalette.css";
import { BottleDefs, Cap, GlassFront, GlassLight, StickerArt, StickerLayer, TINT_STYLE, ids } from "../../games/makers/bottleLab/BottleArt";
import { AXIS_X, PROFILES, silhouettePath } from "../../games/makers/bottleLab/bottleGeometry";
import { LAMP_START, bestViewRotation, type BottleCreation } from "../../games/makers/bottleLab/bottleLabRules";
import type { BottlePostNote } from "./bottlePostRules";

/** Fixed authored frames (scene units of Bottle Lab's 360 x 440 still life): the same for every
 *  shape, so a tall bottle and a round one sit at the same size. */
const STANDING = "70 64 220 340";
const LYING = "6 126 348 220";
/** Lying: turned about the bottle's middle so the cap leads downstream (to the right). */
const TURN = "rotate(82 180 236)";

export interface BottleFloatProps {
  bottle: BottleCreation;
  note?: BottlePostNote | null;
  capped?: boolean;
  lying?: boolean;
  label?: string;
}

export default function BottleFloat({ bottle, note = null, capped = false, lying = false, label }: BottleFloatProps) {
  const uid = `bp${useId()}`;
  const { url } = ids(uid);
  const { shape, finish, stickers } = bottle;
  const rotation = bestViewRotation(stickers);
  const rows = PROFILES[shape].rows;
  const belly = (rows[0] + rows[2]) / 2;
  return <svg viewBox={lying ? LYING : STANDING} preserveAspectRatio="xMidYMid meet" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false"
    style={{ ...TINT_STYLE[bottle.tint], display: "block", inlineSize: "100%", blockSize: "100%", overflow: "visible" }}
    data-bottle-post-bottle={bottle.shape} data-tint={bottle.tint} data-note={note ?? undefined} data-capped={capped ? "" : undefined}>
    <BottleDefs uid={uid} shape={shape} finish={finish} map={null} />
    <g transform={lying ? TURN : undefined}>
      {/* The glass itself, with nothing behind it to bend: a pale body and the far wall's tint. */}
      <g clipPath={url("outer")}>
        <path d={silhouettePath(shape)} style={{ fill: "var(--bl-light)", opacity: 0.45 }} />
        <path d={silhouettePath(shape)} style={{ fill: url("body"), opacity: 0.85 }} />
      </g>
      <StickerLayer uid={uid} shape={shape} stickers={stickers} rotation={rotation} side="back" />
      {/* The message: a small paper roll with the chosen picture, seen through the glass. */}
      {note && <g transform={`translate(${AXIS_X} ${belly})`} data-bottle-post-note={note}>
        <rect x={-30} y={-26} width={60} height={52} rx={8} style={{ fill: "var(--mk-paper)", stroke: "var(--mk-paper-shade)", strokeWidth: 2 }} />
        <g transform="scale(1.05)"><StickerArt uid={`${uid}n`} art={note} /></g>
      </g>}
      <GlassFront uid={uid} shape={shape} finish={finish} />
      <StickerLayer uid={uid} shape={shape} stickers={stickers} rotation={rotation} side="front" />
      <GlassLight uid={uid} shape={shape} finish={finish} angle={LAMP_START} on />
      {capped && <Cap uid={uid} shape={shape} rotation={rotation} angle={LAMP_START} on />}
    </g>
  </svg>;
}

/** One message picture on its own (a choice button, Bebe's opened message). */
export function NotePicture({ note }: { note: BottlePostNote }) {
  const uid = `bpn${useId()}`;
  return <svg viewBox="-22 -22 44 44" aria-hidden="true" focusable="false" style={{ display: "block", inlineSize: "100%", blockSize: "100%" }} data-bottle-post-picture={note}>
    <StickerArt uid={uid} art={note} />
  </svg>;
}
