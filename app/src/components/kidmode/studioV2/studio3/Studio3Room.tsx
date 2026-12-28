import { isHorizon, type HorizonId } from "../games/horizon/catalogue";
import { HorizonBadge } from "../games/horizon/HorizonBadge";
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AudioLines, BookOpen, Boxes, CarFront, Check, ChevronLeft, ChevronRight, CloudSun, Cog, Drum,
  FlaskConical, Flower2, Footprints, Gem, LampDesk, Leaf, Music, Origami, Palette, PawPrint, Plane, Play, Puzzle,
  Search, Shapes, Snowflake, Sofa, Soup, Sparkle, Theater, UtensilsCrossed, Waves, Wind, type LucideIcon } from "lucide-react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { STUDIO3_CAST, STUDIO3_GLASS_SHELF, STUDIO3_ROOM_CAST, STUDIO3_ROOM_PLATES, STUDIO3_SPRITES, STUDIO3_ROOM_TOYS, studio3Host, type Studio3CastPlace, type Studio3RoomId } from "../../../../lib/studio3Art";
import { studioArt } from "../../../../lib/kidThemeManifest";
import { studio3CastCopy } from "./studio3CastCopy";
import { roomAllowsActivity } from "./studioAccess";
import { playRoomCue } from "../../audio/roomCue";
import { kidMusicPlay, kidMusicStop } from "../../audio/kidMusic";
import { createKidSoundBank, type KidSoundBank } from "../../audio/kidSoundBank";
import { ROOM_CUE_PART, STUDIO3_SFX_BASE, studio3RoomSfx, studio3SpotSfx, studio3SpotSound } from "./studio3Sfx";
import { sneakFreezeFlagOn } from "../../kidWorlds";
import { studioCopy } from "../studioCopy";
import { studioActivity, type StudioActivityId } from "../studioCatalog";
import { useKidSouvenirs } from "../../rewards/useKidSouvenirs";
import { STUDIO3_DESKTOP_MEDIA, STUDIO3_LANDSCAPE_MEDIA, STUDIO3_PHONE_MEDIA, STUDIO3_TABLET_MEDIA, studio3DesktopVars, studio3PhonePillVars, studio3PhoneVars, studio3CastClue, studio3Spots, studio3TabletShelfVars, studio3TabletVars, type Studio3Spot } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";
import { storyStageCopy } from "./storyStageModel";
import { useGameVoice } from "../../game/useGameVoice";
import { HeroFigure, prefersReducedMotion } from "../../hero/HeroFigure";
import { useStudioHero } from "../useStudioHero";
import { StudioPortrait } from "../StudioPortrait";
import { onGamePiecePointerDown } from "../../game/gamePiece";
import { KidStageFallback } from "../../KidStageFallback";
import { LANTERN_SPOT, lanternEntryOffered } from "../missions/lantern/lanternRules";
import { lanternCopy } from "../missions/lantern/lanternCopy";
import { LanternGlyph } from "../missions/lantern/LanternGlyph";
import { missionsFlagOn } from "../missions/missionsFlag";
import { festivalFits } from "../missions/festival/festivalRules";
import { FestivalFlag, FestivalOverlay } from "../missions/festival/FestivalEntry";
import { MysteryTrailPanel, MysteryTrailSpots, useMysteryCardUp } from "../missions/mystery/MysteryTrail";
import { clearValleyLaunch, festivalBookLaunchFor, valleyLaunchFor, type ValleyMissionId } from "../missions/discover/valleyMissions";
import { ValleyNext } from "../missions/discover/ValleyNext";
import { bottlePostFits } from "../missions/bottlepost/bottlePostRules";
import { BottlePostDoor, BottlePostOverlay } from "../missions/bottlepost/BottlePostEntry";
import { knownAgeMonthsOf } from "../../../../lib/age/forChild";
import { BEAT_SPOT_ROW, beatTempoOffered, type BeatRow } from "./soundWorkshopModel";
import { BeatInstrument, SoundWorkshop } from "./SoundWorkshop";
import { CozyRoomPlate, CozyRoomTray, useCozyRoom } from "./CozyRoom";
import { BAND_SPOT, bandFits } from "../missions/sound/bandRules";
import { bandCopy } from "../missions/sound/bandCopy";
import { BandEntry, BandOverlay } from "../missions/sound/BandEntry";
import { RoomLife } from "./RoomLife";
import { useRoomDrag } from "./useRoomDrag";
import type { CozyChange } from "./cozyRoomModel";
import "../studioBase.css";
import "./studio3.css";
import "./roomClues.css";
import "./toyboxSneak.css";
import "./roomLife.css";

/** Each door answers a touch with its own mark, even in silence. The Play triangle is reserved
 *  for the follow-up action. */
const ROOM_MARK: Record<string, LucideIcon> = {
  blocks: Boxes, mouse: Wind, jack: LampDesk, crank: Cog, glassShelf: FlaskConical, tiptoe: Footprints, chaosGarage: CarFront,
  stage: Theater, clay: Palette, boat: Origami, books: BookOpen,
  drum: Drum, speakerBox: AudioLines,
  magnifier: Search, bush: Leaf, crate: Puzzle, barrel: Shapes, canal: Waves, bridge: Footprints, path: PawPrint, dome: Snowflake,
  window: CloudSun, throw: Flower2, shelf: Soup, calm: Sofa,
};
const ARCADE_MARK: Record<HorizonId, LucideIcon> = { skyshift: Plane, "flip-fever": UtensilsCrossed, "echo-heist": Gem };
const roomScrollBehavior = (): ScrollBehavior => prefersReducedMotion() ? "instant" : "smooth";

/** Valley Missions (missions/lantern): the Lantern Run, with the racer, loads only when opened. */
const LanternRun = lazy(() => import("../missions/lantern/LanternRun"));

/** Toy taps in a row that bounce the ball into the garage (the Toybox's one secret). */
export const STUDIO3_BALL_SECRET_TAPS = 5;
/** How long a room guide line stays up before the bubble steps back (a touch brings it back). */
export const STUDIO3_SAY_MS = 5000;
/** KS3-I B3: the Play pill keeps this far from the room's visible edges (px). */
export const STUDIO3_PLAY_EDGE = 64;
/** KS3-I B3: the Play pill keeps this far above a chosen spot's top edge (px): the 4 px ring,
 *  the 36 px touch ping that rises over the spot, and a gap. Below a spot it needs only the ring. */
export const STUDIO3_PLAY_CLEAR_ABOVE = 44;
export const STUDIO3_PLAY_CLEAR_BELOW = 14;
/** ...and this far inside the room's top and bottom (px). */
export const STUDIO3_PLAY_MARGIN = 12;
/** The host portrait replays the guide's line (an explicit tap). */
const HEAR_AGAIN = { en: "Hear it again", he: "לשמוע שוב" } as const;
/** KS3-I B3: what the guide says on a first tap of the garage door or the bookshelf, which have
 *  no one-line description; the pill already shows their name. Kid Hebrew stays gender-free. */
const DOOR_LINES = {
  chaosGarage: { en: "Build a car, then take it for a test drive!", he: "בונים מכונית ויוצאים לנסיעת מבחן!" },
  books: { en: "Pick a story to read together.", he: "בוחרים סיפור וקוראים יחד." },
  storyStage: { en: storyStageCopy("en").door, he: storyStageCopy("he").door },
} as const;

/** KS3-I B3: where the Play pill's centre goes (px, plate LTR coordinates) so the whole pill
 *  stays inside the visible window [viewStart, viewStart + viewWidth] with `edge` px clear on
 *  each side. A pill wider than the window centres in it. */
export function studio3PlayCentre(spotCentre: number, pillWidth: number, viewStart: number, viewWidth: number, edge = STUDIO3_PLAY_EDGE): number {
  const lo = viewStart + edge + pillWidth / 2, hi = viewStart + viewWidth - edge - pillWidth / 2;
  if (lo > hi) return viewStart + viewWidth / 2;
  return Math.min(hi, Math.max(lo, spotCentre));
}

/** KS3-I B3: where the Play pill's top goes (px from the plate's top) so it never covers the
 *  chosen spot, its ring or the ping over it: above the spot when it fits, else below it, else
 *  (a spot as tall as the room) above, kept on the screen. */
export function studio3PlayTop(spotTop: number, spotBottom: number, pillHeight: number, plateHeight: number,
  clearAbove = STUDIO3_PLAY_CLEAR_ABOVE, clearBelow = STUDIO3_PLAY_CLEAR_BELOW, margin = STUDIO3_PLAY_MARGIN, topMargin = margin): { top: number; at: "above" | "below" } {
  const above = spotTop - clearAbove - pillHeight;
  if (above >= topMargin) return { top: above, at: "above" };
  const below = spotBottom + clearBelow;
  if (below + pillHeight <= plateHeight - margin) return { top: below, at: "below" };
  return { top: Math.max(topMargin, above), at: "above" };
}

/** W8 (tablets) / W9 (phones): the kid bar floats over the top of the room, so on a tablet
 *  (STUDIO3_TABLET_MEDIA) or a phone (STUDIO3_PHONE_MEDIA, STUDIO3_LANDSCAPE_MEDIA) the Play pill
 *  keeps this far from the plate's top: below the bar, plus a gap. W11 desk: on desktop too
 *  (STUDIO3_DESKTOP_MEDIA); the plain margin only where no query matches. */
export function studio3PlayTopMargin(plateTop: number, win: Pick<Window, "matchMedia"> | undefined = typeof window === "undefined" ? undefined : window,
  doc: Pick<Document, "querySelector"> | undefined = typeof document === "undefined" ? undefined : document): number {
  // W9: phones too (upright and on their side), where the bar covers more of a shorter room.
  // W11 desk: and desktop / laptop screens (STUDIO3_DESKTOP_MEDIA), where it covers the top too.
  if (![STUDIO3_TABLET_MEDIA, STUDIO3_PHONE_MEDIA, STUDIO3_LANDSCAPE_MEDIA, STUDIO3_DESKTOP_MEDIA].some((query) => win?.matchMedia?.(query).matches)) return STUDIO3_PLAY_MARGIN;
  const bar = doc?.querySelector("[data-kid-bar-title]")?.closest("header");
  return Math.max(STUDIO3_PLAY_MARGIN, bar ? bar.getBoundingClientRect().bottom - plateTop + 8 : 0);
}

/** W9: a box on the screen (px). */
export interface Studio3Box { l: number; r: number; t: number; b: number }
/** W9: a pan arrow keeps this far from every tappable thing in the room (px). */
export const STUDIO3_PAN_GAP = 8;
/** W9 gap 3: where a pan arrow's top goes (px, the room's frame) so it never sits over a spot, a
 *  pin, the crew or a mission door at the current scroll: its own place (`preferred`, 45 % down
 *  the picture) when that is clear, else the nearest clear top between `min` (below the kid bar)
 *  and `max` (the picture's visible foot); null when its whole column is taken. Only the things
 *  in the arrow's column count; every box (targets and column) is in the same frame. */
export function studio3PanTop(preferred: number, size: number, column: { l: number; r: number }, targets: readonly Studio3Box[], min: number, max: number, gap = STUDIO3_PAN_GAP): number | null {
  const inColumn = targets.filter((t) => t.r > column.l - gap && t.l < column.r + gap);
  const clear = (top: number) => top >= min - 0.5 && top + size <= max + 0.5 && inColumn.every((t) => t.b <= top - gap + 0.5 || t.t >= top + size + gap - 0.5);
  let best: number | null = null;
  for (const c of [preferred, min, max - size, ...inColumn.flatMap((t) => [t.t - gap - size, t.b + gap])]) {
    if (clear(c) && (best === null || Math.abs(c - preferred) < Math.abs(best - preferred))) best = c;
  }
  return best;
}

/** W9 gap 2: the room picture's own width (px). The scroller's scrollWidth also counts a Play pill
 *  still standing where the last screen put it, so just after a turn it can be wider than the
 *  picture; every scroll sum uses the picture. */
function plateWidth(scroller: HTMLElement): number {
  const plate = scroller.firstElementChild as HTMLElement | null;
  return plate?.offsetWidth || scroller.scrollWidth;
}

export interface Studio3RoomProps {
  room: Studio3RoomId;
  onActivity: (id: StudioActivityId) => void;
  onGarage: (opts?: { secret?: boolean }) => void;
  onBooks: () => void;
  /** KS-05: the Story room's theatre opens Story Stage (props, Act it out, Make a puppet). */
  onStage?: () => void;
  /** Valley Missions (missions/discover): the sitting's open rooms and the overlay's room door, so
   *  a mission's ending can offer the next mission in another room. Without it, no such offer. */
  valley?: { rooms: readonly Studio3RoomId[]; openRoom: (room: Studio3RoomId) => void };
}

/** KS-02/05–08: one room of the valley. Every object answers the first touch (bounce, wobble,
 *  topple, run, spin or a ring) and offers its EXISTING game as a second, explicit choice
 *  ("Play …"), so a curious tap never yanks the child somewhere new. Activities the catalogue
 *  would not offer this child are not drawn. The plate scrolls sideways on narrow screens. */
export default function Studio3Room({ room, onActivity, onGarage, onBooks, onStage, valley }: Studio3RoomProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang);
  const legacy = studioCopy(lang);
  const titles = legacy.activities;
  // Checklist #19: an activity whose souvenir the child has earned wears a "Kept" mark on its pin
  // (the same souvenir test as the legacy world shelf, StudioWorld). Kept follows that shelf's
  // offline-first read: useKidSouvenirs does not track write confirmation, so a locally written
  // souvenir counts as on the legacy shelf; only its access rule and listener flag gate it here.
  const souvenirs = useKidSouvenirs(childProfile.id);
  const keptOf = (s: Studio3Spot): boolean => {
    if (s.target.kind !== "activity") return false;
    const id = s.target.id;
    const refId = studioActivity(id)?.legacyWorldId ?? id;
    return souvenirs.confirmed && souvenirs.items.some((item) => item.kind === "world" && item.refId === refId);
  };
  const plate = STUDIO3_ROOM_PLATES[room];
  const host = studio3Host(room);
  // ONE guide across the Studio: the child's own hero (its sheet, else its portrait) leads every
  // room, as it does on the valley; the room's crew friend guides only a child with no hero yet.
  const hero = useStudioHero();
  const guide: "sheet" | "portrait" | "crew" = hero.sheet ? "sheet" : hero.url ? "portrait" : "crew";
  const spots = studio3Spots(room, childProfile, lang, { sneakEnabled: sneakFreezeFlagOn() });
  const [chosen, setChosen] = useState<string | null>(null);
  // Valley Missions: the lantern on the Toybox shelf (missions switch + the racer's own age fit).
  const lantern = room === "toybox" && lanternEntryOffered(childProfile, lang) ? lanternCopy(lang) : null;
  // W9 (phones): the lantern's phone places, and its Play pill's (just below its hit area).
  const lanternPhone = studio3PhoneVars(room, "lantern", LANTERN_SPOT);
  const lanternPillPhone = studio3PhonePillVars(room, "lantern", LANTERN_SPOT);
  // W11 desk: its desktop place (on the shelf, as tall as fits below the bar).
  const lanternDesk = studio3DesktopVars(room, "lantern", LANTERN_SPOT);
  // Valley Missions: arriving from the valley guide's ask opens the room straight on its mission.
  const [launch] = useState(() => valleyLaunchFor(room));
  const [bookLaunch, setBookLaunch] = useState(() => launch === "valley-festival" ? festivalBookLaunchFor(childProfile.id) : null);
  useEffect(() => { clearValleyLaunch(); }, []);
  const valleyNext = (current: ValleyMissionId) => valley ? <ValleyNext current={current} child={childProfile} lang={lang} rooms={valley.rooms} onOpenRoom={valley.openRoom} /> : null;
  const [mission, setMission] = useState(launch === "lantern-run");
  // Valley Missions: The Valley Festival's flag on the Story Stage (missions switch + Stitch Garden's fit).
  const festivalOn = room === "story" && missionsFlagOn() && festivalFits(childProfile, lang);
  const [festival, setFestival] = useState(launch === "valley-festival");
  // Valley Missions: The Lost Tune's music box in the Sound Workshop (missions switch + ages 5–8 + the room's composing fit).
  const bandOn = room === "sound" && bandFits(childProfile, lang);
  const [band, setBand] = useState(launch === "valley-band");
  const bandUp = bandOn && band;
  // Valley Missions: the Bottle Post's bottle on the canal bank (missions switch, six–eight, Bottle Lab's fit).
  const bottlePostOn = room === "trail" && bottlePostFits(childProfile, lang);
  const [bottlePost, setBottlePost] = useState(launch === "bottle-post");
  const [react, setReact] = useState<{ key: string; n: number } | null>(null);
  // KS-06: the Sound Workshop is the instrument (its beat tray). While the beat plays the room's
  // loop rests and the visitor hops in time; a room object that is a crew instrument jumps its card.
  const beatRoom = room === "sound";
  const [beat, setBeat] = useState<{ playing: boolean; stepMs: number }>({ playing: false, stepMs: 320 });
  const [beatSpot, setBeatSpot] = useState<{ row: BeatRow; n: number } | null>(null);
  // KS-08: Cozy World is a room the child changes (lamp, little lights, daytime/evening) and finds
  // as they left it on this device; the guide answers each change with its own line.
  const cozyRoom = room === "cozy";
  const cozy = useCozyRoom(childProfile.id, lang, cozyRoom);
  // Checklist #17: a room with nothing that fits this child arrives with a kind line, not silence.
  const nothingFits = !spots.some((s) => s.target.kind !== "toy");
  // P0 age eligibility (6 Dec): a room with no activity for this child but a door (the garage, the
  // bookshelf) arrives pointing at that door, not at a game it does not hold.
  const doorOnly = !nothingFits && !spots.some((s) => s.target.kind === "activity");
  const doorLine = spots.some((s) => s.target.kind === "chaosGarage") ? copy.emptyRoom.garage : copy.emptyRoom.books;
  const [line, setLine] = useState(() => nothingFits ? (spots.length ? copy.emptyRoom.toys : copy.emptyRoom.bare) : doorOnly ? doorLine : copy.rooms[room].host);
  const taps = useRef<Record<string, number>>({});
  const [cheer, setCheer] = useState(false);
  // The guide's bubble steps back a few seconds after each line (a touch brings it back), so it
  // never sits over the room for long; reduced motion hides it at once instead of fading.
  const [said, setSaid] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const balls = useRef(0);
  // Season v52 (Guy, 5 Dec): the show's cast lives in the rooms. A tap makes them hop and say their
  // own line through the same bubble and voice as the guide (one voice, one bubble at a time).
  const castCopy = studio3CastCopy(lang);
  const castHere = STUDIO3_ROOM_CAST[room];
  const [castHop, setCastHop] = useState<{ who: string; n: number } | null>(null);
  const castTaps = useRef<Record<string, number>>({});
  const [hint, setHint] = useState<string | null>(null);
  // A pad is playable immediately and in sequence. Keep its words on screen
  // and available through Replay, without speaking over each played note.
  const [instrumentQuiet, setInstrumentQuiet] = useState(false);
  const talk = (c: Studio3CastPlace) => {
    const lines = castCopy.rooms[room][c.who] ?? [];
    const tap = castTaps.current[c.who] ?? 0;
    castTaps.current[c.who] = tap + 1;
    setChosen(null);
    setCastHop({ who: c.who, n: (castHop?.n ?? 0) + 1 });
    setSaid((n) => n + 1);
    setInstrumentQuiet(false);
    const clue = studio3CastClue(room, c.who, spots, tap);
    setHint(clue?.spot?.key ?? null);
    if (clue?.spot && !missionUp) reveal(clue.spot);
    const line = clue && lines[clue.index];
    setLine(line ? `${castCopy.names[c.who]}: ${line}` : doorOnly ? doorLine : copy.rooms[room].host);
  };
  // One voice at a time: while a mission card is up over the room (the Missing Sign's card, the
  // Festival's panel), its speaker talks and the room guide steps back (no bubble, no voice).
  const mysteryUp = useMysteryCardUp(room === "trail" ? childProfile : null, lang);
  const missionUp = mysteryUp || (festivalOn && festival) || bandUp || (bottlePostOn && bottlePost);
  // KS3-I B3: the guide is heard: the host line on arrival, then each new toy or activity line.
  const guideVoice = useGameVoice({ childId: childProfile.id, lang, text: line, cueKey: `${said}:${line}`, enabled: !missionUp && !instrumentQuiet && !mission });
  // ...and when the mission closes, the guide comes back with the room's arrival line.
  const wasUp = useRef(missionUp);
  useEffect(() => {
    if (wasUp.current && !missionUp) { setInstrumentQuiet(false); setHint(null); setLine(copy.rooms[room].host); setSaid((n) => n + 1); }
    wasUp.current = missionUp;
  }, [missionUp]);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [edge, setEdge] = useState<{ start: boolean; end: boolean }>({ start: false, end: false });

  // Arrive looking at the middle of the room; the arrows appear only when there is more to see.
  const readEdges = () => {
    const el = scroller.current;
    if (!el) return;
    const max = plateWidth(el) - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    // The far sky slides a little less than the room (roomLife.css).
    if (max > 0) el.style?.setProperty("--s3-look", ((pos / max) * 2 - 1).toFixed(3));
    setEdge((prev) => prev.start === pos > 8 && prev.end === pos < max - 8 ? prev : { start: pos > 8, end: pos < max - 8 });
  };
  const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
  // W9 gap 2: a turned (or resized) screen measures the room again: the arrows, the chosen spot
  // brought back into view and its Play pill placed anew (see the pill's layout below).
  const [viewSize, setViewSize] = useState(0);
  // W9 gap 3: the pan arrows step clear of the room's objects as the picture scrolls under them.
  const [scrolled, setScrolled] = useState(0);
  const frame = useRef(0);
  const onScroll = () => {
    readEdges();
    if (typeof window === "undefined" || frame.current) return;
    frame.current = window.requestAnimationFrame(() => { frame.current = 0; setScrolled((n) => n + 1); });
  };
  useEffect(() => {
    if (typeof window === "undefined") return;
    let id = 0;
    const onResize = () => { window.cancelAnimationFrame(id); id = window.requestAnimationFrame(() => setViewSize((n) => n + 1)); };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    // The room's own box, once laid out at its new size (a resize event can come before layout).
    const observer = typeof ResizeObserver === "undefined" || !scroller.current ? null : new ResizeObserver(onResize);
    if (observer && scroller.current) observer.observe(scroller.current);
    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(id);
      if (frame.current) window.cancelAnimationFrame(frame.current);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  useLayout(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    // Keep the first paw prints in frame without displacing the Missing Sign door.
    const left = room === "trail" && spots.some(s => s.key === "bridge") ? max * .47
      : room === "toybox" ? max * .3 : room === "cozy" ? max * .47 : max * .5;
    el.scrollLeft = lang === "he" ? left - max : left;
    readEdges();
  }, [room, lang]);
  useRoomDrag(scroller, room);
  // B-KID-180: each object's own foley (file sound bank, one per mount; StrictMode-safe).
  const bank = useRef<KidSoundBank | null>(null);
  useEffect(() => {
    const b = createKidSoundBank({ base: STUDIO3_SFX_BASE, lang, foley: studio3RoomSfx(room) });
    bank.current = b;
    void b.load();
    return () => { b.dispose(); if (bank.current === b) bank.current = null; };
  }, [lang, room]);
  useEffect(() => {
    if (mission || missionUp || beat.playing) bank.current?.stopNotes?.(ROOM_CUE_PART);
  }, [mission, missionUp, beat.playing]);
  // B-KID-180: each room plays its own loop (the toybox shares the garage's workshop track).
  // The Lantern Run's racer has its own sound: the room's loop rests until the child is back.
  useEffect(() => {
    if (mission || beat.playing || bandUp) return;
    kidMusicPlay(room === "toybox" ? "workshop" : room);
    return () => kidMusicStop();
  }, [room, mission, beat.playing, bandUp]);
  useEffect(() => {
    if (!react) return;
    const id = setTimeout(() => setReact(null), 1100);
    return () => clearTimeout(id);
  }, [react]);
  useEffect(() => {
    setQuiet(false);
    const id = setTimeout(() => setQuiet(true), STUDIO3_SAY_MS);
    return () => clearTimeout(id);
  }, [line, said]);
  useEffect(() => {
    if (!cheer) return;
    const id = setTimeout(() => setCheer(false), 1400);
    return () => clearTimeout(id);
  }, [cheer]);

  const titleOf = (s: Studio3Spot): string | null => {
    if (s.target.kind === "activity") return titles[s.target.id]?.title ?? null;
    if (s.target.kind === "chaosGarage") return copy.garage.door;
    if (s.target.kind === "books") return copy.dock.read;
    if (s.target.kind === "storyStage") return storyStageCopy(lang).invite;
    return null;
  };
  // The bookshelf's pill says its name ("My books"); a shelf of books is read, not played.
  // Story Stage's pill is its own invitation ("Put on a show"), not "Play …".
  const pillLabel = (s: Studio3Spot): string => s.target.kind === "books" || s.target.kind === "storyStage" ? titleOf(s) ?? "" : copy.playThis(titleOf(s) ?? "");
  const touch = (s: Studio3Spot, index: number) => {
    const tap = taps.current[s.key] ?? 0;
    taps.current[s.key] = tap + 1;
    const sound = studio3SpotSound(room, s.key, tap);
    setSaid((n) => n + 1);
    bank.current?.stopNotes?.(ROOM_CUE_PART);
    bank.current?.unlock();
    setHint(null);
    setInstrumentQuiet(beatRoom && s.target.kind === "toy");
    // Material buttons opt out of the generic pointer-down tap. A swipe stays quiet.
    if (sound) bank.current?.play(sound.sfx, { rate: sound.rate, pitched: sound.pitched, gain: sound.gain });
    // Every touch shows itself (a ping over the object), so the room answers with Sound off too.
    setReact({ key: s.key, n: (react?.n ?? 0) + 1 });
    if (beatRoom && BEAT_SPOT_ROW[s.key]) setBeatSpot({ row: BEAT_SPOT_ROW[s.key], n: (beatSpot?.n ?? 0) + 1 });
    if (s.target.kind === "toy") {
      setChosen(null);
      // Each toy has its own lines (a Sound Workshop pad never says a Toybox line); they rotate per tap.
      const own = copy.spotLines[s.key];
      setLine(own?.length ? own[tap % own.length] : (copy.toySays[s.key] ?? copy.toyLines[index % copy.toyLines.length]));
      if (room === "toybox" && s.key === "ball") {
        balls.current += 1;
        if (balls.current >= STUDIO3_BALL_SECRET_TAPS) { balls.current = 0; setLine(copy.garage.secret); setCheer(true); onGarage({ secret: true }); }
      }
      return;
    }
    if (chosen === s.key) { open(s); return; }
    setChosen(s.key);
    reveal(s);
    // The pill already says "Play …"; the guide says what the activity IS (its one line).
    const title = titleOf(s);
    const about = s.target.kind === "activity" ? titles[s.target.id]?.description : undefined;
    const own = copy.spotLines[s.key];
    const door = s.target.kind === "chaosGarage" || s.target.kind === "books" || s.target.kind === "storyStage" ? DOOR_LINES[s.target.kind][lang] : undefined;
    const said1 = own?.length ? own[tap % own.length] : about ?? door ?? (title ? copy.playThis(title) : null);
    if (said1) setLine(said1);
  };
  const open = (s: Studio3Spot) => {
    if (s.target.kind === "activity") onActivity(s.target.id);
    else if (s.target.kind === "chaosGarage") onGarage();
    else if (s.target.kind === "books") onBooks();
    else if (s.target.kind === "storyStage") onStage?.();
  };
  // Bring the chosen object (and its Play button) into view on a narrow screen.
  const reveal = (s: Pick<Studio3Spot, "x">) => {
    const el = scroller.current;
    if (!el) return;
    const plateW = plateWidth(el);
    const target = (s.x / 100) * plateW - el.clientWidth / 2;
    const max = plateW - el.clientWidth;
    const left = Math.max(0, Math.min(max, target));
    // Where the window will rest once the smooth scroll lands (plate LTR px): the pill clamps to it.
    view.current = { start: left, width: el.clientWidth };
    el.scrollTo?.({ left: lang === "he" ? -(max - left) : left, behavior: roomScrollBehavior() });
  };
  const decorate = (what: CozyChange) => {
    setHint(null);
    setChosen(null);
    setLine(cozy.change(what));
    setSaid((n) => n + 1);
  };
  const pan = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * (lang === "he" ? -1 : 1) * el.clientWidth * 0.6, behavior: roomScrollBehavior() });
  };
  // The doors take turns inviting a touch (roomLife.css): one stitched edge at a time.
  const doors = spots.filter((s) => s.target.kind !== "toy").map((s) => s.key);
  const chosenSpot = spots.find((s) => s.key === chosen) ?? null;
  const tiptoeing = !missionUp && !quiet && spots.some((s) => s.key === (chosen ?? hint) && s.target.kind === "activity" && s.target.id === "sneak");
  // KS3-I B3: clamp the Play pill inside the visible room, clear of its edges and of the chosen
  // spot's ring (measured once drawn). A pill too wide for the room's free middle first tightens
  // (less padding, the "Play …" title may take two lines) and is measured again.
  const pill = useRef<HTMLButtonElement | null>(null);
  const view = useRef<{ start: number; width: number } | null>(null);
  const [pillAt, setPillAt] = useState<{ key: string; left: number; top: number; at: "above" | "below" } | null>(null);
  const [tightKey, setTightKey] = useState<string | null>(null);
  // The activity description is spoken once and printed on its Play
  // button. Keep the bubble for a different clue or a character's reply.
  const lineOnButton = chosenSpot?.target.kind === "activity" && line === titles[chosenSpot.target.id]?.description;
  const tight = !!chosenSpot && tightKey === chosenSpot.key;
  // W9 gap 2: after a turn the chosen spot comes back into view (the window it lands on is the
  // pill's), the arrows are read again and the pill is measured afresh (it may no longer need, or
  // may now need, its tight form). The first pass (viewSize 0) is the arrival, handled above.
  useLayout(() => {
    if (!viewSize) return;
    readEdges();
    setTightKey(null);
    const spot = chosen === "lantern" ? LANTERN_SPOT : chosenSpot;
    if (spot) reveal(spot); else view.current = null;
  }, [viewSize]);
  useLayout(() => {
    const el = scroller.current, button = pill.current;
    if (!chosenSpot || !el || !button) return;
    // Layout sizes (not the pop-in's scale); offset sizes round, so allow one pixel for the sub-pixel rest.
    const plateW = plateWidth(el), width = button.offsetWidth + 1, height = button.offsetHeight + 1;
    if (!(plateW > 0 && width > 0)) return;
    const win = view.current ?? { start: 0, width: el.clientWidth };
    if (!tight && width > win.width - 2 * STUDIO3_PLAY_EDGE) { setTightKey(chosenSpot.key); return; }
    const left = studio3PlayCentre((chosenSpot.x / 100) * plateW, width, win.start, win.width);
    const plate = button.parentElement, spotEl = plate?.querySelector<HTMLElement>(`[data-studio3-spot="${chosenSpot.key}"]`);
    if (!plate || !spotEl) return;
    const p = plate.getBoundingClientRect(), r = spotEl.getBoundingClientRect();
    const { top, at } = studio3PlayTop(r.top - p.top, r.bottom - p.top, height, p.height, undefined, undefined, undefined, studio3PlayTopMargin(p.top));
    setPillAt((prev) => prev?.key === chosenSpot.key && prev.at === at && Math.abs(prev.left - left) < 1 && Math.abs(prev.top - top) < 1 ? prev : { key: chosenSpot.key, left, top, at });
  }, [chosenSpot?.key, lang, tight, viewSize]);

  // W9 gap 3: each pan arrow keeps its place (45 % down the picture) unless something tappable on
  // the plate (a spot, its pin, the crew, a mission door) or the guide's button sits under it at
  // this scroll; then it takes the nearest clear top below the kid bar, or steps aside when its
  // whole column is taken (the picture still scrolls by touch).
  const panStart = useRef<HTMLButtonElement | null>(null), panEnd = useRef<HTMLButtonElement | null>(null);
  const [panTop, setPanTop] = useState<{ start: number | null | undefined; end: number | null | undefined }>({ start: undefined, end: undefined });
  useLayout(() => {
    const el = scroller.current, roomEl = el?.parentElement;
    if (!el || !roomEl || typeof document === "undefined") return;
    const room = roomEl.getBoundingClientRect(), pic = el.getBoundingClientRect();
    const box = (r: DOMRect): Studio3Box => ({ l: r.left, r: r.right, t: r.top - room.top, b: r.bottom - room.top });
    const targets: Studio3Box[] = [];
    const plateEl = el.querySelector(".s3-room__plate");
    for (const t of plateEl ? Array.from(plateEl.querySelectorAll<HTMLElement>("button, [role=\"button\"]")) : []) {
      if (t.closest(".s3-play") || t.classList.contains("s3-play")) continue;
      const r = t.getBoundingClientRect();
      if (r.width && r.height) targets.push(box(r));
      const pin = t.querySelector(".s3-pin")?.getBoundingClientRect();
      if (pin?.width) targets.push(box(pin));
    }
    for (const t of Array.from(roomEl.querySelectorAll<HTMLElement>(".s3-host button"))) { const r = t.getBoundingClientRect(); if (r.width) targets.push(box(r)); }
    const bar = document.querySelector("[data-kid-bar-title]")?.closest("header")?.getBoundingClientRect();
    const min = Math.max(pic.top - room.top, bar ? bar.bottom - room.top : 0) + STUDIO3_PAN_GAP;
    const max = Math.min(pic.bottom, typeof window === "undefined" ? pic.bottom : window.innerHeight) - room.top - STUDIO3_PAN_GAP;
    const preferred = pic.top - room.top + pic.height * 0.45;
    const place = (arrow: HTMLButtonElement | null) => {
      if (!arrow) return undefined;
      const r = arrow.getBoundingClientRect();
      return studio3PanTop(preferred, r.height, { l: r.left, r: r.right }, targets, min, max);
    };
    const next = { start: place(panStart.current), end: place(panEnd.current) };
    setPanTop((prev) => prev.start === next.start && prev.end === next.end ? prev : next);
  }, [edge.start, edge.end, chosen, viewSize, scrolled, room, lang, spots.length, festivalOn, bandOn, bottlePostOn, !!lantern, missionUp, beat.playing]);
  const panStyle = (top: number | null | undefined) => top === undefined ? undefined : top === null ? { visibility: "hidden" as const } : { insetBlockStart: `${top}px` };

  // Valley Missions: the first tap on the lantern shows itself and Pep's ask; the second (or its
  // Play pill) opens the invite, which has its own "Not now".
  const touchLantern = () => {
    if (!lantern) return;
    setHint(null);
    setReact({ key: "lantern", n: (react?.n ?? 0) + 1 });
    setSaid((n) => n + 1);
    if (chosen === "lantern") { setChosen(null); setMission(true); return; }
    setChosen("lantern");
    reveal(LANTERN_SPOT);
    setLine(lantern.entryLine);
  };
  // The Lost Tune: the first tap on the music box shows itself and the ask; the second opens it.
  const touchBand = () => {
    setInstrumentQuiet(false);
    setHint(null);
    setReact({ key: "band", n: (react?.n ?? 0) + 1 });
    setSaid((n) => n + 1);
    if (chosen === "band") { setChosen(null); setBand(true); return; }
    setChosen("band");
    reveal(BAND_SPOT);
    setLine(bandCopy(lang).entryLine);
  };
  if (mission && lantern) return <Suspense fallback={<KidStageFallback studio />}>
    <LanternRun child={childProfile} lang={lang} onLeave={() => { setMission(false); setLine(copy.rooms[room].host); }} next={valleyNext("lantern-run")} />
  </Suspense>;

  return <section className="studio-v2 s3-room" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-room={room} data-s3-beat={beatRoom ? "" : undefined}
    data-guiding={missionUp ? undefined : chosen ?? (!quiet ? hint : null) ?? undefined}
    data-mission-up={missionUp ? "" : undefined} data-can-pan={edge.start || edge.end ? "" : undefined} data-s3-cozy={cozyRoom ? "" : undefined} data-s3-evening={cozyRoom && cozy.room.evening ? "" : undefined}
    style={beatRoom ? { ["--s3-beat-ms" as string]: `${beat.stepMs}ms` } : undefined} onPointerDownCapture={onGamePiecePointerDown}>
    <div className="s3-room__scroll" ref={scroller} onScroll={onScroll}>
      {/* The picture never mirrors with the language; only the HUD does. */}
      <div className="s3-room__plate" dir="ltr" style={{ ["--s3-ar" as string]: plate.aspect }}>
        <img src={plate.src800} srcSet={`${plate.src800} 800w, ${plate.srcLarge} ${plate.largeWidth}w`} sizes="(max-width: 640px) 220vw, 140vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
        <RoomLife room={room} />
        {cozyRoom && <CozyRoomPlate childId={childProfile.id} lang={lang} room={cozy.room} onChange={decorate} />}
        {castHere.map((c, i) => {
          const art = STUDIO3_CAST[c.who];
          const tablet = studio3TabletVars(room, `cast:${c.who}`, c), phone = studio3PhoneVars(room, `cast:${c.who}`, c), desk = studio3DesktopVars(room, `cast:${c.who}`, c);
          return <button key={c.who} type="button" className="s3-cast" data-studio3-cast={c.who} data-flip={c.flip ? "" : undefined} data-s3-tablet={tablet ? "" : undefined} data-s3-phone={phone ? "" : undefined} data-s3-desktop={desk ? "" : undefined}
            data-beat-dance={beatRoom && beat.playing && c.who === "gobgob" ? "" : undefined}
            data-hop={castHop?.who === c.who ? castHop.n : undefined} aria-label={castCopy.talkTo(castCopy.names[c.who])} onClick={() => talk(c)}
            style={{ left: `${c.x}%`, top: `${c.y}%`, height: `${c.h}%`, aspectRatio: `${art.aspect} / 1`, ["--s3-breath" as string]: `${i * -0.9}s`, animationDelay: `${0.25 + i * 0.12}s`, ...tablet, ...phone, ...desk }}>
            <img key={castHop?.who === c.who ? castHop.n : 0} src={art.src360} srcSet={`${art.src360} 1x, ${art.src} 2x`} alt="" draggable={false} decoding="async" />
          </button>;
        })}
        {spots.map((s, i) => {
          const title = titleOf(s);
          const arcade = s.target.kind === "activity" && isHorizon(s.target.id) ? s.target.id : null;
          const Mark = arcade ? ARCADE_MARK[arcade] : ROOM_MARK[s.key] ?? Sparkle;
          const pad = beatRoom && s.key.startsWith("pad-") ? BEAT_SPOT_ROW[s.key] : undefined;
          const zone = !s.toy && !s.sprite;
          const sheet = s.sprite ? STUDIO3_SPRITES[s.sprite] : null;
          const kept = keptOf(s);
          const tablet = studio3TabletVars(room, s.key, s), phone = studio3PhoneVars(room, s.key, s), shelf = studio3TabletShelfVars(room, s.key, s), desk = studio3DesktopVars(room, s.key, s);
          return <button key={s.key} type="button" className="s3-spot" data-studio3-spot={s.key} data-zone={zone ? "" : undefined} data-s3-tablet={tablet ? "" : undefined} data-s3-tablet-shelf={shelf ? "" : undefined} data-s3-phone={phone ? "" : undefined} data-s3-desktop={desk ? "" : undefined} data-kept={s.target.kind === "activity" ? kept : undefined}
            data-kid-material-sound={studio3SpotSfx(room, s.key) ? "" : undefined} data-door={s.target.kind === "toy" ? undefined : ""}
            data-clue={!missionUp && !quiet && hint === s.key ? "" : undefined}
            data-react={react?.key === s.key ? s.reaction : undefined} aria-expanded={s.target.kind === "toy" ? undefined : chosen === s.key}
            aria-controls={chosen === s.key ? "s3-room-action" : undefined}
            aria-label={title ? [title, s.target.kind === "activity" ? copy.spotNames[s.key] : undefined, kept ? copy.kept : undefined].filter(Boolean).join(", ") : copy.spotNames[s.key] ?? copy.rooms[room].title} onClick={() => touch(s, i)}
            style={{ left: `${s.x}%`, top: `${s.y}%`, height: `${s.h}%`, width: zone ? `${s.w}%` : undefined, ["--s3-turn" as string]: s.target.kind === "toy" ? undefined : doors.indexOf(s.key), ...tablet, ...shelf, ...phone, ...desk }}>
            {pad && <span className="s3-pad-mark" aria-hidden="true"><BeatInstrument row={pad} lit={react?.key === s.key} /></span>}
            {s.key === "bridge" && !missionUp && <span className="s3-paw-path" aria-hidden="true"><PawPrint size={17} /><PawPrint size={20} /><PawPrint size={23} /></span>}
            {s.key === "tiptoe" && <img className="s3-tiptoe" src={studioArt("studio.cover.sneak").src480} alt="" draggable={false} decoding="async" />}
            {arcade ? <HorizonBadge id={arcade} pin /> : s.toy && <img src={STUDIO3_ROOM_TOYS[s.toy]} alt="" draggable={false} decoding="async" />}
            {s.decor === "glassDiscs" && <span className="s3-glass" aria-hidden="true" data-studio3-glass="">
              {STUDIO3_GLASS_SHELF.discs.map((d, k) => <img key={d.tint} src={d.src} alt="" draggable={false} decoding="async" style={{ bottom: `${k * 15}%`, aspectRatio: `${STUDIO3_GLASS_SHELF.aspect}` }} />)}
            </span>}
            {sheet && <span className="s3-sprite-wrap" aria-hidden="true"><span className="s3-sprite" style={{ ["--s3-sheet" as string]: `url(${sheet.src})`, ["--s3-cell" as string]: sheet.aspect, animationDelay: `${i * -0.37}s` }} /></span>}
            {react?.key === s.key && <span className="s3-ping" key={react.n} aria-hidden="true" data-studio3-ping={s.key}>{pad ? <Music size={18} /> : <Mark size={18} />}</span>}
            {react?.key === s.key && <span className="s3-burst" key={`b${react.n}`} aria-hidden="true">{Array.from({ length: 6 }, (_, k) => <i key={k} style={{ ["--n" as string]: k }} />)}</span>}
            {/* The object itself is the button: a stitched felt edge in its own shape, no icon over it. */}
            {s.target.kind !== "toy" && <span className="s3-stitch" aria-hidden="true" data-door-stitch={s.key} />}
            {kept && chosen !== s.key && <span className="s3-pin s3-pin--kept" aria-hidden="true" data-studio3-kept={s.key}><Check size={16} /><span dir={lang === "he" ? "rtl" : "ltr"}>{copy.kept}</span></span>}
          </button>;
        })}
        {lantern && <button type="button" className="s3-spot lantern-entry" data-lantern-entry="" data-react={react?.key === "lantern" ? "wobble" : undefined} data-s3-tablet={studio3TabletVars(room, "lantern", LANTERN_SPOT) ? "" : undefined} data-s3-tablet-shelf={studio3TabletShelfVars(room, "lantern", LANTERN_SPOT) ? "" : undefined} data-s3-phone={lanternPhone ? "" : undefined} data-s3-desktop={lanternDesk ? "" : undefined}
          aria-expanded={chosen === "lantern"} aria-label={lantern.title} onClick={touchLantern}
          style={{ left: `${LANTERN_SPOT.x}%`, top: `${LANTERN_SPOT.y}%`, height: `${LANTERN_SPOT.h}%`, ...studio3TabletVars(room, "lantern", LANTERN_SPOT), ...studio3TabletShelfVars(room, "lantern", LANTERN_SPOT), ...lanternPhone, ...lanternDesk }}>
          <LanternGlyph className="lantern-glyph" />
          {react?.key === "lantern" && <span className="s3-ping" key={react.n} aria-hidden="true"><Sparkle size={18} /></span>}
          {chosen !== "lantern" && <span className="s3-pin" aria-hidden="true"><Play size={16} /></span>}
        </button>}
        {lantern && chosen === "lantern" && <button type="button" className="s3-play" dir={lang === "he" ? "rtl" : "ltr"} data-lantern-open="" data-at="below" data-s3-phone-pill={lanternPillPhone ? "" : undefined}
          style={{ left: `${LANTERN_SPOT.x}%`, top: `${LANTERN_SPOT.y + 1}%`, ...lanternPillPhone }} onClick={() => { setChosen(null); setMission(true); }}>
          <Play size={20} aria-hidden="true" /><span className="s3-play__text"><span>{lantern.title}</span></span>
        </button>}
        {bandOn && <BandEntry lang={lang} chosen={chosen === "band"} react={react?.key === "band" ? react.n : null} onTouch={touchBand} onOpen={() => { setChosen(null); setBand(true); }} />}
        {festivalOn && <FestivalFlag lang={lang} childId={childProfile.id} onOpen={() => { setChosen(null); setFestival(true); }} />}
        {/* Valley Missions (missionsFlag): the Missing Sign's entry marker and clue spots (trail only). */}
        {room === "trail" && <MysteryTrailSpots child={childProfile} lang={lang} />}
        {/* The Bottle Post's door steps aside while the Missing Sign's card is up (one mission at a time). */}
        {bottlePostOn && !mysteryUp && <BottlePostDoor lang={lang} childId={childProfile.id} onOpen={() => { setChosen(null); setBottlePost(true); }} />}
        {/* The plate stays LTR (the picture never mirrors); the button reads in the child's language.
            It sits below a spot only when the spot is near the top and ends high; a tall spot (the
            bush, the stage) takes it at its top, clamped, so it stays on a short screen (844x390). */}
        {chosenSpot && (() => {
          // Until measured (one layout pass, before paint) the pill takes its old place by percent.
          const placed = pillAt?.key === chosenSpot.key ? pillAt : null;
          const below = placed ? placed.at === "below" : chosenSpot.y - chosenSpot.h < 28 && chosenSpot.y <= 60;
          const left = placed ? `${placed.left}px` : `${Math.min(84, Math.max(16, chosenSpot.x))}%`;
          const top = placed ? `${placed.top}px` : `${below ? chosenSpot.y : Math.max(chosenSpot.y - chosenSpot.h, 26)}%`;
          return <button type="button" ref={pill} id="s3-room-action" className="s3-play" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-open={chosenSpot.key} data-at={below ? "below" : "above"} data-tight={tight ? "" : undefined}
          style={{ left, top, ...(placed ? { transform: "translateX(-50%)" } : null), ...(tight ? { paddingInline: 12, gap: 6, whiteSpace: "normal" as const, maxInlineSize: `calc(100cqw - ${2 * STUDIO3_PLAY_EDGE}px)` } : null) }} onClick={() => open(chosenSpot)}>
          <Play size={20} aria-hidden="true" />
          {/* Checklist #20: one line under the title for the reading parent (the shelf's description). */}
          <span className="s3-play__text"><span>{pillLabel(chosenSpot)}</span>
            {chosenSpot.target.kind === "activity" && titles[chosenSpot.target.id]?.description && <small data-studio3-play-line="">{titles[chosenSpot.target.id].description}</small>}</span>
          {keptOf(chosenSpot) && <span className="s3-play__kept" data-studio3-kept={chosenSpot.key}><Check size={16} aria-hidden="true" />{copy.kept}</span>}
        </button>; })()}
      </div>
    </div>
    {/* KS3-I B3: while a spot is chosen its Play pill is the one control; the pan arrows step aside. */}
    {!chosen && edge.start && <button type="button" ref={panStart} className="s3-pan" data-side="start" style={panStyle(panTop.start)} aria-hidden={panTop.start === null ? true : undefined} tabIndex={panTop.start === null ? -1 : undefined} aria-label={lang === "he" ? copy.look.right : copy.look.left} onClick={() => pan(-1)}><ChevronLeft size={26} aria-hidden="true" /></button>}
    {!chosen && edge.end && <button type="button" ref={panEnd} className="s3-pan" data-side="end" style={panStyle(panTop.end)} aria-hidden={panTop.end === null ? true : undefined} tabIndex={panTop.end === null ? -1 : undefined} aria-label={lang === "he" ? copy.look.left : copy.look.right} onClick={() => pan(1)}><ChevronRight size={26} aria-hidden="true" /></button>}
    <div className="s3-host" data-cheer={cheer} data-studio3-host={host.crew} data-studio3-guide={guide}>
      {/* KS3-I B3: tapping the host says the line again (and brings the bubble back). */}
      <button type="button" data-studio3-host-replay="" aria-label={HEAR_AGAIN[lang]} onClick={() => {
          setInstrumentQuiet(false);
          const spot = chosenSpot ?? spots.find(s => s.key === hint);
          if (spot && !missionUp) reveal(spot);
          setSaid((n) => n + 1);
        }}
        style={{ appearance: "none", background: "none", border: 0, padding: 0, margin: 0, cursor: "pointer", pointerEvents: "auto", display: "block", minInlineSize: "var(--kid-touch, 44px)", minBlockSize: "var(--kid-touch, 44px)" }}>
        {guide === "sheet" && hero.sheet ? <span className="s3-host__hero"><span className="s3-host__figure"><HeroFigure sheet={hero.sheet} pose={cheer ? "cheer" : tiptoeing ? "tiptoe" : "idle"} height={300} x={130} y={320} /></span></span>
          : guide === "portrait" ? <span className="s3-host__hero s3-host__hero--portrait"><StudioPortrait className="studio-v2__hero-portrait" /></span>
          : <img src={cheer ? host.cheer : host.src480} alt="" draggable={false} decoding="async" style={{ display: "block" }} />}
      </button>
      {!missionUp && !beat.playing && <button type="button" className="s3-room-cue" data-room-cue={room} data-kid-material-sound=""
        aria-label={copy.roomTune}
        data-sounding={react?.key === "room-cue" ? "" : undefined}
        onClick={() => {
          guideVoice.cancel();
          playRoomCue(room, bank.current);
          setReact(prev => ({ key: "room-cue", n: (prev?.n ?? 0) + 1 }));
        }}>
        {react?.key === "room-cue" ? <AudioLines key={react.n} size={23} aria-hidden="true" /> : <Music size={21} aria-hidden="true" />}
      </button>}
      <p className="s3-say" aria-live="polite" key={line} data-quiet={quiet || missionUp || lineOnButton ? "" : undefined} data-studio3-stepped-back={missionUp ? "" : undefined}>{line}</p>
    </div>
    {beatRoom && !bandUp && <SoundWorkshop lang={lang} childId={childProfile.id} tempoOffered={beatTempoOffered(knownAgeMonthsOf(childProfile))} bank={bank} spotHit={beatSpot}
      onPlaying={(playing, stepMs) => setBeat((b) => b.playing === playing && b.stepMs === stepMs ? b : { playing, stepMs })} />}
    {cozyRoom && <CozyRoomTray lang={lang} room={cozy.room} onChange={decorate} />}
    {festivalOn && festival && <FestivalOverlay key={childProfile.id} makerOpen={!valley || roomAllowsActivity("stitch-garden", valley.rooms, childProfile)} bookMotif={bookLaunch?.childId === childProfile.id ? bookLaunch.motif : undefined}
      onClose={() => { setBookLaunch(null); setFestival(false); }} onMake={() => { setBookLaunch(null); setFestival(false); onActivity("stitch-garden"); }} next={valleyNext("valley-festival")} />}
    {bandUp && <BandOverlay key={childProfile.id} lang={lang} childId={childProfile.id} bank={bank} onClose={() => setBand(false)} next={valleyNext("valley-band")} />}
    {room === "trail" && <MysteryTrailPanel child={childProfile} lang={lang} onActivity={onActivity} next={valleyNext("missing-sign")} />}
    {bottlePostOn && bottlePost && <BottlePostOverlay key={childProfile.id} makerOpen={!valley || roomAllowsActivity("bottle-lab", valley.rooms, childProfile)} onClose={() => setBottlePost(false)} onMake={() => { setBottlePost(false); onActivity("bottle-lab"); }} next={valleyNext("bottle-post")} />}
  </section>;
}
export { Studio3Room };
