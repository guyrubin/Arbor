import React, { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { useGameSession } from "../kidmode/game/GameSessionContext";
import { MascotSay, ProgressPips, PlayButton, Celebrate, ChoiceTile, PlayPanel } from "../ui/playkit";
import { GameFinish, GameShell } from "../kidmode/game/GameShell";
import { useArcadeLogger } from "../../practice/useArcadeLogger";
import { BEAT_SETS, scoreBeatTaps } from "../../practice/newGames";
import { SpeakButton } from "../ui/SpeakButton";
import { useLanguage } from "../../context/LanguageContext";
import { selectionHaptic } from "../../lib/native";
import { isKidModeActive, noteKidActivity } from "../../lib/kidModeGate";
import { beatClick, closeBeatAudio } from "../../practice/beatAudio";
import { kidAudioAllowed, onKidHush } from "../kidmode/audio/kidAudio";
import { BEAT_OWN_COPY, OWN_BEAT_MAX_TAPS, ownBeatPlayback } from "../../practice/beatOwnCopy";
import "./studioPractice.css";

/* Beat Keeper — tap on the beat. A rhythm/timing game (regulation): the drum
   flashes AND clicks on every beat at a steady tempo (B-KID-37: the first
   click IS beat 1), the child taps along. Tap timing is logged for the parent
   record only; the child hears one warm line whatever the timing. */

/** B-KID-133 (D-04): the beat coins' faces, by position. */
const BEAT_WASH = ["sky", "peach", "lav"] as const;
/** The parent door keeps its panel; Kid Mode plays on the stage. */
function KidPanel({ kid, children }: { kid: boolean; children: React.ReactNode }) {
  return kid ? <div data-kid-beat-pick="">{children}</div> : <PlayPanel tone="clay">{children}</PlayPanel>;
}

export default function BeatKeeperWorld() {
  const gameSession = useGameSession();
  const { first, log } = useArcadeLogger();
  const { t, uiLang } = useLanguage();
  const [roundIdx, setRoundIdx] = useState(0);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "scored">("ready");
  const [pulse, setPulse] = useState(-1);
  // B-KID-37: a 120 ms flash on EVERY beat (pulse alone only ever grew, so the
  // drum stayed enlarged after beat 1 — a muted child saw one bump, then nothing).
  const [flash, setFlash] = useState(false);
  const flashBeat = () => { setFlash(true); window.setTimeout(() => setFlash(false), 120); };
  const [scores, setScores] = useState<number[]>([]);
  // H23: after the rounds, the child's own beat for Sprout to copy (no stars).
  const [own, setOwn] = useState<"make" | "copy" | "bye">("make");
  const [ownTaps, setOwnTaps] = useState<{ pad: number; at: number }[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const ownTimers = useRef<number[]>([]);
  const clearOwnTimers = () => { ownTimers.current.forEach((id) => window.clearTimeout(id)); ownTimers.current = []; };
  useEffect(() => () => clearOwnTimers(), []);

  const startRef = useRef(0);
  const tapsRef = useRef<number[]>([]);
  const expRef = useRef<number[]>([]);
  const timerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    // KID-27: the AudioContext is created on the first START (a user gesture,
    // which is what browsers require) and released with the world.
    closeBeatAudio();
  }, []);

  useEffect(() => gameSession?.playOnly ? onKidHush(closeBeatAudio) : undefined, [gameSession?.playOnly]);
  const playBeat = () => { if (!gameSession?.playOnly || kidAudioAllowed()) beatClick(); };

  const selectedSet = BEAT_SETS.find((set) => set.id === selectedSetId) ?? null;
  const rounds = selectedSet?.rounds ?? [];
  const setLabel = selectedSet ? selectedSet.label[uiLang === "he" ? "he" : "en"] : "";
  // B-KID-74: Beat Keeper on the one kid game shell (Kid Mode: the bar names
  // the game + carries hear-it; dots for the rounds; GameFinish at the end).
  const kid = isKidModeActive();

  if (!selectedSet) {
    const emoji: Record<string, string> = { "gentle-rain": "🌧️", "walking-parade": "🥁", "star-signals": "✨" };
    return (
      <GameShell
        worldId="beat"
        title={t("elev.play.beat.title")}
        instruction={t("elev.kids.beat.choose.say")}
        mood="happy"
        variant="entry"
        eyebrow={t("elev.kids.beat.choose.title")}
      >
        {/* B-KID-133 (D-04): in Kid Mode the beats are coins on the world's glow
            (no white panel); the coin IS the play, so its tag is the beat's
            name alone ("Gentle rain", never "Play Gentle rain"). */}
        <KidPanel kid={kid}>
          <div className={kid ? "kid-piece-grid" : "grid gap-3 sm:grid-cols-3"}>
            {BEAT_SETS.map((set, i) => {
              const label = set.label[uiLang === "he" ? "he" : "en"];
              return (
                <ChoiceTile
                  key={set.id}
                  emoji={emoji[set.id] ?? "🎵"}
                  wash={BEAT_WASH[i % BEAT_WASH.length]}
                  label={kid ? label : t("elev.kids.beat.choose.cta", { name: label })}
                  onClick={() => {
                    setSelectedSetId(set.id);
                    setRoundIdx(0);
                    setScores([]);
                    setPhase("ready");
                    setPulse(-1);
                  }}
                />
              );
            })}
          </div>
        </KidPanel>
      </GameShell>
    );
  }

  const done = roundIdx >= rounds.length;
  const resetOwn = () => { clearOwnTimers(); setOwn("make"); setOwnTaps([]); setLit(null); };
  if (done) {
    // H23 (KS-Studio "Play depth"): no stars. The rounds end in the child's own
    // beat — four drums, Sprout copies it back — and then Sprout's goodbye.
    const words = BEAT_OWN_COPY[uiLang === "he" ? "he" : "en"];
    const chooseAnother = () => { resetOwn(); setSelectedSetId(null); setRoundIdx(0); setScores([]); setPhase("ready"); setPulse(-1); };
    if (own === "bye") {
      if (kid) {
        return (
          <GameShell worldId="beat" title={t("elev.play.beat.title")}>
            <GameFinish title={words.bye} subtitle={words.byeSub} onPlayAgain={chooseAnother} playAgainLabel={t("elev.kids.beat.choose.again")} homeLabel={t("kidGame.home")} />
          </GameShell>
        );
      }
      return (
        <Celebrate title={words.bye} subtitle={words.byeSub}>
          <PlayButton onClick={chooseAnother}>{t("elev.kids.beat.choose.again")}</PlayButton>
        </Celebrate>
      );
    }
    const hit = (pad: number) => {
      if (own !== "make" || ownTaps.length >= OWN_BEAT_MAX_TAPS) return;
      playBeat();
      void selectionHaptic();
      setLit(pad);
      ownTimers.current.push(window.setTimeout(() => setLit(null), 160));
      setOwnTaps((taps) => [...taps, { pad, at: Date.now() }]);
    };
    const sproutCopies = () => {
      if (!ownTaps.length || own !== "make") return;
      setOwn("copy");
      const plan = ownBeatPlayback(ownTaps);
      for (const step of plan) {
        ownTimers.current.push(window.setTimeout(() => { setLit(step.pad); playBeat(); }, step.delay));
        ownTimers.current.push(window.setTimeout(() => setLit(null), step.delay + 160));
      }
      const last = plan[plan.length - 1]?.delay ?? 0;
      ownTimers.current.push(window.setTimeout(() => setOwn("bye"), last + 900));
    };
    return (
      <GameShell worldId="beat" title={t("elev.play.beat.title")} instruction={own === "copy" ? words.copying : `${words.invite} ${words.tap}`} mood="happy">
        <div data-beat-own={own} className="flex flex-col items-center gap-4">
          <MascotSay mood="proud" tone="clay">{own === "copy" ? words.copying : words.invite}</MascotSay>
          <div className="studio-beat-own" role="group" aria-label={words.tap}>
            {[0, 1, 2, 3].map((pad) => (
              <button
                key={pad}
                type="button"
                className="studio-beat-own-pad"
                data-beat-own-pad={pad}
                data-lit={lit === pad ? "" : undefined}
                aria-label={words.pad(pad + 1)}
                disabled={own !== "make"}
                onClick={() => hit(pad)}
              />
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <span data-beat-own-copy=""><PlayButton onClick={sproutCopies} tone="clay" disabled={own !== "make" || ownTaps.length === 0}>{words.copy}</PlayButton></span>
            {own === "make" && ownTaps.length > 0 && <PlayButton variant="ghost" onClick={() => setOwnTaps([])}>{words.again}</PlayButton>}
          </div>
        </div>
      </GameShell>
    );
  }

  const round = rounds[roundIdx];

  const finish = () => {
    const s = scoreBeatTaps(expRef.current, tapsRef.current);
    setScores((p) => [...p, s]);
    setPhase("scored");
    if (!gameSession?.playOnly) log("rhythm", "emotional", { correct: s >= 50, score: s, meta: `${selectedSet.id}:${round.beats}@${round.intervalMs}` });
    // B-KID-51 (KC-08): ONE kid activity per finished sitting — the
    // last round of the set, never per round. A COUNT, a no-op outside Kid Mode.
    if (roundIdx + 1 >= rounds.length) noteKidActivity();
  };

  const start = () => {
    tapsRef.current = [];
    // B-KID-37: beat 1 is at t = 0 — the first click counts (it used to be an
    // extra click the child's first tap was spent on).
    expRef.current = Array.from({ length: round.beats }, (_, i) => round.intervalMs * i);
    startRef.current = Date.now();
    setPhase("playing");
    let k = 0;
    // KID-27: the pulse was VISUAL ONLY — a rhythm game the child could not
    // hear. Every beat now makes a short click through the shared Web Audio
    // node, so a child looking away can still keep time.
    setPulse(0);
    flashBeat();
    playBeat();
    timerRef.current = window.setInterval(() => {
      k++;
      setPulse(k);
      flashBeat();
      playBeat();
      if (k >= round.beats - 1) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        finishTimerRef.current = window.setTimeout(finish, round.intervalMs);
      }
    }, round.intervalMs);
  };

  const tap = () => {
    if (phase !== "playing") return;
    tapsRef.current.push(Date.now() - startRef.current);
    // KID-27: the tap answers back in the body as well as on screen.
    void selectionHaptic();
  };

  return (
    <GameShell
      worldId="beat"
      title={t("elev.play.beat.title")}
      instruction={t("elev.play.beat.say")}
      mood="happy"
      eyebrow={setLabel}
      action={<SpeakButton text={t("elev.play.beat.say")} lang={uiLang} label={t("elev.play.speak.label")} size="md" className="min-w-[44px] min-h-[44px] justify-center" />}
      progress={{ index: roundIdx, total: rounds.length }}
    >
      {!kid && <ProgressPips total={rounds.length} current={roundIdx} tone="clay" />}

      <div className={kid ? "studio-practice-stage studio-practice-stage--beat" : "rounded-[var(--play-radius)] p-6 grid place-items-center comic-panel"} style={kid ? undefined : { background: "var(--arbor-green-soft)", minHeight: 220 }}>
        {kid ? <button
          type="button"
          className="studio-beat-pad"
          onClick={phase === "playing" ? tap : start}
          data-beat={phase === "playing" ? pulse : undefined}
          data-beat-phase={phase}
          data-beat-flash={phase === "playing" && flash ? "" : undefined}
          aria-label={phase === "playing" ? t("elev.play.beat.tapAria") : phase === "scored" ? t("elev.play.beat.scoredAria") : t("elev.play.beat.startAria")}
        >
          {phase === "playing" ? t("elev.play.beat.tap") : phase === "scored" ? "✔" : t("elev.play.beat.start")}
        </button> : <button
          onClick={phase === "playing" ? tap : start}
          data-beat={phase === "playing" ? pulse : undefined}
          aria-label={phase === "playing" ? t("elev.play.beat.tapAria") : phase === "scored" ? t("elev.play.beat.scoredAria") : t("elev.play.beat.startAria")}
          className="play-pressable grid place-items-center rounded-full font-black text-white select-none"
          style={{
            width: 168, height: 168, border: "var(--comic-line)", fontFamily: "var(--font-display)", fontSize: 28,
            background: "var(--arbor-clay)",
            transform: phase === "playing" && flash ? "scale(1.12)" : "scale(1)",
            transition: "transform 120ms ease-out",
            boxShadow: phase === "playing" && flash ? "0 0 0 12px color-mix(in oklab, var(--arbor-clay) 35%, transparent)" : "var(--comic-pop)",
          }}
        >
          {phase === "playing" ? t("elev.play.beat.tap") : phase === "scored" ? "✔" : t("elev.play.beat.start")}
        </button>}
      </div>

      {phase === "scored" && (
        <>
          <MascotSay mood="proud" tone="clay">
            {/* B-KID-37 (law 1): one warm line for every round — never a sentence
                that varies with the child's timing, never a "try again" with no retry. */}
            {t("elev.play.beat.feedback.nailed", { name: first })}
          </MascotSay>
          <div className="flex justify-center">
            <PlayButton onClick={() => { setPhase("ready"); setPulse(-1); setRoundIdx((i) => i + 1); }}>
              {roundIdx + 1 < rounds.length ? t("elev.play.beat.next") : t("elev.play.beat.finish")}
            </PlayButton>
          </div>
        </>
      )}

      {!kid && (
      <p className="flex items-center justify-center gap-1.5 text-[12px] font-bold" style={{ color: "var(--arbor-muted)" }}>
        <Icon name="music_note" size={14} /> {t("elev.play.beat.support")}
      </p>
      )}
    </GameShell>
  );
}
