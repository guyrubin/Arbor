import React from "react";
import { BookOpen, DoorOpen, Paintbrush, Sticker } from "lucide-react";
import { StudioSky } from "./StudioHome";
import { StudioWorldPlate } from "./StudioStage";
import "./studioV2.css";
import "./studioKeepsakes.css";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useKidSouvenirs } from "../rewards/useKidSouvenirs";
import { souvenirStrip, QUEST_SOUVENIR_REF } from "../rewards/kidSouvenirs";
import { KidSouvenirSticker } from "../rewards/KidSouvenir";
import { sneakFreezeFlagOn } from "../kidWorlds";
import { studioActivityFromLegacy, studioActivityFits, type StudioActivityId } from "./studioCatalog";
import { studioCopy } from "./studioCopy";
import { studioCollectionText, studioQuestText } from "./studioProgress";
import { StudioCreationGallery } from './StudioCreationResult';
import { useStudioCreations } from './studioCreations';

/** Live §4: a new child's collection is a designed first page (three pictured steps and a way
 *  into the valley), never a near-empty card. Shown only once both the keepsake ledger and the
 *  creations have loaded empty. Pictures, not digits, mark the steps. */
function KeepsakesFirst({ childId, lang, onHome }: { childId: string; lang: "en" | "he"; onHome: () => void }) {
  const creations = useStudioCreations(childId);
  if (!creations.loaded || creations.items.length) return null;
  const copy = studioCollectionText[lang];
  const icons = [DoorOpen, Paintbrush, Sticker];
  return <div className="studio-keepsakes__first" data-studio-keepsakes-first="">
    <h2>{copy.firstTitle}</h2>
    <ol className="studio-keepsakes__steps">{copy.firstSteps.map((step, i) => { const Icon = icons[i]; return <li key={step}><span aria-hidden="true"><Icon size={20} /></span>{step}</li>; })}</ol>
    <button type="button" className="studio-v2__glass-button studio-keepsakes__make" onClick={onHome} data-studio-keepsakes-make="">{copy.firstMake}</button>
  </div>;
}

export function StudioCollection({ onActivity, onBooks, onQuest, onHome }: { onActivity: (id: StudioActivityId) => void; onBooks: () => void; onHome: () => void; onQuest?: () => void }) {
  const { childProfile } = useArbor(); const { uiLang } = useLanguage();
  const ledger = useKidSouvenirs(childProfile.id); const copy = studioCollectionText[uiLang];
  const items = souvenirStrip(ledger.items);
  return <section className="studio-v2 studio-keepsakes" data-studio-collection="" dir={uiLang === "he" ? "rtl" : "ltr"}>
    <StudioSky />
    <div className="studio-keepsakes__layout">
      <div className="studio-keepsakes__scene"><StudioWorldPlate worldId="stories" sizes="(max-width: 700px) calc(100vw - 32px), 560px" priority /><header className="studio-keepsakes__heading"><h1>{copy.title}</h1><p>{copy.empty}</p></header></div>
      <div className="studio-keepsakes__panel">
    <StudioCreationGallery childId={childProfile.id} onActivity={onActivity} />
    {!ledger.loaded ? <p role="status">{copy.loading}</p> : !items.length ? <KeepsakesFirst childId={childProfile.id} lang={uiLang === "he" ? "he" : "en"} onHome={onHome} /> : <ul className="studio-keepsakes__collection">{items.map(item => {
      const isQuest = item.kind === "world" && item.refId === QUEST_SOUVENIR_REF;
      const activity = item.kind === "world" ? studioActivityFromLegacy(item.refId) : undefined;
      const available = isQuest ? !!onQuest : item.kind === "book" || !!activity && studioActivityFits(activity.id, childProfile, uiLang, undefined, { sneakEnabled: sneakFreezeFlagOn() });
      const title = isQuest ? studioQuestText[uiLang].title : item.kind === "book" ? copy.book : activity ? studioCopy(uiLang).activities[activity.id].title : copy.unknown;
      const content = <><KidSouvenirSticker kind={item.kind} refId={item.refId} /><span>{title}</span></>;
      return <li key={item.id}>{available ? <button type="button" className="studio-v2__glass-button studio-keepsakes__item" onClick={() => { if (!ledger.isCurrent()) return; if (isQuest) onQuest?.(); else if (item.kind === "book") onBooks(); else if (activity) onActivity(activity.id); }}>{content}</button> : <div className="studio-keepsakes__item">{content}</div>}</li>;
    })}</ul>}
    <button type="button" onClick={onBooks} className="studio-v2__glass-button studio-keepsakes__books" data-studio-books=""><BookOpen size={24} aria-hidden="true" />{copy.books}</button>
      </div>
    </div>
  </section>;
}
export default StudioCollection;
