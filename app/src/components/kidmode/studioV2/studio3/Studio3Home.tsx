import { Turn } from "../../../guided/Turn";
import { MoonPicnicCard, type PicnicDoor } from "./MoonPicnicCard";
import type { PicnicBookmark } from "./moonPicnic";
import { horizonCopy } from "../games/horizon/catalogue";
import { arrangedTiles, deliveryBuild } from "./playPaths";
import { studioNextFlagOn } from "../studioNextFlag";
import { knownAgeMonthsOf } from "../../../../lib/age/forChild";
import { useMissionEscape } from "../missions/useStepFocus";
import { moveAmongTiles } from "./tileNavigation";
import { GameRoomIndex, ReturnToIndex, ROOM_SHORT } from "./GameRoomIndex";
import { isHorizon } from "../games/horizon/catalogue";
import { HorizonTile } from "../games/horizon/HorizonShelf";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, Brush, Check, Flower2, Gamepad2, Heart, Lightbulb, Mail, Music2, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { isYoungBand, openRooms } from "../../kidSession";
import { kidSessionCopy } from "../../kidSessionCopy";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { HERO_NAME_FALLBACK } from "../../../../lib/heroNameFallback";
import { STUDIO3_WORLD_PALS, STUDIO3_WORLD_TOYS, studio3Poster, type Studio3RoomId } from "../../../../lib/studio3Art";
import { HoldExitButton } from "../../HoldExitButton";
import { HeroFigure } from "../../hero/HeroFigure";
import { kidSay } from "../../audio/kidAudio";
import { onKidPiecePointerDown } from "../../kidPieceTap";
import { sneakFreezeFlagOn } from "../../kidWorlds";
import { prefetchKidSurfaces } from "../../kidPrefetch";
import { useStudioHero } from "../useStudioHero";
import { StudioPortrait } from "../StudioPortrait";
import { CREATION_ACTIVITY, useConfirmedStudioCreations } from "../studioCreations";
import { isStudio3ContinueKind, markStudio3Resume, studio3ContinueOrder, type Studio3ContinueKind } from "./studio3Continue";
import { useStudioPlanRail } from "../useStudioPlanRail";
import { useStudioQuestProgress } from "../studioProgress";
import { studioCopy, studioHomeCopy } from "../studioCopy";
import { isStudioMakerId, studioActivityFits, type StudioActivityId, type StudioWorldId } from "../studioCatalog";
import { STUDIO3_ROOM_ORDER, studio3SheetSections } from "./studio3Rooms";
import { roomAllowsActivity } from "./studioAccess";
import { studio3Copy } from "./studio3Copy";
import { valleyRoom, type ValleyGame } from "../games/valley/valleyGames";
import { ValleyGameTile } from "../games/valley/ValleyGameShelf";
import { moveAmongPlaces } from "./workshopNav";
import { PlayMark, PosterTile } from "./PosterTile";
import type { StudioOrigin } from "./studio3Origin";
import { launchValleyMission, valleyFinished, valleyInvite, valleyMissionsFor, valleyTurn, VALLEY_MISSION_ROOM, type ValleyMissionId } from "../missions/discover/valleyMissions";
import { valleyCopy } from "../missions/discover/valleyCopy";
import "../studioBase.css";
import "./studio3.css";
import "./studio3Home.css";

/** A tapped sheet of colour grows to fill the screen, then the room opens. */
const ENTER_MS = 360;

/** A tile opened from the All games sheet records this origin, so Back reopens the sheet. */
const FROM_SHEET: StudioOrigin = { kind: "allGames" };
const FROM_MAKE: StudioOrigin = { kind: "make" };
type Picker = "games" | "make";

export interface Studio3HomeProps {
  picnic?: PicnicBookmark;
  returnTile?: string | null;
  games?: ValleyGame[];
  onValleyGame?: (game: ValleyGame, from?: StudioOrigin) => void;
  onRoom: (room: Studio3RoomId) => void;
  /** Opens Chaos Garage (the All games sheet's garage tile passes its origin). */
  onGarage: (from?: StudioOrigin) => void;
  /** The plan rail's book door without a printed sheet (Hero Stories). */
  onWorld: (worldId: StudioWorldId) => void;
  onCollection: () => void;
  onBooks: () => void;
  onExit: () => void;
  /** The finite cozy-corner quest (StudioQuest), the legacy home's bottom rail. */
  onQuest: () => void;
  /** Opens a library book over the shell (the running plan book's deep link). */
  onOpenBook?: (bookId: string) => void;
  /** Opens an activity (the Continue card's creation, an All games tile). Without it, the card
   *  opens My creations. A sheet tile passes its origin (Back reopens the sheet). */
  onActivity?: (id: StudioActivityId, from?: StudioOrigin) => void;
  /** KS3-I A3: arrive with the All games sheet open (Back from a tile opened in it). */
  initialSheetOpen?: boolean;
  initialMakeOpen?: boolean;
  /** KS3-I A7: the visit's greeting guard, held by the overlay (this home unmounts on every view
   *  change), so Back to the valley does not say hello again. Without it, once per mount. */
  visitGreeted?: { current: boolean };
  /** KS-Studio §2–3: this sitting began with Sprout's hand-over ("Hi <name>! I'm Sprout"), so the
   *  valley does not say hello a second time: its header reads "Where to?" and nothing is spoken. */
  handedOver?: boolean;
  /** KS-Studio / KS-01: the places open in this sitting (age band, narrowed by the parent's sheet).
   *  Hidden places are absent, never locked. Default: every place the child's age opens. */
  rooms?: readonly Studio3RoomId[];
  /** KS-Studio §3: the HUD's time (the shrinking sun), beside the grown-ups' leaf. */
  hud?: ReactNode;
}

/** One invitation: what is said, what Play does, and the world (and game toy) it belongs to. */
type HomeHint = { key: string; line: string; go: () => void; room?: Studio3RoomId; toy?: string };

// These verbs and the pictured object travel together through the guide, door and primary action.
// Keep labels short enough for a half-width phone control, including in Hebrew.
const MISSION_ACTION = {
  "lantern-run": { en: "Carry it", he: "להביא פנס", icon: Lightbulb },
  "valley-festival": { en: "Decorate", he: "לקשט", icon: Flower2 },
  "missing-sign": { en: "Find clues", he: "לחפש רמזים", icon: Search },
  "valley-band": { en: "Find the tune", he: "למצוא מנגינה", icon: Music2 },
  "bottle-post": { en: "Send it", he: "לשלוח", icon: Mail },
} satisfies Record<ValleyMissionId, { en: string; he: string; icon: typeof Mail }>;

const HOME_NAV = {
  en: { play: "Play", games: "Games", make: "Make", books: "Books", mine: "Mine", another: "Another idea" },
  he: { play: "לשחק", games: "משחקים", make: "ליצור", books: "ספרים", mine: "שלי", another: "עוד רעיון" },
};

/** The guide offers one invitation. The fixed dock is the only index, so its targets never
 * move when a plan, creation or different suggestion arrives. */
export default function Studio3Home({ picnic, returnTile, games = [], onValleyGame, onRoom, onGarage, onWorld, onCollection, onBooks, onExit, onQuest, onOpenBook, onActivity, initialSheetOpen = false, initialMakeOpen = false, visitGreeted, handedOver = false, rooms: roomsProp, hud }: Studio3HomeProps) {
  useEffect(() => prefetchKidSurfaces(), []);
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang);
  const home = studioHomeCopy(lang);
  const nav = HOME_NAV[lang];
  const garageHint = lang === "he" ? "בונים מכונית ויוצאים לנסיעה." : "Build a car and take it for a spin.";
  const names = studioCopy(lang);
  const hero = useStudioHero();
  const { childProfile } = useArbor();
  const available = roomsProp ?? openRooms(childProfile, null, lang);
  const rooms = STUDIO3_ROOM_ORDER.filter((r) => available.includes(r));
  const young = isYoungBand(childProfile);
  const session = kidSessionCopy(lang);
  const quest = useStudioQuestProgress(childProfile.id);
  const { plan: planRow, evening, tried, tryPending, tryReady, tryStatus, loaded: planLoaded, openPlanBook, tryTonight } = useStudioPlanRail({ lang, onOpenBook, onWorld });
  // Nothing of the plan is drawn before its rows have loaded.
  const plan = planLoaded ? planRow : null;
  // This is a shared landing screen. Read the actual plan title and step only inside the book.
  const planLine = plan ? copy.planInvite : null;
  const [hop, setHop] = useState(0);
  const [picker, setPicker] = useState<Picker | null>(initialMakeOpen ? "make" : initialSheetOpen ? "games" : null);
  const [hintKey, setHintKey] = useState<string | null>(null);
  // Continue my creation (Stream G, BP H6): only a creation read back as acknowledged, and only one
  // whose activity this child is offered. Reads the existing kinds; adds no saved kind.
  // Only a kind whose maker reopens the saved creation (studio3Continue), in that order.
  const made = useConfirmedStudioCreations(childProfile.id);
  const order = studio3ContinueOrder();
  const creationKind: Studio3ContinueKind | null = order.find((kind) => made.items.some((item) => item.creation.kind === kind)
    && roomAllowsActivity(CREATION_ACTIVITY[kind], rooms, childProfile)
    && studioActivityFits(CREATION_ACTIVITY[kind], childProfile, lang)) ?? null;
  const creation = creationKind && isStudio3ContinueKind(creationKind, order) ? { kind: creationKind } : null;
  const continueCreation = () => {
    if (!creation) return;
    // KS3-H-2: the game opens on its reopen control, not its intro or demo.
    if (onActivity) { markStudio3Resume(CREATION_ACTIVITY[creation.kind]); onActivity(CREATION_ACTIVITY[creation.kind]); } else onCollection();
  };
  useEffect(() => {
    if (!hop) return;
    const id = setTimeout(() => setHop(0), 2200);
    return () => clearTimeout(id);
  }, [hop]);
  const name = hero.name && hero.name !== HERO_NAME_FALLBACK ? hero.name : null;
  const avatar = hero.sheet ? "current-character" : hero.url ? "current-portrait" : "mascot";
  // KS3-I A7: the greeting is spoken once per visit (the existing kidSay; it waits for a gesture
  // where the platform asks for one).
  const mountGreeted = useRef(false);
  const greeted = visitGreeted ?? mountGreeted;
  useEffect(() => {
    if (greeted.current || handedOver) return;
    // After the overlay's own arrival hush (it runs after this child's effect in the same commit).
    // The guard is set when the line is said, so a StrictMode re-run of this effect still greets.
    const id = setTimeout(() => { if (greeted.current) return; greeted.current = true; kidSay(childProfile.id, copy.hello(name), lang); }, 0);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per visit (the guard above)
  const sheet = studio3SheetSections(childProfile, lang, { sneakEnabled: sneakFreezeFlagOn() }).filter(({ room }) => rooms.includes(room));
  // One room order and one grid for arcade, short games and activities. Keep the
  // existing launch callbacks and intersect short games with this sitting's rooms.
  const roomSections = rooms.map(room => ({
    room,
    tiles: arrangedTiles(sheet.find(section => section.room === room)?.tiles ?? []),
    shortGames: onValleyGame ? games.filter(game => valleyRoom(game, childProfile) === room) : [],
  })).filter(section => section.tiles.length || section.shortGames.length);
  // Both pickers inherit the exact room, age, language and feature gates. The two
  // creation games outside the maker catalogue also have things a child can save.
  const makers = sheet.map(({ room, tiles }) => ({
    shortGames: [],
    room, tiles: arrangedTiles(tiles.filter(tile => tile.kind === "chaosGarage" || isStudioMakerId(tile.id)
      || tile.id === "calm-builder" || tile.id === "rhythm-garden"), true),
  })).filter(section => section.tiles.length);
  // No second catalogue. Each door closes over the same age-, room- and language-filtered tile as the grid.
  const keepsake = creation ? CREATION_ACTIVITY[creation.kind] : null;
  const picnicDoors: PicnicDoor[] = [];
  if (picker === "games" && picnic) {
    for (const { tiles, shortGames } of roomSections) {
      if (onValleyGame) for (const game of shortGames) {
        picnicDoors.push({ id: game.id, title: game.title[lang], go: () => onValleyGame(game, FROM_SHEET) });
      }
      for (const tile of tiles) {
        if (tile.kind === "chaosGarage") {
          picnicDoors.push({ id: "chaos-garage", title: copy.garage.title, go: () => onGarage(FROM_SHEET) });
        } else if (onActivity) {
          const id = tile.id;
          const title = isHorizon(id) ? horizonCopy[lang][id].title : names.activities[id].title;
          picnicDoors.push({ id, title, kept: keepsake === id, go: () => {
            if (keepsake === id) markStudio3Resume(id);
            onActivity(id, FROM_SHEET);
          } });
        }
      }
    }
  }
  const hasGames = roomSections.length > 0;
  const hasMakers = makers.length > 0;
  const allOpen = hasGames && picker === "games";
  const makeOpen = hasMakers && picker === "make";
  const pickerOpen = makeOpen || allOpen;
  const sections = makeOpen ? makers : roomSections;
  const origin = makeOpen ? FROM_MAKE : FROM_SHEET;
  // Kid Mode captures Escape before React bubbling. Only dismiss the open
  // picker when focus is inside it. The parent hold gate stays in charge.
  const sheetRoot = useRef<HTMLDivElement>(null);
  useMissionEscape(sheetRoot, () => setPicker(null));
  const sheetClose = useRef<HTMLButtonElement>(null);
  const gamesButton = useRef<HTMLButtonElement>(null);
  const makeButton = useRef<HTMLButtonElement>(null);
  const lastPicker = useRef<Picker | null>(null);
  const initialTile = useRef(initialSheetOpen || initialMakeOpen ? returnTile : null);
  useEffect(() => {
    if (pickerOpen) {
      if (lastPicker.current && lastPicker.current !== picker) initialTile.current = null;
      lastPicker.current = picker;
      const close = sheetClose.current;
      const sheet = close?.closest<HTMLElement>(".s3-sheet");
      const id = initialTile.current;
      const button = id && sheet && Array.from(sheet.querySelectorAll<HTMLButtonElement>("button.s3-tile"))
        .find(({ dataset }) => (dataset.studio3SheetTile ?? dataset.horizonGame ?? dataset.valleyGame) === id);
      if (button && sheet) {
        button.focus({ preventScroll: true });
        // Keep the outer Studio and its parent exit fixed, even during the sheet entrance.
        const top = button.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
        const headerHeight = sheet.querySelector<HTMLElement>(".s3-sheet__head")?.offsetHeight ?? 0;
        sheet.scrollTop += top - (sheet.clientHeight + headerHeight - button.offsetHeight) / 2;
      } else close?.focus({ preventScroll: true });
    } else if (lastPicker.current) {
      initialTile.current = null;
      const button = lastPicker.current === "make" ? makeButton : gamesButton;
      button.current?.focus({ preventScroll: true });
      lastPicker.current = null;
    }
  }, [pickerOpen, picker]);
  // Entering a world: its sheet of colour grows over the others, then the room opens.
  const [door, setDoor] = useState<Studio3RoomId | null>(null);
  const doorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(doorTimer.current), []);
  const enter = (room: Studio3RoomId) => {
    if (door) return;
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { onRoom(room); return; }
    setDoor(room);
    doorTimer.current = setTimeout(() => { setDoor(null); onRoom(room); }, ENTER_MS);
  };
  // The hero fills its stage: the figure is drawn at 260 x 330 and scaled to the stage's
  // measured box, so it is never a small figure lost in the sky or cut by the dock.
  const stageRef = useRef<HTMLDivElement>(null);
  const [heroScale, setHeroScale] = useState(0);
  const useMeasureEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useMeasureEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      setHeroScale(Math.max(0.25, Math.min(1.7, (r.height - 8) / 330, r.width / 260)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Retain the morning and evening markers for the shared plan controls.
  const planLineAttrs = plan ? (evening ? { "data-kid-plan-bubble": plan.def.id, "aria-live": "polite" as const } : { "data-kid-plan-step": "" }) : {};
  // The home makes ONE invitation at a time, on the open sheet: its line, its toy and Play always
  // name the same thing. A tap on the friend brings the next one. Which sheet is open on arrival
  // depends only on what is known at first paint, so nothing moves when a plan, a creation or the
  // quest arrives: a plan speaks from that same sheet, a creation waits in the white pill.
  const questOpen = rooms.includes("cozy") && quest.loaded && !quest.completed;
  // Valley Missions (missions/discover): one age-eligible mission leads. Session-local rotation.
  const valleyId = valleyInvite(valleyMissionsFor(childProfile, lang, rooms), valleyFinished(childProfile.id), valleyTurn(childProfile.id));
  // One direct way into the bridge game, with exactly the same eligibility as its sheet tile.
  const sneakRoom = onActivity && sheet.find(({ tiles }) => tiles.some(tile => tile.kind === "activity" && tile.id === "sneak"))?.room;
  // A kept toy can travel only between open rooms. Opted-out devices have Canal Quest instead.
  const delivery = onActivity && studioNextFlagOn()
    ? sheet.find(({ tiles }) => tiles.some(tile => tile.kind === "activity" && tile.id === "river-rescue"))
    : undefined;
  const favorite = delivery ? deliveryBuild(childProfile.id, rooms, (knownAgeMonthsOf(childProfile) ?? 0) < 60) : null;
  const standing: HomeHint[] = [
    ...(delivery && favorite ? [{ key: "deliver-kept", room: delivery.room, toy: "river-rescue",
      line: lang === "he" ? "נביא לפפ חבילה ברכב שבנינו?" : "Take your rover to Pep?",
      go: () => onActivity?.("river-rescue") }] : []),
    ...(valleyId ? [{ key: `valley:${valleyId}`, line: valleyCopy(lang).invite[valleyId], room: VALLEY_MISSION_ROOM[valleyId], go: () => launchValleyMission(valleyId, childProfile.id, onRoom) }] : []),
    ...(sneakRoom ? [{ key: "sneak", line: names.activities.sneak.title, room: sneakRoom, toy: "sneak", go: () => onActivity?.("sneak") }] : []),
    ...rooms.map((room) => ({ key: room, line: copy.sprout.rooms[room], room, go: () => enter(room) })),
    ...(onValleyGame ? games.map(game => ({ key: game.id, line: game.invite[lang], room: valleyRoom(game, childProfile), toy: game.id, go: () => onValleyGame(game) })) : []),
    ...(!rooms.length ? [{ key: "books", line: copy.dock.read, go: onBooks }] : []),
  ];
  // The quest is the Cozy World's corner: it is offered only where Cozy World is open for this child.
  if (questOpen) standing.splice(1, 0, { key: "quest", line: copy.sprout.quest, room: "cozy", go: onQuest });
  const hints: HomeHint[] = [
    ...(planLine ? [{ key: "plan", line: planLine, go: openPlanBook }] : []),
    ...(creation && plan ? [{ key: "continue", line: copy.today.waiting[creation.kind], go: continueCreation }] : []),
    ...standing,
  ];
  // Match only against current permissions and use the latest action closure: a late quest, plan or
  // save can insert a suggestion ahead of the one just spoken.
  const hint = Math.max(0, hints.findIndex(item => item.key === hintKey));
  const shown = hints[hint];
  const openRoom = (hintKey && shown.key === hintKey && shown.room) || standing.find(item => item.key !== "quest" && item.room)?.room || null;
  const mission = valleyId && shown.key === `valley:${valleyId}` ? MISSION_ACTION[valleyId] : null;
  const PlayIcon = mission?.icon ?? (shown.key === "plan" || shown.key === "books" ? BookOpen : null);
  const playLabel = shown.key === "plan" ? copy.planBook : shown.key === "continue" ? copy.today.continueGo
    : mission ? mission[lang] : shown.key === "books" ? copy.dock.read : nav.play;
  const nextHint = () => {
    const next = hints[(hint + 1) % hints.length];
    setHintKey(next.key);
    return next.line;
  };
  const onHeroTap = () => { setHop((n) => n + 1); kidSay(childProfile.id, nextHint(), lang); };
  // A10: one tap sound for every piece, except I tried!, whose cheer belongs to the saved
  // acknowledgement (useStudioPlanRail), never to the tap (kids-plan-save-browser).
  const onHomePiecePointerDown = (e: { target: EventTarget | null }) => {
    if ((e.target as Element | null)?.closest?.("[data-kid-plan-tried]")) return;
    onKidPiecePointerDown(e);
  };
  const talk = hints.length > 1;
  const triedNote = plan ? (tryStatus === "error" ? home.plan.triedError : !tried && !tryReady ? home.plan.triedUnavailable : null) : null;
  /** What the open sheet holds beside its door: the friend, Play and one white pill. */
  const invitation = (room: Studio3RoomId | null) => <>
    <div className="s3-home__actor" ref={stageRef} style={heroScale ? ({ "--s3-hero-scale": heroScale.toFixed(3) } as CSSProperties) : undefined}>
      <button type="button" className="s3-home__hero" data-hop={hop > 0} data-avatar-source={avatar} aria-label={talk ? nav.another : copy.whereTo} onClick={onHeroTap}>
        {hero.sheet ? <span className="s3-home__figure"><HeroFigure sheet={hero.sheet} pose={hop > 0 ? "cheer" : "idle"} height={300} x={130} y={320} /></span>
          : hero.url ? <span className="s3-home__figure"><StudioPortrait className="studio-v2__hero-portrait" /></span>
            : <img className="s3-home__pal" src={STUDIO3_WORLD_PALS[room ?? "story"].src480} alt="" draggable={false} decoding="async" />}
        {talk && <span className="s3-home__another" aria-hidden="true"><RefreshCw size={20} /></span>}
      </button>
    </div>
    <div className="s3-home__go">
      {triedNote && <p className="s3-home__note" role={tryStatus === "error" ? "alert" : "status"}>{triedNote}</p>}
      {/* Acknowledgement still comes from the existing plan hook. */}
      {plan ? <button type="button" className="s3-home__second" data-kid-plan-tried={tried ? "tonight" : ""} aria-pressed={tried} aria-busy={tryPending} disabled={tryPending || (!tried && !tryReady)} onClick={() => { void tryTonight(); }}>{tried ? <Check size={22} aria-hidden="true" /> : <Sparkles size={22} aria-hidden="true" />}<span>{tried ? home.plan.triedDone : tryPending ? home.plan.triedSaving : tryStatus === "error" ? home.plan.triedRetry : home.plan.tried}</span></button>
        : creation ? <button type="button" className="s3-home__second" data-studio3-continue={creation.kind} aria-label={copy.today.continueTitle} aria-description={copy.today.waiting[creation.kind]} onClick={continueCreation}>
          <img src={studio3Poster(CREATION_ACTIVITY[creation.kind]).toy.src} alt="" draggable={false} decoding="async" /><span>{copy.today.continueGo}</span></button> : null}
      <button type="button" className="s3-home__play studio-v2__action-button" data-studio3-play={shown.key} data-kid-plan-open={shown.key === "plan" ? "" : undefined} aria-label={shown.key === "plan" ? home.plan.open : undefined} aria-describedby="s3-guide-line" onClick={shown.go}>
        {PlayIcon ? <PlayIcon size={28} aria-hidden="true" /> : <PlayMark />}<span>{playLabel}</span>
      </button>
    </div>
  </>;
  const line = (id?: string) => <span id={id} className="s3-place__line" dir="auto" aria-live="polite" data-s3-hint={shown.key} data-s3-plan-line={shown.key === "plan" ? "" : undefined} {...(shown.key === "plan" ? planLineAttrs : {})}>{shown.line}</span>;
  return <section className="studio-v2 s3-home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="" data-studio3-home="" data-s3-avatar={avatar} data-s3-plan={plan ? "" : undefined} data-s3-evening={evening ? "" : undefined} data-s3-sheet={pickerOpen ? "open" : undefined} data-s3-entering={door ?? undefined} data-s3-young={young ? "" : undefined} data-s3-places={rooms.length} onPointerDownCapture={onHomePiecePointerDown}>
    <header className="s3-home__header">
      <h1 className="s3-home__hello" data-s3-title={handedOver ? "where-to" : "hello"}>{handedOver ? copy.mapTitle : <bdi>{copy.hello(name)}</bdi>}</h1>
      <div className="s3-home__hud">{hud}<HoldExitButton onExit={onExit} /></div>
    </header>
    <div className="s3-home__main">
      <Turn key={childProfile.id} child={childProfile.id} lang={lang} speak={line=>kidSay(childProfile.id,line,lang)} buddy={<img src={STUDIO3_WORLD_PALS[rooms[0] ?? "story"].src480} alt="" />} />
    {/* One sheet of colour per open world (P0, 6 Dec: a world with nothing to open is absent, never
        locked). The whole sheet is the door; the open one also carries the invitation. */}
    {rooms.length > 0 ? <nav className="s3-home__places" aria-label={copy.whereTo} onKeyDown={moveAmongPlaces}>
      {rooms.map(room => {
        const open = room === openRoom;
        const toy = open && shown.toy && shown.room === room ? studio3Poster(shown.toy).toy : STUDIO3_WORLD_TOYS[room];
        return <div key={room} className="s3-band" data-world={room} data-open={open || undefined} data-entering={door === room || undefined}>
          <button type="button" className="s3-place" data-studio3-portal={room} data-suggested={open || undefined} aria-label={copy.rooms[room].title} aria-describedby={open ? "s3-guide-line" : undefined} onClick={() => enter(room)}>
            <i className="s3-place__floor" aria-hidden="true" />
            <img key={toy.src} className="s3-place__toy" src={toy.src} style={{ "--ar": toy.aspect } as CSSProperties} alt="" draggable={false} decoding="async" fetchPriority="high" />
            <span className="s3-place__text"><strong>{copy.rooms[room].title}</strong><b aria-hidden="true">{ROOM_SHORT[lang][room]}</b>{open && line("s3-guide-line")}</span>
          </button>
          {open && invitation(room)}
        </div>;
      })}
    </nav> : <div className="s3-home__places"><div className="s3-band" data-world="story" data-open="">
      <span className="s3-place s3-place--bare"><i className="s3-place__floor" aria-hidden="true" /><span className="s3-place__text">{line("s3-guide-line")}</span></span>{invitation(null)}
    </div></div>}
    {pickerOpen && <div key={picker} ref={sheetRoot} className="s3-sheet" id={makeOpen ? "s3-make" : "s3-all-games"} role="region" aria-label={makeOpen ? session.dock.make : copy.dock.all}>
      <div className="s3-sheet__head">
        <h2>{makeOpen ? nav.make : nav.games}</h2>
        <button type="button" className="s3-sheet__close" ref={sheetClose} aria-label={copy.dock.close} onClick={() => setPicker(null)}><X size={28} strokeWidth={3.2} aria-hidden="true" /></button>
      </div>
      <GameRoomIndex sections={sections} lang={lang} make={makeOpen} />
      {allOpen && picnic && <MoonPicnicCard key={childProfile.id} doors={picnicDoors} lang={lang} child={childProfile.id} name={name} bookmark={picnic} />}
      {sections.map(({ room, tiles, shortGames }) => <section key={room} className="s3-sheet__room" data-studio3-sheet-room={room} aria-label={copy.rooms[room].title}>
        <div className="s3-game-heading">
          <h3 id={`s3-games-${room}`} tabIndex={sections.length > 1 ? -1 : undefined}>{copy.rooms[room].title}</h3>
          {sections.length > 1 && <ReturnToIndex room={room} lang={lang} />}
        </div>
        <div className="s3-sheet__tiles" onKeyDown={moveAmongTiles}>
          {onValleyGame && shortGames.map(game =>
            <ValleyGameTile key={game.id} game={game} lang={lang} open={choice => onValleyGame(choice, FROM_SHEET)} />)}
          {tiles.map((tile) => tile.kind === "chaosGarage"
            ? <PosterTile key="chaos-garage" id="chaos-garage" data-studio3-sheet-tile="chaos-garage" title={copy.garage.title} hint={garageHint} onOpen={() => onGarage(origin)} />
            : isHorizon(tile.id)
            ? <HorizonTile key={tile.id} id={tile.id} lang={lang} open={id => onActivity ? onActivity(id, origin) : onCollection()} />
            : <PosterTile key={tile.id} id={tile.id} data-studio3-sheet-tile={tile.id} title={names.activities[tile.id].title} hint={names.activities[tile.id].description} onOpen={() => onActivity ? onActivity(tile.id, origin) : onCollection()} />)}
        </div>
      </section>)}
    </div>}
    </div>
    <nav className="s3-dock" aria-label={copy.mapTitle}>
      {hasGames && <button type="button" ref={gamesButton} className="s3-dock__mini" data-studio3-all="" aria-expanded={allOpen} aria-controls="s3-all-games"
        aria-label={copy.dock.all} onClick={() => setPicker(allOpen ? null : "games")}><Gamepad2 size={32} aria-hidden="true" /><span>{nav.games}</span></button>}
      {hasMakers && <button type="button" ref={makeButton} className="s3-dock__mini" data-studio3-make="" aria-expanded={makeOpen} aria-controls="s3-make"
        aria-label={session.dock.make} onClick={() => setPicker(makeOpen ? null : "make")}><Brush size={32} aria-hidden="true" /><span>{nav.make}</span></button>}
      <button type="button" className="s3-dock__mini" data-studio3-read="" aria-label={copy.dock.read} onClick={onBooks}><BookOpen size={32} aria-hidden="true" /><span>{nav.books}</span></button>
      <button type="button" className="s3-dock__mini" data-studio-open-collection="" aria-label={`${nav.mine} · ${names.collection}`} onClick={onCollection}><Heart size={32} aria-hidden="true" /><span>{nav.mine}</span></button>
    </nav>
  </section>;
}
export { Studio3Home };
