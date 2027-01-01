import { useEffect, useRef, useState } from "react";
import { Bell, Check, Feather, Footprints, Lightbulb, Volume2, Waves } from "lucide-react";
import { useLanguage } from "../../../../context/LanguageContext";
import { useArborOptional } from "../../../../context/ArborContext";
import { useGameSession } from "../../game/GameSessionContext";
import { GameFinish, GameShell } from "../../game/GameShell";
import { useKidReadAloudMuted } from "../../audio/kidAudio";
import { useAnswerFeedback } from "../../game/answerFeedback";
import { createExplorerAudio, type ExplorerAudio } from "./explorerAudio";
import { EXPLORER_SOUNDS, type ExplorerSound } from "./gameRules";
import { GAME_COPY } from "./gameCopy";
import { BopFriend, BopScene } from "./adventures/BopArt";
import "./adventures/adventures.css";
import "./studioGames.css";
import "./soundDiscovery.css";

const SOUND_GLYPHS = { steps: Footprints, bell: Bell, landing: Feather };

function ExplorerPlay({ childId }: { childId: string }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = GAME_COPY[lang];
  // KS3-I B5: right and wrong sound (and are said) the same way as in every kid game.
  const feedback = useAnswerFeedback({ childId, lang });
  const muted = useKidReadAloudMuted(childId);
  const audio = useRef<ExplorerAudio | null>(null);
  const [round, setRound] = useState(0);
  // Keep the teaching round predictable. On replay, change the sound order
  // while the three instruments stay in familiar, stable locations.
  // Studio remounts this component after its own finish screen.
  const [localReplay, setLocalReplay] = useState(0);
  const replay = useGameSession()?.replay ?? localReplay;
  const roundRef = useRef(round);
  roundRef.current = round;
  const [clue, setClue] = useState(false);
  const [matched, setMatched] = useState(false);
  const [heard, setHeard] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    const current = createExplorerAudio(); audio.current = current;
    let active = true;
    void current.load().then(ready => { if (active && !ready) setUnavailable(true); });
    return () => { active = false; current.dispose(); if (audio.current === current) audio.current = null; };
  }, []);
  useEffect(() => { if (muted) audio.current?.stop(); }, [muted]);
  const sound = EXPLORER_SOUNDS[(round + replay) % EXPLORER_SOUNDS.length];
  const clueText = sound === "steps" ? copy.stepClue : sound === "bell" ? copy.bellClue : copy.landingClue;
  const showClue = clue || muted || unavailable;
  const Glyph = matched ? SOUND_GLYPHS[sound] : Waves;
  // Kid Hebrew stays gender-free now that the line is spoken ("מצאת" speaks to one gender).
  const retryLine = showClue
    ? (lang === "he" ? "ניעזר ברמז וננסה תמונה אחרת." : "Use the clue and try another picture.")
    : copy.soundRetry;
  const matchLine = `${copy.soundMatch} ${copy[sound]}`;
  // KS3-I B5: the host's face follows the answer seam: happy on a right answer, a curious
  // tilt (posture only, no new art) on a wrong one, resting otherwise.
  const hostMood = matched || feedback.mood === "happy" ? "happy" : feedback.mood === "curious" ? "curious" : "idle";
  const reset = () => {
    audio.current?.stop(); feedback.clear();
    // The last sound from the previous game and its first sound
    // both differ from this opening clue.
    setLocalReplay(previous => previous + 1);
    setRound(0); setMatched(false); setHeard(false); setClue(false); setRetry(false);
  };
  const choose = (choice: ExplorerSound) => {
    if (matched) return;
    if (choice === sound) { audio.current?.stop(); setMatched(true); setRetry(false); feedback.answer(true, matchLine); }
    else {
      // A second miss opens the clue without selecting an answer.
      // Leave the choice available, even if playback is muted or unavailable.
      if (retry) setClue(true);
      setRetry(true);
      feedback.answer(false, retry ? clueText : retryLine);
    }
  };
  const next = () => { audio.current?.stop(); feedback.clear(); setRound(value => value + 1); setMatched(false); setHeard(false); setClue(false); setRetry(false); };
  return <GameShell worldId="sound-explorer" title={copy.sound} instruction={copy.soundInstruction} progress={{ index: round, total: EXPLORER_SOUNDS.length }}>
    <section className="studio-game adventure adventure--bop" data-kit-shell="" dir={uiLang === "he" ? "rtl" : "ltr"}>
      {round === EXPLORER_SOUNDS.length ? <GameFinish title={copy.soundFinish} subtitle={copy.soundSubtitle} onPlayAgain={reset} playAgainLabel={copy.again} homeLabel={copy.home} /> : <>
        {/* B-KID-173: the listening happens on the Bop games' pearl stage, in
            the kit's music room, with Chock (the Studio's host) listening too. */}
        <div className="studio-sound-scene bop-stage">
          <BopScene scene="scene-band" />
          <div className="studio-sound-cast" data-host-mood={hostMood}>
            <BopFriend friend="chock" mood={hostMood === "happy" ? "happy" : "idle"} size={64} className="studio-sound-friend" />
            <div key={round + "-" + matched} className="studio-sound-emblem" data-source={matched ? sound : undefined} aria-hidden="true"><Glyph /></div>
          </div>
          <div className="studio-game-actions">
            <button type="button" className="studio-game-button studio-game-button--go" disabled={muted || matched} onClick={() => {
              const player = audio.current;
              const played = player?.play(sound) ?? false;
              setHeard(played); setUnavailable(!played);
              // A temporary audio-context, decode, or network failure must not
              // permanently silence this game. Retry missing files, but NEVER
              // autoplay when loading completes: the next child tap plays sound.
              if (!played && player && !muted) {
                const requestedRound = round;
                void player.load().then(ready => {
                  if (ready && audio.current === player && roundRef.current === requestedRound) setUnavailable(false);
                }).catch(() => { /* The authored picture clue remains available. */ });
              }
            }}><Volume2 aria-hidden="true" size={22} />{heard ? copy.replay : copy.listen}</button>
            {!muted && !unavailable && <button type="button" className="studio-game-button" aria-expanded={showClue} onClick={() => setClue(value => !value)}><Lightbulb aria-hidden="true" size={22} />{showClue ? copy.hideClue : copy.clue}</button>}
          </div>
          {muted ? <p className="studio-game-help">{copy.muted}</p> : unavailable ? <p className="studio-game-help" role="status">{copy.unavailable}</p> : null}
          {showClue && <p className="studio-sound-clue">{clueText}</p>}
        </div>
        <div className="studio-sound-choices" role="group" aria-label={copy.sources}>
          {EXPLORER_SOUNDS.map(choice => {
            const ChoiceGlyph = SOUND_GLYPHS[choice];
            return <button type="button" className="studio-sound-choice" key={choice} aria-pressed={matched && choice === sound} disabled={matched} onClick={() => choose(choice)}><ChoiceGlyph aria-hidden="true" /><span>{copy[choice]}</span></button>;
          })}
        </div>
        <p className="studio-game-status" role="status" aria-live="polite">{matched ? matchLine : retry ? retryLine : "\u00a0"}</p>
        {matched && <div className="studio-game-actions"><button type="button" className="studio-game-button studio-game-button--go" onClick={next}><Check aria-hidden="true" size={22} />{round === EXPLORER_SOUNDS.length - 1 ? copy.finish : copy.next}</button></div>}
      </>}
    </section>
  </GameShell>;
}

export default function SoundExplorer() {
  const childId = useArborOptional()?.childProfile?.id ?? "";
  return <ExplorerPlay key={childId} childId={childId} />;
}
