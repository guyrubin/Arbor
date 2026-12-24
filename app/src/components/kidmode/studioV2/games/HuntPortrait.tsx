import { STUDIO3_CAST } from "../../../../lib/studio3Art";

/** Both of the show's dogs, using their approved season portraits. */
export function HuntPortrait() {
  return <svg aria-hidden="true" viewBox="0 0 128 112" width="100%" height="100%">
    <image href={STUDIO3_CAST.chock.src360} x="4" y="2" width="49" height="106" />
    <image href={STUDIO3_CAST.pep.src360} x="45" y="18" width="80" height="92" />
  </svg>;
}
