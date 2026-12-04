import React from "react";
import { DoorOpen, Paintbrush, Sticker } from "lucide-react";
import { StudioSky } from "./studioShell";
import { StudioWorldPlate } from "./StudioStage";
import "./studioBase.css";
import "./studioKeepsakes.css";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useKidSouvenirs } from "../rewards/useKidSouvenirs";
import { souvenirStrip, QUEST_SOUVENIR_REF } from "../rewards/kidSouvenirs";
import { KidSouvenirSticker } from "../rewards/KidSouvenir";
import { sneakFreezeFlagOn } from "../kidWorlds";
import { onKidPiecePointerDown } from "../kidPieceTap";
import { studioActivityFromLegacy, studioActivityFits, type StudioActivityId } from "./studioCatalog";
import { studioCopy } from "./studioCopy";
import { studioCollectionText, studioQuestText } from "./studioProgress";
import { StudioCreationTiles } from './StudioCreationResult';
import { useStudioCreations } from './studioCreations';
import { kidSessionCopy } from '../kidSessionCopy';

/** Live §4: a new child's collection is a designed first page (three pictured steps and one way
 *  on), never a near-empty card. Shown only once both the keepsake ledger and the creations have
 *  loaded empty. Pictures, not digits, mark the steps. KS3-I A6: its button promises only what it
 *  does: on 3.0 it opens Chaos Garage ("Let's make something"), on 2.0 it goes home ("Go to my sky"). */
function KeepsakesFirst({ childId, lang, onHome, onMake }: { childId: string; lang: "en" | "he"; onHome: () => void; onMake?: () => void }) {
  const creations = useStudioCreations(childId);
  if (!creations.loaded || creations.items.length) return null;
  const copy = studioCollectionText[lang];
  const icons = [DoorOpen, Paintbrush, Sticker];
  return <div className="studio-keepsakes__panel studio-keepsakes__first" data-studio-keepsakes-first="">
    <h2>{copy.firstTitle}</h2>
    <ol className="studio-keepsakes__steps">{copy.firstSteps.map((step, i) => { const Icon = icons[i]; return <li key={step}><span aria-hidden="true"><Icon size={20} /></span>{step}</li>; })}</ol>
    <button type="button" className="studio-v2__glass-button studio-keepsakes__make" onClick={onMake ?? onHome} data-studio-keepsakes-make={onMake ? "chaos-garage" : "home"}>{onMake ? copy.firstMake : copy.firstHome}</button>
  </div>;
}

export interface StudioCollectionProps {
  onActivity: (id: StudioActivityId) => void;
  /** A book keepsake opens its own book (the overlay's library reader). */
  onOpenBook: (bookId: string) => void;
  onHome: () => void;
  onQuest?: () => void;
  /** 3.0 only: the empty page's button opens Chaos Garage. Without it (2.0) the button goes home. */
  onMake?: () => void;
}

/** My creations (KS3-I A6, KS-09): the bar names the page (one name, studioCopy.collection), so the
 *  page draws no title card. A short picture strip (the plate) leads, then TWO shelves: "I made"
 *  (the child's creations, each with its save state, reopening in its maker) and "I found" (the
 *  souvenirs; a book keepsake is its cover and opens its book). Each shelf sits on its own panel
 *  with its own empty line; a child with neither sees only the designed first page. */
export function StudioCollection({ onActivity, onOpenBook, onQuest, onHome, onMake }: StudioCollectionProps) {
  const { childProfile } = useArbor(); const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const ledger = useKidSouvenirs(childProfile.id); const copy = studioCollectionText[lang];
  const names = studioCopy(lang);
  const items = souvenirStrip(ledger.items);
  const creations = useStudioCreations(childProfile.id);
  const shelves = kidSessionCopy(lang).shelves;
  const allEmpty = ledger.loaded && !items.length && creations.loaded && !creations.items.length;
  return <section className="studio-v2 studio-keepsakes studio-keepsakes--collection" data-studio-collection="" dir={lang === "he" ? "rtl" : "ltr"} onPointerDownCapture={onKidPiecePointerDown}>
    <StudioSky />
    {/* The bar shows the page's name; the heading keeps it for screen readers (same words). */}
    <h1 className="sr-only" data-studio-collection-title="">{names.collection}</h1>
    <div className="studio-keepsakes__strip" aria-hidden="true"><StudioWorldPlate worldId="stories" sizes="(max-width: 700px) calc(100vw - 32px), 1100px" priority /></div>
    {/* One empty state, never four: a child with nothing made and nothing found sees only the
        designed first page (KeepsakesFirst). Once either shelf holds something, the lede and both
        shelves show, and an empty shelf says what will wait there. */}
    {!allEmpty && <>
    <p className="studio-keepsakes__lede">{copy.empty}</p>
    {/* KS-09: two shelves with different meanings. "I made" holds the child's creations (each reopens
        in its maker, with its save state); "I found" holds the souvenirs earned in games. */}
    <section className="studio-keepsakes__shelf" data-studio-shelf="made" aria-labelledby="studio-shelf-made">
      <h2 id="studio-shelf-made">{shelves.made}</h2>
      {creations.loaded && !creations.items.length ? <p className="studio-keepsakes__shelf-empty">{shelves.madeEmpty}</p> : <ul className="studio-keepsakes__collection"><StudioCreationTiles childId={childProfile.id} onActivity={onActivity} /></ul>}
    </section>
    <section className="studio-keepsakes__shelf" data-studio-shelf="found" aria-labelledby="studio-shelf-found">
      <h2 id="studio-shelf-found">{shelves.found}</h2>
    {!ledger.loaded ? <p role="status">{copy.loading}</p> : !items.length ? <p className="studio-keepsakes__shelf-empty">{shelves.foundEmpty}</p> : <ul className="studio-keepsakes__collection">
      {items.map(item => {
        const isQuest = item.kind === "world" && item.refId === QUEST_SOUVENIR_REF;
        const activity = item.kind === "world" ? studioActivityFromLegacy(item.refId) : undefined;
        const available = isQuest ? !!onQuest : item.kind === "book" || !!activity && studioActivityFits(activity.id, childProfile, lang, undefined, { sneakEnabled: sneakFreezeFlagOn() });
        const title = isQuest ? studioQuestText[lang].title : item.kind === "book" ? copy.book : activity ? names.activities[activity.id].title : copy.unknown;
        const content = <><KidSouvenirSticker kind={item.kind} refId={item.refId} /><span>{title}</span></>;
        const open = () => { if (!ledger.isCurrent()) return; if (isQuest) onQuest?.(); else if (item.kind === "book") onOpenBook(item.refId); else if (activity) onActivity(activity.id); };
        return <li key={item.id}>{available ? <button type="button" className="studio-v2__glass-button studio-keepsakes__item" data-studio-keepsake={item.kind} onClick={open}>{content}</button> : <div className="studio-keepsakes__item">{content}</div>}</li>;
      })}
    </ul>}
    </section>
    </>}
    {allEmpty && <KeepsakesFirst childId={childProfile.id} lang={lang} onHome={onHome} onMake={onMake} />}
  </section>;
}
export default StudioCollection;
