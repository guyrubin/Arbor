import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, BookOpen, Check, LayoutGrid, Sparkles, Sticker, X } from "lucide-react";
import { isYoungBand, openRooms } from "../../kidSession";
import { kidSessionCopy } from "../../kidSessionCopy";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { HERO_NAME_FALLBACK } from "../../../../lib/heroNameFallback";
import { STUDIO3_GARAGE, STUDIO3_PORTALS, STUDIO3_VALLEY, type Studio3RoomId } from "../../../../lib/studio3Art";
import { HoldExitButton } from "../../HoldExitButton";
import { HeroFigure } from "../../hero/HeroFigure";
import { ArborMascot } from "../../../ui/ArborMascot";
import { kidSay } from "../../audio/kidAudio";
import { onKidPiecePointerDown } from "../../kidPieceTap";
import { sneakFreezeFlagOn } from "../../kidWorlds";
import { prefetchKidSurfaces } from "../../kidPrefetch";
import { useStudioHero } from "../useStudioHero";
import { StudioPortrait } from "../StudioPortrait";
import { StudioSprout } from "../StudioSprout";
import { StudioActivityArt } from "../StudioActivityArt";
import { CREATION_ACTIVITY, useConfirmedStudioCreations } from "../studioCreations";
import { isStudio3ContinueKind, markStudio3Resume, studio3ContinueOrder, type Studio3ContinueKind } from "./studio3Continue";
import { useStudioPlanRail } from "../useStudioPlanRail";
import { QUEST_STEPS, studioQuestText, useStudioQuestProgress } from "../studioProgress";
import { studioCopy, studioHomeCopy } from "../studioCopy";
import { studioActivityFits, type StudioActivityId, type StudioWorldId } from "../studioCatalog";
import { STUDIO3_ROOM_ORDER, studio3SheetSections } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";
import type { StudioOrigin } from "./studio3Origin";
import "../studioBase.css";
import "./studio3.css";

/** Where each place floats, as fractions of the free band between the header and the
 *  rail/dock (x, y), on phones and portrait tablets (tall) and on wider screens (wide).
 *  The band is reserved in CSS (studio3.css: .s3-home__places), so a place can never sit
 *  under the header, the plan rail or the dock, and the fractions never push a ring or
 *  label outside it. Tall: the sound workshop on top, then two pairs at the sides, so the
 *  middle column is left to the hero. */
const PORTAL_AT: Record<Studio3RoomId, { tall: [number, number]; wide: [number, number] }> = {
  toybox: { tall: [0, 0.5], wide: [0.06, 0.58] },
  story: { tall: [1, 0.5], wide: [0.28, 0.14] },
  sound: { tall: [0.5, 0], wide: [0.5, 0] },
  trail: { tall: [0, 1], wide: [0.72, 0.14] },
  cozy: { tall: [1, 1], wide: [0.94, 0.58] },
};
/** KS-01 "Age 3–5" (and a sitting the parent narrowed to three or fewer places): the places spread
 *  over the hills, one on top and two below, so no gap shows where a hidden place would be. */
function portalAt(room: Studio3RoomId, index: number, count: number): { tall: [number, number]; wide: [number, number] } {
  if (count > 3) return PORTAL_AT[room];
  const spots: { tall: [number, number]; wide: [number, number] }[] = count === 1
    ? [{ tall: [0.5, 0.4], wide: [0.5, 0.3] }]
    : count === 2
      ? [{ tall: [0, 0.35], wide: [0.2, 0.4] }, { tall: [1, 0.75], wide: [0.8, 0.4] }]
      // Three (ages 3–5): Story on top, Toybox and Cozy at the sides, above the bottom band where
      // Sprout's own line stands at the pot (the 360 px phones' labels would meet it lower down).
      : [{ tall: [0, 0.42], wide: [0.1, 0.55] }, { tall: [0.5, 0], wide: [0.5, 0.05] }, { tall: [1, 0.42], wide: [0.9, 0.55] }];
  return spots[index] ?? PORTAL_AT[room];
}
/** Screens where the hero's line rides in the greeting card instead of over the valley:
 *  phones and portrait tablets (the middle of the valley is the portals'), and short
 *  landscape screens (no room above the hero). Must match studio3.css. */
const LINE_IN_CARD = "(max-width: 640px), (orientation: portrait), (orientation: landscape) and (max-height: 520px)";
/** Short landscape: the rail sits beside the dock, one row, so the plan line moves to the card. */
const SHORT_LANDSCAPE = "(orientation: landscape) and (max-height: 520px)";
function useMedia(query: string) {
  const [on, setOn] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.(query) : undefined;
    if (!mq) return;
    const sync = () => setOn(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, [query]);
  return on;
}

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

/** KS-01 Studio Home 3.0: the v30 valley the child can touch. Five places float on the plate
 *  and open rooms. KS3-I A5: the dock holds ONE dark primary, Let's play (Continue my creation
 *  when there is one, else the room Sprout suggests), then My books · My creations · All games.
 *  KS3-I A1: All games is a picture index of every activity, grouped by room (the same set the
 *  rooms hold, plus Chaos Garage under the Toybox); a tile opens its activity directly. The
 *  child's own hero stands on the terrace; tapping them says "Where shall we go?". No count, no
 *  score, no streak.
 *  Home parity (Stream A): one compact rail above the dock carries what the legacy home's
 *  bottom rail did: a running Everyday Plan (title, tonight's step in the child's words,
 *  Open my book, I tried!, and in the evening the plan line), else the cozy-corner quest
 *  entry. The plan logic and its single write are shared with StudioHome (useStudioPlanRail).
 *  Layout (Stream A2): the header, the places' band and the rail/dock slots are reserved bands
 *  (studio3.css), so no place sits under the rail, dock or header on any screen, and nothing
 *  moves when the plan arrives; scripts/kids-studio3-home-layout-browser.mjs measures it. */
export default function Studio3Home({ onRoom, onGarage, onWorld, onCollection, onBooks, onExit, onQuest, onOpenBook, onActivity, initialSheetOpen = false, visitGreeted, handedOver = false, rooms: roomsProp, hud }: Studio3HomeProps) {
  useEffect(() => prefetchKidSurfaces(), []);
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang);
  const home = studioHomeCopy(lang);
  const names = studioCopy(lang);
  const hero = useStudioHero();
  const { childProfile } = useArbor();
  const rooms = STUDIO3_ROOM_ORDER.filter((r) => (roomsProp ?? openRooms(childProfile, null)).includes(r));
  const young = isYoungBand(childProfile);
  const session = kidSessionCopy(lang);
  const questCopy = studioQuestText[lang];
  const quest = useStudioQuestProgress(childProfile.id);
  const { plan, step, evening, tried, tryPending, tryReady, tryStatus, loaded: planLoaded, openPlanBook, tryTonight } = useStudioPlanRail({ lang, onOpenBook, onWorld });
  const planLine = plan && step ? (evening ? home.plan.bubble(step) : home.plan.tonight(step)) : null;
  const lineInCard = useMedia(LINE_IN_CARD);
  const shortLandscape = useMedia(SHORT_LANDSCAPE);
  const [hop, setHop] = useState(0);
  const [allOpen, setAllOpen] = useState(initialSheetOpen);
  const [hint, setHint] = useState(0);
  const [guided, setGuided] = useState(false);
  // Continue my creation (Stream G, BP H6): only a creation read back as acknowledged, and only one
  // whose activity this child is offered. Reads the existing kinds; adds no saved kind.
  // Only a kind whose maker reopens the saved creation (studio3Continue), in that order.
  const made = useConfirmedStudioCreations(childProfile.id);
  const order = studio3ContinueOrder();
  const creationKind: Studio3ContinueKind | null = order.find((kind) => made.items.some((item) => item.creation.kind === kind)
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
  // The portals' band starts under the greeting card, whatever its height (a long name, Hebrew,
  // the plan line on a short landscape screen): its measured bottom feeds --s3-head-h.
  const headRef = useRef<HTMLElement>(null);
  const [headH, setHeadH] = useState(0);
  const useMeasureEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useMeasureEffect(() => {
    const el = headRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setHeadH(Math.ceil(el.offsetTop + el.getBoundingClientRect().height) + 6);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The plan's line (morning: tonight's step; evening: the plan bubble) stays in the rail,
  // except on a short landscape screen, where the one-row rail has no room for it.
  const planLineAttrs = plan ? (evening ? { "data-kid-plan-bubble": plan.def.id, "aria-live": "polite" as const } : { "data-kid-plan-step": "" }) : {};
  const planLineInCard = shortLandscape && !!planLine;
  // The hero's line. A child with no hero: Sprout stands on the terrace (the only Sprout drawn) and
  // says its own hello to the child in its own bubble, at every size (checklist #2), then "Where
  // shall we go?" when tapped. A hero's hop says "Where shall we go?": over the valley on wide
  // screens, in the greeting card on phones.
  const terraceLine = mascot ? (hop > 0 ? copy.whereTo : handedOver ? null : home.sproutHello) : !lineInCard && hop > 0 ? copy.whereTo : null;
  const cardHeroLine = !mascot && lineInCard && hop > 0 ? copy.whereTo : null;
  // Nothing moves when the plan arrives: until the plan rows have loaded there is no rail,
  // but its slot (--s3-rail-h) is reserved in CSS from the first paint.
  // One "today" card, by priority: a running plan, else a creation to continue, else the quest.
  // Whatever it displaces is Sprout's first hint (below), so nothing is lost from the home.
  const railKind = !planLoaded ? "pending" : plan ? "plan" : !made.loaded ? "pending" : creation ? "continue" : "quest";
  const nextQuestStep = quest.loaded && !quest.completed ? questCopy.steps[quest.steps.length] : null;
  const hints: SproutHint[] = [
    ...(creation && railKind === "plan" ? [{ key: "continue", line: copy.today.waiting[creation.kind], go: continueCreation }] : []),
    ...((railKind === "plan" || railKind === "continue") && quest.loaded && !quest.completed ? [{ key: "quest", line: copy.sprout.quest, go: onQuest }] : []),
    ...rooms.map((room) => ({ key: room, line: copy.sprout.rooms[room], go: () => onRoom(room) })),
  ];
  const sproutHint = hints[hint % hints.length];
  // KS3-I A5: the dock's one primary, Let's play: Continue my creation when there is one, else the
  // place Sprout is suggesting. "Take me" is folded into it: the card shows it only when Sprout
  // suggests somewhere else than the primary goes.
  const primaryKey = creation ? "continue" : sproutHint.key;
  const play = creation ? continueCreation : sproutHint.go;
  // The card's line: Sprout's hint from the first paint; a hero's hop line for a moment on phones;
  // on a short landscape screen the plan's line until Sprout is tapped (a tap swaps the card to the
  // hint, so the displaced Continue and quest stay one tap away there too; past the last hint the
  // plan's line comes back).
  const planShown = planLineInCard && !guided;
  const hintShown = !planShown && !cardHeroLine;
  const takeMe = hintShown && sproutHint.key !== primaryKey;
  const cardLine = planShown ? planLine : cardHeroLine ?? sproutHint.line;
  const cardLineAttrs = planShown ? planLineAttrs : {};
  const nextHint = () => {
    // The first tap where the hint is not yet showing brings it in; after that each tap moves on.
    if (!hintShown && !guided) { setGuided(true); return sproutHint.line; }
    const next = hint + 1;
    // Short landscape: past the last hint the card hands back to the plan's line.
    if (planLineInCard && next % hints.length === 0) { setHint(next); setGuided(false); return planLine ?? hints[0].line; }
    setHint(next); setGuided(true);
    return hints[next % hints.length].line;
  };
  // A7: every avatar's tap says "Where shall we go?". A child with no hero has no header Sprout
  // (the terrace Sprout is the only one drawn), so its tap also moves Sprout's hint on: the card's
  // suggestion and Let's play still change with each tap.
  const onHeroTap = () => { setHop((n) => n + 1); if (mascot) nextHint(); kidSay(childProfile.id, copy.whereTo, lang); };
  // A10: one tap sound for every piece, except I tried!, whose cheer belongs to the saved
  // acknowledgement (useStudioPlanRail), never to the tap (kids-plan-save-browser).
  const onHomePiecePointerDown = (e: { target: EventTarget | null }) => {
    if ((e.target as Element | null)?.closest?.("[data-kid-plan-tried]")) return;
    onKidPiecePointerDown(e);
  };
  return <section className="studio-v2 s3-home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="" data-studio3-home="" data-s3-rail={railKind} data-s3-avatar={avatar} data-s3-sheet={allOpen ? "open" : undefined} data-s3-young={young ? "" : undefined} data-s3-places={rooms.length} style={headH ? ({ "--s3-head-h": `${headH}px` } as CSSProperties) : undefined} onPointerDownCapture={onHomePiecePointerDown}>
    <div className="s3-home__sky" aria-hidden="true">
      <picture>
        <source media="(max-width: 640px), (orientation: portrait)" srcSet={`${STUDIO3_VALLEY.tall480} 480w, ${STUDIO3_VALLEY.tall} 1024w`} sizes="100vw" />
        <img src={STUDIO3_VALLEY.wide480} srcSet={`${STUDIO3_VALLEY.wide480} 480w, ${STUDIO3_VALLEY.wide} 1536w`} sizes="100vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
      </picture>
    </div>
    <header ref={headRef} className="s3-home__header">
      <div className="s3-home__hello" data-hop={lineInCard && hop > 0}>
        <div className="s3-home__hi">{!mascot && <StudioSprout size={44} label={home.guide} onTap={nextHint} />}<h1 data-s3-title={handedOver ? "where-to" : "hello"}>{handedOver ? copy.mapTitle : <bdi>{copy.hello(name)}</bdi>}</h1></div>
        <div className="s3-home__guide">
          <p dir="auto" aria-live="polite" data-s3-hint={hintShown ? sproutHint.key : undefined} {...cardLineAttrs}>{cardLine}</p>
          {takeMe && <button type="button" className="s3-home__take" data-studio3-take-me={sproutHint.key} onClick={sproutHint.go}><span>{home.takeMe}</span><ArrowRight size={16} aria-hidden="true" /></button>}
        </div>
      </div>
      <div className="s3-home__hud">{hud}<HoldExitButton onExit={onExit} /></div>
    </header>
    <nav className="s3-home__places" aria-label={copy.whereTo}>
      {rooms.map((room, i) => {
        const { tall, wide } = portalAt(room, i, rooms.length);
        const portal = STUDIO3_PORTALS[room];
        return <button key={room} type="button" className="s3-portal" data-studio3-portal={room} style={{ "--tx": tall[0], "--ty": tall[1], "--wx": wide[0], "--wy": wide[1], animationDelay: `${i * 60}ms` } as CSSProperties} onClick={() => onRoom(room)}>
          <span className="s3-portal__ring" style={{ animationDelay: `${-i * 0.6}s` }}><img src={portal.src} alt="" draggable={false} decoding="async" style={{ objectPosition: portal.position }} /></span>
          <span className="s3-portal__label">{copy.rooms[room].title}</span>
        </button>;
      })}
    </nav>
    <button type="button" className="s3-home__hero" data-hop={hop > 0} data-avatar-source={avatar} aria-label={copy.whereTo} onClick={onHeroTap}>
      {hero.sheet ? <span className="s3-home__figure"><HeroFigure sheet={hero.sheet} pose="idle" height={300} x={130} y={320} /></span> : hero.url ? <StudioPortrait className="studio-v2__hero-portrait" /> : <span className="s3-home__no-hero"><ArborMascot size={180} mood="wave" animate={false} /></span>}
    </button>
    {terraceLine && <p className="s3-say s3-home__say" aria-live="polite" data-s3-say={mascot ? "no-hero" : "hop"}>{terraceLine}</p>}
    {/* KS3-I A1: All games is a picture index of the rooms: each section is a room (its picture and
        its name), each tile an activity that room holds (or Chaos Garage under the Toybox). A tile
        opens its activity directly; Back reopens this sheet. No world names, no hero figures. */}
    {allOpen && <div className="s3-sheet" id="s3-all-games" role="region" aria-label={copy.dock.all}>
      <div className="s3-sheet__head">
        <h2>{copy.dock.all}</h2>
        <button type="button" className="s3-sheet__close" onClick={() => setAllOpen(false)}><X size={22} aria-hidden="true" /><span>{copy.dock.close}</span></button>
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
    {railKind === "plan" && plan ? (
      <section className="s3-rail s3-rail--plan" aria-label={home.plan.kicker} data-kid-plan-rail={plan.def.id}>
        <div className="s3-rail__text">
          <h2 dir="auto"><small>{home.plan.kicker}</small> <span>{plan.def.title[lang]}</span></h2>
          {planLine && !planLineInCard && <p dir="auto" className={evening ? "s3-rail__say" : undefined} {...planLineAttrs}>{planLine}</p>}
          {tryStatus === "error" ? <p role="alert" className="s3-rail__hint">{home.plan.triedError}</p> : !tried && !tryReady && <p role="status" className="s3-rail__hint">{home.plan.triedUnavailable}</p>}
        </div>
        <div className="s3-rail__actions">
          <button type="button" className="s3-rail__open" data-kid-plan-open="" aria-label={home.plan.open} onClick={openPlanBook}><BookOpen size={20} aria-hidden="true" /><span>{copy.planBook}</span></button>
          {/* KS3-I A5: one dark primary per screen (the dock's); I tried! takes the paper treatment. */}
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
        <button type="button" className="s3-rail__quest" data-studio-open-quest="" onClick={onQuest}>
          {/* The rail's name is the quest's own title (no kicker repeating it); the line under it is
              the next step, the loading line, or the ending. T7: no count; the dots show the way. */}
          <span className="s3-rail__text"><strong>{!quest.loaded ? home.questTitle : quest.completed ? questCopy.done : questCopy.title}</strong><small data-s3-quest-line={!quest.loaded ? "loading" : quest.completed ? "done" : "next"}>{!quest.loaded ? home.questLoading : quest.completed ? questCopy.ending : nextQuestStep}</small></span>
          {/* Done: the title says so, and the words get the dots' room. */}
          {!quest.completed && <span className="s3-rail__dots" aria-hidden="true">{QUEST_STEPS.map((s) => <i key={s} data-done={quest.loaded && quest.steps.includes(s)} />)}</span>}
          <span className="s3-rail__go">{quest.completed ? home.questOpen : home.questContinue}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    ) : null}
    <div className="s3-dock">
      {/* KS3-I A5: the one dark primary. Let's play continues a creation, else goes where Sprout suggests. */}
      <div className="s3-dock__go">
        <button type="button" className="studio-v2__action-button" data-studio3-play={primaryKey} onClick={play}>{copy.dock.play}</button>
        {/* KS-01: the second of the two big choices, Let's make (the white KidAction): Chaos Garage,
            the Toybox's maker. Absent when the Toybox is not open in this sitting. */}
        {rooms.includes("toybox") && <button type="button" className="studio-v2__action-button studio-v2__action-button--alt" data-studio3-make="" onClick={() => onGarage()}>{session.dock.make}</button>}
      </div>
      {/* Stream G: every dock button carries its word at every width (not icon-only). One name per
          destination: My books is the library's own title, My creations the creations page's. */}
      <button type="button" className="s3-dock__mini" data-studio3-read="" onClick={onBooks}><BookOpen size={24} aria-hidden="true" /><span>{copy.dock.read}</span></button>
      <button type="button" className="s3-dock__mini" data-studio-open-collection="" onClick={onCollection}><Sticker size={24} aria-hidden="true" /><span>{names.collection}</span></button>
      <button type="button" className="s3-dock__mini" data-studio3-all="" aria-expanded={allOpen} aria-controls="s3-all-games" onClick={() => setAllOpen((o) => !o)}><LayoutGrid size={24} aria-hidden="true" /><span>{copy.dock.all}</span></button>
    </div>
  </section>;
}
export { Studio3Home };
