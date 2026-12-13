import type { FestivalMotif } from "../../../../../lib/library/books/festivalOfManyFlowers";
import { FestivalBookChoices, FestivalBookHoop, bookMotifName } from "./FestivalBookHoop";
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
import { festivalChangeLine, festivalImproveCopy, festivalImproveProfile, festivalOwnCloths, festivalSameBanner, type FestivalChange, type FestivalSpot } from "./festivalImprove";
import { FestivalImproveChoices } from "./FestivalImproveChoices";
import { useMissionEscape } from "../useStepFocus";
import "./festival.css";

export interface FestivalMissionProps {
  /** Optional, one-session design from the end of the Festival book. */
  bookMotif?: FestivalMotif;
  /** The session must include Cozy to offer the separate Stitch Garden maker. */
  makerOpen?: boolean;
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
export default function FestivalMission({ onClose, onMake, next, bookMotif, makerOpen = true }: FestivalMissionProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = festivalCopy(lang);
  const made = useConfirmedStudioCreations(childProfile.id);
  const own = festivalOwnCloth(made.items);
  const [stage, setStage] = useState<FestivalStageId>("invite");
  const [banner, setBanner] = useState<FestivalBanner | null>(null);
  const [take, setTake] = useState(0);
  const [previewMotif, setPreviewMotif] = useState(bookMotif);
  const design = bookMotif ? previewMotif : undefined;
  const readyLabel = design ? bookMotifName(design, lang) : copy.banner.ready;
  // Improve (festivalImprove.ts): where the banner hangs, and the change just made (its line).
  const owns = festivalOwnCloths(made.items);
  const [spot, setSpot] = useState<FestivalSpot>("curtain");
  const [change, setChange] = useState<FestivalChange | null>(null);
  const ownKey = owns.map((cloth) => JSON.stringify(cloth)).join("|");
  // A swapped-in cloth that is no longer confirmed goes back to the start, like the first one.
  useEffect(() => {
    if (banner?.source === "own" && !owns.some((cloth) => festivalSameBanner(banner, { source: "own", cloth }))) { setBanner(null); setStage("invite"); setChange(null); }
  }, [banner, ownKey]); // eslint-disable-line react-hooks/exhaustive-deps -- owns is rebuilt each render; ownKey is its content
  // A cloth that disappears (another child, a refused read) takes its banner off the stage.
  useEffect(() => {
    if (banner?.source === "own" && !own) { setBanner(null); setStage("invite"); }
  }, [banner?.source, own]);
  const go = (to: FestivalStageId) => {
    if (!festivalCanGo(stage, to) || (to === "make" && !makerOpen)) return;
    setChange(null);
    if (to === "leave") { onClose(); return; }
    if (to === "make") { markFestivalMaking(childProfile.id); onMake(); return; }
    if (to === "preview" && !own) return;
    if (to === "default") setBanner(festivalBanner("ready", own));
    if (to === "preview") setBanner(festivalBanner("own", own));
    if (to === "stage") { setTake((n) => n + 1); if (banner?.source === "own") clearFestivalMaking(); }
    setStage(to);
  };
  const waiting = !own && festivalWasMaking(childProfile.id);
  const invitation = !makerOpen ? (own ? copy.invite.choose : copy.invite.offer)
    : own ? copy.invite.withCloth : waiting ? `${copy.invite.noCloth} ${copy.invite.waiting}` : copy.invite.noCloth;
  const line = stage === "invite" ? invitation
    : stage === "preview" ? copy.preview
    : stage === "default" ? copy.ready
    : stage === "stage" && change ? festivalChangeLine(lang, change)
    : stage === "stage" ? (banner?.source === "own" ? copy.show.own : copy.show.ready)
    : copy.finish;
  useGameVoice({ childId: childProfile.id, lang, text: line, cueKey: `${stage}:${take}` });
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  // Escape closes the Festival also inside Kid Mode, whose page-wide Escape lock (document capture,
  // stopPropagation) never lets onKeyDown hear it; the listener marks it handled (no double close).
  const rootRef = useRef<HTMLElement | null>(null);
  useMissionEscape(rootRef, onClose);
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };

  const baseLabel = !banner || stage === "invite" ? copy.banner.plain : banner.source === "own" ? copy.banner.own : readyLabel;
  const stageLabel = banner && stage !== "invite" && spot !== "curtain" ? `${baseLabel}, ${festivalImproveCopy(lang).spot[spot].where}` : baseLabel;
  /** Change one thing from the finish, then watch the show again with it (finish → stage). */
  const improve = (next: FestivalChange) => {
    if (stage !== "finish") return;
    if (next.kind === "spot") setSpot(next.spot); else setBanner(next.banner);
    go("stage");
    setChange(next);
  };
  const showsStage = stage === "invite" || stage === "stage" || stage === "finish";
  return <section ref={rootRef} className="fest" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"} data-festival={stage} onKeyDown={onKey}>
    <div className="fest__bar">
      <h2 className="fest__title">{copy.title}</h2>
      <button type="button" ref={closeRef} className="fest__close" aria-label={copy.close} data-festival-close="" onClick={() => go("leave")}><X size={24} aria-hidden="true" /></button>
    </div>
    <div className="fest__body">
      {showsStage
        ? <FestivalStage bookMotif={design} banner={stage === "invite" ? null : banner} lang={lang} label={stageLabel} show={stage === "stage"} take={take} spot={spot} />
        : banner && <div className="fest__cloth" role="img" aria-label={banner.source === "own" ? copy.banner.own : readyLabel} data-festival-preview={banner.source}>
          {design && banner.source === "ready" ? <FestivalBookHoop motif={design} /> : <TextileScene cloth={banner.cloth.cloth} motifs={banner.cloth.motifs.map((motif) => ({ motif }))} view="keptHoop" held={2} lang={lang} />}
        </div>}
      <p className="fest__say" aria-live="polite" key={`${stage}:${take}`} data-festival-line="">{line}</p>
      <div className="fest__choices">
        {stage === "invite" && <>
          {own && <button type="button" className="fest__go fest__go--main" data-festival-go="preview" onClick={() => go("preview")}><Flag size={20} aria-hidden="true" />{copy.buttons.useMine}</button>}
          <button type="button" className={`fest__go${own ? "" : " fest__go--main"}`} data-festival-go="default" onClick={() => go("default")}>{design ? <FestivalBookHoop motif={design} /> : <Sparkle size={20} aria-hidden="true" />}{design ? readyLabel : copy.buttons.ready}</button>
          {makerOpen && <button type="button" className="fest__go" data-festival-go="make" onClick={() => go("make")}><Flower size={20} aria-hidden="true" />{own ? copy.buttons.makeNew : copy.buttons.make}</button>}
          <button type="button" className="fest__go fest__go--quiet" data-festival-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
        </>}
        {stage === "preview" && <>
          <button type="button" className="fest__go fest__go--main" data-festival-go="stage" onClick={() => go("stage")}><Flag size={20} aria-hidden="true" />{copy.buttons.hang}</button>
          <button type="button" className="fest__go" data-festival-go="default" onClick={() => go("default")}>{design ? <FestivalBookHoop motif={design} /> : <Sparkle size={20} aria-hidden="true" />}{design ? readyLabel : copy.buttons.ready}</button>
          {makerOpen && <button type="button" className="fest__go" data-festival-go="make" onClick={() => go("make")}><Flower size={20} aria-hidden="true" />{copy.buttons.makeNew}</button>}
        </>}
        {stage === "default" && <>
          {design && <FestivalBookChoices motif={design} lang={lang} choose={setPreviewMotif} />}
          <button type="button" className="fest__go fest__go--main" data-festival-go="stage" onClick={() => go("stage")}><Flag size={20} aria-hidden="true" />{copy.buttons.hang}</button>
          <button type="button" className="fest__go fest__go--quiet" data-festival-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
        </>}
        {stage === "stage" && <button type="button" className="fest__go fest__go--main" data-festival-go="finish" onClick={() => go("finish")}><Play size={20} aria-hidden="true" />{copy.buttons.next}</button>}
        {stage === "finish" && <>
          <button type="button" className="fest__go" data-festival-go="stage" onClick={() => go("stage")}><RotateCcw size={20} aria-hidden="true" />{copy.buttons.replay}</button>
          {makerOpen && <button type="button" className="fest__go" data-festival-go="make" onClick={() => go("make")}><Flower size={20} aria-hidden="true" />{own ? copy.buttons.makeNew : copy.buttons.make}</button>}
          <button type="button" className="fest__go fest__go--main" data-festival-go="leave" onClick={() => go("leave")}>{copy.buttons.leave}</button>
        </>}
      </div>
      {stage === "finish" && <FestivalImproveChoices bookMotif={design} lang={lang} profile={festivalImproveProfile(childProfile)} spot={spot} banner={banner} own={owns} onChoose={improve} />}
      {stage === "finish" && next}
    </div>
  </section>;
}
