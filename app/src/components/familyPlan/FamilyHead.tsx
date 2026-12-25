import React from "react";
import PlaceScene from "../scene/PlaceScene";

/**
 * The head the Family views share: the place's scene with the view's own h1 on its open sky, and
 * the view switch resting over the scene's lower edge, so the switch stays put between views.
 * `end` holds the view's one figure or action (coverage, "Add a school message").
 */
export function FamilyHead({ kicker, title, titleId, lead, tabs, end }: {
  kicker: string;
  title: React.ReactNode;
  titleId: string;
  /** The view's line of context (desk; the phone carries it further down the page). */
  lead?: string;
  tabs?: React.ReactNode;
  end?: React.ReactNode;
}) {
  return (
    <>
      <PlaceScene scene="family" lap className="fam-scene">
        <span className="kicker">{kicker}</span>
        <h1 className="display-title" id={titleId}>{title}</h1>
        {lead && <p className="fam-lead">{lead}</p>}
      </PlaceScene>
      <div className="place-scene-lap fam-lap">{tabs}{end}</div>
    </>
  );
}

/** A quiet card that folds on the phone and stays open on the desk; its content is always in the page. */
export function FoldCard({ fold, title, titleId, sub, children }: { fold: boolean; title: string; titleId: string; sub?: React.ReactNode; children: React.ReactNode }) {
  const head = <><h2 className="fw-hd" id={titleId}>{title}</h2>{sub != null && <span className="small">{sub}</span>}</>;
  if (!fold) return <><div className="line between fam-fold-h">{head}</div>{children}</>;
  return (
    <details className="fam-fold">
      <summary>{head}</summary>
      <div className="fp-col" style={{ gap: 10 }}>{children}</div>
    </details>
  );
}
