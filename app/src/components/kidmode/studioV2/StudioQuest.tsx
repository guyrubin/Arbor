import React, { useEffect, useRef, useState } from "react";
import { PanelLeft, SquareDot, PanelRight, Armchair, RectangleHorizontal, LampFloor, Sun, Moon, Eye, Check, ZoomIn, ZoomOut, ArrowRight } from "lucide-react";
/* The shared Studio shell first, so its rules sit under every page-specific stylesheet below (KS3-I C1). */
import { StudioSky } from "./studioShell";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useKidTheme } from "../../../hooks/useKidTheme";
import { kidArt, kidArtSrcSet, studioBopArt } from "../../../lib/kidThemeManifest";
import { QUEST_SOUVENIR_REF } from "../rewards/kidSouvenirs";
import { KidFinishMoment } from "../rewards/KidSouvenir";
import { QUEST_CHOICES, QUEST_STEPS, questChoiceText, studioQuestText, useStudioQuestProgress, type QuestChoice } from "./studioProgress";
import { studio3Copy } from "./studio3/studio3Copy";
import "./studioKeepsakes.css";
import "./studioQuest.css";
// A room seen from the front, with the chosen side marked; the labels are physical sides in both languages.
const icons = { left: PanelLeft, middle: SquareDot, right: PanelRight, pillow: Armchair, blanket: RectangleHorizontal, lamp: LampFloor, daylight: Sun, quiet: Moon, look: Eye };
const FINISH = {
  en: { closer: "Look closer", whole: "See the whole room" },
  he: { closer: "מבט מקרוב", whole: "לראות את כל החדר" },
} as const;
export function StudioQuest({ onHome }: { onHome: () => void }) {
  const { childProfile } = useArbor(); const { user } = useAuth();
  return <Quest key={`${user?.uid ?? "local"}:${childProfile.id}`} childId={childProfile.id} onHome={onHome} />;
}
function Quest({ childId, onHome }: { childId: string; onHome: () => void }) {
  const { uiLang } = useLanguage(); const copy = studioQuestText[uiLang]; const finish = FINISH[uiLang === "he" ? "he" : "en"];
  const art = kidArt(useKidTheme(), "studio.room.calm");
  const progress = useStudioQuestProgress(childId);
  const [saving, setSaving] = useState(false), [error, setError] = useState(false), [closeUp, setCloseUp] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const alive = useRef(true), busy = useRef(false), attemptedCount = useRef<number | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const advance = async (choice: QuestChoice) => {
    if (busy.current || !progress.loaded || !progress.confirmed || progress.completed) return;
    busy.current = true; attemptedCount.current = progress.steps.length; setSaving(true); setError(false);
    try { await progress.advance(choice); } catch { if (alive.current) setError(true); }
    finally { busy.current = false; if (alive.current) setSaving(false); }
  };
  const count = progress.steps.length;
  // A timed-out Firestore write may still be acknowledged after reconnection.
  // Retire its stale error only when the attempted checkpoint is confirmed.
  useEffect(() => {
    if (progress.confirmed && attemptedCount.current !== null && count > attemptedCount.current) {
      attemptedCount.current = null;
      setError(false);
    }
  }, [progress.confirmed, count]);
  return <section className="studio-v2 studio-keepsakes" dir={uiLang === "he" ? "rtl" : "ltr"} data-studio-quest="">
    <StudioSky />
    <div className="studio-keepsakes__layout">
      <div className="studio-keepsakes__scene" ref={scene}>
        {/* The picture uses physical left/right in both directions. The choices below
            describe it in words, and only confirmed checkpoints affect the picture. */}
        <div className="studio-quest__picture" id="studio-quest-picture" dir="ltr" aria-hidden="true"
          data-close-up={progress.completed && closeUp}
          data-spot={progress.confirmed ? progress.choices.spot : undefined}
          data-light={progress.confirmed ? progress.choices.lights : undefined}
          data-pause={progress.confirmed ? progress.choices.pause : undefined}>
          <div className="studio-quest__room">
            {art && !art.hasHero && <img className="studio-keepsakes__environment" src={art.src480}
              srcSet={kidArtSrcSet(art)} sizes="(max-width: 700px) 100vw, 560px" alt="" draggable={false} />}
            {progress.confirmed && progress.choices.lights === "lamp" &&
              <img className="studio-quest__lamp" src={studioBopArt("item-lamp")} alt="" draggable={false} />}
            {progress.confirmed && progress.choices.pillows &&
              <img className="studio-quest__soft" data-soft={progress.choices.pillows}
                src={studioBopArt(progress.choices.pillows === "pillow" ? "item-cushion" : "rest-rug")} alt="" draggable={false} />}
          </div>
        </div>
        <header className="studio-keepsakes__heading">
          <h1>{progress.completed ? copy.done : copy.title}</h1>
          {!progress.completed && <p>{copy.intro}</p>}
        </header>
      </div>
      <div className="studio-keepsakes__panel">
        <ol className="studio-keepsakes__steps" data-result={progress.completed}>
          {QUEST_STEPS.map((step, index) => {
            const choice = progress.completed && progress.choices[step];
            const Glyph = choice ? icons[choice] : Check;
            return <li key={step} data-done={progress.confirmed && index < count} data-pending={!progress.confirmed && index < count}
              aria-current={progress.loaded && progress.confirmed && index === count ? "step" : undefined}>
              <span>{index < count ? <Glyph size={20} aria-hidden="true" /> : <i className="studio-v2__quest-dot" aria-hidden="true" />}</span>
              {choice ? questChoiceText[uiLang][choice] : copy.steps[index]}
            </li>;
          })}
        </ol>
        {!progress.completed && <ul className="studio-keepsakes__choices-kept">
          {QUEST_STEPS.filter(step => progress.choices[step]).map(step => { const choice = progress.choices[step]!; const Glyph = icons[choice]; return <li key={step}><Glyph size={24} aria-hidden="true" />{questChoiceText[uiLang][choice]}</li>; })}
        </ul>}
        {!progress.loaded ? <p role="status">{copy.loading}</p> : !progress.confirmed ? <p role="status">{copy.pending}</p> : progress.completed ? <>
          <KidFinishMoment childId={childId} kind="world" refId={QUEST_SOUVENIR_REF} lang={uiLang} hero={false} />
          <div className="studio-v2__finish-actions" data-studio-quest-finish="">
            <button type="button" className="studio-v2__glass-button" data-studio-quest-again="" aria-controls="studio-quest-picture" aria-pressed={closeUp}
              onClick={() => { setCloseUp(v => !v); scene.current?.scrollIntoView?.({ block: "nearest" }); }}>
              {closeUp ? <ZoomOut size={20} aria-hidden="true" /> : <ZoomIn size={20} aria-hidden="true" />}
              {closeUp ? finish.whole : finish.closer}
            </button>
            <button type="button" className="studio-v2__action-button" data-studio-quest-home="" onClick={onHome}>{studio3Copy(uiLang).nav.home}<ArrowRight size={22} aria-hidden="true" /></button>
          </div>
        </> : <div className="studio-keepsakes__choices" role="group" aria-label={copy.steps[count]}
          data-choice-step={QUEST_STEPS[count]} dir={QUEST_STEPS[count] === "spot" ? "ltr" : undefined}>
          {QUEST_CHOICES[QUEST_STEPS[count]].map(choice => {
            const Glyph = icons[choice];
            const prop = choice === "pillow" ? "item-cushion" : choice === "blanket" ? "rest-rug" : choice === "lamp" ? "item-lamp" : null;
            return <button className="studio-v2__glass-button" key={choice} type="button"
              dir={uiLang === "he" ? "rtl" : "ltr"} disabled={saving} onClick={() => void advance(choice)}>
              {prop ? <img src={studioBopArt(prop)} draggable={false} alt="" /> : <Glyph size={28} aria-hidden="true" />}
              {questChoiceText[uiLang][choice]}
            </button>;
          })}
        </div>}
        {saving && <p role="status">{copy.saving}</p>}{error && progress.confirmed && <p role="alert">{copy.error}</p>}
      </div>
    </div>
  </section>;
}
export default StudioQuest;
