import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, BookOpen, Check, LayoutGrid, Sparkles, Sticker, X } from "lucide-react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { useKidTheme } from "../../../../hooks/useKidTheme";
import { kidArt } from "../../../../lib/kidThemeManifest";
import { HERO_NAME_FALLBACK } from "../../../../lib/heroNameFallback";
import { STUDIO3_PORTALS, STUDIO3_VALLEY, type Studio3RoomId } from "../../../../lib/studio3Art";
import { HoldExitButton } from "../../HoldExitButton";
import { HeroFigure } from "../../hero/HeroFigure";
import { ArborMascot } from "../../../ui/ArborMascot";
import { kidSfx } from "../../audio/kidAudio";
import { prefetchKidSurfaces } from "../../kidPrefetch";
import { useStudioHero } from "../useStudioHero";
import { StudioPortrait } from "../StudioPortrait";
import { useStudioPlanRail } from "../useStudioPlanRail";
import { QUEST_STEPS, studioQuestText, useStudioQuestProgress } from "../studioProgress";
import { studioCopy } from "../studioCopy";
import { STUDIO_DOOR_ORDER } from "../StudioHome";
import type { StudioWorldId } from "../studioCatalog";
import { STUDIO3_ROOM_ORDER } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";
import "../studioV2.css";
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

export interface Studio3HomeProps {
  onRoom: (room: Studio3RoomId) => void;
  onGarage: () => void;
  onWorld: (worldId: StudioWorldId) => void;
  onCollection: () => void;
  onBooks: () => void;
  onExit: () => void;
  /** The finite cozy-corner quest (StudioQuest), the legacy home's bottom rail. */
  onQuest: () => void;
  /** Opens a library book over the shell (the running plan book's deep link). */
  onOpenBook?: (bookId: string) => void;
}

/** KS-01 Studio Home 3.0: the v30 valley the child can touch. Five places float on the plate
 *  and open rooms; the dock holds Play · Make · Read · My creations · All games (the four
 *  shipped world doors, unchanged). The child's own hero stands on the terrace; tapping them
 *  says hello. No count, no score, no streak.
 *  Home parity (Stream A): one compact rail above the dock carries what the legacy home's
 *  bottom rail did: a running Everyday Plan (title, tonight's step in the child's words,
 *  Open my book, I tried!, and in the evening the plan line), else the cozy-corner quest
 *  entry. The plan logic and its single write are shared with StudioHome (useStudioPlanRail).
 *  Layout (Stream A2): the header, the places' band and the rail/dock slots are reserved bands
 *  (studio3.css), so no place sits under the rail, dock or header on any screen, and nothing
 *  moves when the plan arrives; scripts/kids-studio3-home-layout-browser.mjs measures it. */
export default function Studio3Home({ onRoom, onGarage, onWorld, onCollection, onBooks, onExit, onQuest, onOpenBook }: Studio3HomeProps) {
  useEffect(() => prefetchKidSurfaces(), []);
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang);
  const legacy = studioCopy(lang);
  const theme = useKidTheme();
  const hero = useStudioHero();
  const { childProfile } = useArbor();
  const questCopy = studioQuestText[lang];
  const quest = useStudioQuestProgress(childProfile.id);
  const { plan, step, evening, tried, tryPending, tryReady, tryStatus, loaded: planLoaded, openPlanBook, tryTonight } = useStudioPlanRail({ lang, onOpenBook, onWorld });
  const planLine = plan && step ? (evening ? legacy.plan.bubble(step) : legacy.plan.tonight(step)) : null;
  const lineInCard = useMedia(LINE_IN_CARD);
  const shortLandscape = useMedia(SHORT_LANDSCAPE);
  const [hop, setHop] = useState(0);
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => {
    if (!hop) return;
    const id = setTimeout(() => setHop(0), 2200);
    return () => clearTimeout(id);
  }, [hop]);
  const name = hero.name && hero.name !== HERO_NAME_FALLBACK ? hero.name : null;
  const avatar = hero.sheet ? "current-character" : hero.url ? "current-portrait" : "mascot";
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
  // The hero's line: "Where shall we go?" after a hop, else "A place for your hero" for a child
  // with no hero yet. Over the valley it floats above the hero; where the valley belongs to
  // the portals it rides in the greeting card instead.
  const heroLine = hop > 0 ? copy.whereTo : avatar === "mascot" ? legacy.noHero : null;
  const cardLine = planLineInCard ? planLine : (lineInCard && heroLine) || copy.invite;
  const cardLineAttrs = planLineInCard ? planLineAttrs : {};
  // Nothing moves when the plan arrives: until the plan rows have loaded there is no rail,
  // but its slot (--s3-rail-h) is reserved in CSS from the first paint.
  const railKind = !planLoaded ? "pending" : plan ? "plan" : "quest";
  const nextQuestStep = quest.loaded && !quest.completed ? questCopy.steps[quest.steps.length] : null;
  return <section className="studio-v2 s3-home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="" data-studio3-home="" data-s3-rail={railKind} data-s3-avatar={avatar} data-s3-sheet={allOpen ? "open" : undefined} style={headH ? ({ "--s3-head-h": `${headH}px` } as CSSProperties) : undefined}>
    <div className="s3-home__sky" aria-hidden="true">
      <picture>
        <source media="(max-width: 640px), (orientation: portrait)" srcSet={`${STUDIO3_VALLEY.tall480} 480w, ${STUDIO3_VALLEY.tall} 1024w`} sizes="100vw" />
        <img src={STUDIO3_VALLEY.wide480} srcSet={`${STUDIO3_VALLEY.wide480} 480w, ${STUDIO3_VALLEY.wide} 1536w`} sizes="100vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
      </picture>
    </div>
    <header ref={headRef} className="s3-home__header">
      <div className="s3-home__hello" data-hop={lineInCard && hop > 0}><h1><bdi>{copy.hello(name)}</bdi></h1><p dir="auto" aria-live="polite" {...cardLineAttrs}>{cardLine}</p></div>
      <HoldExitButton onExit={onExit} />
    </header>
    <nav className="s3-home__places" aria-label={copy.invite}>
      {STUDIO3_ROOM_ORDER.map((room, i) => {
        const { tall, wide } = PORTAL_AT[room];
        const portal = STUDIO3_PORTALS[room];
        return <button key={room} type="button" className="s3-portal" data-studio3-portal={room} style={{ "--tx": tall[0], "--ty": tall[1], "--wx": wide[0], "--wy": wide[1], animationDelay: `${i * 60}ms` } as CSSProperties} onClick={() => { kidSfx("tap"); onRoom(room); }}>
          <span className="s3-portal__ring" style={{ animationDelay: `${-i * 0.6}s` }}><img src={portal.src} alt="" draggable={false} decoding="async" style={{ objectPosition: portal.position }} /></span>
          <span className="s3-portal__label">{copy.rooms[room].title}</span>
        </button>;
      })}
    </nav>
    <button type="button" className="s3-home__hero" data-hop={hop > 0} data-avatar-source={avatar} aria-label={copy.whereTo} onClick={() => { kidSfx("tap"); setHop((n) => n + 1); }}>
      {hero.sheet ? <span className="s3-home__figure"><HeroFigure sheet={hero.sheet} pose="idle" height={300} x={130} y={320} /></span> : hero.url ? <StudioPortrait className="studio-v2__hero-portrait" /> : <span className="s3-home__no-hero"><ArborMascot size={180} mood="wave" animate={false} /></span>}
    </button>
    {!lineInCard && heroLine && <p className="s3-say s3-home__say" aria-live="polite" data-s3-say={hop > 0 ? "hop" : "no-hero"}>{heroLine}</p>}
    {allOpen && <div className="s3-sheet" id="s3-all-games" role="region" aria-label={copy.dock.allTitle}>
      <h2>{copy.dock.allTitle}</h2>
      {STUDIO_DOOR_ORDER.map((worldId) => {
        const art = kidArt(theme, `studio.portal.${worldId}`);
        return <button key={worldId} type="button" className="s3-door" data-studio3-world={worldId} onClick={() => onWorld(worldId)}>{art && <img src={art.src480} alt="" draggable={false} />}<span>{legacy.worlds[worldId].title}</span></button>;
      })}
      <button type="button" className="s3-door" onClick={() => setAllOpen(false)}><X size={22} aria-hidden="true" /><span>{copy.dock.close}</span></button>
    </div>}
    {railKind === "plan" && plan ? (
      <section className="s3-rail s3-rail--plan" aria-label={legacy.plan.kicker} data-kid-plan-rail={plan.def.id}>
        <div className="s3-rail__text">
          <h2 dir="auto"><small>{legacy.plan.kicker}</small> <span>{plan.def.title[lang]}</span></h2>
          {planLine && !planLineInCard && <p dir="auto" className={evening ? "s3-rail__say" : undefined} {...planLineAttrs}>{planLine}</p>}
          {tryStatus === "error" ? <p role="alert" className="s3-rail__hint">{legacy.plan.triedError}</p> : !tried && !tryReady && <p role="status" className="s3-rail__hint">{legacy.plan.triedUnavailable}</p>}
        </div>
        <div className="s3-rail__actions">
          <button type="button" className="s3-rail__open" data-kid-plan-open="" aria-label={legacy.plan.open} onClick={openPlanBook}><BookOpen size={20} aria-hidden="true" /><span>{copy.planBook}</span></button>
          <button type="button" className="studio-v2__action-button s3-rail__tried" data-kid-plan-tried={tried ? "tonight" : ""} aria-pressed={tried} aria-busy={tryPending} disabled={tryPending || (!tried && !tryReady)} onClick={() => { void tryTonight(); }}>{tried ? <Check size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}<span>{tried ? legacy.plan.triedDone : tryPending ? legacy.plan.triedSaving : tryStatus === "error" ? legacy.plan.triedRetry : legacy.plan.tried}</span></button>
        </div>
      </section>
    ) : railKind === "quest" ? (
      <section className="s3-rail s3-rail--quest" aria-label={questCopy.title} aria-busy={!quest.loaded}>
        <button type="button" className="s3-rail__quest" data-studio-open-quest="" onClick={onQuest}>
          {/* The rail's name is the quest's own title (no kicker repeating it); the line under it is
              the next step, the loading line, or the ending. T7: no count; the dots show the way. */}
          <span className="s3-rail__text"><strong>{!quest.loaded ? legacy.questTitle : quest.completed ? questCopy.done : questCopy.title}</strong><small data-s3-quest-line={!quest.loaded ? "loading" : quest.completed ? "done" : "next"}>{!quest.loaded ? legacy.questLoading : quest.completed ? questCopy.ending : nextQuestStep}</small></span>
          <span className="s3-rail__dots" aria-hidden="true">{QUEST_STEPS.map((s) => <i key={s} data-done={quest.loaded && quest.steps.includes(s)} />)}</span>
          <span className="s3-rail__go">{quest.completed ? legacy.questOpen : legacy.questContinue}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    ) : null}
    <div className="s3-dock">
      <button type="button" className="studio-v2__action-button" data-studio3-play="" onClick={() => onRoom("toybox")}>{copy.dock.play}</button>
      <button type="button" className="s3-dock__alt" data-studio3-make="" onClick={onGarage}>{copy.dock.make}</button>
      <button type="button" className="s3-dock__mini" aria-label={copy.dock.read} onClick={onBooks}><BookOpen size={26} aria-hidden="true" /></button>
      <button type="button" className="s3-dock__mini" aria-label={copy.dock.mine} data-studio-open-collection="" onClick={onCollection}><Sticker size={26} aria-hidden="true" /></button>
      <button type="button" className="s3-dock__mini" aria-label={copy.dock.all} aria-expanded={allOpen} aria-controls="s3-all-games" onClick={() => setAllOpen((o) => !o)}><LayoutGrid size={26} aria-hidden="true" /></button>
    </div>
  </section>;
}
export { Studio3Home };
