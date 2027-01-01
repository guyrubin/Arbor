import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Check, Heart, Flag, Sparkle, Undo2 } from "lucide-react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { knownAgeMonthsOf } from "../../../../lib/age/forChild";
import { STUDIO3_CAST, STUDIO3_GARAGE } from "../../../../lib/studio3Art";
import { studio3CastCopy } from "./studio3CastCopy";
import { kidSfx } from "../../audio/kidAudio";
import { kidMusicPlay, kidMusicStop } from "../../audio/kidMusic";
import { createKidSoundBank, type KidSoundBank } from "../../audio/kidSoundBank";
import { GARAGE_OUTCOME_SFX, GARAGE_SFX, GARAGE_SPOT_SFX, GARAGE_SPRING_SFX, STUDIO3_SFX_BASE } from "./studio3Sfx";
import { prefersReducedMotion } from "../../hero/HeroFigure";
import {
  GARAGE_ADDONS, GARAGE_ADDONS_YOUNG, GARAGE_RUN_MS, GARAGE_START, GARAGE_WHEELS,
  garageMissionDone, garageOutcome, nextWinds, readGarageDraft, writeGarageDraft, type GarageBuild, type GarageOutcome,
} from "./garageRules";
import { studio3Copy } from "./studio3Copy";
import { useGameVoice } from "../../game/useGameVoice";
import { onGamePiecePointerDown } from "../../game/gamePiece";
import { garageDriveOffered, garageDriveOlder } from "../missions/garage/garageDriveRules";
import { garageDriveCopy } from "../missions/garage/garageDriveCopy";
import "../studioBase.css";
import "./studio3.css";
import "./garageControls.css";
import { trials, trialMet, trialRepair, trialWords, type GarageTrial } from "./garageTrials";
import { GarageRover } from "./garageRover";
import { GarageShelf, shelfWords } from "./garageShelf";
import { readGarageFavorite } from "./garageCollection";
import { GarageTrace, TrialCar } from "./GarageTrace";

/** Wave 4: the build drives the real Wind-up Racer (missions/garage), loaded only when opened. */
const GarageDrive = lazy(() => import("../missions/garage/GarageDrive"));

export { GarageRover } from "./garageRover";

/** G1 (GC beats 1 and 5): the garage plate's own things to touch. Zones on the shipped plate
 *  (no new art), in % of the picture: x is the centre, y the foot line (Studio3Room's convention).
 *  Each reacts at once (the room spots' ping and animation) and says its own line; none navigates.
 *  Kept off the rover, the mission line and the guide's corner. */
export type GarageSpotKey = "rollDoor" | "skyWindow" | "hangingPlant" | "toolBoard" | "partBins" | "benchDrawer";
export interface GarageSpot { key: GarageSpotKey; x: number; y: number; w: number; h: number; reaction: "wobble" | "glow" | "bounce" }
export const GARAGE_SPOTS: readonly GarageSpot[] = [
  { key: "rollDoor", x: 27, y: 46, w: 20, h: 30, reaction: "glow" },
  { key: "skyWindow", x: 51, y: 44, w: 7, h: 20, reaction: "glow" },
  { key: "hangingPlant", x: 58.5, y: 31, w: 7, h: 15, reaction: "glow" },
  { key: "toolBoard", x: 74, y: 41, w: 24, h: 16, reaction: "glow" },
  { key: "partBins", x: 66, y: 51, w: 9, h: 9, reaction: "glow" },
  { key: "benchDrawer", x: 57.2, y: 64, w: 10, h: 10, reaction: "glow" },
];

/** GC beat 5: the bench drawer's one comic secret. The first touch rattles; the second opens it
 *  and a spare spring winds the rover all the way (an ordinary build change, so Undo takes it
 *  back); after that only an old sock is left. Nothing is kept, counted or bought. */
export type GarageDrawerBeat = "rattle" | "spring" | "sock";
export function garageDrawerBeat(taps: number): GarageDrawerBeat {
  return taps <= 0 ? "rattle" : taps === 1 ? "spring" : "sock";
}

export interface ChaosGarageProps {
  onBack: () => void;
  /** Stream C: "Back to <the place the garage was opened from>"; defaults to the Toybox line. */
  backLabel?: string;
  /** The Toybox ball's secret arrives with bouncy wheels already fitted. */
  secret?: boolean;
}

type Phase = "build" | "ready" | "driving" | "done" | "track";

/** KS-03/04 Chaos Garage + Chaos Run: build (wheels × wind × add-on, one Undo), test at once
 *  on a side-scrolling course with a following camera, see one funny, honest result and one
 *  tip, then Try again (parts kept). The opt-in toy shelf keeps only parts on this device. */
export default function ChaosGarage({ onBack, backLabel, secret = false }: ChaosGarageProps) {
  const { childProfile } = useArbor();
  return <GarageBench key={childProfile.id} childProfile={childProfile} onBack={onBack} backLabel={backLabel} secret={secret} />;
}

function GarageBench({ childProfile, onBack, backLabel, secret }: ChaosGarageProps & { childProfile: ReturnType<typeof useArbor>["childProfile"] }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang).garage;
  const months = knownAgeMonthsOf(childProfile);
  const young = months !== null && months < 60;
  const lab = months !== null && months >= 108;
  const words = trialWords[lang];
  const [trial, setTrial] = useState<GarageTrial>(lab ? "flag" : "free");
  const [unlocked, setUnlocked] = useState(false);
  const [shelf, setShelf] = useState(false);
  const openShelf = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (!shelf && returning.current) { returning.current = false; openShelf.current?.focus({ preventScroll: true }); }
  }, [shelf]);
  const challenge = lab || (!young && unlocked && trial !== "free");
  // Only in this open garage. The existing per-child build draft is unchanged.
  const [previous, setPrevious] = useState<GarageBuild | null>(null);
  const addons = young ? GARAGE_ADDONS_YOUNG : GARAGE_ADDONS;
  const [build, setBuild] = useState<GarageBuild>(() => {
    // The ball's secret is a fresh car with bouncy wheels; any other open picks up this tab's build.
    if (secret) return { ...GARAGE_START, wheels: "bouncy" };
    const draft = readGarageDraft(childProfile.id);
    return draft && (!young || GARAGE_ADDONS_YOUNG.includes(draft.addon)) ? draft : readGarageFavorite(childProfile.id, young) ?? GARAGE_START;
  });
  useEffect(() => { writeGarageDraft(childProfile.id, build); }, [childProfile.id, build]);
  const [history, setHistory] = useState<GarageBuild[]>([]);
  const [phase, setPhase] = useState<Phase>("build");
  const [changed, setChanged] = useState(0);
  // G1: what the guide says after a garage object is touched (the build's tip otherwise).
  const [say, setSay] = useState<string | null>(null);
  const [poke, setPoke] = useState<{ key: GarageSpotKey; n: number } | null>(null);
  const pokes = useRef<Partial<Record<GarageSpotKey, number>>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The history depth the drawer's spring sits at: an Undo below it puts the spring back and shuts the drawer.
  const springDepth = useRef<number | null>(null);
  // Objects the stage's crop of the plate hides (phones): not drawn, focused or announced.
  const stage = useRef<HTMLDivElement | null>(null);
  const [offstage, setOffstage] = useState<readonly GarageSpotKey[]>([]);
  const outcome: GarageOutcome = useMemo(() => garageOutcome(build), [build]);
  // Season v52 (Guy, 5 Dec): Bebe and GobGob are the pit crew. A tap makes one hop and give a
  // building tip through the guide's bubble; both cheer on the run's result.
  const castCopy = studio3CastCopy(lang);
  const [crewHop, setCrewHop] = useState<{ who: "bebe" | "gobgob"; n: number } | null>(null);
  const crewTaps = useRef<Record<string, number>>({});
  const crewTalk = (who: "bebe" | "gobgob") => {
    const lines = castCopy.garage.build[who] ?? [];
    const tap = crewTaps.current[who] ?? 0;
    crewTaps.current[who] = tap + 1;
    setCrewHop({ who, n: (crewHop?.n ?? 0) + 1 });
    if (who === "bebe" && repair && tap % 2 === 0) {
      setSay(repair.hint);
      return;
    }
    if (lines.length) setSay(`${castCopy.names[who]}: ${lines[tap % lines.length]}`);
  };
  // KS3-I B3: the run's honest result is heard once it lands (title, then its line).
  const heard = copy.result[outcome];
  const met = challenge && trialMet(trial, build);
  const repair = challenge ? trialRepair(trial, build, lang) : null;
  const verdict = met ? words.done : repair?.hint ?? "";
  const explanation = met ? words[trial === "flag" ? "flagWin" : trial === "loop" ? "loopWin" : "bounceWin"] : repair?.cause ?? heard.line;
  const line = verdict ? explanation + " " + verdict : explanation;
  useGameVoice({ childId: childProfile.id, lang, text: [repair?.title ?? heard.title, line], cueKey: `run:${outcome}`, enabled: phase === "done" });

  // B-KID-180: the wind-up ratchet and the landing foley (file sound bank, one per mount).
  const bank = useRef<KidSoundBank | null>(null);
  useEffect(() => {
    const b = createKidSoundBank({ base: STUDIO3_SFX_BASE, lang, foley: GARAGE_SFX });
    bank.current = b;
    void b.load();
    return () => { b.dispose(); if (bank.current === b) bank.current = null; };
  }, [lang]);
  useEffect(() => {
    const el = stage.current;
    if (phase !== "build" || !el) return;
    const measure = () => {
      // What is on screen: the stage's box inside the window. An object counts when at least a
      // 44 px square of it can be seen and touched (the tray's height changes the crop).
      const box = el.getBoundingClientRect(), page = document.documentElement, least = 44;
      const x0 = Math.max(box.left, 0), x1 = Math.min(box.right, page.clientWidth);
      const y0 = Math.max(box.top, 0), y1 = Math.min(box.bottom, page.clientHeight);
      const hidden = GARAGE_SPOTS.filter((s) => {
        const b = el.querySelector(`[data-studio3-garage-spot="${s.key}"]`)?.getBoundingClientRect();
        if (!b) return false;
        return Math.min(b.right, x1) - Math.max(b.left, x0) < least || Math.min(b.bottom, y1) - Math.max(b.top, y0) < least;
      }).map((s) => s.key);
      setOffstage((prev) => prev.join() === hidden.join() ? prev : hidden);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The stage spans the window's width, so it also resizes when the window does.
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);
  // B-KID-180: the garage keeps the toybox's workshop loop (unbroken across the door).
  // On the big track the racer brings its own sound: the workshop loop rests until the garage is back.
  const onTrack = phase === "track";
  useEffect(() => {
    if (onTrack) return;
    kidMusicPlay("workshop");
    return () => kidMusicStop();
  }, [onTrack]);
  const trackOffered = useMemo(() => garageDriveOffered(childProfile, lang), [childProfile, lang]);
  useEffect(() => {
    if (!changed) return;
    const id = setTimeout(() => setChanged(0), 450);
    return () => clearTimeout(id);
  }, [changed]);
  useEffect(() => {
    if (!poke) return;
    const id = setTimeout(() => setPoke(null), 1100);
    return () => clearTimeout(id);
  }, [poke]);
  useEffect(() => {
    if (phase !== "driving") return;
    const id = setTimeout(() => {
      setPhase("done");
      const landing = GARAGE_OUTCOME_SFX[outcome];
      if (landing) bank.current?.play(landing);
      if (challenge) kidSfx(trial === "free" ? "tap" : met ? "correct" : "tryAgain");
      else kidSfx(garageMissionDone(outcome) ? "correct" : "tryAgain");
    }, prefersReducedMotion() ? 150 : GARAGE_RUN_MS[outcome]);
    return () => clearTimeout(id);
  }, [phase, outcome, challenge, trial, met]);

  const change = (next: GarageBuild, source: "part" | "spring" = "part") => {
    if (next.wheels === build.wheels && next.winds === build.winds && next.addon === build.addon) return;
    bank.current?.unlock();
    // The drawer spring has already sounded. The manual crank gets one ratchet.
    if (source !== "spring" && next.winds !== build.winds) bank.current?.play("ratchet");
    setHistory((h) => [...h, build]);
    setBuild(next);
    setChanged((n) => n + 1);
    const who = next.wheels !== build.wheels ? "bebe" : "gobgob";
    setCrewHop(previous => ({ who, n: (previous?.n ?? 0) + 1 }));
    setSay(challenge ? trialRepair(trial, next, lang)?.hint ?? copy.tip[garageOutcome(next)] : null);
  };
  const touch = (spot: GarageSpot) => {
    const tap = pokes.current[spot.key] ?? 0;
    pokes.current[spot.key] = tap + 1;
    bank.current?.unlock();
    setPoke({ key: spot.key, n: (poke?.n ?? 0) + 1 });
    if (spot.key === "benchDrawer") {
      const beat = garageDrawerBeat(tap);
      if (beat === "spring") {
        setDrawerOpen(true);
        bank.current?.play(GARAGE_SPRING_SFX);
        if (build.winds < 3) { springDepth.current = history.length + 1; change({ ...build, winds: 3 }, "spring"); }
      } else bank.current?.play(GARAGE_SPOT_SFX.benchDrawer);
      setSay(copy.drawer[beat]);
      return;
    }
    const sfx = GARAGE_SPOT_SFX[spot.key];
    if (sfx) bank.current?.play(sfx);
    const lines = copy.spotLines[spot.key];
    setSay(lines[tap % lines.length]);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    // Undoing the drawer's spring puts it back: the drawer shuts and its next touch gives it again.
    if (springDepth.current !== null && history.length <= springDepth.current) {
      springDepth.current = null;
      pokes.current.benchDrawer = 1;
      setDrawerOpen(false);
    }
    setHistory((h) => h.slice(0, -1));
    setBuild(last);
    setChanged((n) => n + 1);
    setSay(null);
  };

  if (phase === "track") {
    // A part changed on the track comes back to the bench as an ordinary build change (Undo takes it back).
    const fromTrack = (next: GarageBuild) => {
      if (next.wheels === build.wheels && next.winds === build.winds && next.addon === build.addon) return;
      setHistory((h) => [...h, build]);
      setBuild(next);
    };
    return <Suspense fallback={null}><GarageDrive child={childProfile} lang={lang} build={build} older={garageDriveOlder(childProfile)} onBuild={fromTrack} onLeave={() => setPhase("build")} /></Suspense>;
  }

  if (phase !== "build") {
    const result = copy.result[outcome];
    return <section className="studio-v2 s3-run" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-run={phase} data-trial={challenge ? trial : undefined} onPointerDownCapture={onGamePiecePointerDown}>
      <div className="s3-course" data-outcome={phase === "ready" ? undefined : outcome} data-settled={phase === "done"}>
        <div className="s3-course__shake">
          <div className="s3-course__world">
            <img src={STUDIO3_GARAGE.course.src} srcSet={`${STUDIO3_GARAGE.course.src1000} 1000w, ${STUDIO3_GARAGE.course.src} 2000w`} sizes="200vw" alt="" draggable={false} decoding="async" />
            {challenge && trial !== "free" && <span className="s3-trial-marker" data-goal={trial} aria-hidden="true"><i /><i /></span>}
            {challenge ? <TrialCar build={build} phase={phase}>
              <GarageRover build={build} driving={phase === "driving"} alt={copy.carAlt} />
            </TrialCar> : <span className="s3-racer"><GarageRover build={build} driving={phase === "driving"} alt={copy.carAlt} /></span>}
            <span className="s3-fx s3-fx--dust" /><span className="s3-fx s3-fx--drop" />
          </div>
        </div>
      </div>
      {phase === "ready" && <div className="s3-run__go"><p className="s3-say">{copy.ready}</p><button type="button" className="studio-v2__action-button" data-studio3-go="" onClick={() => setPhase("driving")}>{copy.go}</button></div>}
      {phase === "done" && <div className="s3-result" role="status" data-studio3-outcome={outcome}>
        <div className="s3-result__head">{!repair && <span className="s3-result__crew" aria-hidden="true" data-studio3-crew-cheer=""><img src={STUDIO3_CAST.bebe.src360} alt="" draggable={false} /><img src={STUDIO3_CAST.gobgob.src360} alt="" draggable={false} /></span>}<h2>{repair?.title ?? result.title}</h2></div>
        <p>{explanation}</p>
        {challenge && <>
          <GarageTrace build={build} previous={previous} lang={lang} />
          {verdict && <p className="s3-mission" data-done={met} data-trial-result={trial}>{verdict}</p>}
        </>}
        {!challenge && !young && garageMissionDone(outcome) && <p className="s3-mission" data-done="true"><i aria-hidden="true" />{copy.missionDone}</p>}
        <div className="s3-result__actions">
          <button type="button" className="studio-v2__action-button" data-studio3-again="" onClick={() => {
            if (challenge) setPrevious(build);
            if (!young && !lab && garageMissionDone(outcome)) setUnlocked(true);
            setPhase("build"); }}>{copy.tryAgain}</button>
          <button type="button" className="s3-tray__undo" onClick={onBack} data-studio3-garage-back="">{backLabel ?? copy.backToRoom}</button>
        </div>
      </div>}
    </section>;
  }

  return <section className="studio-v2 s3-garage" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-garage="" data-young={young} onPointerDownCapture={onGamePiecePointerDown}>
    <div className="s3-garage__stage" ref={stage}>
      <div className="s3-garage__plate" dir="ltr">
        <img src={STUDIO3_GARAGE.plate.src800} srcSet={`${STUDIO3_GARAGE.plate.src800} 800w, ${STUDIO3_GARAGE.plate.srcLarge} ${STUDIO3_GARAGE.plate.largeWidth}w`} sizes="(max-width: 640px) 200vw, 120vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
        {/* G1: the picture's own objects, on a box with the picture's shape (the plate crops it like cover). */}
        <div className="s3-garage__map">
          {GARAGE_SPOTS.map((s) => { const off = offstage.includes(s.key); return <button key={s.key} type="button" className="s3-spot" data-zone="" data-studio3-garage-spot={s.key} data-kid-material-sound={GARAGE_SPOT_SFX[s.key] ? "" : undefined}
            data-offstage={off || undefined} tabIndex={off ? -1 : undefined} aria-hidden={off || undefined}
            data-react={poke?.key === s.key ? s.reaction : undefined} data-open={s.key === "benchDrawer" ? drawerOpen : undefined}
            aria-label={copy.spotNames[s.key]} onClick={() => touch(s)}
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%` }}>
            {poke?.key === s.key && <span className="s3-ping" key={poke.n} aria-hidden="true"><Sparkle size={18} /></span>}
          </button>; })}
        </div>
        <span className="s3-garage__car" data-changed={changed > 0}><GarageRover build={build} alt={copy.carAlt} /></span>
      </div>
      {lab || (!young && unlocked) ? <select className="s3-mission s3-trial" data-garage-trial="" aria-label={words.choose} value={trial}
        onChange={event => { setTrial(event.target.value as GarageTrial); setSay(null); }}>
        {trials.map(key => <option key={key} value={key}>{!lab && key === "free" ? copy.mission : words[key]}</option>)}
      </select> : !young && <p className="s3-mission"><i aria-hidden="true" />{copy.mission}</p>}
      <div className="s3-host" data-studio3-crew="">
        <span className="s3-crew" style={{ pointerEvents: "auto" }}>
          {(["bebe", "gobgob"] as const).map((who) => <button key={who} type="button" data-who={who} data-studio3-crew-member={who} data-hop={crewHop?.who === who ? crewHop.n : undefined} aria-label={castCopy.talkTo(castCopy.names[who])} onClick={() => crewTalk(who)}>
            <img key={crewHop?.who === who ? crewHop.n : 0} src={STUDIO3_CAST[who].src360} srcSet={`${STUDIO3_CAST[who].src360} 1x, ${STUDIO3_CAST[who].src} 2x`} alt="" draggable={false} decoding="async" />
          </button>)}
        </span>
        <p className="s3-say" aria-live="polite" key={say ?? outcome}>{say ?? (challenge && trial !== "free" ? words[trial] : copy.tip[outcome])}</p>
      </div>
    </div>
    <div className="s3-tray">
      {shelf ? <GarageShelf childId={childProfile.id} build={build} young={young} lang={lang}
        onReturn={selected => {
          if (selected) { change(selected); setSay(shelfWords[lang].favorite); }
          returning.current = true;
          setShelf(false);
        }} /> : <>
      <div className="s3-tray__row" role="group" aria-label={copy.wheels}>
        <span className="s3-tray__cap">{copy.wheels}</span>
        {GARAGE_WHEELS.map((w) => <button key={w} type="button" className="s3-part" aria-pressed={build.wheels === w} aria-label={copy.wheelNames[w]} data-studio3-wheels={w} onClick={() => change({ ...build, wheels: w })}><img src={STUDIO3_GARAGE.wheels[w]} alt="" draggable={false} />{build.wheels === w && <Check size={17} strokeWidth={3} aria-hidden="true" />}</button>)}
        <button type="button" className="s3-wind" data-kid-material-sound="" aria-label={copy.wind}
          aria-description={lang === "he" ? ["מתח קל", "מתח בינוני", "מתח מלא"][build.winds - 1] : ["Low tension", "Medium tension", "Fully wound"][build.winds - 1]}
          data-studio3-wind={build.winds} onClick={() => change({ ...build, winds: nextWinds(build.winds) })}>
          <span style={{ display: "inline-flex", gap: 4 }} aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} data-on={n <= build.winds} />)}</span>{copy.wind}
        </button>
      </div>
      <div className="s3-tray__row" role="group" aria-label={copy.addon}>
        <span className="s3-tray__cap">{copy.addon}</span>
        {addons.map((a) => <button key={a} type="button" className="s3-part" aria-pressed={build.addon === a} aria-label={copy.addonNames[a]} data-studio3-addon={a} onClick={() => change({ ...build, addon: a })}><img src={STUDIO3_GARAGE.addons[a]} alt="" draggable={false} />{build.addon === a && <Check size={17} strokeWidth={3} aria-hidden="true" />}</button>)}
        <button type="button" ref={openShelf} aria-label={shelfWords[lang].cars} className="s3-garage-heart"
          data-garage-shelf-open="" onClick={() => setShelf(true)}><Heart aria-hidden="true" /></button>
      </div>
      <div className="s3-tray__go">
        <button type="button" className="s3-tray__undo" disabled={!history.length} onClick={undo}><Undo2 size={20} aria-hidden="true" />{copy.undo}</button>
        <button type="button" className="studio-v2__action-button" data-studio3-test="" onClick={() => setPhase("ready")}>{copy.testDrive}</button>
        {trackOffered && <button type="button" className="s3-tray__track" data-garage-track="" aria-label={garageDriveCopy(lang).doorLabel} onClick={() => setPhase("track")}><Flag size={20} aria-hidden="true" />{garageDriveCopy(lang).door}</button>}
      </div>
      </>}
    </div>
  </section>;
}
export { ChaosGarage };
