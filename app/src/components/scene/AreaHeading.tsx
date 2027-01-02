import React from "react";
import type { AspectId } from "../../lib/aboutAspects";
import { DOMAIN_ART, SHELF_ART, type ParentArt } from "../../lib/parentArt";
import "./areaHeading.css";

// The open notebook gets one object, never a picture per pill. Choose by
// subject alone, independent of the child's answers and the record count.
export const ASPECT_ART = {
  temper: SHELF_ART.feelings,
  lang: SHELF_ART.words,
  social: SHELF_ART.family,
  routine: DOMAIN_ART.body,
  sleep: SHELF_ART.sleep,
  senses: SHELF_ART.hands,
  school: SHELF_ART.school,
  strengths: SHELF_ART.play,
} satisfies Record<AspectId, ParentArt>;

export function AreaHeading({ art, children }: { art: ParentArt; children: React.ReactNode }) {
  return (
    <span className="area-heading">
      <img data-art key={art.src} src={art.src} width={56} height={56} alt="" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />
      <span>{children}</span>
    </span>
  );
}
