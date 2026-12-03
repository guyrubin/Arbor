import { useEffect, useMemo, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { knownAgeMonthsOf } from "../../../../lib/age/forChild";
import { STUDIO3_GARAGE, studio3Host } from "../../../../lib/studio3Art";
import { kidSfx } from "../../audio/kidAudio";
import { kidMusicPlay, kidMusicStop } from "../../audio/kidMusic";
import { createKidSoundBank, type KidSoundBank } from "../../audio/kidSoundBank";
import { GARAGE_OUTCOME_SFX, GARAGE_SFX, STUDIO3_SFX_BASE } from "./studio3Sfx";
import { prefersReducedMotion } from "../../hero/HeroFigure";
import {
  GARAGE_ADDONS, GARAGE_ADDONS_YOUNG, GARAGE_RUN_MS, GARAGE_START, GARAGE_WHEELS,
  garageMissionDone, garageOutcome, nextWinds, type GarageBuild, type GarageOutcome,
} from "./garageRules";
import { studio3Copy } from "./studio3Copy";
import "../studioV2.css";
import "./studio3.css";

/** The shipped Wind-up Racer rover, side-on, with the build's parts on fixed sockets. */
export function GarageRover({ build, driving = false, alt }: { build: GarageBuild; driving?: boolean; alt: string }) {
  const wheel = STUDIO3_GARAGE.wheels[build.wheels];
  return <span className="s3-car" data-wheels={build.wheels} data-driving={driving} data-studio3-rover={`${build.wheels}:${build.winds}:${build.addon}`}>
    {build.addon !== "bumper" && <img className="s3-car__addon" data-addon={build.addon} src={STUDIO3_GARAGE.addons[build.addon]} alt="" draggable={false} />}
    <img className="s3-car__body" src={STUDIO3_GARAGE.rover} alt={alt} draggable={false} />
    <img className="s3-car__wheel" data-at="rear" src={wheel} alt="" draggable={false} />
    <img className="s3-car__wheel" data-at="front" src={wheel} alt="" draggable={false} />
    {build.addon === "bumper" && <img className="s3-car__addon" data-addon="bumper" src={STUDIO3_GARAGE.addons.bumper} alt="" draggable={false} />}
  </span>;
}

export interface ChaosGarageProps {
  onBack: () => void;
  /** Stream C: "Back to <the place the garage was opened from>"; defaults to the Toybox line. */
  backLabel?: string;
  /** The Toybox ball's secret arrives with bouncy wheels already fitted. */
  secret?: boolean;
}

type Phase = "build" | "ready" | "driving" | "done";

/** KS-03/04 Chaos Garage + Chaos Run: build (wheels × wind × add-on, one Undo), test at once
 *  on a side-scrolling course with a following camera, see one funny, honest result and one
 *  tip, then Try again (parts kept). Nothing is saved yet: keeping a rover is a new creation
 *  kind and waits for its own PR (migration, read-back, export and erase). */
export default function ChaosGarage({ onBack, backLabel, secret = false }: ChaosGarageProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = studio3Copy(lang).garage;
  const host = studio3Host("toybox");
  const months = knownAgeMonthsOf(childProfile);
  const young = months !== null && months < 60;
  const addons = young ? GARAGE_ADDONS_YOUNG : GARAGE_ADDONS;
  const [build, setBuild] = useState<GarageBuild>(() => secret ? { ...GARAGE_START, wheels: "bouncy" } : GARAGE_START);
  const [history, setHistory] = useState<GarageBuild[]>([]);
  const [phase, setPhase] = useState<Phase>("build");
  const [changed, setChanged] = useState(0);
  const outcome: GarageOutcome = useMemo(() => garageOutcome(build), [build]);

  // B-KID-180: the wind-up ratchet and the landing foley (file sound bank, one per mount).
  const bank = useRef<KidSoundBank | null>(null);
  useEffect(() => {
    const b = createKidSoundBank({ base: STUDIO3_SFX_BASE, lang, foley: GARAGE_SFX });
    bank.current = b;
    void b.load();
    return () => { b.dispose(); if (bank.current === b) bank.current = null; };
  }, [lang]);
  // B-KID-180: the garage keeps the toybox's workshop loop (unbroken across the door).
  useEffect(() => {
    kidMusicPlay("workshop");
    return () => kidMusicStop();
  }, []);
  useEffect(() => {
    if (!changed) return;
    const id = setTimeout(() => setChanged(0), 450);
    return () => clearTimeout(id);
  }, [changed]);
  useEffect(() => {
    if (phase !== "driving") return;
    const id = setTimeout(() => {
      setPhase("done");
      const landing = GARAGE_OUTCOME_SFX[outcome];
      if (landing) bank.current?.play(landing);
      kidSfx(garageMissionDone(outcome) ? "correct" : "tryAgain");
    }, prefersReducedMotion() ? 150 : GARAGE_RUN_MS[outcome]);
    return () => clearTimeout(id);
  }, [phase, outcome]);

  const change = (next: GarageBuild) => {
    if (next.wheels === build.wheels && next.winds === build.winds && next.addon === build.addon) return;
    bank.current?.unlock();
    // winding sounds like winding; any other change keeps the synthesised tap
    if (!(next.winds !== build.winds && bank.current?.play("ratchet"))) kidSfx("tap");
    setHistory((h) => [...h, build]);
    setBuild(next);
    setChanged((n) => n + 1);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    kidSfx("tap");
    setHistory((h) => h.slice(0, -1));
    setBuild(last);
    setChanged((n) => n + 1);
  };

  if (phase !== "build") {
    const result = copy.result[outcome];
    return <section className="studio-v2 s3-run" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-run={phase}>
      <div className="s3-course" data-outcome={phase === "ready" ? undefined : outcome} data-settled={phase === "done"}>
        <div className="s3-course__shake">
          <div className="s3-course__world">
            <img src={STUDIO3_GARAGE.course.src} srcSet={`${STUDIO3_GARAGE.course.src1000} 1000w, ${STUDIO3_GARAGE.course.src} 2000w`} sizes="200vw" alt="" draggable={false} decoding="async" />
            <span className="s3-racer"><GarageRover build={build} driving={phase === "driving"} alt={copy.carAlt} /></span>
            <span className="s3-fx s3-fx--dust" /><span className="s3-fx s3-fx--drop" />
          </div>
        </div>
      </div>
      {phase === "ready" && <div className="s3-run__go"><p className="s3-say">{copy.ready}</p><button type="button" className="studio-v2__action-button" data-studio3-go="" onClick={() => { kidSfx("tap"); setPhase("driving"); }}>{copy.go}</button></div>}
      {phase === "done" && <div className="s3-result" role="status" data-studio3-outcome={outcome}>
        <div className="s3-result__head"><img src={host.cheer} alt="" draggable={false} /><h2>{result.title}</h2></div>
        <p>{result.line}</p>
        {!young && garageMissionDone(outcome) && <p className="s3-mission" data-done="true"><i aria-hidden="true" />{copy.missionDone}</p>}
        <div className="s3-result__actions">
          <button type="button" className="studio-v2__action-button" data-studio3-again="" onClick={() => { kidSfx("tap"); setPhase("build"); }}>{copy.tryAgain}</button>
          <button type="button" className="s3-tray__undo" onClick={onBack} data-studio3-garage-back="">{backLabel ?? copy.backToRoom}</button>
        </div>
      </div>}
    </section>;
  }

  return <section className="studio-v2 s3-garage" dir={lang === "he" ? "rtl" : "ltr"} data-studio3-garage="" data-young={young}>
    <div className="s3-garage__stage">
      <div className="s3-garage__plate" dir="ltr">
        <img src={STUDIO3_GARAGE.plate.src800} srcSet={`${STUDIO3_GARAGE.plate.src800} 800w, ${STUDIO3_GARAGE.plate.srcLarge} ${STUDIO3_GARAGE.plate.largeWidth}w`} sizes="(max-width: 640px) 200vw, 120vw" alt="" draggable={false} decoding="async" fetchPriority="high" />
        <span className="s3-garage__car" data-changed={changed > 0}><GarageRover build={build} alt={copy.carAlt} /></span>
      </div>
      {!young && <p className="s3-mission"><i aria-hidden="true" />{copy.mission}</p>}
      <div className="s3-host"><img src={host.src480} alt="" draggable={false} /><p className="s3-say" aria-live="polite" key={outcome}>{copy.tip[outcome]}</p></div>
    </div>
    <div className="s3-tray">
      <div className="s3-tray__row" role="group" aria-label={copy.wheels}>
        <span className="s3-tray__cap">{copy.wheels}</span>
        {GARAGE_WHEELS.map((w) => <button key={w} type="button" className="s3-part" aria-pressed={build.wheels === w} aria-label={copy.wheelNames[w]} data-studio3-wheels={w} onClick={() => change({ ...build, wheels: w })}><img src={STUDIO3_GARAGE.wheels[w]} alt="" draggable={false} /></button>)}
        <button type="button" className="s3-wind" aria-label={copy.wind} data-studio3-wind={build.winds} onClick={() => change({ ...build, winds: nextWinds(build.winds) })}>
          <span style={{ display: "inline-flex", gap: 4 }} aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} data-on={n <= build.winds} />)}</span>{copy.wind}
        </button>
      </div>
      <div className="s3-tray__row" role="group" aria-label={copy.addon}>
        <span className="s3-tray__cap">{copy.addon}</span>
        {addons.map((a) => <button key={a} type="button" className="s3-part" aria-pressed={build.addon === a} aria-label={copy.addonNames[a]} data-studio3-addon={a} onClick={() => change({ ...build, addon: a })}><img src={STUDIO3_GARAGE.addons[a]} alt="" draggable={false} /></button>)}
      </div>
      <div className="s3-tray__go">
        <button type="button" className="s3-tray__undo" disabled={!history.length} onClick={undo}><Undo2 size={20} aria-hidden="true" />{copy.undo}</button>
        <button type="button" className="studio-v2__action-button" data-studio3-test="" onClick={() => { kidSfx("tap"); setPhase("ready"); }}>{copy.testDrive}</button>
      </div>
    </div>
  </section>;
}
export { ChaosGarage };
