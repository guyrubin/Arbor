import { useMissionEscape } from "../missions/useStepFocus";
import { moveAmongTiles } from "./tileNavigation";
import { GameRoomIndex, ReturnToIndex, ROOM_MARK } from "./GameRoomIndex";
import { isHorizon } from "../games/horizon/catalogue";
import { HorizonTile } from "../games/horizon/HorizonShelf";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, BookOpen, Check, RefreshCw, Sparkles, X, Footprints, Music2, Lightbulb, Flower2, Mail, Search } from "lucide-react";
import { isYoungBand, openRooms } from "../../kidSession";
import { kidSessionCopy } from "../../kidSessionCopy";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { HERO_NAME_FALLBACK } from "../../../../lib/heroNameFallback";
import { STUDIO3_FELT, STUDIO3_GARAGE, STUDIO3_HOUSES, type Studio3RoomId } from "../../../../lib/studio3Art";
import { HoldExitButton } from "../../HoldExitButton";
import { HeroFigure } from "../../hero/HeroFigure";
import { ArborMascot } from "../../../ui/ArborMascot";
import { kidSay } from "../../audio/kidAudio";
import { onKidPiecePointerDown } from "../../kidPieceTap";
import { sneakFreezeFlagOn } from "../../kidWorlds";
import { prefetchKidSurfaces } from "../../kidPrefetch";
import { useStudioHero } from "../useStudioHero";
import { StudioPortrait } from "../StudioPortrait";
import { StudioActivityArt } from "../StudioActivityArt";
import { CREATION_ACTIVITY, useConfirmedStudioCreations } from "../studioCreations";
import { isStudio3ContinueKind, markStudio3Resume, studio3ContinueOrder, type Studio3ContinueKind } from "./studio3Continue";
import { useStudioPlanRail } from "../useStudioPlanRail";
import { QUEST_STEPS, studioQuestText, useStudioQuestProgress } from "../studioProgress";
import { studioCopy, studioHomeCopy } from "../studioCopy";
import { isStudioMakerId, studioActivityFits, type StudioActivityId, type StudioWorldId } from "../studioCatalog";
import { STUDIO3_ROOM_ORDER, studio3SheetSections } from "./studio3Rooms";
import { roomAllowsActivity } from "./studioAccess";
import { studio3Copy } from "./studio3Copy";
import { valleyRoom, type ValleyGame } from "../games/valley/valleyGames";
import { ValleyGameTile } from "../games/valley/ValleyGameShelf";
import { moveAmongPlaces } from "./workshopNav";
import { ValleyFriends, ValleyLand } from "./ValleyLand";
import type { StudioOrigin } from "./studio3Origin";
import { launchValleyMission, valleyFinished, valleyInvite, valleyMissionsFor, valleyTurn, VALLEY_MISSION_ROOM, type ValleyMissionId } from "../missions/discover/valleyMissions";
import { valleyCopy } from "../missions/discover/valleyCopy";
import "../studioBase.css";
import "./studio3.css";
import "./studio3Home.css";


/** Where each house stands, by how many are open: near houses are large and low, far ones small and
 *  high (studio3Home.css holds one composition per screen shape). Reading order follows the path. */
const SLOTS = [[], ["far"], ["near-a", "near-b"], ["near-a", "far", "near-b"], ["near-a", "mid-a", "mid-b", "near-b"], ["near-a", "mid-a", "far", "mid-b", "near-b"]] as const;
/** The gentle step toward a door before its room opens. */
const ENTER_MS = 280;
const FELT_VARS = { "--s3-sign": `url("${STUDIO3_FELT.sign}")`, "--s3-paper": `url("${STUDIO3_FELT.paper}")` } as CSSProperties;
const DockPicture = ({ src }: { src: string }) => <img className="s3-dock__picture" src={src} alt="" draggable={false} decoding="async" />;

/** A tile opened from the All games sheet records this origin, so Back reopens the sheet. */
const FROM_SHEET: StudioOrigin = { kind: "allGames" };
const FROM_MAKE: StudioOrigin = { kind: "make" };
type Picker = "games" | "make";

export interface Studio3HomeProps {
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

type SproutHint = { key: string; line: string; go: () => void };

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
  en: { games: "Games", make: "Make", mine: "Mine", another: "Another idea" },
  he: { games: "משחקים", make: "ליצור", mine: "שלי", another: "עוד רעיון" },
};

/** The guide offers one invitation. The fixed dock is the only index, so its targets never
 * move when a plan, creation or different suggestion arrives. */
export default function Studio3Home({ returnTile, games = [], onValleyGame, onRoom, onGarage, onWorld, onCollection, onBooks, onExit, onQuest, onOpenBook, onActivity, initialSheetOpen = false, initialMakeOpen = false, visitGreeted, handedOver = false, rooms: roomsProp, hud }: Studio3HomeProps) {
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
  const questCopy = studioQuestText[lang];
  const quest = useStudioQuestProgress(childProfile.id);
  const { plan, evening, tried, tryPending, tryReady, tryStatus, loaded: planLoaded, openPlanBook, tryTonight } = useStudioPlanRail({ lang, onOpenBook, onWorld });
  // This is a shared landing screen. Read the actual plan title and step only inside the book.
  const planLine = planLoaded && plan ? copy.planInvite : null;
  const [hop, setHop] = useState(0);
  const [picker, setPicker] = useState<Picker | null>(initialMakeOpen ? "make" : initialSheetOpen ? "games" : null);
  const [hintKey, setHintKey] = useState<string | null>(null);
  const [guided, setGuided] = useState(false);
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
  const mascot = avatar === "mascot";
  // KS3-I A7: the greeting is spoken once per visit (the existing kidSay; it waits for a gesture
  // where the platform asks for one). A child with no hero hears Sprout's own hello.
  const mountGreeted = useRef(false);
  const greeted = visitGreeted ?? mountGreeted;
  useEffect(() => {
    if (greeted.current || handedOver) return;
    // After the overlay's own arrival hush (it runs after this child's effect in the same commit).
    // The guard is set when the line is said, so a StrictMode re-run of this effect still greets.
    const id = setTimeout(() => { if (greeted.current) return; greeted.current = true; kidSay(childProfile.id, mascot ? home.sproutHello : copy.hello(name), lang); }, 0);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per visit (the guard above)
  const sheet = studio3SheetSections(childProfile, lang, { sneakEnabled: sneakFreezeFlagOn() }).filter(({ room }) => rooms.includes(room));
  // One room order and one grid for arcade, short games and activities. Keep the
  // existing launch callbacks and intersect short games with this sitting's rooms.
  const roomSections = rooms.map(room => ({
    room,
    // Surface the hunt beside the short game, without cloning it into a separate shelf.
    tiles: [...(sheet.find(section => section.room === room)?.tiles ?? [])].sort((a, b) =>
      Number(b.kind === "activity" && b.id === "find-pep-chock") - Number(a.kind === "activity" && a.id === "find-pep-chock")),
    shortGames: onValleyGame ? games.filter(game => valleyRoom(game, childProfile) === room) : [],
  })).filter(section => section.tiles.length || section.shortGames.length);
  // Both pickers inherit the exact room, age, language and feature gates. The two
  // creation games outside the maker catalogue also have things a child can save.
  const makers = sheet.map(({ room, tiles }) => ({
    shortGames: [],
    room, tiles: tiles.filter(tile => tile.kind === "chaosGarage" || isStudioMakerId(tile.id)
      || tile.id === "calm-builder" || tile.id === "rhythm-garden"),
  })).filter(section => section.tiles.length);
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
  // Entering a house: the valley leans toward its door, then the room opens.
  const [door, setDoor] = useState<{ room: Studio3RoomId; x: number; y: number } | null>(null);
  const doorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(doorTimer.current), []);
  const enter = (room: Studio3RoomId, house?: HTMLElement) => {
    if (door) return;
    if (!house || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { onRoom(room); return; }
    const box = house.getBoundingClientRect(), home = house.closest(".s3-home")!.getBoundingClientRect();
    setDoor({ room, x: box.x - home.x + box.width / 2, y: box.y - home.y + box.height * .7 });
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
  // Nothing moves when the plan arrives: until the plan rows have loaded there is no rail,
  // but its slot (--s3-rail-h) is reserved in CSS from the first paint.
  // One "today" card, by priority: a running plan, else a creation to continue, else the quest.
  // Whatever it displaces is Sprout's first hint (below), so nothing is lost from the home.
  // The quest is the Cozy World's corner: it is offered only where Cozy World is open for this
  // child (P0 age eligibility, roomsForChild / studio3RoomHasOffer). Otherwise no rail, and no hint.
  const questOpen = rooms.includes("cozy");
  const railKind = !planLoaded ? "pending" : plan ? "plan" : !made.loaded ? "pending" : creation ? "continue" : questOpen ? "quest" : "none";
  const nextQuestStep = quest.loaded && !quest.completed ? questCopy.steps[quest.steps.length] : null;
  // Valley Missions (missions/discover): one age-eligible mission's ask leads the guide's
  // suggestions after whatever the rail displaced (a creation, the quest); Let's play, or "Take me" beside a
  // Continue, opens that room straight on the mission. Session-local rotation.
  const valleyId = valleyInvite(valleyMissionsFor(childProfile, lang, rooms), valleyFinished(childProfile.id), valleyTurn(childProfile.id));
  const valleyHint: SproutHint[] = valleyId ? [{ key: `valley:${valleyId}`, line: valleyCopy(lang).invite[valleyId], go: () => launchValleyMission(valleyId, childProfile.id, onRoom) }] : [];
  // One direct way into the bridge game, with exactly the same eligibility as its sheet tile.
  const sneakRoom = onActivity && sheet.find(({ tiles }) => tiles.some(tile => tile.kind === "activity" && tile.id === "sneak"))?.room;
  const hints: SproutHint[] = [
    ...(creation && railKind === "plan" ? [{ key: "continue", line: copy.today.waiting[creation.kind], go: continueCreation }] : []),
    ...(questOpen && (railKind === "plan" || railKind === "continue") && quest.loaded && !quest.completed ? [{ key: "quest", line: copy.sprout.quest, go: onQuest }] : []),
    ...valleyHint,
    ...(sneakRoom ? [{ key: "sneak", line: names.activities.sneak.title, go: () => onActivity?.("sneak") }] : []),
    ...rooms.map((room) => ({ key: room, line: copy.sprout.rooms[room], go: () => onRoom(room) })),
    ...(onValleyGame ? games.map(game => ({ key: game.id, line: game.invite[lang], go: () => onValleyGame(game) })) : []),
    ...(!rooms.length ? [{ key: "books", line: copy.dock.read, go: onBooks }] : []),
  ];
  // A late quest, plan or save can insert a suggestion ahead of the one just spoken.
  // Match only against current permissions and use the latest action closure.
  const hint = Math.max(0, hints.findIndex(item => item.key === hintKey));
  const sproutHint = hints[hint];
  // On first paint, a plan takes precedence over a resumable creation. Once the child
  // changes the guide's suggestion, the primary control follows that explicit choice.
  const planInBubble = !!planLine && !guided;
  const continuePrimary = railKind === "continue" && !guided;
  const primaryKey = planInBubble ? "plan" : continuePrimary ? "continue" : sproutHint.key;
  const play = planInBubble ? openPlanBook : primaryKey === "continue" ? continueCreation : sproutHint.go;
  const valleyShown = !planInBubble && !!valleyId && sproutHint.key === `valley:${valleyId}`;
  const mission = valleyShown && valleyId ? MISSION_ACTION[valleyId] : null;
  const MissionIcon = mission?.icon;
  const takeMe = !planInBubble && sproutHint.key !== primaryKey;
  const playLabel = planInBubble ? copy.planBook : primaryKey === "continue" ? copy.today.continueGo
    : mission ? mission[lang] : primaryKey === "quest" ? home.questOpen : primaryKey === "books" ? copy.dock.read : copy.dock.play;
  const suggested = planInBubble ? null : valleyShown && valleyId ? VALLEY_MISSION_ROOM[valleyId]
    : sproutHint.key === "sneak" ? sneakRoom : sproutHint.key;
  const freshQuest = quest.loaded && !quest.completed && quest.steps.length === 0;
  const nextHint = () => {
    // The first tap over the plan's line brings in the first suggestion; after that each moves on.
    const next = planInBubble ? sproutHint : hints[(hint + 1) % hints.length];
    setGuided(true);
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
  const slots = SLOTS[Math.min(rooms.length, 5)];
  return <section className="studio-v2 s3-home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="" data-studio3-home="" data-s3-rail={railKind} data-s3-avatar={avatar} data-s3-evening={evening ? "" : undefined} data-s3-sheet={pickerOpen ? "open" : undefined} data-s3-entering={door?.room} data-s3-young={young ? "" : undefined} data-s3-places={rooms.length} onPointerDownCapture={onHomePiecePointerDown}
    style={door ? { ...FELT_VARS, "--door": `${Math.round(door.x)}px ${Math.round(door.y)}px` } as CSSProperties : FELT_VARS}>
    <ValleyLand evening={evening} />
    <header className="s3-home__header">
      <h1 className="s3-home__hello" data-hop={hop > 0} data-s3-title={handedOver ? "where-to" : "hello"}>{handedOver ? copy.mapTitle : <bdi>{copy.hello(name)}</bdi>}</h1>
      <div className="s3-home__hud">{hud}<HoldExitButton onExit={onExit} /></div>
    </header>
    <div className="s3-home__main">
    <div className="s3-home__stage">
      <div className="s3-say s3-home__bubble" data-hop={hop > 0} data-s3-say={mascot ? "no-hero" : "hero"}>
        {planInBubble ? <p id="s3-guide-line" dir="auto" {...planLineAttrs} aria-live="polite" data-s3-plan-line="">{planLine}</p> : <p id="s3-guide-line" dir="auto" aria-live="polite" data-s3-hint={sproutHint.key}>{sproutHint.line}</p>}
        {takeMe
          ? <button type="button" className="s3-home__take" data-studio3-take-me={sproutHint.key} onClick={sproutHint.go}><span>{mission?.[lang] ?? home.takeMe}</span><ArrowRight size={16} aria-hidden="true" /></button>
          : primaryKey !== "books" && <button type="button" className="studio-v2__action-button" data-studio3-play={primaryKey}
              data-kid-plan-open={planInBubble ? "" : undefined} aria-label={planInBubble ? home.plan.open : undefined} aria-describedby="s3-guide-line" onClick={play}>
              {MissionIcon ? <MissionIcon size={20} aria-hidden="true" /> : planInBubble ? <BookOpen size={20} aria-hidden="true" /> : <ArrowRight size={20} aria-hidden="true" />}
              <span>{playLabel}</span>
            </button>}
      </div>
      <div className="s3-home__actor" ref={stageRef} style={heroScale ? ({ "--s3-hero-scale": heroScale.toFixed(3) } as CSSProperties) : undefined}>
      <button type="button" className="s3-home__hero" data-hop={hop > 0} data-avatar-source={avatar} aria-label={hints.length > 1 || planInBubble ? nav.another : mascot ? home.guide : copy.whereTo} onClick={onHeroTap}>
        {hero.sheet ? <span className="s3-home__figure"><HeroFigure sheet={hero.sheet} pose={hop > 0 ? "cheer" : "idle"} height={300} x={130} y={320} /></span> : hero.url ? <span className="s3-home__figure"><StudioPortrait className="studio-v2__hero-portrait" /></span> : <span className="s3-home__figure s3-home__no-hero"><ArborMascot detailed size={260} mood={hop > 0 ? "cheer" : "wave"} animate={false} /></span>}
        {(hints.length > 1 || planInBubble) && <span className="s3-home__another" aria-hidden="true"><RefreshCw size={17} /></span>}
      </button>
      </div>
    </div>
    {rooms.length > 0 && <nav className="s3-home__places" aria-label={copy.whereTo} onKeyDown={moveAmongPlaces}>
      {/* One house per open room (P0, 6 Dec): a room whose only offer is a door (the bookshelf, the
          garage) keeps its house; openRooms already hid any room with nothing to open. */}
      {rooms.map((room, i) => {
        const Mark = ROOM_MARK[room];
        const house = STUDIO3_HOUSES[room];
        return <button key={room} type="button" className="s3-place" data-studio3-portal={room} data-slot={slots[i]} data-suggested={suggested === room || undefined} data-entering={door?.room === room || undefined}
          aria-describedby={suggested === room ? "s3-guide-line" : undefined} style={{ "--ar": house.aspect, "--i": i } as CSSProperties} onClick={event => enter(room, event?.currentTarget)}>
          <span className="s3-place__art" aria-hidden="true">
            <Mark className="s3-place__fallback" aria-hidden="true" />
            <img onError={event => { event.currentTarget.hidden = true; }} onLoad={event => { event.currentTarget.hidden = false; }} src={house.src} alt="" draggable={false} decoding="async" fetchPriority="high" />
            {evening && house.lights.map(([x, y, w]) => <i key={`${x}-${y}`} className="s3-place__light" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }} />)}
          </span>
          <span className="s3-place__text"><strong>{copy.rooms[room].title}</strong></span>
          {suggested === room ? <span className="s3-place__cue" aria-hidden="true">
            {MissionIcon ? <MissionIcon size={21} /> : sproutHint.key === "sneak" ? <Footprints size={21} /> : <Mark size={21} />}
          </span> : null}
        </button>;
      })}
    </nav>}
    <ValleyFriends childId={childProfile.id} lang={lang} />
    {pickerOpen && <div key={picker} ref={sheetRoot} className="s3-sheet" id={makeOpen ? "s3-make" : "s3-all-games"} role="region" aria-label={makeOpen ? session.dock.make : copy.dock.all}>
      <div className="s3-sheet__head">
        <h2><DockPicture src={makeOpen ? STUDIO3_FELT.dock.make : STUDIO3_FELT.dock.games} />{makeOpen ? session.dock.make : copy.dock.all}</h2>
        <button type="button" className="s3-sheet__close" ref={sheetClose} onClick={() => setPicker(null)}><X size={22} aria-hidden="true" /><span>{copy.dock.close}</span></button>
      </div>
      <GameRoomIndex sections={sections} lang={lang} make={makeOpen} />
      {sections.map(({ room, tiles, shortGames }) => {
        const Mark = ROOM_MARK[room];
        return <section key={room} className="s3-sheet__room" data-studio3-sheet-room={room} aria-label={copy.rooms[room].title}>
          <div className="s3-game-heading">
            <h3 id={`s3-games-${room}`} tabIndex={sections.length > 1 ? -1 : undefined}><span className="s3-sheet__badge" aria-hidden="true"><Mark size={22} /><img src={STUDIO3_HOUSES[room].src} alt="" draggable={false} decoding="async" loading="lazy" /></span><span>{copy.rooms[room].title}</span></h3>
            {sections.length > 1 && <ReturnToIndex room={room} lang={lang} />}
          </div>
          <div className="s3-sheet__tiles" onKeyDown={moveAmongTiles}>
            {onValleyGame && shortGames.map(game =>
              <ValleyGameTile key={game.id} game={game} lang={lang} open={choice => onValleyGame(choice, FROM_SHEET)} />)}
            {tiles.map((tile) => tile.kind === "chaosGarage"
              ? <button key="chaos-garage" type="button" className="s3-tile" data-studio3-sheet-tile="chaos-garage" aria-label={copy.garage.title} aria-description={garageHint} onClick={() => onGarage(origin)}>
                  <span className="s3-tile__art" aria-hidden="true"><img src={STUDIO3_GARAGE.plate.src800} alt="" draggable={false} decoding="async" loading="lazy" /></span>
                  <span className="s3-tile__title">{copy.garage.title}</span>
                  <span className="s3-tile__hint">{garageHint}</span>
                </button>
              : isHorizon(tile.id)
              ? <HorizonTile key={tile.id} id={tile.id} lang={lang} open={id => onActivity ? onActivity(id, origin) : onCollection()} />
              : <button key={tile.id} type="button" className="s3-tile" data-studio3-sheet-tile={tile.id} aria-label={names.activities[tile.id].title} aria-description={names.activities[tile.id].description} onClick={() => onActivity ? onActivity(tile.id, origin) : onCollection()}>
                  <span className="s3-tile__art" aria-hidden="true"><StudioActivityArt id={tile.id} /></span>
                  <span className="s3-tile__title">{names.activities[tile.id].title}</span>
                  <span className="s3-tile__hint">{names.activities[tile.id].description}</span>
                </button>)}
          </div>
        </section>;
      })}
    </div>}
    </div>
    {railKind === "plan" && plan ? (
      <section className="s3-rail s3-rail--plan" aria-label={home.plan.kicker} data-kid-plan-rail={plan.def.id}>
        <div className="s3-rail__text">
          <h2 dir="auto"><span>{home.plan.ribbon}</span></h2>
          {tryStatus === "error" ? <p role="alert" className="s3-rail__hint">{home.plan.triedError}</p> : !tried && !tryReady && <p role="status" className="s3-rail__hint">{home.plan.triedUnavailable}</p>}
        </div>
        <div className="s3-rail__actions">
          {!planInBubble && <button type="button" className="s3-rail__open" data-kid-plan-open="" aria-label={home.plan.open} onClick={openPlanBook}><BookOpen size={20} aria-hidden="true" /><span>{copy.planBook}</span></button>}
          {/* Acknowledgement still comes from the existing plan hook. */}
          <button type="button" className="s3-rail__tried" data-kid-plan-tried={tried ? "tonight" : ""} aria-pressed={tried} aria-busy={tryPending} disabled={tryPending || (!tried && !tryReady)} onClick={() => { void tryTonight(); }}>{tried ? <Check size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}<span>{tried ? home.plan.triedDone : tryPending ? home.plan.triedSaving : tryStatus === "error" ? home.plan.triedRetry : home.plan.tried}</span></button>
        </div>
      </section>
    ) : railKind === "continue" && creation ? (
      <section className="s3-rail s3-rail--quest s3-rail--continue" aria-label={copy.today.continueTitle}>
        <button type="button" className={continuePrimary ? "s3-rail__quest studio-v2__action-button" : "s3-rail__quest"} data-studio3-play={continuePrimary ? "continue" : undefined} data-studio3-continue={creation.kind} onClick={continueCreation}>
          <span className="s3-rail__thumb" aria-hidden="true"><StudioActivityArt id={CREATION_ACTIVITY[creation.kind]} /></span>
          <span className="s3-rail__text"><strong>{copy.today.continueTitle}</strong><small>{copy.today.waiting[creation.kind]}</small></span>
          <span className="s3-rail__go">{copy.today.continueGo}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    ) : railKind === "quest" ? (
      <section className="s3-rail s3-rail--quest" aria-label={questCopy.title} aria-busy={!quest.loaded}>
        <button type="button" className="s3-rail__quest" data-studio-open-quest="" data-fresh={freshQuest || undefined} onClick={onQuest}>
          <span className="s3-rail__thumb" aria-hidden="true">
            <img data-s3-house="" src={STUDIO3_HOUSES.cozy.src} alt="" draggable={false} decoding="async" />
          </span>
          {/* The rail's name is the quest's own title (no kicker repeating it); the line under it is
              the next step, the loading line, or the ending. T7: no count; the dots show the way. */}
          <span className="s3-rail__text"><strong>{!quest.loaded ? home.questTitle : quest.completed ? questCopy.done : questCopy.title}</strong><small data-s3-quest-line={!quest.loaded ? "loading" : quest.completed ? "done" : "next"}>{!quest.loaded ? home.questLoading : quest.completed ? questCopy.ending : nextQuestStep}</small></span>
          {/* Done: the title says so, and the words get the dots' room. */}
          {!quest.completed && !freshQuest && <span className="s3-rail__dots" aria-hidden="true">{QUEST_STEPS.map((s) => <i key={s} data-done={quest.loaded && quest.steps.includes(s)} />)}</span>}
          <span className="s3-rail__go">{freshQuest ? null : quest.completed ? home.questOpen : home.questContinue}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    ) : null}
    <nav className="s3-dock" aria-label={copy.mapTitle}>
      {hasGames && <button type="button" ref={gamesButton} className="s3-dock__mini" data-studio3-all="" aria-expanded={allOpen} aria-controls="s3-all-games"
        aria-label={copy.dock.all} onClick={() => setPicker(allOpen ? null : "games")}><DockPicture src={STUDIO3_FELT.dock.games} /><span>{nav.games}</span></button>}
      {hasMakers && <button type="button" ref={makeButton} className="s3-dock__mini" data-studio3-make="" aria-expanded={makeOpen} aria-controls="s3-make"
        aria-label={session.dock.make} onClick={() => setPicker(makeOpen ? null : "make")}><DockPicture src={STUDIO3_FELT.dock.make} /><span>{nav.make}</span></button>}
      <button type="button" className="s3-dock__mini" data-studio3-read="" onClick={onBooks}><DockPicture src={STUDIO3_FELT.dock.books} /><span>{copy.dock.read}</span></button>
      <button type="button" className="s3-dock__mini" data-studio-open-collection="" aria-label={`${nav.mine} · ${names.collection}`} onClick={onCollection}><DockPicture src={STUDIO3_FELT.dock.mine} /><span>{nav.mine}</span></button>
    </nav>
  </section>;
}
export { Studio3Home };
