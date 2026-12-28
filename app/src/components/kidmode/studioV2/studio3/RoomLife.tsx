import type { CSSProperties } from "react";
import type { Studio3RoomId } from "../../../../lib/studio3Art";

/** One opening the sky shows through, on the plate (%). `r` rounds it (a round window); `mask`
 *  hides the posts between panes; each cloud is [top %, width %, seconds, head start 0-1]. */
interface Sky { x: number; y: number; w: number; h: number; r?: string; mask?: string; clouds: readonly (readonly [number, number, number, number])[] }
interface Water { x: number; y: number; w: number; h: number; streaks: number }
const PANES = "linear-gradient(to right,black 0 29%,transparent 29% 33%,black 33% 75%,transparent 75% 79%,black 79%)";

/** What moves by itself in each room, traced on the plate like the spots (studio3Rooms). */
export const ROOM_LIFE: Record<Studio3RoomId, { sky?: Sky; water?: Water; dust: number }> = {
  toybox: { sky: { x: 15.3, y: 29.5, w: 44.6, h: 7, mask: PANES, clouds: [[6, 13, 70, .15], [30, 10, 95, .62]] }, water: { x: 31, y: 43, w: 16, h: 4, streaks: 3 }, dust: 7 },
  story: { sky: { x: 20.3, y: 10.5, w: 59.2, h: 12.5, clouds: [[8, 11, 90, .35], [34, 8, 120, .8]] }, water: { x: 74, y: 72.5, w: 20, h: 6, streaks: 3 }, dust: 6 },
  sound: { sky: { x: 38, y: 6.5, w: 24, h: 41.5, r: "50%", clouds: [[14, 38, 60, .3], [34, 26, 82, .75]] }, dust: 6 },
  trail: { sky: { x: 0, y: 2, w: 100, h: 14, clouds: [[4, 11, 130, .12], [38, 8, 170, .5], [10, 9, 150, .82]] }, water: { x: 44, y: 91, w: 54, h: 8, streaks: 6 }, dust: 0 },
  cozy: { sky: { x: 37.8, y: 18.5, w: 24.6, h: 43, r: "50%", clouds: [[8, 36, 74, .5]] }, dust: 7 },
};

/** The rooms breathe: round clouds drift behind the windows, light catches the water, and dust hangs
 *  in the daylight. Pictures only (no pointer, no name); everything moves by transform and opacity,
 *  rests while a mission is up, and stands still under reduced motion (roomLife.css). */
export function RoomLife({ room }: { room: Studio3RoomId }) {
  const { sky, water, dust } = ROOM_LIFE[room];
  return <span className="s3-life" aria-hidden="true" data-room-life={room}>
    {sky && <span className="s3-life__sky" style={{ left: `${sky.x}%`, top: `${sky.y}%`, width: `${sky.w}%`, height: `${sky.h}%`, borderRadius: sky.r, maskImage: sky.mask, WebkitMaskImage: sky.mask }}>
      {sky.clouds.map(([top, width, secs, at], i) => <span key={i} className="s3-life__lane" style={{ top: `${top}%`, "--s3-secs": `${secs}s`, "--s3-at": `${-secs * at}s`, "--s3-still": `${at * 100}%` } as CSSProperties}>
        <svg viewBox="0 0 120 60" style={{ width: `${width}%` }}><path d="M26 58a18 18 0 0 1-3-35.700A26 26 0 0 1 71 15a20 20 0 0 1 25 14.500A14.500 14.500 0 0 1 98 58z" /></svg>
      </span>)}
    </span>}
    {water && <span className="s3-life__water" style={{ left: `${water.x}%`, top: `${water.y}%`, width: `${water.w}%`, height: `${water.h}%` }}>
      {Array.from({ length: water.streaks }, (_, i) => <i key={i} style={{ left: `${(i * 61) % 86}%`, top: `${(i * 37) % 84}%`, animationDelay: `${i * -1.7}s` }} />)}
    </span>}
    {Array.from({ length: dust }, (_, i) => <i key={i} className="s3-life__mote" style={{ left: `${18 + ((i * 37) % 62)}%`, top: `${34 + ((i * 23) % 42)}%`, animationDelay: `${i * -2.3}s` }} />)}
  </span>;
}
