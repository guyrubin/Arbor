import React, { useEffect, useRef, useState } from "react";
import { clearInvite, peek } from "./bridge";
import "./guided.css";

const turns = {
  en: { title:"Play together", first:"Who starts?", me:"My turn", you:"Your turn", again:"Play again", end:"Back to Studio", swap:"Switch turns", done:"We finished!", listen:"Listen", celebrate:"You made a game together!" },
  he: { title:"משחקים יחד", first:"מי מתחיל?", me:"התור שלי", you:"התור שלך", again:"שוב", end:"חזרה לסטודיו", swap:"מחליפים תורות", done:"סיימנו!", listen:"להאזנה", celebrate:"יצרתם משחק יחד!" },
};
export function Turn({child,lang,speak,buddy}:{child:string;lang:"en"|"he";speak:(line:string)=>void;buddy:React.ReactNode}) {
  const [play, setPlay] = useState(() => peek(child));
  const [turn,setTurn] = useState<"me"|"you"|"done"|null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    clearInvite();
    const d = ref.current;
    if (!d || !play) return;
    d.showModal();
    return () => d.close();
  }, [play]);
  if (!play) return null;
  const t = turns[lang];
  const line = play[lang];
  function switchTo(next:"me"|"you") { setTurn(next); speak(t[next]); }
  return <dialog className="gd-box gd-turn" ref={ref} dir={lang==="he"?"rtl":"ltr"} aria-label={t.title} onCancel={()=>setPlay(undefined)}>
    <div className="gd-bar"><strong>{t.title}</strong><button type="button" onClick={()=>setPlay(undefined)}>{t.end}</button></div>
    <div aria-hidden="true" className="gd-buddy">{buddy}</div>
    <h2 aria-live="polite">{turn==="done"?t.celebrate:turn?t[turn]:t.first}</h2>
    {turn!=="done" && <><p>{line}</p><button type="button" onClick={()=>speak(line)}>{t.listen}</button></>}
    <div className="gd-bar">
      {!turn ? <><button type="button" className="gd-primary" onClick={()=>switchTo("me")}>{t.me}</button><button type="button" onClick={()=>switchTo("you")}>{t.you}</button></> :
      turn==="done" ? <button type="button" onClick={()=>setTurn(null)}>{t.again}</button> :
      <><button type="button" className="gd-primary" onClick={()=>switchTo(turn==="me"?"you":"me")}>{t.swap}</button><button type="button" onClick={()=>setTurn("done")}>{t.done}</button></>}
    </div>
  </dialog>;
}
