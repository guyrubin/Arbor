import React from "react";
import PlaceScene from "../../scene/PlaceScene";
import type { Composition } from "../../../design/useComposition";

/* The head the Care screens share (Visits, the Teacher brief, People, Records): a strip of
   Care's painting with the page's own h1 and its line (painted home, 28 Dec 2026). On desktop
   the words stand on the open wall; on a phone the strip is short, so they stand on the sheet
   under it, clear of the people in the painting. The caller owns the h1 (`display-title`). */
export default function CareStage({ composition, heading, lead }: { composition: Composition; heading: React.ReactNode; lead?: React.ReactNode }) {
  return composition === "desk"
    ? <PlaceScene scene="care" size="strip" className="care-place">{heading}{lead}</PlaceScene>
    : (
      <>
        <PlaceScene scene="care" size="strip" className="care-place">{null}</PlaceScene>
        <div className="care-head">{heading}{lead}</div>
      </>
    );
}
