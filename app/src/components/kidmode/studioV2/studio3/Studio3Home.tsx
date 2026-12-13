import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, BookOpen, Check, LayoutGrid, Sparkles, Sticker, X, Footprints, Music2, Lightbulb, Flower2, Mail, Search } from "lucide-react";
import { isYoungBand, openRooms } from "../../kidSession";
import { kidSessionCopy } from "../../kidSessionCopy";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { HERO_NAME_FALLBACK } from "../../../../lib/heroNameFallback";
import { STUDIO3_CAST_CARDS, STUDIO3_GARAGE, STUDIO3_PORTALS, STUDIO3_VALLEY, type Studio3RoomId } from "../../../../lib/studio3Art";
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
import { studioActivityFits, type StudioActivityId, type StudioWorldId } from "../studioCatalog";
import { STUDIO3_ROOM_ORDER, studio3SheetSections } from "./studio3Rooms";
import { roomAllowsActivity } from "./studioAccess";
import { studio3Copy } from "./studio3Copy";
import type { StudioOrigin } from "./studio3Origin";
import { launchValleyMission, valleyFinished, valleyInvite, valleyMissionsFor, valleyTurn, VALLEY_MISSION_ROOM, type ValleyMissionId } from "../missions/discover/valleyMissions";
import { valleyCopy } from "../missions/discover/valleyCopy";
import "../studioBase.css";
import "./studio3.css";
import "./studio3Discovery.css";


/** A tile opened from the All games sheet records this origin, so Back reopens the sheet. */
const FROM_SHEET: StudioOrigin = { kind: "allGames" };

export interface Studio3HomeProps {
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

/** The valley has one guide, a room index and the current family or creation shortcut.
 * Keep the header, scrolling play area, shortcut and dock in their own rows. */
export default function Studio3Home({ onRoom, onGarage, onWorld, onCollection, onBooks, onExit, onQuest, onOpenBook, onActivity, initialSheetOpen = false, visitGreeted, handedOver = false, rooms: roomsProp, hud }: Studio3HomeProps) {
  useEffect(() => prefetchKidSurfaces(), []);
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang);
  const home = studioHomeCopy(lang);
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
  const planLine = planLoaded && plan ? (lang === "he" ? "רוצה לקרוא את התוכנית שלנו?" : "Want to read our plan?") : null;
  const [hop, setHop] = useState(0);
  const [showIndex, setShowIndex] = useState(initialSheetOpen);
  const [hint, setHint] = useState(0);
  const [guided, setGuided] = useState(false);
  // Continue my creation (Stream G, BP H6): only a creation read back as acknowledged, and only one
  // whose activity this child is offered. Reads the existing kinds; adds no saved kind.
  // Only a kind whose maker reopens the saved creation (studio3Continue), in that order.
  const made = useConfirmedStudioCreations(childProfile.id);
  const order = studio3ContinueOrder();
  const creationKind: Studio3ContinueKind | null = order.find((kind) => made.items.some((item) => item.creation.kind === kind)
    && roomAllowsActivity(CREATION_ACTIVITY[kind], rooms)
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
  // Story-only sittings may have a bookshelf and no game. The independent book shortcut
  // stays available in that case, with no empty index or stale open sheet.
  const hasGames = sheet.length > 0;
  const allOpen = hasGames && showIndex;
  // The full picture index remains in the room grid. When it drops below the fold,
  // keep a second way to the same sheet in the fixed header without moving the room cards.
  const indexCard = useRef<HTMLButtonElement>(null);
  const indexShortcut = useRef<HTMLButtonElement>(null);
  const sheetClose = useRef<HTMLButtonElement>(null);
  const indexOpenedFrom = useRef<HTMLButtonElement | null>(null);
  const [indexVisible, setIndexVisible] = useState(false);
  useEffect(() => {
    const card = indexCard.current;
    if (!card || typeof IntersectionObserver === "undefined") { setIndexVisible(false); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setIndexVisible(entry.intersectionRatio >= 0.94);
    }, { threshold: [0.94] });
    observer.observe(card);
    return () => observer.disconnect();
  }, [hasGames]);
  const openIndex = (source: HTMLButtonElement) => {
    indexOpenedFrom.current = source;
    setShowIndex(true);
  };
  useEffect(() => {
    if (allOpen) { sheetClose.current?.focus({ preventScroll: true }); return; }
    if (!indexOpenedFrom.current) return;
    const from = indexOpenedFrom.current;
    indexOpenedFrom.current = null;
    (from.isConnected ? from : indexShortcut.current ?? indexCard.current)?.focus({ preventScroll: true });
  }, [allOpen]);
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
      // Beside the bubble (phones: a row) the figure takes the full height; under it (wide: a
      // column) it takes what the bubble leaves.
      const bubble = el.querySelector<HTMLElement>(".s3-home__bubble");
      const column = getComputedStyle(el).display !== "grid";
      const free = r.height - 8 - (column && bubble ? bubble.offsetHeight + 12 : 0);
      const wide = column ? r.width : r.width * 0.44;
      setHeroScale(Math.max(0.3, Math.min(1.7, Math.min(free / 330, wide / 260))));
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
  const sneakOffered = !!onActivity && sheet.some(({ tiles }) => tiles.some(tile => tile.kind === "activity" && tile.id === "sneak"));
  const hints: SproutHint[] = [
    ...(creation && railKind === "plan" ? [{ key: "continue", line: copy.today.waiting[creation.kind], go: continueCreation }] : []),
    ...(questOpen && (railKind === "plan" || railKind === "continue") && quest.loaded && !quest.completed ? [{ key: "quest", line: copy.sprout.quest, go: onQuest }] : []),
    ...valleyHint,
    ...(sneakOffered ? [{ key: "sneak", line: names.activities.sneak.title, go: () => onActivity?.("sneak") }] : []),
    ...rooms.map((room) => ({ key: room, line: copy.sprout.rooms[room], go: () => onRoom(room) })),
    ...(!rooms.length ? [{ key: "books", line: copy.dock.read, go: onBooks }] : []),
  ];
  const sproutHint = hints[hint % hints.length];
  // On first paint, a plan takes precedence over a resumable creation. Once the child
  // changes the guide's suggestion, the primary control follows that explicit choice.
  const planInBubble = !!planLine && !guided;
  const primaryKey = planInBubble ? "plan" : creation && !guided ? "continue" : sproutHint.key;
  const play = planInBubble ? openPlanBook : primaryKey === "continue" ? continueCreation : sproutHint.go;
  const valleyShown = !planInBubble && !!valleyId && sproutHint.key === `valley:${valleyId}`;
  const mission = valleyShown && valleyId ? MISSION_ACTION[valleyId] : null;
  const MissionIcon = mission?.icon;
  const takeMe = !planInBubble && sproutHint.key !== primaryKey;
  const playLabel = planInBubble ? copy.planBook : primaryKey === "continue" ? copy.today.continueGo
    : mission ? mission[lang] : primaryKey === "quest" ? home.questOpen : primaryKey === "books" ? copy.dock.read : copy.dock.play;
  const suggested = planInBubble ? null : valleyShown && valleyId ? VALLEY_MISSION_ROOM[valleyId]
    : sproutHint.key === "sneak" ? "trail" : sproutHint.key;
  const freshQuest = quest.loaded && !quest.completed && quest.steps.length === 0;
  const nextHint = () => {
    // The first tap over the plan's line brings in the first suggestion; after that each moves on.
    if (planInBubble) { setGuided(true); return sproutHint.line; }
    setGuided(true);
    const next = hint + 1;
    setHint(next);
    return hints[next % hints.length].line;
  };
  const onHeroTap = () => { setHop((n) => n + 1); kidSay(childProfile.id, nextHint(), lang); };
  // A10: one tap sound for every piece, except I tried!, whose cheer belongs to the saved
  // acknowledgement (useStudioPlanRail), never to the tap (kids-plan-save-browser).
  const onHomePiecePointerDown = (e: { target: EventTarget | null }) => {
    if ((e.target as Element | null)?.closest?.("[data-kid-plan-tried]")) return;
    onKidPiecePointerDown(e);
  };
  return <section className="studio-v2 s3-home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="" data-studio3-home="" data-s3-rail={railKind} data-s3-avatar={avatar} data-s3-sheet={allOpen ? "open" : undefined} data-s3-young={young ? "" : undefined} data-s3-places={rooms.length} onPointerDownCapture={onHomePiecePointerDown}>
    <div className="s3-home__sky" aria-hidden="true">
      <picture>
        <source media="(max-width: 640px), (orientation: portrait)" srcSet={`${STUDIO3_VALLEY.tall480} 480w, ${STUDIO3_VALLEY.tall} 1024w`} sizes="100vw" />
        <img src={STUDIO3_VALLEY.wide480} srcSet={`${STUDIO3_VALLEY.wide480} 480w, ${STUDIO3_VALLEY.wide} 1536w`} sizes="100vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
      </picture>
    </div>
    <header className="s3-home__header">
      <h1 className="s3-home__hello" data-hop={hop > 0} data-s3-title={handedOver ? "where-to" : "hello"}>{handedOver ? copy.mapTitle : <bdi>{copy.hello(name)}</bdi>}</h1>
      {hasGames && !indexVisible && !allOpen && <button type="button" ref={indexShortcut} className="s3-home__index" data-s3-index="" onClick={(event) => openIndex(event.currentTarget)}>
        <LayoutGrid size={18} aria-hidden="true" /><span>{copy.dock.all}</span>
      </button>}
      <div className="s3-home__hud">{hud}<HoldExitButton onExit={onExit} /></div>
    </header>
    <div className="s3-home__main">
    <div className="s3-home__stage" ref={stageRef} style={heroScale ? ({ "--s3-hero-scale": heroScale.toFixed(3) } as CSSProperties) : undefined}>
      <div className="s3-say s3-home__bubble" data-hop={hop > 0} data-s3-say={mascot ? "no-hero" : "hero"}>
        {planInBubble ? <p id="s3-guide-line" dir="auto" {...planLineAttrs} aria-live="polite" data-s3-plan-line="">{planLine}</p> : <p id="s3-guide-line" dir="auto" aria-live="polite" data-s3-hint={sproutHint.key}>{sproutHint.line}</p>}
        {takeMe && <button type="button" className="s3-home__take" data-studio3-take-me={sproutHint.key} onClick={sproutHint.go}><span>{mission?.[lang] ?? home.takeMe}</span><ArrowRight size={16} aria-hidden="true" /></button>}
      </div>
      <button type="button" className="s3-home__hero" data-hop={hop > 0} data-avatar-source={avatar} aria-label={mascot ? home.guide : copy.whereTo} onClick={onHeroTap}>
        {hero.sheet ? <span className="s3-home__figure"><HeroFigure sheet={hero.sheet} pose={hop > 0 ? "cheer" : "idle"} height={300} x={130} y={320} /></span> : hero.url ? <span className="s3-home__figure"><StudioPortrait className="studio-v2__hero-portrait" /></span> : <span className="s3-home__figure s3-home__no-hero"><ArborMascot detailed size={260} mood={hop > 0 ? "cheer" : "wave"} animate={false} /></span>}
      </button>
    </div>
    <nav className="s3-home__places" aria-label={copy.whereTo}>
      {/* One card per open room (P0, 6 Dec): a room whose only offer is a door (the bookshelf, the
          garage) keeps its card; openRooms already hid any room with nothing to open. */}
      {rooms.map((room, i) => {
        const tiles = sheet.find((sec) => sec.room === room)?.tiles ?? [];
        const acts = tiles.filter((t) => t.kind !== "chaosGarage") as { kind: string; id: StudioActivityId }[];
        return <button key={room} type="button" className="s3-place" data-studio3-portal={room} data-suggested={suggested === room || undefined} style={{ animationDelay: `${i * 60}ms` }} onClick={() => onRoom(room)}>
          <span className="s3-place__art" aria-hidden="true" data-s3-cast={room}><img src={STUDIO3_CAST_CARDS[room].src480} srcSet={`${STUDIO3_CAST_CARDS[room].src480} 480w, ${STUDIO3_CAST_CARDS[room].src} 1536w`} sizes="(max-width: 760px) 50vw, 360px" alt="" draggable={false} decoding="async" style={{ objectPosition: STUDIO3_CAST_CARDS[room].position }} /></span>
          <span className="s3-place__text"><strong>{copy.rooms[room].title}</strong><small>{copy.tags[room]}</small></span>
          {suggested === room && (MissionIcon || sproutHint.key === "sneak") ? <span className="s3-place__cue" aria-hidden="true">
            {MissionIcon ? <MissionIcon size={21} /> : <Footprints size={21} />}
          </span> : acts.length > 0 && <span className="s3-place__more" aria-hidden="true">{acts.slice(0, 3).map((t) => <i key={t.id}><StudioActivityArt id={t.id} /></i>)}</span>}
        </button>;
      })}
      {hasGames && <button type="button" className="s3-place s3-place--all" data-studio3-all="" ref={indexCard} aria-expanded={allOpen} aria-controls="s3-all-games" onClick={(event) => openIndex(event.currentTarget)}>
        <span className="s3-place__art" aria-hidden="true" data-s3-cast="all"><img src={STUDIO3_CAST_CARDS.all.src480} srcSet={`${STUDIO3_CAST_CARDS.all.src480} 480w, ${STUDIO3_CAST_CARDS.all.src} 1536w`} sizes="(max-width: 760px) 50vw, 360px" alt="" draggable={false} decoding="async" style={{ objectPosition: STUDIO3_CAST_CARDS.all.position }} /></span>
        <span className="s3-place__text"><strong><LayoutGrid size={18} aria-hidden="true" />{copy.dock.all}</strong><small>{copy.allTag}</small></span>
      </button>}
    </nav>
    {/* KS3-I A1: All games is a picture index of the rooms: each section is a room (its picture and
        its name), each tile an activity that room holds (or Chaos Garage under the Toybox). A tile
        opens its activity directly; Back reopens this sheet. No world names, no hero figures. */}
    {allOpen && <div className="s3-sheet" id="s3-all-games" role="region" aria-label={copy.dock.all} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setShowIndex(false); } }}>
      <div className="s3-sheet__head">
        <h2>{copy.dock.all}</h2>
        <button type="button" className="s3-sheet__close" ref={sheetClose} onClick={() => setShowIndex(false)}><X size={22} aria-hidden="true" /><span>{copy.dock.close}</span></button>
      </div>
      {sheet.map(({ room, tiles }) => {
        const portal = STUDIO3_PORTALS[room];
        return <section key={room} className="s3-sheet__room" data-studio3-sheet-room={room} aria-label={copy.rooms[room].title}>
          <h3><span className="s3-sheet__badge" aria-hidden="true"><img src={portal.src} alt="" draggable={false} decoding="async" loading="lazy" style={{ objectPosition: portal.position }} /></span><span>{copy.rooms[room].title}</span></h3>
          <div className="s3-sheet__tiles">
            {tiles.map((tile) => tile.kind === "chaosGarage"
              ? <button key="chaos-garage" type="button" className="s3-tile" data-studio3-sheet-tile="chaos-garage" onClick={() => onGarage(FROM_SHEET)}>
                  <span className="s3-tile__art" aria-hidden="true"><img src={STUDIO3_GARAGE.plate.src800} alt="" draggable={false} decoding="async" loading="lazy" /></span>
                  <span className="s3-tile__title">{copy.garage.title}</span>
                </button>
              : <button key={tile.id} type="button" className="s3-tile" data-studio3-sheet-tile={tile.id} onClick={() => onActivity ? onActivity(tile.id, FROM_SHEET) : onCollection()}>
                  <span className="s3-tile__art" aria-hidden="true"><StudioActivityArt id={tile.id} /></span>
                  <span className="s3-tile__title">{names.activities[tile.id].title}</span>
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
          <button type="button" className="s3-rail__open" data-kid-plan-open="" aria-label={home.plan.open} onClick={openPlanBook}><BookOpen size={20} aria-hidden="true" /><span>{copy.planBook}</span></button>
          {/* Acknowledgement still comes from the existing plan hook. */}
          <button type="button" className="s3-rail__tried" data-kid-plan-tried={tried ? "tonight" : ""} aria-pressed={tried} aria-busy={tryPending} disabled={tryPending || (!tried && !tryReady)} onClick={() => { void tryTonight(); }}>{tried ? <Check size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}<span>{tried ? home.plan.triedDone : tryPending ? home.plan.triedSaving : tryStatus === "error" ? home.plan.triedRetry : home.plan.tried}</span></button>
        </div>
      </section>
    ) : railKind === "continue" && creation ? (
      <section className="s3-rail s3-rail--quest s3-rail--continue" aria-label={copy.today.continueTitle}>
        <button type="button" className="s3-rail__quest" data-studio3-continue={creation.kind} onClick={continueCreation}>
          <span className="s3-rail__thumb" aria-hidden="true"><StudioActivityArt id={CREATION_ACTIVITY[creation.kind]} /></span>
          <span className="s3-rail__text"><strong>{copy.today.continueTitle}</strong><small>{copy.today.waiting[creation.kind]}</small></span>
          <span className="s3-rail__go">{copy.today.continueGo}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    ) : railKind === "quest" ? (
      <section className="s3-rail s3-rail--quest" aria-label={questCopy.title} aria-busy={!quest.loaded}>
        <button type="button" className="s3-rail__quest" data-studio-open-quest="" data-fresh={freshQuest || undefined} onClick={onQuest}>
          {/* The rail's name is the quest's own title (no kicker repeating it); the line under it is
              the next step, the loading line, or the ending. T7: no count; the dots show the way. */}
          <span className="s3-rail__text"><strong>{!quest.loaded ? home.questTitle : quest.completed ? questCopy.done : questCopy.title}</strong><small data-s3-quest-line={!quest.loaded ? "loading" : quest.completed ? "done" : "next"}>{!quest.loaded ? home.questLoading : quest.completed ? questCopy.ending : nextQuestStep}</small></span>
          {/* Done: the title says so, and the words get the dots' room. */}
          {!quest.completed && !freshQuest && <span className="s3-rail__dots" aria-hidden="true">{QUEST_STEPS.map((s) => <i key={s} data-done={quest.loaded && quest.steps.includes(s)} />)}</span>}
          <span className="s3-rail__go">{freshQuest ? null : quest.completed ? home.questOpen : home.questContinue}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    ) : null}
    <div className="s3-dock">
      {/* The visible verb and the callback follow the same suggestion. */}
      <div className="s3-dock__go">
        <button type="button" className="studio-v2__action-button" data-studio3-play={primaryKey} aria-describedby={!allOpen && !takeMe ? "s3-guide-line" : undefined} onClick={play}>
          {MissionIcon && !takeMe && <MissionIcon size={19} aria-hidden="true" />}
          <span>{playLabel}</span></button>
        {/* KS-01: the second of the two big choices, Let's make (the white KidAction): Chaos Garage,
            the Toybox's maker. Absent when the Toybox is not open in this sitting. */}
        {rooms.includes("toybox") && <button type="button" className="studio-v2__action-button studio-v2__action-button--alt" data-studio3-make="" onClick={() => onGarage()}>{session.dock.make}</button>}
      </div>
      {/* Stream G: every dock button carries its word at every width (not icon-only). One name per
          destination: My books is the library's own title, My creations the creations page's. */}
      <button type="button" className="s3-dock__mini" data-studio3-read="" onClick={onBooks}><BookOpen size={24} aria-hidden="true" /><span>{copy.dock.read}</span></button>
      <button type="button" className="s3-dock__mini" data-studio-open-collection="" onClick={onCollection}><Sticker size={24} aria-hidden="true" /><span>{names.collection}</span></button>
    </div>
  </section>;
}
export { Studio3Home };
