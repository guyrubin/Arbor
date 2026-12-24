import { isHorizon } from "./games/horizon/catalogue";
import { STUDIO_ACTIVITY_LOADERS, preloadStudioActivity } from '../kidPrefetch';
import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Waves } from "lucide-react";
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
import { FeltConfetti, StudioCrewCheer, StudioWorldPlate } from "./StudioStage";
import { FeltStep } from "./games/makers/play/PlayActs";
import { studioCopy } from "./studioCopy";
import { studioGameVoice } from "./studioGameVoice";
import { StudioGameGuide } from "./StudioGameGuide";
import "./studioGame.css";
import { StudioAdventureScene, isStudioAdventure } from './StudioAdventureScene';
import { StudioPlayHero } from './StudioPlayHero';
import { StudioCreationResult } from './StudioCreationResult';
import type { StudioCreation } from './studioCreations';
import { StudioGameOpening, studioOpeningLines } from './StudioGameOpening';
import { studioNextFlagOn } from './studioNextFlag';
import { StudioPlaceContext, StudioResumeContext } from './studioPlace';
import { peekStudio3Resume, spendStudio3Resume } from './studio3/studio3Continue';
import { STUDIO3_OPEN_FELT, STUDIO3_ROOM_PLATES, STUDIO3_VALLEY, studio3Host, type Studio3RoomId } from '../../../lib/studio3Art';
import type { StagePropId } from './studio3/storyStageModel';
import { StageDoorContext, StageHandoffContext, type StageDoor } from './studio3/stageHandoff';
import type { StudioOriginWords } from './studio3/studio3Origin';
import { useGameVoice } from '../game/useGameVoice';
import { StudioGameBackContext, useStudioGameBack } from './studioGameBack';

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
  skyshift: lazy(STUDIO_ACTIVITY_LOADERS.skyshift),
  "flip-fever": lazy(STUDIO_ACTIVITY_LOADERS["flip-fever"]),
  "echo-heist": lazy(STUDIO_ACTIVITY_LOADERS["echo-heist"]),
  memory: MemoryMatch, feelings: FeelingsDetective, mimic: CameraFreeMimic,
  pattern: SequenceQuest, beat: RhythmHero, sneak: SneakFreeze,
  "find-pep-chock": lazy(STUDIO_ACTIVITY_LOADERS["find-pep-chock"]),
  "calm-builder": CalmBuilder, puzzle: PuzzlePlanet, "sound-explorer": SoundExplorer,
  "mend-bowl": MendBowl, "stitch-garden": StitchGarden, "paper-boat": PaperBoat,
  "season-dial": SeasonDial, "crank-works": CrankWorks, "windup-race": WindupRace,
  "clay-theatre": ClayTheatre, "bottle-lab": BottleLab, "ice-age-friend": IceAgeFriend,
  "tiny-builders": TinyBuilders, "fox-trail": FoxTrail, "maker-desk": MakerDesk,
};
const WORDS = {
  en: { start: "Let's play", back: "Back to the world", again: "Play again", unavailable: "Let's choose something else together.", tried: "I tried it", skip: "Try another", mimicDone: "You made those faces your own", mimicPassed: "You can try a face whenever you’re ready" },
  he: { start: "בואו נשחק", back: "בחזרה לעולם", again: "לשחק שוב", unavailable: "אפשר לבחור משהו אחר יחד.", tried: "ניסיתי", skip: "ננסה עוד אחת", mimicDone: "ניסינו את ההבעות בדרך שלנו", mimicPassed: "אפשר לנסות הבעה כשמתחשק" },
};
/** Kids Studio 3.0 (Stream C): the room plate stands in for the world plate when the game came from a room. */
function Studio3RoomPlate({ room, sizes, priority = false }: { room: Studio3RoomId; sizes: string; priority?: boolean }) {
  const plate = STUDIO3_ROOM_PLATES[room];
  return <img className="studio-stage__plate" data-studio3-plate={room} src={plate.src800} srcSet={`${plate.src800} 800w, ${plate.srcLarge} ${plate.largeWidth}w`} sizes={sizes}
    style={{ objectPosition: "50% 62%" }} alt="" draggable={false} decoding="async" fetchPriority={priority ? "high" : undefined} />;
}

interface StudioGameProps {
  activityId: StudioActivityId;
  onBack: () => void;
  /** Kids Studio 3.0: where the child came from (studio3/studio3Origin). It names the finish card's
   *  kicker, picture and Back button. Absent on the legacy home, which keeps its world wording. */
  origin?: StudioOriginWords;
  /** KS-05: Clay Theatre opened by Story Stage's "Make a puppet" stands the placed props on its set. */
  stageProps?: readonly StagePropId[];
  /** KS-05 joins (A2-09): the game's door onto Story Stage (the Paper Boat's "Play this moment",
   *  Story Theater's scene hand-over). Absent where the join does not apply. */
  stageDoor?: StageDoor;
}

/** Owner, child and activity changes retire the old play session immediately. */
export function StudioGame({ activityId, onBack, origin, stageProps, stageDoor }: StudioGameProps) {
  const { childProfile } = useArbor();
  const { user } = useAuth();
  return <StudioGameSession key={JSON.stringify([user?.uid ?? "local", childProfile.id, activityId])} activityId={activityId} onBack={onBack} origin={origin} stageProps={stageProps} stageDoor={stageDoor} />;
}

export function StudioGameSession({ activityId, onBack, origin, stageProps, stageDoor }: StudioGameProps) {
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
    : ["river-rescue", "feelings-forest", "rhythm-garden", "find-pep-chock"].includes(activityId) ? `world.${activityId}.tile` as Parameters<typeof kidArt>[1]
    : `studio.portal.${activity.worldId}`) : null;
  // Only neutral environments belong behind the canonical profile portrait.
  const art = candidate && !candidate.hasHero ? candidate : null;
  // A device that opted in to the next games sees that game's own cover.
  const cover = studioNextCover(activityId);
  const words = WORDS[lang];
  // One place model: with an origin, the finish names that place; the legacy home keeps "Back to the world".
  const backLabel = origin?.back ?? words.back;
  const placeName = origin ? origin.name : activity ? labels.worlds[activity.worldId].title : null;
  const roomPlate = origin?.room ?? null;
  // Only a real place wears a name on the finish; "All games" is a list, not somewhere the child stood.
  const finishPlace = origin && !roomPlate ? null : placeName;
  // Kids Studio 3.0: the room the game was opened from lends its host to a game without one.
  const voice = studioGameVoice(activityId, lang, activity?.worldId, roomPlate ? studio3Host(roomPlate).crew : undefined);
  // A game opened from a 3.0 room goes Home to that room: Sneak's Home and a finish card's
  // Home use the overlay's Home action, which otherwise lands on the valley.
  const backRef = useRef(onBack); backRef.current = onBack;
  useEffect(() => {
    if (!roomPlate) return;
    const before = kidHomeNow();
    setKidHome(() => backRef.current());
    return () => setKidHome(before);
  }, [roomPlate]);
  // One intro pattern (KS3 E1): with the next games on, every game opens on the Game Cut kit's opening shot.
  // ?studioNext=0 keeps the original games and their original card.
  const gameCutIntro = studioNextFlagOn();
  // A maker opens on its own opening shot (title on the picture, the host, a tap to skip),
  // so it goes straight into play: no second title card in front of it.
  // KS3-H-2: "Continue my creation" also skips the intro, so the reopen control is the first thing shown.
  // Read while rendering, spent once mounted: a first render thrown away before it commits (a
  // suspended mount re-runs the initializers) must not use the hint up.
  const [resume] = useState(() => peekStudio3Resume(activityId));
  useEffect(() => { if (resume) spendStudio3Resume(); }, [resume]);
  const [phase, setPhase] = useState<"intro" | "play" | "result">(() => isHorizon(activityId) || isStudioMakerId(activityId) || resume ? "play" : "intro");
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
  // KS3-I B2: the finish is heard, once per finish, after the finish sound: what the
  // child did (the title) and the host's own last line.
  // KS3-I B2: the opening is heard on both homes. The cut opening (StudioGameOpening) speaks
  // for itself; the card introduction says the same queue (instruction, then the beats).
  useGameVoice({ childId: childProfile.id, lang, text: studioOpeningLines(voice), cueKey: `opening:${activityId}:${round}`, enabled: phase === "intro" && !gameCutIntro });
  useGameVoice({ childId: childProfile.id, lang, text: [voice.finish, voice.finishLine], cueKey: `result:${round}`, enabled: phase === "result" });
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
    // A child can linger on the intro or leave without playing. Warm just
    // the selected responsive image without promising an immediate paint.
    if (scene && typeof Image !== "undefined") {
      const room = new Image();
      room.sizes = BOP_SCENE_SIZES;
      room.srcset = scene.srcSet;
      room.src = scene.src480;
    }
  }, [activityId, eligible, phase]);

  // A maker draws its own cover; an unavailable one keeps the plain world art.
  const maker = eligible && isStudioMakerId(activityId) ? activityId : null;
  // Intro and finish stand in the world's own room of the film, sharp (B-KID-177); play keeps the soft cover behind the mechanic.
  const environment = activity && phase !== "play" ? <div className="studio-game-view__environment studio-stage__game-room" aria-hidden="true">{roomPlate ? <Studio3RoomPlate room={roomPlate} sizes="100vw" priority /> : <StudioWorldPlate worldId={activity.worldId} priority />}</div> : <div className="studio-game-view__environment" aria-hidden="true">
    {maker ? <StudioMakerCover id={maker} size="card" /> : cover ? <img src={cover.src480} srcSet={cover.srcSet} sizes="100vw" alt="" draggable={false} decoding="async" /> : art && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="100vw" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} />}
  </div>;
  if (!eligible) return <section className="studio-game-view" data-studio-game-unavailable="" dir={lang === "he" ? "rtl" : "ltr"}>
    {environment}
    <div className="studio-game-card studio-game-card--unavailable">
      <HeroAvatar size={112} mood="wave" animate={false} decorative />
      <p className="studio-game-card__instruction">{words.unavailable}</p>
      <button type="button" className="studio-game-button-v2 studio-game-button-v2--primary" onClick={onBack}>{backLabel}</button>
    </div>
  </section>;

  if (phase === "play") return <div ref={fullViewRef} className={`studio-game-view studio-game-view--play${activityId === "sneak" ? " studio-game-view--full" : ""}`} data-studio-game={activityId} data-studio-phase="play" role="region" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"} style={activityId === "sneak" && fullHeight !== undefined ? { blockSize: fullHeight } : undefined}>
    {!isHorizon(activityId) && environment}
    <div className="studio-game-view__mechanic">
      <GameCompletionProvider onComplete={onComplete} replay={round}>
        <StudioPlaceContext.Provider value={roomPlate && origin ? origin.name : null}>
          {/* KS3-I B8: an ending the game draws itself names the place its Home returns to. */}
          <StudioGameBackContext.Provider value={roomPlate && origin ? origin.back : null}>
          <Suspense fallback={<KidStageFallback worldId={activityId} studio />}>
            <StudioResumeContext.Provider value={resume && round === 0}>
              <StageHandoffContext.Provider value={activityId === "clay-theatre" && stageProps?.length ? stageProps : null}>
                <StageDoorContext.Provider value={stageDoor ?? null}>
                  <Component key={round} {...(activityId === "mimic" || isHorizon(activityId) ? { onBack } : {})} />
                </StageDoorContext.Provider>
              </StageHandoffContext.Provider>
            </StudioResumeContext.Provider>
          </Suspense>
          </StudioGameBackContext.Provider>
        </StudioPlaceContext.Provider>
      </GameCompletionProvider>
    </div>
  </div>;

  if (phase === "intro" && gameCutIntro) {
    const picture = cover ? { src: cover.src480, srcSet: cover.srcSet } : art ? { src: art.src480, srcSet: kidArtSrcSet(art), objectPosition: art.objectPosition } : null;
    return <div className="studio-game-view studio-game-view--play studio-game-view--opening" data-studio-game={activityId} data-studio-phase="intro" role="region" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="studio-game-view__mechanic">
        <StudioGameOpening activityId={activityId} lang={lang} title={copy.title} room={roomPlate ? placeName : null} voice={voice} picture={picture} hostInPicture={!!cover || (!!art && isStudioCoverId(activityId))} clearBar={activityId === "sneak"} onStart={() => setPhase("play")} />
      </div>
    </div>;
  }

  const resultActions = studioResultActions({ again: words.again, back: backLabel, onAgain: () => { complete.current = false; activeRound.current += 1; setRound(activeRound.current); setPhase("play"); }, onBack, backPicture: roomPlate ? STUDIO3_ROOM_PLATES[roomPlate].src800 : undefined });
  return <section className="studio-game-view" data-studio-game={activityId} data-studio-phase={phase} dir={lang === "he" ? "rtl" : "ltr"} aria-label={copy.title}
    style={{ "--felt-cloth": `url("${STUDIO3_OPEN_FELT.cloth}")` } as React.CSSProperties}>
    {environment}
    {phase === "result" && <FeltConfetti key={round} />}
    <div className={`studio-game-card${phase === "result" ? " studio-game-card--result" : ""}`} data-studio-created={phase === "result" ? creation?.kind : undefined}>
      <div className="studio-game-card__window" aria-hidden="true">
        {/* The finish brings the existing hero and crew into their empty world
            room. Populated game covers remain the introduction, so a baked-in
            host cannot appear a second time behind the live cast. */}
        {phase === "result" && activity ? roomPlate ? <Studio3RoomPlate room={roomPlate} sizes="(min-width: 700px) 620px, 100vw" /> : <StudioWorldPlate worldId={activity.worldId} sizes="(min-width: 700px) 620px, 100vw" />
          : maker ? <StudioMakerCover id={maker} size="card" /> : cover ? <img src={cover.src480} srcSet={cover.srcSet} sizes="(min-width: 700px) 620px, 100vw" alt="" draggable={false} decoding="async" /> : isStudioAdventure(activityId) ? <StudioAdventureScene activityId={activityId} /> : art && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="(min-width: 700px) 620px, 100vw" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} />}
        {finishPlace && <span className="studio-game-card__world" data-studio-place="">{finishPlace}</span>}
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
        <h2 className="studio-game-card__title" aria-live="polite">{voice.finish}</h2>
        {/* KS3-I B8: one position on both homes: the two choices sit under the title, so the
            way back is above the fold at 390x844 (primary first on a phone, studioGame.css). */}
        {resultActions}
        <StudioGameGuide guide={voice.guide} name={voice.name} line={voice.finishLine} celebrate />
        {voice.transfer && <p className="studio-game-card__transfer">{voice.transfer}</p>}
        {creation && <StudioCreationResult childId={childProfile.id} creation={creation} />}
        {/* Remains mounted while the owner-scoped ledger hydrates/queues writes.
            The single canonical portrait is already in the environment window. */}
        <div className="studio-game-card__keepsake"><KidFinishMoment childId={childProfile.id} kind="world" refId={activityId} lang={lang} hero={false} /></div>
      </div>}
    </div>
  </section>;
}

/** KS3-I B8: the ONE pair of result choices: Play again, then the way back (the primary).
 *  Each is a picture with its words: felt arrows for again, and the very place Back leads to.
 *  DOM order stays again → back; a phone shows the primary first (studioGame.css). */
export function studioResultActions({ again, back, onAgain, onBack, backPicture = STUDIO3_VALLEY.day.wide800, againData = { "data-studio-replay": "" } }: { again: string; back: string; onAgain: () => void; onBack?: () => void; backPicture?: string; againData?: Readonly<Record<`data-${string}`, string>> }) {
  return <div className="studio-game-card__actions studio-game-card__result-actions">
    <button type="button" {...againData} className="studio-game-button-v2" onClick={onAgain}>{again}<FeltStep picture="turn" className="studio-result-picture" /></button>
    {onBack && <button type="button" data-studio-back="" className="studio-game-button-v2 studio-game-button-v2--primary" onClick={onBack}>{back}<img className="studio-result-picture" src={backPicture} alt="" draggable={false} decoding="async" /></button>}
  </div>;
}

/** Authored mimic prompts without capture or grading. A pass never describes
 * ability; passing every prompt offers another try without awarding play. */
export function CameraFreeMimic({ onBack }: { onBack?: () => void } = {}) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const words = WORDS[lang];
  const copy = studioCopy(lang).activities.mimic;
  const pack = localizedMimicPacks(t).find(item => item.id === "silly-faces")!;
  const backTo = useStudioGameBack();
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
      ? <GameFinish title={words.mimicDone} onPlayAgain={replay} playAgainLabel={words.again} homeLabel={backTo ?? words.back} />
      // KS3-I B8: passing every face ends on the shared result card (no award: nothing was tried).
      : <div className="studio-game-card studio-game-card--result" data-mimic-passed="">
        <div className="studio-game-card__body">
          <Waves size={64} aria-hidden="true" style={{ margin: "auto", display: "block" }} />
          <h2 className="studio-game-card__title">{words.mimicPassed}</h2>
          {studioResultActions({ again: words.again, back: backTo ?? words.back, onAgain: replay, onBack, againData: { "data-mimic-replay": "" } })}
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
