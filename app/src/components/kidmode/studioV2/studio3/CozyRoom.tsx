import { LampDesk, Moon, Sparkles, Sun } from "lucide-react";
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { COZY_START, cozyLine, cozyRoomCopy, cozyTimeLabel, readCozyRoom, toggleCozy, writeCozyRoom, type CozyChange, type CozyRoomState } from "./cozyRoomModel";
import { STUDIO3_COZY, STUDIO3_ROOM_FELT } from "../../../../lib/studio3Art";
import { studio3DesktopVars, studio3PhoneVars, studio3TabletVars } from "./studio3Rooms";
import "./cozyRoom.css";

/** The kept rug and bowl load only in Cozy World (their maker drawings are their own chunk). */
const CozyKept = lazy(() => import("./CozyKept"));

/** The board's lamp (KS-05-Worlds KS-08: bop/item-lamp), standing on the table by the bottles. */
const COZY_LAMP = { ...STUDIO3_COZY.lamp, x: 57, y: 70.5, h: 13 } as const;
/** W8: the lamp's tablet place (studio3Rooms STUDIO3_TABLET_PLACES; read only by the tablet query). */
const lampTablet = studio3TabletVars("cozy", "lamp", COZY_LAMP);
/** W9: the lamp's phone places (studio3Rooms STUDIO3_PHONE_PLACES; read only by the phone queries). */
const lampPhone = studio3PhoneVars("cozy", "lamp", COZY_LAMP);
/** W11 desk: the lamp's desktop place (studio3Rooms STUDIO3_DESKTOP_PLACES; read only by the desktop query). */
const lampDesk = studio3DesktopVars("cozy", "lamp", COZY_LAMP);
/** The little lights (the board's nine), strung round the top of the round window. The board hangs
 *  them in a row along the top edge; in the 3.0 room the kid bar floats over that edge (and on a
 *  phone covers it), so the string follows the window frame, where every screen shows it. Plate
 *  pixels (1600 x 893): the window's centre and the string's radius, just outside the frame. */
const COZY_LIGHTS = 9;
const COZY_WINDOW = { cx: 800, cy: 355, r: 240, w: 1600, h: 893 } as const;
export const COZY_LIGHT_SPOTS: readonly { x: number; y: number }[] = Array.from({ length: COZY_LIGHTS }, (_, i) => {
  const a = Math.PI * (1 + i / (COZY_LIGHTS - 1));
  const { cx, cy, r, w, h } = COZY_WINDOW;
  return { x: Math.round(((cx + r * Math.cos(a)) / w) * 1000) / 10, y: Math.round(((cy + r * Math.sin(a)) / h) * 1000) / 10 };
});

/** The room the child left, per child, on this device (cozyRoomModel). A change writes through
 *  and returns the guide's line for it. */
export function useCozyRoom(childId: string, lang: "en" | "he", on: boolean) {
  const [room, setRoom] = useState<CozyRoomState>(() => on ? readCozyRoom(childId) : COZY_START);
  useEffect(() => { if (on) setRoom(readCozyRoom(childId)); }, [childId, on]);
  const change = (what: CozyChange): string => {
    const next = toggleCozy(room, what);
    setRoom(next);
    writeCozyRoom(childId, next);
    return cozyLine(cozyRoomCopy(lang), what, next);
  };
  return { room, change };
}

/** KS-08 Cozy World, inside the plate: the little lights across the top, the lamp (a tap turns it
 *  on or off, like its chip), the wall shelf and the child's kept creations (CozyKept). The
 *  makers' doors are the room's objects (studio3Rooms, A2-11). The picture never mirrors. */
export function CozyRoomPlate({ childId, lang, room, onChange }: { childId: string; lang: "en" | "he"; room: CozyRoomState; onChange: (what: CozyChange) => void }) {
  const copy = cozyRoomCopy(lang);
  return <>
    {/* A2-11: the wall shelf is Mend the Bowl's door (studio3Rooms "shelf"), so it is always there;
        a kept bowl sits on it (CozyKept). */}
    <span className="s3-cozy__shelf" aria-hidden="true" data-cozy-shelf="" style={{ backgroundImage: `url(${STUDIO3_ROOM_FELT.shelf})` }} />
    <Suspense fallback={null}><CozyKept childId={childId} lang={lang} /></Suspense>
    <span className="s3-cozy__lights" aria-hidden="true" data-cozy-lights={room.lights ? "on" : "off"} style={{ ["--s3-bulb" as string]: `url(${STUDIO3_ROOM_FELT.bulb})` }}>
      {COZY_LIGHT_SPOTS.map((p, i) => <i key={i} style={{ left: `${p.x}%`, top: `${p.y}%` }} />)}
    </span>
    <button type="button" className="s3-cozy__lamp" data-cozy-lamp={room.lamp ? "on" : "off"} aria-pressed={room.lamp} aria-label={copy.lamp} data-s3-tablet={lampTablet ? "" : undefined} data-s3-phone={lampPhone ? "" : undefined} data-s3-desktop={lampDesk ? "" : undefined}
      onClick={() => onChange("lamp")} style={{ left: `${COZY_LAMP.x}%`, top: `${COZY_LAMP.y}%`, height: `${COZY_LAMP.h}%`, aspectRatio: `${COZY_LAMP.aspect}`, ...lampTablet, ...lampPhone, ...lampDesk }}>
      <img src={COZY_LAMP.src} alt="" draggable={false} decoding="async" />
    </button>
  </>;
}

/** KS-08 Cozy World's tray under the room (KS-Prototype): Lamp · Little lights · Evening/Daytime.
 *  A chip that is on is chosen (teal). Every change is a picture first (the lamp, the lights, the
 *  dimmed plate), so Sound off loses nothing. "Keep my room" is the board's gated P2: not here. */
export function CozyRoomTray({ lang, room, onChange }: { lang: "en" | "he"; room: CozyRoomState; onChange: (what: CozyChange) => void }) {
  const copy = cozyRoomCopy(lang);
  // The tray's height leaves the room above it (the plate, the guide and the arrows stand clear).
  const tray = useRef<HTMLDivElement | null>(null);
  const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useLayout(() => {
    const el = tray.current, host = el?.closest<HTMLElement>(".s3-room");
    if (!el || !host) return;
    const set = () => host.style.setProperty("--s3-cozy-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => { ro?.disconnect(); host.style.removeProperty("--s3-cozy-h"); };
  }, []);
  const TimeIcon = room.evening ? Sun : Moon;
  return <div className="s3-tray s3-cozy" ref={tray} dir={lang === "he" ? "rtl" : "ltr"} role="group" aria-label={copy.tray} data-cozy-tray="" style={{ ["--s3-oak" as string]: `url(${STUDIO3_ROOM_FELT.bench})` }}>
    <button type="button" className="s3-cozy__chip" data-cozy-chip="lamp" data-on={room.lamp || undefined} aria-pressed={room.lamp} onClick={() => onChange("lamp")}>{copy.lamp}<LampDesk size={20} aria-hidden="true" /></button>
    <button type="button" className="s3-cozy__chip" data-cozy-chip="lights" data-on={room.lights || undefined} aria-pressed={room.lights} onClick={() => onChange("lights")}>{copy.lights}<Sparkles size={20} aria-hidden="true" /></button>
    {/* The board's time chip names where it goes; it reads as chosen while the room is in the evening. */}
    <button type="button" className="s3-cozy__chip" data-cozy-chip="time" data-on={room.evening || undefined} onClick={() => onChange("evening")}>{cozyTimeLabel(copy, room)}<TimeIcon size={20} aria-hidden="true" /></button>
  </div>;
}
