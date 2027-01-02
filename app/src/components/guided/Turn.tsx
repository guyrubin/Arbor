import { useDeadline } from "./useDeadline";
import React, { useEffect, useRef, useState } from "react";
import { clearInvite, peek } from "./bridge";
import "./guided.css";

const turns = {
  en: { title:"Play together", first:"Who starts?", me:"My turn", you:"Your turn", again:"Play again", end:"Back to Studio", swap:"Switch turns", done:"We finished!", listen:"Listen", celebrate:"You made a game together!" },
  he: { title:"משחקים יחד", first:"מי מתחיל?", me:"התור שלי", you:"התור שלך", again:"שוב", end:"חזרה לסטודיו", swap:"מחליפים תורות", done:"סיימנו!", listen:"להאזנה", celebrate:"יצרתם משחק יחד!" },
};
export function Turn({child,lang,speak,buddy}:{child:string;lang:"en"|"he";speak:(line:string)=>void;buddy:React.ReactNode}) {
  const [invitation, setPlay] = useState(() => peek(child));
  useDeadline(invitation?.until);
  const play = invitation && Date.now()<invitation.until ? invitation : undefined;
  const [turn,setTurn] = useState<"me"|"you"|"done"|null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    clearInvite();
    const d = ref.current;
    if (!d || !play) return;
    // Keep Studio's hold-to-exit and its timed goodbye above the game.
    // A modal top-layer dialog would escape the session's inert boundary.
    const siblings=Array.from(d.parentElement?.children??[]).filter((n):n is HTMLElement=>n instanceof HTMLElement && n!==d && !n.inert);
    const dock=d.closest(".s3-home")?.querySelector<HTMLElement>(".s3-dock");
    if(dock && !dock.inert)siblings.push(dock);
    siblings.forEach(n=>{n.inert=true});
    d.show();
    d.querySelector("button")?.focus();
    return () => { d.close(); siblings.forEach(n=>{n.inert=false}); };
  }, [play]);
  if (!play) return null;
  const t = turns[lang];
  const line = play[lang];
  function switchTo(next:"me"|"you") { setTurn(next); speak(t[next]); }
  return <dialog className="gd-box gd-turn" ref={ref} dir={lang==="he"?"rtl":"ltr"} aria-label={t.title} onKeyDown={ev=>{if(ev.key==="Escape")setPlay(undefined)}}>
    <div className="gd-bar"><strong>{t.title}</strong><button type="button" onClick={()=>setPlay(undefined)}>{t.end}</button></div>
    <div aria-hidden="true" className="gd-buddy">{buddy}</div>
    <h2 aria-live="polite">{turn==="done"?t.celebrate:turn?t[turn]:t.first}</h2>
    {turn!=="done" && <><p>{line}</p><button type="button" onClick={()=>Date.now()<play.until?speak(line):setPlay(undefined)}>{t.listen}</button></>}
    <div className="gd-bar">
      {!turn ? <><button type="button" className="gd-primary" onClick={()=>switchTo("me")}>{t.me}</button><button type="button" onClick={()=>switchTo("you")}>{t.you}</button></> :
      turn==="done" ? <button type="button" onClick={()=>setTurn(null)}>{t.again}</button> :
      <><button type="button" className="gd-primary" onClick={()=>switchTo(turn==="me"?"you":"me")}>{t.swap}</button><button type="button" onClick={()=>setTurn("done")}>{t.done}</button></>}
    </div>
  </dialog>;
}
