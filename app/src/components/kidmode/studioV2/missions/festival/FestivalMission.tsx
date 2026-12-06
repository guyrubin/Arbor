import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Flag, Flower, Play, RotateCcw, Sparkle, X } from "lucide-react";
import { useArbor } from "../../../../../context/ArborContext";
import { useLanguage } from "../../../../../context/LanguageContext";
import { useGameVoice } from "../../../game/useGameVoice";
import { useConfirmedStudioCreations } from "../../studioCreations";
import { festivalCopy } from "./festivalCopy";
import { clearFestivalMaking, festivalBanner, festivalCanGo, festivalOwnCloth, festivalWasMaking, markFestivalMaking, type FestivalBanner, type FestivalStageId } from "./festivalRules";
import FestivalStage from "./FestivalStage";
import { TextileScene } from "../../games/makers/stitchGarden/StitchArt";
import "./festival.css";

export interface FestivalMissionProps {
  /** Leave: back to the Story room, nothing lost, nothing marked. */
  onClose: () => void;
  /** Make: open the existing Stitch Garden maker (the room's own activity route). */
  onMake: () => void;
  /** Valley Missions (missions/discover): shown under the finish's own buttons (next in the valley). */
  next?: ReactNode;
}

/** The Valley Festival, played over the Story room: invite → (make | preview | ready-made) → stage →
 *  finish, with a close button on every stage. The child's cloth is offered only once the existing
 *  confirmed creation read returns it (owner + child scope, acknowledged): until then, and for a
 *  pending or failed save, the ready-made banner is the offer and nothing says "kept". */
export default function FestivalMission({ onClose, onMake, next }: FestivalMissionProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = festivalCopy(lang);
  const made = useConfirmedStudioCreations(childProfile.id);
  const own = festivalOwnCloth(made.items);
  const [stage, setStage] = useState<FestivalStageId>("invite");
  const [banner, setBanner] = useState<FestivalBanner | null>(null);
  const [take, setTake] = useState(0);
  // A cloth that disappears (another child, a refused read) takes its banner off the stage.
  useEffect(() => {
    if (banner?.source === "own" && !own) { setBanner(null); setStage("invite"); }
  }, [banner?.source, own]);
  const go = (to: FestivalStageId) => {
    if (!festivalCanGo(stage, to)) return;
    if (to === "leave") { onClose(); return; }
    if (to === "make") { markFestivalMaking(childProfile.id); onMake(); return; }
    if (to === "preview" && !own) return;
    if (to === "default") setBanner(festivalBanner("ready", own));
    if (to === "preview") setBanner(festivalBanner("own", own));
    if (to === "stage") { setTake((n) => n + 1); if (banner?.source === "own") clearFestivalMaking(); }
    setStage(to);
  };
  const waiting = !own && festivalWasMaking(childProfile.id);
  const line = stage === "invite" ? (own ? copy.invite.withCloth : waiting ? `${copy.invite.noCloth} ${copy.invite.waiting}` : copy.invite.noCloth)
    : stage === "preview" ? copy.preview
    : stage === "default" ? copy.ready
    : stage === "stage" ? (banner?.source === "own" ? copy.show.own : copy.show.ready)
    : copy.finish;
  useGameVoice({ childId: childProfile.id, lang, text: line, cueKey: `${stage}:${take}` });
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };

  const stageLabel = !banner || stage === "invite" ? copy.banner.plain : banner.source === "own" ? copy.banner.own : copy.banner.ready;
  const showsStage = stage === "invite" || stage === "stage" || stage === "finish";
  return <section className="fest" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"} data-festival={stage} onKeyDown={onKey}>
    <div className="fest__bar">
      <h2 className="fest__title">{copy.title}</h2>
      <button type="button" ref={closeRef} className="fest__close" aria-label={copy.close} data-festival-close="" onClick={() => go("leave")}><X size={24} aria-hidden="true" /></button>
    </div>
    <div className="fest__body">
      {showsStage
        ? <FestivalStage banner={stage === "invite" ? null : banner} lang={lang} label={stageLabel} show={stage === "stage"} take={take} />
        : banner && <div className="fest__cloth" role="img" aria-label={banner.source === "own" ? copy.banner.own : copy.banner.ready} data-festival-preview={banner.source}>
          <TextileScene cloth={banner.cloth.cloth} motifs={banner.cloth.motifs.map((motif) => ({ motif }))} view="keptHoop" held={2} lang={lang} />
        </div>}
      <p className="fest__say" aria-live="polite" key={`${stage}:${take}`} data-festival-line="">{line}</p>
      <div className="fest__choices">
        {stage === "invite" && <>
          {own && <button type="button" className="fest__go fest__go--main" data-festival-go="preview" onClick={() => go("preview")}><Flag size={20} aria-hidden="true" />{copy.buttons.useMine}</button>}
          <button type="button" className={`fest__go${own ? "" : " fest__go--main"}`} data-festival-go="default" onClick={() => go("default")}><Sparkle size={20} aria-hidden="true" />{copy.buttons.ready}</button>
          <button type="button" className="fest__go" data-festival-go="make" onClick={() => go("make")}><Flower size={20} aria-hidden="true" />{own ? copy.buttons.makeNew : copy.buttons.make}</button>
          <button type="button" className="fest__go fest__go--quiet" data-festival-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
        </>}
        {stage === "preview" && <>
          <button type="button" className="fest__go fest__go--main" data-festival-go="stage" onClick={() => go("stage")}><Flag size={20} aria-hidden="true" />{copy.buttons.hang}</button>
          <button type="button" className="fest__go" data-festival-go="default" onClick={() => go("default")}><Sparkle size={20} aria-hidden="true" />{copy.buttons.ready}</button>
          <button type="button" className="fest__go" data-festival-go="make" onClick={() => go("make")}><Flower size={20} aria-hidden="true" />{copy.buttons.makeNew}</button>
        </>}
        {stage === "default" && <>
          <button type="button" className="fest__go fest__go--main" data-festival-go="stage" onClick={() => go("stage")}><Flag size={20} aria-hidden="true" />{copy.buttons.hang}</button>
          <button type="button" className="fest__go fest__go--quiet" data-festival-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
        </>}
        {stage === "stage" && <button type="button" className="fest__go fest__go--main" data-festival-go="finish" onClick={() => go("finish")}><Play size={20} aria-hidden="true" />{copy.buttons.next}</button>}
        {stage === "finish" && <>
          <button type="button" className="fest__go" data-festival-go="stage" onClick={() => go("stage")}><RotateCcw size={20} aria-hidden="true" />{copy.buttons.replay}</button>
          <button type="button" className="fest__go" data-festival-go="make" onClick={() => go("make")}><Flower size={20} aria-hidden="true" />{own ? copy.buttons.makeNew : copy.buttons.make}</button>
          <button type="button" className="fest__go fest__go--main" data-festival-go="leave" onClick={() => go("leave")}>{copy.buttons.leave}</button>
        </>}
      </div>
      {stage === "finish" && next}
    </div>
  </section>;
}
