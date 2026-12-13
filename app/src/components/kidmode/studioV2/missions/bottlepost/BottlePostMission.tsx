import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Lock, Play, RotateCcw, Sparkle, Waves, Wrench, X } from "lucide-react";
import { useArbor } from "../../../../../context/ArborContext";
import { useLanguage } from "../../../../../context/LanguageContext";
import { useGameVoice } from "../../../game/useGameVoice";
import { useConfirmedStudioCreations } from "../../studioCreations";
import { markStudio3Resume } from "../../studio3/studio3Continue";
import { bottlePostCopy } from "./bottlePostCopy";
import {
  BOTTLE_POST_MAKER, bottlePostBottle, bottlePostCanGo, bottlePostNotes, bottlePostOwnBottle, bottlePostProfile, bottlePostWasMaking,
  clearBottlePostMaking, markBottlePostMaking, type BottlePostBottle, type BottlePostNote, type BottlePostStageId,
} from "./bottlePostRules";
import BottleCanal from "./BottleCanal";
import BottleFloat, { NotePicture } from "./BottleFloat";
import { useMissionEscape, useReturnFocus, useStepFocus } from "../useStepFocus";
import "./bottlePost.css";

export interface BottlePostMissionProps {
  /** Leave: back to the trail room, nothing lost, nothing marked. */
  onClose: () => void;
  /** Make (or make better): open the existing Bottle Lab maker (the room's own activity door). */
  onMake: () => void;
  /** Bottle Post lives on the Trail, but making a bottle needs Toybox. */
  makerOpen?: boolean;
  /** Valley Missions (missions/discover): shown under the finish's own buttons (next in the valley). */
  next?: ReactNode;
}

/** The Bottle Post, played over the Mystery Trail room: invite → (my bottle | ready-made) → pick a
 *  picture and cap it → float → finish (Bebe answers), with a close on every stage. The child's
 *  bottle is offered only once the existing confirmed creation read returns it (owner + child
 *  scope, acknowledged): until then, and for a pending or failed save, the ready-made bottle is
 *  the offer and nothing says "your". Replay sends another message; "make my bottle better"
 *  returns to the kept bottle in Bottle Lab (its own reopen), which the canal then uses. */
export default function BottlePostMission({ onClose, onMake, next, makerOpen = true }: BottlePostMissionProps) {
  const { childProfile } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = bottlePostCopy(lang);
  const made = useConfirmedStudioCreations(childProfile.id);
  const own = bottlePostOwnBottle(made.items);
  const ownKey = own ? JSON.stringify(own) : "";
  const profile = bottlePostProfile(childProfile) ?? "picture";
  const [stage, setStage] = useState<BottlePostStageId>("invite");
  const [bottle, setBottle] = useState<BottlePostBottle | null>(null);
  const [note, setNote] = useState<BottlePostNote | null>(null);
  const [capped, setCapped] = useState(false);
  const [take, setTake] = useState(0);
  // A bottle that is no longer confirmed (another child, a refused read, a changed keep) goes
  // back to the start: the canal never carries a bottle the read does not return.
  useEffect(() => {
    if (bottle?.source === "own" && JSON.stringify(bottle.bottle) !== ownKey) { setBottle(null); setNote(null); setCapped(false); setStage("invite"); }
  }, [bottle, ownKey]);
  const go = (to: BottlePostStageId | "make") => {
    if (!bottlePostCanGo(stage, to)) return;
    if (to === "leave") { onClose(); return; }
    if (to === "make") {
      if (!makerOpen) return;
      markBottlePostMaking(childProfile.id);
      // From the finish with the child's own bottle: Bottle Lab opens on its kept bottle.
      if (stage === "finish" && own) markStudio3Resume(BOTTLE_POST_MAKER);
      onMake();
      return;
    }
    if (to === "preview" && !own) return;
    if (to === "preview") setBottle(bottlePostBottle("own", own));
    if (to === "ready") setBottle(bottlePostBottle("ready", own));
    if (to === "pick") { setNote(null); setCapped(false); }
    if (to === "float") { if (!note || !capped) return; setTake((n) => n + 1); if (bottle?.source === "own") clearBottlePostMaking(); }
    setStage(to);
  };
  const choose = (n: BottlePostNote) => { if (stage !== "pick") return; setNote(n); setCapped(false); };
  const cap = () => { if (stage === "pick" && note) setCapped(true); };

  const waiting = !own && bottlePostWasMaking(childProfile.id);
  const source = bottle?.source ?? "ready";
  const line = stage === "invite" ? (own ? copy.invite.withBottle : !makerOpen ? copy.invite.readyOnly : waiting ? `${copy.invite.noBottle} ${copy.invite.waiting}` : copy.invite.noBottle)
    : stage === "preview" ? copy.preview
    : stage === "ready" ? copy.ready
    : stage === "pick" ? (capped ? copy.capped : note ? copy.picked : copy.pick)
    : stage === "float" ? copy.float[source]
    : note ? `${copy.replies[note]} ${copy.finish[source]}` : copy.finish[source];
  useGameVoice({ childId: childProfile.id, lang, text: line, cueKey: `${stage}:${take}:${note ?? ""}:${capped}` });
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  // A new step (or the cap going on): focus moves to the step's own main control, never left on
  // the page body when the button that led here goes away.
  // Closed: focus goes back to the door in the room that opened it.
  useReturnFocus("[data-bottle-post-door]");
  const rootRef = useRef<HTMLElement | null>(null);
  // Escape closes the mission, also inside Kid Mode (whose page-wide Escape lock would swallow onKeyDown).
  useMissionEscape(rootRef, onClose);
  useStepFocus(rootRef, `${stage}:${capped}`, stage === "pick" ? (capped ? '[data-bottle-post-go="float"]' : note ? "[data-bottle-post-cap]" : "button[data-bottle-post-note]")
    : stage === "float" ? '[data-bottle-post-go="finish"]' : stage === "finish" ? '[data-bottle-post-go="pick"]' : stage === "invite" ? "[data-bottle-post-close]" : '[data-bottle-post-go="pick"]');
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };

  const bottleLabel = source === "own" ? copy.labels.bottleOwn : copy.labels.bottleReady;
  const sceneLabel = stage === "invite" ? copy.labels.scene : source === "own" ? copy.labels.floatOwn : copy.labels.floatReady;
  const showsCanal = stage === "invite" || stage === "float" || stage === "finish";
  const notes = bottlePostNotes(profile);
  return <section ref={rootRef} className="bp" aria-label={copy.title} dir={lang === "he" ? "rtl" : "ltr"} data-bottle-post={stage} data-bottle-post-profile={profile} onKeyDown={onKey}>
    <div className="bp__bar">
      <h2 className="bp__title">{copy.title}</h2>
      <button type="button" ref={closeRef} className="bp__close" aria-label={copy.close} data-bottle-post-close="" onClick={() => go("leave")}><X size={24} aria-hidden="true" /></button>
    </div>
    <div className="bp__body">
      {showsCanal
        ? <BottleCanal bottle={stage === "invite" ? null : bottle} note={stage === "invite" ? null : note} stage={stage === "invite" ? "invite" : stage === "float" ? "float" : "finish"} label={sceneLabel} take={take} />
        : bottle && <div className="bp__bottle" data-bottle-post-preview={bottle.source}>
          <BottleFloat bottle={bottle.bottle} note={stage === "pick" ? note : null} capped={stage === "pick" && capped}
            label={stage === "pick" && note ? `${bottleLabel}. ${copy.labels.inside(copy.notes[note])}` : bottleLabel} />
        </div>}
      <p className="bp__say" aria-live="polite" key={`${stage}:${take}:${note ?? ""}:${capped}`} data-bottle-post-line="">{line}</p>
      {/* The step's one action (cap on, into the water) stays right under the line; the pictures follow. */}
      {stage === "pick" && <div className="bp__choices" data-bottle-post-step="">
        {note && !capped && <button type="button" className="bp__go bp__go--main" data-bottle-post-cap="" onClick={cap}><Lock size={20} aria-hidden="true" />{copy.buttons.cap}</button>}
        {capped && <button type="button" className="bp__go bp__go--main" data-bottle-post-go="float" onClick={() => go("float")}><Waves size={20} aria-hidden="true" />{copy.buttons.send}</button>}
        <button type="button" className="bp__go bp__go--quiet" data-bottle-post-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
      </div>}
      {stage === "pick" && <div className="bp__notes" role="group" aria-label={copy.pick} data-bottle-post-notes={notes.length}>
        {notes.map((n) => <button key={n} type="button" className="bp__note" aria-pressed={note === n} data-bottle-post-note={n} onClick={() => choose(n)}>
          <span className="bp__note-art" aria-hidden="true"><NotePicture note={n} /></span>
          <span>{copy.notes[n]}</span>
        </button>)}
      </div>}
      {stage !== "pick" && <div className="bp__choices">
        {stage === "invite" && <>
          {own && <button type="button" className="bp__go bp__go--main" data-bottle-post-go="preview" onClick={() => go("preview")}><Waves size={20} aria-hidden="true" />{copy.buttons.useMine}</button>}
          <button type="button" className={`bp__go${own ? "" : " bp__go--main"}`} data-bottle-post-go="ready" onClick={() => go("ready")}><Sparkle size={20} aria-hidden="true" />{copy.buttons.ready}</button>
          {makerOpen && <button type="button" className="bp__go" data-bottle-post-go="make" onClick={() => go("make")}><Wrench size={20} aria-hidden="true" />{own ? copy.buttons.makeNew : copy.buttons.make}</button>}
          <button type="button" className="bp__go bp__go--quiet" data-bottle-post-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
        </>}
        {stage === "preview" && <>
          <button type="button" className="bp__go bp__go--main" data-bottle-post-go="pick" onClick={() => go("pick")}><Play size={20} aria-hidden="true" />{copy.buttons.next}</button>
          <button type="button" className="bp__go" data-bottle-post-go="ready" onClick={() => go("ready")}><Sparkle size={20} aria-hidden="true" />{copy.buttons.ready}</button>
          {makerOpen && <button type="button" className="bp__go" data-bottle-post-go="make" onClick={() => go("make")}><Wrench size={20} aria-hidden="true" />{copy.buttons.makeNew}</button>}
        </>}
        {stage === "ready" && <>
          <button type="button" className="bp__go bp__go--main" data-bottle-post-go="pick" onClick={() => go("pick")}><Play size={20} aria-hidden="true" />{copy.buttons.next}</button>
          <button type="button" className="bp__go bp__go--quiet" data-bottle-post-go="leave" onClick={() => go("leave")}>{copy.buttons.notNow}</button>
        </>}
        {stage === "float" && <button type="button" className="bp__go bp__go--main" data-bottle-post-go="finish" onClick={() => go("finish")}><Play size={20} aria-hidden="true" />{copy.buttons.next}</button>}
        {stage === "finish" && <>
          <button type="button" className="bp__go" data-bottle-post-go="pick" onClick={() => go("pick")}><RotateCcw size={20} aria-hidden="true" />{copy.buttons.again}</button>
          {makerOpen && <button type="button" className="bp__go" data-bottle-post-go="make" onClick={() => go("make")}><Wrench size={20} aria-hidden="true" />{own ? copy.buttons.better : copy.buttons.make}</button>}
          <button type="button" className="bp__go bp__go--main" data-bottle-post-go="leave" onClick={() => go("leave")}>{copy.buttons.leave}</button>
        </>}
      </div>}
      {stage === "finish" && next}
    </div>
  </section>;
}
