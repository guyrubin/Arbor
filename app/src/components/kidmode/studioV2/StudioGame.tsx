import { STUDIO_ACTIVITY_LOADERS, preloadStudioActivity } from '../kidPrefetch';
import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { ArrowRight, RotateCcw, Waves } from "lucide-react";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useKidTheme } from "../../../hooks/useKidTheme";
import { BOP_SCENE_SIZES, isStudioCoverId, kidArt, kidArtSrcSet, studioNextCover, studioNextScene } from "../../../lib/kidThemeManifest";
import { noteKidActivity } from "../../../lib/kidModeGate";
import { localizedMimicPacks } from "../../../practice/mimicContent";
import { HeroAvatar } from "../../ui/HeroAvatar";
import { KidStageFallback } from "../KidStageFallback";
import { sneakFreezeFlagOn } from "../kidWorlds";
import { leaveGameSitting, openGameSitting, replayGameSitting, sittingScope } from "../../../lib/gameSittings";
import { kidSfx } from "../audio/kidAudio";
import { GameFinish, GameShell } from "../game/GameShell";
import { kidHomeNow, setKidHome } from "../kidChrome";
import { GameCompletionProvider } from "../game/GameSessionContext";
import { KidFinishMoment } from "../rewards/KidSouvenir";
import { isStudioMakerId, studioActivity, studioActivityFits, type StudioActivityId } from "./studioCatalog";
import { StudioMakerCover } from "./StudioMakerArt";
import { StudioCrewCheer, StudioWorldPlate } from "./StudioStage";
import { studioCopy } from "./studioCopy";
import { studioGameVoice } from "./studioGameVoice";
import { StudioGameGuide } from "./StudioGameGuide";
import "./studioGame.css";
import { StudioAdventureScene, isStudioAdventure } from './StudioAdventureScene';
import { StudioPlayHero } from './StudioPlayHero';
import { StudioCreationResult } from './StudioCreationResult';
import type { StudioCreation } from './studioCreations';
import { StudioGameOpening } from './StudioGameOpening';
import { studioNextFlagOn } from './studioNextFlag';
import { studio3FlagOn } from './studio3/studio3Flag';
import { studio3RoomForActivity } from './studio3/studio3Rooms';
import { studio3Copy } from './studio3/studio3Copy';
import { studio3Host } from '../../../lib/studio3Art';

const RiverRescue = lazy(STUDIO_ACTIVITY_LOADERS['river-rescue']);
const FeelingsForest = lazy(STUDIO_ACTIVITY_LOADERS['feelings-forest']);
const RhythmGarden = lazy(STUDIO_ACTIVITY_LOADERS['rhythm-garden']);
const MemoryMatch = lazy(STUDIO_ACTIVITY_LOADERS['memory']);
const FeelingsDetective = lazy(STUDIO_ACTIVITY_LOADERS['feelings']);
const SequenceQuest = lazy(STUDIO_ACTIVITY_LOADERS['pattern']);
const RhythmHero = lazy(STUDIO_ACTIVITY_LOADERS['beat']);
const SneakFreeze = lazy(STUDIO_ACTIVITY_LOADERS['sneak']);
const CalmBuilder = lazy(STUDIO_ACTIVITY_LOADERS['calm-builder']);
const PuzzlePlanet = lazy(STUDIO_ACTIVITY_LOADERS['puzzle']);
const SoundExplorer = lazy(STUDIO_ACTIVITY_LOADERS['sound-explorer']);
const MendBowl = lazy(STUDIO_ACTIVITY_LOADERS['mend-bowl']);
const StitchGarden = lazy(STUDIO_ACTIVITY_LOADERS['stitch-garden']);
const PaperBoat = lazy(STUDIO_ACTIVITY_LOADERS['paper-boat']);
const SeasonDial = lazy(STUDIO_ACTIVITY_LOADERS['season-dial']);
const CrankWorks = lazy(STUDIO_ACTIVITY_LOADERS['crank-works']);
const WindupRace = lazy(STUDIO_ACTIVITY_LOADERS['windup-race']);
const ClayTheatre = lazy(STUDIO_ACTIVITY_LOADERS['clay-theatre']);
const BottleLab = lazy(STUDIO_ACTIVITY_LOADERS['bottle-lab']);
const IceAgeFriend = lazy(STUDIO_ACTIVITY_LOADERS['ice-age-friend']);
const TinyBuilders = lazy(STUDIO_ACTIVITY_LOADERS['tiny-builders']);
const FoxTrail = lazy(STUDIO_ACTIVITY_LOADERS['fox-trail']);
const MakerDesk = lazy(STUDIO_ACTIVITY_LOADERS['maker-desk']);

/** The real mechanics stay lazy; opening the sky does not load every game. */
export const STUDIO_GAME_COMPONENTS: Partial<Record<StudioActivityId, React.ComponentType<{ onBack?: () => void }>>> = {
  "river-rescue": RiverRescue, "feelings-forest": FeelingsForest, "rhythm-garden": RhythmGarden,
  memory: MemoryMatch, feelings: FeelingsDetective, mimic: CameraFreeMimic,
  pattern: SequenceQuest, beat: RhythmHero, sneak: SneakFreeze,
  "calm-builder": CalmBuilder, puzzle: PuzzlePlanet, "sound-explorer": SoundExplorer,
  "mend-bowl": MendBowl, "stitch-garden": StitchGarden, "paper-boat": PaperBoat,
  "season-dial": SeasonDial, "crank-works": CrankWorks, "windup-race": WindupRace,
  "clay-theatre": ClayTheatre, "bottle-lab": BottleLab, "ice-age-friend": IceAgeFriend,
  "tiny-builders": TinyBuilders, "fox-trail": FoxTrail, "maker-desk": MakerDesk,
};
const WORDS = {
  en: { start: "Let's play", back: "Back to the world", again: "Play again", unavailable: "Let's choose something else together.", tried: "I tried it", skip: "Try another", mimicDone: "You made those faces your own", mimicPassed: "You can try a face whenever you’re ready" },
  he: { start: "בואו נשחק", back: "בחזרה לעולם", again: "לשחק שוב", unavailable: "אפשר לבחור משהו אחר יחד.", tried: "ניסיתי", skip: "ננסה עוד אחת", mimicDone: "ניסית את ההבעות בדרך שלך", mimicPassed: "אפשר לנסות הבעה כשמתאים לך" },
};
/** Owner, child and activity changes retire the old play session immediately. */
export function StudioGame({ activityId, onBack }: { activityId: StudioActivityId; onBack: () => void }) {
  const { childProfile } = useArbor();
  const { user } = useAuth();
  return <StudioGameSession key={JSON.stringify([user?.uid ?? "local", childProfile.id, activityId])} activityId={activityId} onBack={onBack} />;
}

export function StudioGameSession({ activityId, onBack }: { activityId: StudioActivityId; onBack: () => void }) {
  const { childProfile } = useArbor();
  const { user } = useAuth();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const labels = studioCopy(lang);
  const copy = labels.activities[activityId];
  const theme = useKidTheme();
  const activity = studioActivity(activityId);
  // Playbank games open on their own film cover; adventures on their room; the rest on their world's door.
  const candidate = activity ? kidArt(theme, isStudioCoverId(activityId) ? `studio.cover.${activityId}`
    : ["river-rescue", "feelings-forest", "rhythm-garden"].includes(activityId) ? `world.${activityId}.tile` as Parameters<typeof kidArt>[1]
    : `studio.portal.${activity.worldId}`) : null;
  // Only neutral environments belong behind the canonical profile portrait.
  const art = candidate && !candidate.hasHero ? candidate : null;
  // A device that opted in to the next games sees that game's own cover.
  const cover = studioNextCover(activityId);
  const words = WORDS[lang];
  // Kids Studio 3.0: the room the game stands in names the place and lends its host to a game without one.
  const room = studio3FlagOn() ? studio3RoomForActivity(activityId) : null;
  const voice = studioGameVoice(activityId, lang, activity?.worldId, room ? studio3Host(room).crew : undefined);
  const place = room ? studio3Copy(lang).rooms[room].title : activity ? labels.worlds[activity.worldId].title : copy.title;
  // A game opened from a 3.0 room goes Home to that room: Sneak's Home and a finish card's
  // Home use the overlay's Home action, which otherwise lands on the valley.
  const backRef = useRef(onBack); backRef.current = onBack;
  useEffect(() => {
    if (!room) return;
    const before = kidHomeNow();
    setKidHome(() => backRef.current());
    return () => setKidHome(before);
  }, [room]);
  // One intro pattern (KS3 E1): with the next games on, every game opens on the Game Cut kit's opening shot.
  // ?studioNext=0 keeps the original games and their original card.
  const gameCutIntro = studioNextFlagOn();
  // A maker opens on its own opening shot (title on the picture, the host, a tap to skip),
  // so it goes straight into play: no second title card in front of it.
  const [phase, setPhase] = useState<"intro" | "play" | "result">(() => isStudioMakerId(activityId) ? "play" : "intro");
  const fullViewRef = useRef<HTMLDivElement | null>(null);
  const [fullHeight, setFullHeight] = useState<number>();
  // Sneak's absolutely positioned scene needs a definite box. The app gives
  // it a flex viewport, but a review/embed host may have auto height, where
  // a chain of 100% heights collapses. Measure the existing app slot, or the
  // space below the host's actual header (as the maker PlayStage does).
  useLayoutEffect(() => {
    if (activityId !== "sneak" || phase !== "play") return;
    const el = fullViewRef.current;
    if (!el) return;
    const slot = el.closest<HTMLElement>("[data-kid-view]");
    const measure = () => {
      const viewport = window.innerHeight || document.documentElement.clientHeight;
      const top = el.getBoundingClientRect().top + (window.scrollY || 0);
      const height = slot ? slot.getBoundingClientRect().height : viewport - top;
      if (Number.isFinite(height) && height > 0) {
        const next = Math.max(1, Math.round(height));
        setFullHeight(previous => previous === next ? previous : next);
      }
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(slot ?? el);
    if (el.parentElement) observer?.observe(el.parentElement);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    const settle = [120, 320, 900].map(ms => setTimeout(measure, ms));
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      settle.forEach(clearTimeout);
    };
  }, [activityId, phase]);
  const [round, setRound] = useState(0);
  const [creation, setCreation] = useState<StudioCreation | undefined>();
  const complete = useRef(false);
  const activeRound = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const onComplete = useCallback((made?: StudioCreation) => {
    if (!mounted.current || complete.current || activeRound.current !== round) return;
    complete.current = true;
    setCreation(made);
    setPhase("result");
  }, [round]);
  useEffect(() => { if (phase === "result") kidSfx("finish"); }, [phase]);
  // B-GAME-18: ONE analytics event per sitting — each start or Play again of a
  // game. Sneak & Freeze counts its own sittings (it has its own Play again and
  // a second host), so it is skipped here. The game id, whether it is a replay
  // and whether a grown-up's door opened it; nothing about the child or how
  // they played. lib/gameSittings keeps a remount, a reload or a quick step
  // back into the same game inside the sitting that is already open.
  const sat = useRef(-1);
  const scope = sittingScope(user?.uid, childProfile.id);
  useEffect(() => {
    if (phase !== "play" || sat.current === round || activityId === "sneak") return;
    sat.current = round;
    if (round > 0) replayGameSitting(activityId, scope);
    else openGameSitting(activityId, scope);
  }, [phase, round, activityId, scope]);
  useEffect(() => () => { if (sat.current >= 0 && activityId !== "sneak") leaveGameSitting(activityId, scope); }, [activityId, scope]);
  const Component = STUDIO_GAME_COMPONENTS[activityId];
  const eligible = !!Component && studioActivityFits(activityId, childProfile, lang, undefined, { sneakEnabled: sneakFreezeFlagOn() });

  useEffect(() => {
    if (!eligible || phase !== 'intro') return;
    void preloadStudioActivity(activityId).catch(() => { /* Play owns retry/fallback. */ });
    // The game's room loads while its cover shows (B-KID-175).
    const scene = studioNextScene(activityId);
    if (scene) preload(scene.src480, { as: "image", imageSrcSet: scene.srcSet, imageSizes: BOP_SCENE_SIZES });
  }, [activityId, eligible, phase]);

  // A maker draws its own cover; an unavailable one keeps the plain world art.
  const maker = eligible && isStudioMakerId(activityId) ? activityId : null;
  // Intro and finish stand in the world's own room of the film, sharp (B-KID-177); play keeps the soft cover behind the mechanic.
  const environment = activity && phase !== "play" ? <div className="studio-game-view__environment studio-stage__game-room" aria-hidden="true"><StudioWorldPlate worldId={activity.worldId} priority /></div> : <div className="studio-game-view__environment" aria-hidden="true">
    {maker ? <StudioMakerCover id={maker} size="card" /> : cover ? <img src={cover.src480} srcSet={cover.srcSet} sizes="100vw" alt="" draggable={false} decoding="async" /> : art && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="100vw" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} />}
  </div>;
  if (!eligible) return <section className="studio-game-view" data-studio-game-unavailable="" dir={lang === "he" ? "rtl" : "ltr"}>
    {environment}
    <div className="studio-game-card studio-game-card--unavailable">
      <HeroAvatar size={112} mood="wave" animate={false} decorative />
      <p className="studio-game-card__instruction">{words.unavailable}</p>
      <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" onClick={onBack}>{words.back}</button>
    </div>
  </section>;

  if (phase === "play") return <div ref={fullViewRef} className={`studio-game-view studio-game-view--play${activityId === "sneak" ? " studio-game-view--full" : ""}`} data-studio-game={activityId} data-studio-phase="play" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"} style={activityId === "sneak" && fullHeight !== undefined ? { blockSize: fullHeight } : undefined}>
    {environment}
    <div className="studio-game-view__mechanic">
      <GameCompletionProvider onComplete={onComplete} replay={round}>
        <Suspense fallback={<KidStageFallback worldId={activityId} studio />}>
          <Component key={round} {...(activityId === "mimic" ? { onBack } : {})} />
        </Suspense>
      </GameCompletionProvider>
    </div>
  </div>;

  if (phase === "intro" && gameCutIntro) {
    const picture = cover ? { src: cover.src480, srcSet: cover.srcSet } : art ? { src: art.src480, srcSet: kidArtSrcSet(art), objectPosition: art.objectPosition } : null;
    return <div className="studio-game-view studio-game-view--play studio-game-view--opening" data-studio-game={activityId} data-studio-phase="intro" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="studio-game-view__mechanic">
        <StudioGameOpening activityId={activityId} lang={lang} title={copy.title} place={place} voice={voice} picture={picture} clearBar={activityId === "sneak"} onStart={() => setPhase("play")} />
      </div>
    </div>;
  }

  return <section className="studio-game-view" data-studio-game={activityId} data-studio-phase={phase} dir={lang === "he" ? "rtl" : "ltr"} aria-label={copy.title}>
    {environment}
    <div className={`studio-game-card${phase === "result" ? " studio-game-card--result" : ""}`} data-studio-created={phase === "result" ? creation?.kind : undefined}>
      <div className="studio-game-card__window" aria-hidden="true">
        {/* The finish brings the existing hero and crew into their empty world
            room. Populated game covers remain the introduction, so a baked-in
            host cannot appear a second time behind the live cast. */}
        {phase === "result" && activity ? <StudioWorldPlate worldId={activity.worldId} sizes="(min-width: 700px) 620px, 100vw" />
          : maker ? <StudioMakerCover id={maker} size="card" /> : cover ? <img src={cover.src480} srcSet={cover.srcSet} sizes="(min-width: 700px) 620px, 100vw" alt="" draggable={false} decoding="async" /> : isStudioAdventure(activityId) ? <StudioAdventureScene activityId={activityId} /> : art && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="(min-width: 700px) 620px, 100vw" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} />}
        {activity && <span className="studio-game-card__world">{labels.worlds[activity.worldId].title}</span>}
        <div className="studio-game-card__hero"><StudioPlayHero size={230} celebrate={phase === "result"} /></div>
        {phase === "result" && <StudioCrewCheer className="studio-stage__card-cheer" />}
      </div>
      {phase === "intro" ? <div className="studio-game-card__body">
        <h1 className="studio-game-card__title">{copy.title}</h1>
        {voice.beats.length > 0 ? <ol className="studio-game-beats" aria-label={voice.beatsLabel}>{voice.beats.map((beat, index) => <li key={beat} style={{ "--beat": index } as React.CSSProperties}>{beat}</li>)}</ol>
          : <p className="studio-game-card__instruction">{copy.instruction}</p>}
        <div className="studio-game-card__actions studio-game-card__intro-actions">
          <StudioGameGuide guide={voice.guide} name={voice.name} line={voice.intro} />
          <button type="button" data-studio-start="" className="studio-game-button-v2 studio-game-button-v2--primary" onClick={() => setPhase("play")}>{words.start}<ArrowRight size={22} aria-hidden="true" /></button>
        </div>
      </div> : <div className="studio-game-card__body">
        <p className="studio-game-card__kicker">{copy.title}</p>
        <h2 className="studio-game-card__title">{voice.finish}</h2>
        <StudioGameGuide guide={voice.guide} name={voice.name} line={voice.finishLine} celebrate />
        {voice.transfer && <p className="studio-game-card__transfer">{voice.transfer}</p>}
        {creation && <StudioCreationResult childId={childProfile.id} creation={creation} />}
        {/* Remains mounted while the owner-scoped ledger hydrates/queues writes.
            The single canonical portrait is already in the environment window. */}
        <div className="studio-game-card__keepsake"><KidFinishMoment childId={childProfile.id} kind="world" refId={activityId} lang={lang} hero={false} /></div>
        <div className="studio-game-card__actions">
          <button type="button" data-studio-replay="" className="studio-game-button-v2" onClick={() => { complete.current = false; activeRound.current += 1; setRound(activeRound.current); setPhase("play"); }}><RotateCcw size={20} aria-hidden="true" />{words.again}</button>
          <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" onClick={onBack}>{words.back}<ArrowRight size={22} aria-hidden="true" /></button>
        </div>
      </div>}
    </div>
  </section>;
}

/** Authored mimic prompts without capture or grading. A pass never describes
 * ability; passing every prompt offers another try without awarding play. */
export function CameraFreeMimic({ onBack }: { onBack?: () => void } = {}) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const words = WORDS[lang];
  const copy = studioCopy(lang).activities.mimic;
  const pack = localizedMimicPacks(t).find(item => item.id === "silly-faces")!;
  const [step, setStep] = useState(0);
  const counted = useRef(false);
  const tried = useRef(false);
  const replay = () => { counted.current = false; tried.current = false; setStep(0); };
  const advance = (didTry: boolean) => {
    if (didTry) tried.current = true;
    if (step + 1 === pack.prompts.length && tried.current && !counted.current) { counted.current = true; noteKidActivity(); }
    setStep(Math.min(step + 1, pack.prompts.length));
  };
  return <GameShell worldId="mimic" title={copy.title} instruction={copy.instruction} progress={{ index: step, total: pack.prompts.length }}>
    {step >= pack.prompts.length ? tried.current
      ? <GameFinish title={words.mimicDone} onPlayAgain={replay} playAgainLabel={words.again} homeLabel={words.back} />
      : <div className="studio-game-mimic" data-mimic-passed="">
        <Waves size={64} aria-hidden="true" style={{ margin: "auto" }} />
        <p className="kid-type-say">{words.mimicPassed}</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginBlockStart: 24 }}>
          <button type="button" data-mimic-replay="" className="studio-game-button-v2" onClick={replay}>{words.again}</button>
          {onBack && <button type="button" className="studio-game-button-v2" onClick={onBack}>{words.back}</button>}
        </div>
      </div>
      : <div className="studio-game-mimic" data-mimic-prompt={pack.prompts[step].id}>
        <span aria-hidden="true" style={{ fontSize: 80 }}>{pack.prompts[step].emoji}</span>
        <h2 className="kid-type-title">{pack.prompts[step].title}</h2>
        <p className="kid-type-say">{pack.prompts[step].instruction}</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginBlockStart: 24 }}>
          <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" onClick={() => advance(true)}>{words.tried}</button>
          <button type="button" className="studio-game-button-v2" onClick={() => advance(false)}>{words.skip}</button>
        </div>
      </div>}
  </GameShell>;
}
export default StudioGame;
