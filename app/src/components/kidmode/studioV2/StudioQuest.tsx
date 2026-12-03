import React, { useEffect, useRef, useState } from "react";
import { PanelLeft, SquareDot, PanelRight, Armchair, RectangleHorizontal, LampFloor, Sun, Moon, Eye, Check, RotateCcw, ArrowRight } from "lucide-react";
/* The shared Studio shell first, so its rules sit under every page-specific stylesheet below (KS3-I C1). */
import { StudioSky } from "./studioShell";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useKidTheme } from "../../../hooks/useKidTheme";
import { kidArt, worldTileKey } from "../../../lib/kidThemeManifest";
import { QUEST_SOUVENIR_REF } from "../rewards/kidSouvenirs";
import { KidFinishMoment } from "../rewards/KidSouvenir";
import { QUEST_CHOICES, QUEST_STEPS, questChoiceText, studioQuestText, useStudioQuestProgress, type QuestChoice } from "./studioProgress";
import "./studioKeepsakes.css";
// A room seen from the front, with the chosen side marked; the labels are physical sides in both languages.
const icons = { left: PanelLeft, middle: SquareDot, right: PanelRight, pillow: Armchair, blanket: RectangleHorizontal, lamp: LampFloor, daylight: Sun, quiet: Moon, look: Eye };
/** KS3-I C6: the finished corner ends like a game: visit it again, or the large way back home. */
const FINISH = { en: { again: "Visit my corner again" }, he: { again: "לבקר שוב בפינה שלי" } } as const;
export function StudioQuest({ onHome }: { onHome: () => void }) {
  const { childProfile } = useArbor(); const { user } = useAuth();
  return <Quest key={`${user?.uid ?? "local"}:${childProfile.id}`} childId={childProfile.id} onHome={onHome} />;
}
function Quest({ childId, onHome }: { childId: string; onHome: () => void }) {
  const { uiLang } = useLanguage(); const copy = studioQuestText[uiLang]; const finish = FINISH[uiLang === "he" ? "he" : "en"];
  const art = kidArt(useKidTheme(), worldTileKey("kid-quest"));
  const progress = useStudioQuestProgress(childId);
  const [saving, setSaving] = useState(false), [error, setError] = useState(false), [visit, setVisit] = useState(0);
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
        {art && !art.hasHero && <img className="studio-keepsakes__environment" src={art.src} alt="" />}
        <header className="studio-keepsakes__heading"><h1>{progress.completed ? copy.done : copy.title}</h1><p>{progress.completed ? copy.ending : copy.intro}</p></header>
      </div>
      <div className="studio-keepsakes__panel">
        <ol className="studio-keepsakes__steps">{QUEST_STEPS.map((step, index) => <li key={step} data-done={progress.confirmed && index < count} data-pending={!progress.confirmed && index < count} aria-current={progress.loaded && progress.confirmed && index === count ? "step" : undefined}><span>{index < count ? <Check size={20} aria-hidden="true" /> : <i className="studio-v2__quest-dot" aria-hidden="true" />}</span>{copy.steps[index]}</li>)}</ol>
        <ul className="studio-keepsakes__choices-kept">
          {QUEST_STEPS.filter(step => progress.choices[step]).map(step => { const choice = progress.choices[step]!; const Glyph = icons[choice]; return <li key={step}><Glyph size={24} aria-hidden="true" />{questChoiceText[uiLang][choice]}</li>; })}
        </ul>
        {!progress.loaded ? <p role="status">{copy.loading}</p> : !progress.confirmed ? <p role="status">{copy.pending}</p> : progress.completed ? <>
          <KidFinishMoment key={visit} childId={childId} kind="world" refId={QUEST_SOUVENIR_REF} lang={uiLang} hero={false} />
          <div className="studio-v2__finish-actions" data-studio-quest-finish="">
            <button type="button" className="studio-v2__glass-button" data-studio-quest-again="" onClick={() => { setVisit(v => v + 1); scene.current?.scrollIntoView?.({ block: "nearest" }); }}><RotateCcw size={20} aria-hidden="true" />{finish.again}</button>
            <button type="button" className="studio-v2__action-button" data-studio-quest-home="" onClick={onHome}>{copy.home}<ArrowRight size={22} aria-hidden="true" /></button>
          </div>
        </> : <div className="studio-keepsakes__choices" role="group" aria-label={copy.steps[count]}>{QUEST_CHOICES[QUEST_STEPS[count]].map(choice => { const Glyph = icons[choice]; return <button className="studio-v2__glass-button" key={choice} type="button" disabled={saving} onClick={() => void advance(choice)}><Glyph size={28} aria-hidden="true" />{questChoiceText[uiLang][choice]}</button>; })}</div>}
        {saving && <p role="status">{copy.saving}</p>}{error && progress.confirmed && <p role="alert">{copy.error}</p>}
      </div>
    </div>
  </section>;
}
export default StudioQuest;
