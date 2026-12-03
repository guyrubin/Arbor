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

/** Where each place floats on the valley, in % of the home (phone portrait | wider). */
const PORTAL_AT: Record<Studio3RoomId, { tall: [number, number]; wide: [number, number] }> = {
  toybox: { tall: [27, 34], wide: [15, 44] },
  story: { tall: [73, 31], wide: [32, 27] },
  sound: { tall: [50, 21], wide: [50, 17] },
  trail: { tall: [21, 50], wide: [68, 27] },
  cozy: { tall: [79, 50], wide: [85, 44] },
};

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
 *  entry. The plan logic and its single write are shared with StudioHome (useStudioPlanRail). */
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
  const planLine = plan && step && evening ? legacy.plan.bubble(step) : null;
  const [tall, setTall] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px), (orientation: portrait)").matches);
  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.("(max-width: 640px), (orientation: portrait)") : undefined;
    if (!mq) return;
    const on = () => setTall(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const [hop, setHop] = useState(0);
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => {
    if (!hop) return;
    const id = setTimeout(() => setHop(0), 2200);
    return () => clearTimeout(id);
  }, [hop]);
  const name = hero.name && hero.name !== HERO_NAME_FALLBACK ? hero.name : null;
  // On tall screens the rail spans the width above the dock, so the hero stands above it:
  // its measured height (plus a gap) feeds --s3-rail-h. Wide screens keep the rail aside.
  const railRef = useRef<HTMLElement>(null);
  const [railH, setRailH] = useState(0);
  const useMeasureEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useMeasureEffect(() => {
    const el = railRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setRailH(Math.ceil(el.getBoundingClientRect().height) + 8));
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!plan]);
  return <section className="studio-v2 s3-home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="" data-studio3-home="" data-s3-rail={plan ? "plan" : "quest"} style={railH ? ({ "--s3-rail-h": `${railH}px` } as CSSProperties) : undefined}>
    <div className="s3-home__sky" aria-hidden="true">
      <picture>
        <source media="(max-width: 640px), (orientation: portrait)" srcSet={`${STUDIO3_VALLEY.tall480} 480w, ${STUDIO3_VALLEY.tall} 1024w`} sizes="100vw" />
        <img src={STUDIO3_VALLEY.wide480} srcSet={`${STUDIO3_VALLEY.wide480} 480w, ${STUDIO3_VALLEY.wide} 1536w`} sizes="100vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
      </picture>
    </div>
    <header className="s3-home__header">
      <div className="s3-home__hello"><h1><bdi>{copy.hello(name)}</bdi></h1><p>{copy.invite}</p></div>
      <HoldExitButton onExit={onExit} />
    </header>
    <nav aria-label={copy.invite}>
      {STUDIO3_ROOM_ORDER.map((room, i) => {
        const at = PORTAL_AT[room][tall ? "tall" : "wide"];
        const portal = STUDIO3_PORTALS[room];
        return <button key={room} type="button" className="s3-portal" data-studio3-portal={room} style={{ left: `${at[0]}%`, top: `${at[1]}%`, animationDelay: `${i * 60}ms` }} onClick={() => { kidSfx("tap"); onRoom(room); }}>
          <span className="s3-portal__ring" style={{ animationDelay: `${-i * 0.6}s` }}><img src={portal.src} alt="" draggable={false} decoding="async" style={{ objectPosition: portal.position }} /></span>
          <span className="s3-portal__label">{copy.rooms[room].title}</span>
        </button>;
      })}
    </nav>
    <button type="button" className="s3-home__hero" data-hop={hop > 0} data-avatar-source={hero.sheet ? "current-character" : hero.url ? "current-portrait" : "mascot"} aria-label={copy.whereTo} onClick={() => { kidSfx("tap"); setHop((n) => n + 1); }}>
      {hero.sheet ? <span className="s3-home__figure"><HeroFigure sheet={hero.sheet} pose="idle" height={300} x={130} y={320} /></span> : hero.url ? <StudioPortrait className="studio-v2__hero-portrait" /> : <span className="s3-home__no-hero"><ArborMascot size={120} mood="wave" animate={false} /><span className="s3-say">{legacy.noHero}</span></span>}
    </button>
    {hop > 0 && <p className="s3-say s3-home__say" aria-live="polite">{copy.whereTo}</p>}
    {allOpen && <div className="s3-sheet" id="s3-all-games" role="region" aria-label={copy.dock.allTitle}>
      <h2>{copy.dock.allTitle}</h2>
      {STUDIO_DOOR_ORDER.map((worldId) => {
        const art = kidArt(theme, `studio.portal.${worldId}`);
        return <button key={worldId} type="button" className="s3-door" data-studio3-world={worldId} onClick={() => onWorld(worldId)}>{art && <img src={art.src480} alt="" draggable={false} />}<span>{legacy.worlds[worldId].title}</span></button>;
      })}
      <button type="button" className="s3-door" onClick={() => setAllOpen(false)}><X size={22} aria-hidden="true" /><span>{copy.dock.close}</span></button>
    </div>}
    {plan ? (
      <section ref={railRef} className="s3-rail s3-rail--plan" aria-label={legacy.plan.kicker} data-kid-plan-rail={plan.def.id}>
        <div className="s3-rail__text">
          <small>{legacy.plan.kicker}</small>
          <h2 dir="auto">{plan.def.title[lang]}</h2>
          {planLine ? <p dir="auto" className="s3-rail__say" data-kid-plan-bubble={plan.def.id} aria-live="polite">{planLine}</p> : step && <p dir="auto" data-kid-plan-step="">{legacy.plan.tonight(step)}</p>}
        </div>
        <div className="s3-rail__actions">
          <button type="button" className="s3-rail__open" data-kid-plan-open="" onClick={openPlanBook}><BookOpen size={20} aria-hidden="true" /><span>{legacy.plan.open}</span></button>
          <button type="button" className="studio-v2__action-button s3-rail__tried" data-kid-plan-tried={tried ? "tonight" : ""} aria-pressed={tried} aria-busy={tryPending} disabled={tryPending || (!tried && !tryReady)} onClick={() => { void tryTonight(); }}>{tried ? <Check size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}<span>{tried ? legacy.plan.triedDone : tryPending ? legacy.plan.triedSaving : tryStatus === "error" ? legacy.plan.triedRetry : legacy.plan.tried}</span></button>
        </div>
        {tryStatus === "error" && <p role="alert" className="s3-rail__hint">{legacy.plan.triedError}</p>}
        {!tried && !tryReady && planLoaded && <p role="status" className="s3-rail__hint">{legacy.plan.triedUnavailable}</p>}
      </section>
    ) : (
      <section ref={railRef} className="s3-rail s3-rail--quest" aria-label={questCopy.title}>
        <button type="button" className="s3-rail__quest" data-studio-open-quest="" onClick={onQuest}>
          <span className="s3-rail__text"><small>{legacy.quest}</small><strong>{quest.completed ? questCopy.done : questCopy.title}</strong></span>
          {/* T7: no count on a kid surface; the steps' own marks show the way. */}
          <span className="s3-rail__dots" aria-hidden="true">{QUEST_STEPS.map((s) => <i key={s} data-done={quest.steps.includes(s)} />)}</span>
          <span className="s3-rail__go">{quest.completed ? legacy.questOpen : legacy.questContinue}<ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </section>
    )}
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
