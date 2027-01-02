import { practicePilotOpen } from "../../content/pilotRenderable";
import React,{lazy,Suspense,useState} from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useKidMode } from "../kidmode/KidModeContext";
import { ageYearsFromProfile } from "../../lib/childAge";
import { copy } from "./copy";
import "./guided.css";

const Guide = lazy(()=>import("./Guide"));
export function GuideDoor({domain}:{domain?:string}) {
  const {childProfile} = useArbor();
  const {uiLang} = useLanguage();
  const {isKidModeOpen} = useKidMode();
  const [session,setSession] = useState<string|null>(null);
  const age = childProfile ? ageYearsFromProfile(childProfile) : 0;
  const lang = uiLang==="he"?"he":"en";
  const key = JSON.stringify([childProfile?.id,domain,lang,age]);
  if (!practicePilotOpen() || !childProfile?.id || isKidModeOpen || age<1 || age>12) return null;
  return <div className="gd-door">
    <button type="button" aria-haspopup="dialog" onClick={()=>setSession(key)}>{copy[lang].open}<span aria-hidden="true">＋</span></button>
    {session===key && <Suspense fallback={<span role="status">…</span>}><Guide key={key} domain={domain} lang={lang} age={age} child={childProfile.id} close={()=>setSession(null)}/></Suspense>}
  </div>;
}
