import { useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, CloudSun, FolderOpen, Moon, Sun, Sunset, Undo2, X } from "lucide-react";
import { useLanguage } from "../../../../context/LanguageContext";
import { useArborOptional } from "../../../../context/ArborContext";
import { useKidTheme } from "../../../../hooks/useKidTheme";
import { kidArt, kidArtSrcSet } from "../../../../lib/kidThemeManifest";
import { kidSfx } from "../../audio/kidAudio";
import { useGameSession } from "../../game/GameSessionContext";
import { GameFinish, GameShell } from "../../game/GameShell";
import { StudioPlayHero } from "../StudioPlayHero";
import { useStudioCreations } from "../studioCreations";
import { StudioResumeContext } from "../studioPlace";
import { HudButton, HudCoach, HudDock, HudToast, PlayStage, type CoachMood, type PlayGrade } from "./makers/play";
import { CORNER_OBJECTS, emptyCorner, placeCornerObject, type CornerLayout, type CornerObject } from "./gameRules";
import { CORNER_SCALE, CornerPicture } from "./cornerArt";
import { CALM_CORNER_COPY } from "./calmCornerCopy";
import "./calmCorner.css";

/** Calm Builder, the Game Cut (KS3 E2). The corner is one illustrated room that
 *  fills the stage; the child's hero stands in it, and the things they choose
 *  stand on the floor around the hero as kit pictures. The first path needs no
 *  reading: tap a picture in the tray and it hops into the next free spot.
 *  Tapping a thing in the room picks it up; tapping another spot moves it
 *  there. Scene and light are one-tap picture buttons. Nothing is scored and
 *  nothing is wrong; "My corner is ready" keeps the corner (kind `corner`,
 *  unchanged) once at least one thing is in it. Aya hosts, as narrator. */
export type CornerScene = "treehouse" | "garden" | "sky";
export type CornerLight = "day" | "evening" | "night";
const SCENES: readonly CornerScene[] = ["treehouse", "garden", "sky"];
const LIGHTS: readonly CornerLight[] = ["day", "evening", "night"];
const GRADE: Record<CornerLight, PlayGrade> = { day: "day", evening: "warm", night: "cool" };
/** Six spots on the floor, around the hero (x: % of the floor's width, y: the foot line in % of its height; the floor is the room above the dock). */
export const CORNER_SPOTS: readonly { x: number; y: number }[] = [
  { x: 15, y: 74 }, { x: 33, y: 62 }, { x: 67, y: 62 }, { x: 85, y: 74 }, { x: 26, y: 97 }, { x: 74, y: 97 },
];
const next = <T,>(list: readonly T[], value: T) => list[(list.indexOf(value) + 1) % list.length];
type Say = { key: keyof typeof CALM_CORNER_COPY.en.say; mood: CoachMood };

function Corner({ round, onDone }: { round: number; onDone: (corner: { layout: CornerLayout; light: CornerLight; scene: CornerScene }) => void }) {
  const { uiLang } = useLanguage(); const lang = uiLang === "he" ? "he" : "en";
  const w = CALM_CORNER_COPY[lang];
  const child = useArborOptional()?.childProfile;
  const saved = useStudioCreations(child?.id ?? "");
  const theme = useKidTheme();
  const [scene, setScene] = useState<CornerScene>(SCENES[round % SCENES.length]);
  const [light, setLight] = useState<CornerLight>(LIGHTS[round % LIGHTS.length]);
  const [layout, setLayout] = useState<CornerLayout>(emptyCorner);
  const [history, setHistory] = useState<CornerLayout[]>([]);
  const [held, setHeld] = useState<CornerObject | null>(null);
  const [say, setSay] = useState<Say>({ key: "hello", mood: "curious" });
  const [hop, setHop] = useState<{ object: CornerObject; n: number } | null>(null);
  const hops = useRef(0);
  const candidate = kidArt(theme, scene === "garden" ? "studio.portal.feelings" : scene === "sky" ? "studio.sky" : theme === "film3d" ? "studio.room.calm" : "world.memory.tile");
  const art = candidate && !candidate.hasHero ? candidate : null;
  const placedCount = layout.filter(Boolean).length;
  const tell = (key: Say["key"], mood: CoachMood = "happy") => setSay({ key, mood });
  const commit = (nextLayout: CornerLayout, moved: CornerObject) => {
    if (nextLayout.every((item, index) => item === layout[index])) return;
    setHistory(previous => [...previous.slice(-19), layout]); setLayout(nextLayout);
    hops.current += 1; setHop({ object: moved, n: hops.current });
    kidSfx("tap");
  };
  // A tray picture: in the room already? Pick it up. Otherwise it hops into the next free spot.
  const fromTray = (object: CornerObject) => {
    if (layout.includes(object)) { setHeld(held === object ? null : object); tell("pickedUp", "curious"); return; }
    const free = layout.findIndex(item => item === null);
    if (free < 0) { setHeld(object); tell("full", "curious"); return; }
    const nextLayout = placeCornerObject(layout, object, free);
    commit(nextLayout, object); setHeld(null);
    tell(nextLayout.every(Boolean) ? "full" : "placed", "happy");
  };
  const atSpot = (index: number) => {
    const here = layout[index];
    if (held && held !== here) { commit(placeCornerObject(layout, held, index), held); setHeld(null); tell("placed", "happy"); return; }
    if (here) { setHeld(held === here ? null : here); tell(held === here ? "hello" : "pickedUp", "curious"); return; }
    tell("hello", "curious");
  };
  const putAway = () => { if (!held) return; commit(layout.map(item => item === held ? null : item), held); setHeld(null); tell("away", "idle"); };
  const undo = () => { if (!history.length) return; setLayout(history[history.length - 1]); setHistory(previous => previous.slice(0, -1)); setHeld(null); kidSfx("tap"); };
  const keptCorner = saved.items.find(item => item.creation.kind === "corner")?.creation;
  // KS3-H-2: opened by Continue, the reopen control is the cued one on arrival.
  const resume = useContext(StudioResumeContext);
  const openKept = () => {
    if (keptCorner?.kind !== "corner" || !saved.isCurrent()) return;
    setLayout(keptCorner.layout); setLight(keptCorner.light); setScene(keptCorner.scene); setHistory([]); setHeld(null); tell("kept", "happy");
  };
  useEffect(() => { if (!hop) return; const timer = setTimeout(() => setHop(null), 700); return () => clearTimeout(timer); }, [hop]);

  return <PlayStage id="calm-builder" grade={GRADE[light]} parallax className="cc-stage" world={<>
    {art && <img className="cc-room-under" src={art.src480} alt="" draggable={false} decoding="async" aria-hidden="true" />}
    {art ? <img className="cc-room" src={art.src480} srcSet={kidArtSrcSet(art)} sizes="100vw" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} data-play-depth="3" />
      : <span className="cc-room cc-room--plain" aria-hidden="true" />}
    <span className="cc-light" data-light={light} aria-hidden="true" />
    <div className="cc-floor" role="group" aria-label={w.room}>
      <span className="cc-hero" aria-hidden="true"><StudioPlayHero size={typeof window !== "undefined" && Math.min(window.innerWidth, window.innerHeight) < 600 ? 150 : 220} /></span>
      {CORNER_SPOTS.map((spot, index) => {
        const object = layout[index];
        return <button type="button" key={index} className="cc-spot" data-cc-spot={index} data-filled={!!object} data-held={!!object && held === object} data-armed={!!held && held !== object}
          style={{ "--x": `${spot.x}%`, "--y": `${spot.y}%`, "--s": object ? CORNER_SCALE[object] : 0.6 } as CSSProperties}
          aria-label={object ? `${w.spot} ${index + 1}: ${w.things[object]}` : `${w.spot} ${index + 1}`} aria-pressed={!!object && held === object} onClick={() => atSpot(index)}>
          <span className="cc-spot__mark" aria-hidden="true" />
          {object && <CornerPicture object={object} className={`cc-thing${hop?.object === object ? " cc-thing--hop" : ""}`} />}
        </button>;
      })}
    </div>
  </>}>
    <HudCoach who="aya" mood={say.mood} line={w.say[say.key]} onPoke={() => tell("poke", "happy")} pokeLabel={w.aya} />
    <HudToast show={placedCount === CORNER_SPOTS.length && say.key === "full"}>{w.fullToast}</HudToast>
    <HudDock label={w.tray}>
      <div className="cc-tray" role="group" aria-label={w.tray} data-cc-tray="">
        {CORNER_OBJECTS.map(object => <button type="button" key={object} className="cc-pick" data-cc-pick={object} data-in-room={layout.includes(object)} aria-pressed={held === object}
          aria-label={w.things[object]} onClick={() => fromTray(object)}>
          <CornerPicture object={object} />
          {layout.includes(object) && <Check className="cc-pick__in" aria-hidden="true" />}
        </button>)}
      </div>
      <div className="cc-actions">
        <HudButton iconOnly label={w.undo} icon={<Undo2 />} onClick={undo} disabled={!history.length} data={{ "data-cc-undo": "" }} />
        <HudButton iconOnly label={`${w.scene}: ${w.scenes[next(SCENES, scene)]}`} icon={<CloudSun />} onClick={() => { setScene(next(SCENES, scene)); tell("scene", "wow"); kidSfx("tap"); }} data={{ "data-cc-scene": scene }} />
        <HudButton iconOnly label={`${w.light}: ${w.lights[next(LIGHTS, light)]}`} icon={light === "day" ? <Sun /> : light === "evening" ? <Sunset /> : <Moon />} onClick={() => { setLight(next(LIGHTS, light)); tell("light", "wow"); kidSfx("tap"); }} data={{ "data-cc-light": light }} />
        {held && layout.includes(held) && <HudButton iconOnly label={w.away} icon={<X />} onClick={putAway} data={{ "data-cc-away": "" }} />}
        {keptCorner?.kind === "corner" && <HudButton iconOnly label={w.open} icon={<FolderOpen />} onClick={openKept} cue={resume} data={{ "data-cc-open": "" }} />}
        <HudButton tone="go" label={w.done} icon={<Check />} onClick={() => onDone({ layout, light, scene })} disabled={!placedCount} cue={placedCount >= 3} data={{ "data-cc-done": "" }} />
      </div>
    </HudDock>
  </PlayStage>;
}

export default function CalmCorner() {
  const { uiLang } = useLanguage(); const lang = uiLang === "he" ? "he" : "en";
  const w = CALM_CORNER_COPY[lang];
  const childId = useArborOptional()?.childProfile?.id ?? "";
  const [finished, setFinished] = useState<{ layout: CornerLayout; light: CornerLight; scene: CornerScene } | null>(null);
  const [localRound, setRound] = useState(0);
  const round = useGameSession()?.replay ?? localRound;
  return <GameShell fullBleed autoNarrate={false} worldId="calm-builder" title={w.title} instruction={w.instruction}>
    <section data-adventure="calm-builder" data-kit-shell="" dir={lang === "he" ? "rtl" : "ltr"}>
      {finished ? <GameFinish creation={{ kind: "corner", layout: [...finished.layout], light: finished.light, scene: finished.scene }} title={w.finish} subtitle={w.share} onPlayAgain={() => { setFinished(null); setRound(n => n + 1); }} playAgainLabel={w.again} homeLabel={w.home} />
        : <Corner round={round} key={`${childId}:${round}`} onDone={setFinished} />}
    </section>
  </GameShell>;
}
