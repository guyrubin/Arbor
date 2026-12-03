import React, { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Check, Sparkles, Sticker } from "lucide-react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { HERO_NAME_FALLBACK } from "../../../lib/heroNameFallback";
import { ArborMascot } from "../../ui/ArborMascot";
import { useStudioHero } from "./useStudioHero";
import { useStudioPlanRail } from "./useStudioPlanRail";
import { HoldExitButton } from "../HoldExitButton";
import { prefetchKidSurfaces } from "../kidPrefetch";
import { HeroFigure } from "../hero/HeroFigure";
import { STUDIO_V2_WORLDS, type StudioWorldId } from "./studioCatalog";
import { studioCopy } from "./studioCopy";
import { QUEST_STEPS, studioQuestText, useStudioQuestProgress } from "./studioProgress";
import { STUDIO_DOOR_ORDER, StudioPortalArt, StudioSky } from "./studioShell";
/* The 2.0 home's own rules, after the shared shell (studioBase.css, through studioShell). */
import "./studioV2.css";
import "./studioSky.css";
import { StudioPortrait } from "./StudioPortrait";
import { StudioSprout } from "./StudioSprout";

export interface StudioHomeProps {
  onWorld: (worldId: StudioWorldId) => void;
  onCollection: () => void;
  onQuest: () => void;
  onExit: () => void;
  /** S1 (surfacing): opens a library book over the shell (the plan book's deep link). */
  onOpenBook?: (bookId: string) => void;
}
export default function StudioHome({ onWorld, onCollection, onQuest, onExit, onOpenBook }: StudioHomeProps) {
  const { childProfile } = useArbor();
  useEffect(() => prefetchKidSurfaces(), []);
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studioCopy(lang);
  const questCopy = studioQuestText[lang];
  const hero = useStudioHero();
  const quest = useStudioQuestProgress(childProfile.id);
  const [hint, setHint] = useState(0);
  const hintWorld = STUDIO_V2_WORLDS[hint % STUDIO_V2_WORLDS.length];
  const hasPose = !!hero.sheet;
  // ── S1 (surfacing): a running Everyday Plan takes the bottom rail (hero
  //    title · tonight's step in the child's words · Open my book · I tried!)
  //    and, once the evening door is open, Sprout's line. The plan logic and
  //    the single "I tried!" write live in useStudioPlanRail (shared with the
  //    3.0 valley). No plan → the rail is the cozy corner, unchanged.
  const { plan, step, evening, tried, tryPending, tryReady, tryStatus, loaded: planLoaded, openPlanBook, tryTonight } = useStudioPlanRail({ lang, onOpenBook, onWorld });
  const planLine = plan && step && evening ? copy.plan.bubble(step) : null;
  return <section className="studio-v2 studio-v2--home" dir={lang === "he" ? "rtl" : "ltr"} data-studio-home="">
    <StudioSky />
    <header className="studio-v2__header">
      <div className="studio-v2__greeting"><h1><span>{hero.name === HERO_NAME_FALLBACK ? copy.helloNoName : <>{copy.hello} <bdi>{hero.name}</bdi>!</>}</span><Sparkles size={22} aria-hidden="true" /></h1><p>{copy.invitation}</p></div>
      <div className="studio-v2__header-actions"><button className="studio-v2__glass-button" type="button" data-studio-open-collection="" onClick={onCollection}><Sticker size={22} aria-hidden="true" /><span>{copy.collection}</span></button><HoldExitButton onExit={onExit} /></div>
    </header>
    <nav className="studio-v2__doors" aria-label={copy.invitation}>{STUDIO_DOOR_ORDER.map(worldId => <button className="studio-v2__door" data-world={worldId} key={worldId} type="button" onClick={() => onWorld(worldId)}>
      <StudioPortalArt worldId={worldId} /><span className="studio-v2__door-label"><span><strong>{copy.worlds[worldId].title}</strong><small>{copy.worlds[worldId].description}</small></span><ArrowRight size={20} aria-hidden="true" /></span>
    </button>)}</nav>
    <div className="studio-v2__hero" data-avatar-source={hasPose ? "current-character" : hero.url ? "current-portrait" : "mascot"}>
      {hasPose ? <div className="studio-v2__figure"><HeroFigure sheet={hero.sheet!} pose="idle" height={430} x={210} y={450} /></div> : hero.url ? <StudioPortrait className="studio-v2__hero-portrait" /> : <div className="studio-v2__hero-empty"><ArborMascot size={200} mood="wave" animate={false} /><p>{copy.noHero}</p></div>}
    </div>
    <div className="studio-v2__guide">
      {planLine ? (
        <div className="studio-v2__bubble studio-v2__bubble--plan" data-kid-plan-bubble={plan!.def.id}><span aria-live="polite">{planLine}</span><button type="button" onClick={openPlanBook}>{copy.plan.read}<ArrowRight size={15} aria-hidden="true" /></button></div>
      ) : (
        <div className="studio-v2__bubble"><span aria-live="polite">{copy.worlds[hintWorld].hint}</span><button type="button" onClick={() => onWorld(hintWorld)}>{copy.takeMe}<ArrowRight size={15} aria-hidden="true" /></button></div>
      )}
      <StudioSprout size={92} label={copy.guide} onTap={() => { if (planLine) return planLine; const next = hint + 1; setHint(next); return copy.worlds[STUDIO_V2_WORLDS[next % STUDIO_V2_WORLDS.length]].hint; }} />
    </div>
    {plan ? (
      <section className="studio-v2__quest studio-v2__quest--plan" aria-label={copy.plan.kicker} data-kid-plan-rail={plan.def.id}>
        <div className="studio-v2__quest-title"><small>{copy.plan.kicker}</small><h2 dir="auto">{plan.def.title[lang]}</h2>{step && <p dir="auto" data-kid-plan-step="">{copy.plan.tonight(step)}</p>}</div>
        <div className="studio-v2__plan-actions">
          <button type="button" className="studio-v2__action-button" data-kid-plan-open="" onClick={openPlanBook}><BookOpen size={20} aria-hidden="true" />{copy.plan.open}<ArrowRight size={20} aria-hidden="true" /></button>
          <button type="button" className="studio-v2__glass-button" data-kid-plan-tried={tried ? "tonight" : ""} aria-pressed={tried} aria-busy={tryPending} disabled={tryPending || (!tried && !tryReady)} onClick={() => { void tryTonight(); }}>{tried ? <Check size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}<span>{tried ? copy.plan.triedDone : tryPending ? copy.plan.triedSaving : tryStatus === "error" ? copy.plan.triedRetry : copy.plan.tried}</span></button>
        </div>
        {tryStatus === "error" && <p role="alert" className="studio-v2__list-hint">{copy.plan.triedError}</p>}
        {!tried && !tryReady && planLoaded && <p role="status" className="studio-v2__list-hint">{copy.plan.triedUnavailable}</p>}
      </section>
    ) : (
      <section className="studio-v2__quest" aria-label={questCopy.title}>
        <div className="studio-v2__quest-title"><small>{copy.quest}</small><h2>{quest.completed ? questCopy.done : questCopy.title}</h2>{/* T7: no count on a kid surface — the steps' own marks show the way */}{(!quest.loaded || quest.completed) && <p>{quest.loaded ? questCopy.ending : copy.questLoading}</p>}</div>
        <ol className="studio-v2__quest-steps">{QUEST_STEPS.map((step, index) => <li key={step} data-done={quest.steps.includes(step)} data-connected={quest.loaded && index < quest.steps.length - 1} aria-current={quest.loaded && !quest.completed && index === quest.steps.length ? "step" : undefined}><span>{quest.steps.includes(step) ? <Check size={22} aria-hidden="true" /> : <i className="studio-v2__quest-dot" aria-hidden="true" />}</span><small>{questCopy.steps[index]}</small></li>)}</ol>
        <button type="button" className="studio-v2__action-button" data-studio-open-quest="" onClick={onQuest}>{quest.completed ? copy.questOpen : copy.questContinue}<ArrowRight size={20} aria-hidden="true" /></button>
      </section>
    )}
  </section>;
}
export { StudioHome };
