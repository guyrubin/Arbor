import React from "react";
import { Fig } from "../../../design/primitives";
import CareStage from "./CareStage";
import type { Composition } from "../../../design/useComposition";
import { useLanguage } from "../../../context/LanguageContext";
import { careCopy } from "./careV10Copy";

/* Care › People: the page's h1 on Care's painting, then who sees the child's record right now
   (you, plus every live share: the roster's rule). A count of adults the parent chose; nothing
   about the child. While the roster loads, or when nobody holds a share, no figure and no lanes. */
export default function PeopleScene({ composition, title, liveCount, loading, childName, children }: {
  composition: Composition;
  title: string;
  liveCount: number;
  loading: boolean;
  childName: string;
  /** Who sees what (the lanes), shown only while shares exist. */
  children?: React.ReactNode;
}) {
  const { uiLang } = useLanguage();
  const c = careCopy(uiLang).people;
  return (
    <>
      <CareStage composition={composition} heading={<h1 id="sharing-h1" className="display-title care-h1">{title}</h1>}
        lead={!loading && liveCount === 0 ? <p className="care-sub">{c.stopWhoNone}</p> : null} />
      {!loading && liveCount > 0 && (
        <section className="care-card care-people-now" aria-labelledby="sharing-h1">
          <Fig n={liveCount + 1} size="xl" unit={c.adultsSee(childName)} sub={c.youAnd(liveCount)} />
          {children}
        </section>
      )}
    </>
  );
}
