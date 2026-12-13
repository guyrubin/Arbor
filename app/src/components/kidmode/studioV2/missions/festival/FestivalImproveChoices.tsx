import type { FestivalMotif } from "../../../../../lib/library/books/festivalOfManyFlowers";
import { FestivalBookHoop, bookMotifName } from "./FestivalBookHoop";
/** The Valley Festival's improve choices on the finish (festivalImprove.ts): change one thing and
 *  watch the show again with it. Each choice is a picture first (a small drawing of the stage with
 *  the place marked, or the cloth itself), its words second, so a five–six child needs no reading.
 *  Optional and additive: the finish's own buttons stay as they are. */
import { TextileScene } from "../../games/makers/stitchGarden/StitchArt";
import type { TextileCreation } from "../../games/makers/stitchGarden/stitchGardenRules";
import type { FestivalBanner } from "./festivalRules";
import { festivalImproveCopy, festivalImproveRows, type FestivalChange, type FestivalImproveProfile, type FestivalSpot } from "./festivalImprove";
import "./festivalImprove.css";

export interface FestivalImproveChoicesProps {
  lang: "en" | "he";
  bookMotif?: FestivalMotif;
  profile: FestivalImproveProfile;
  spot: FestivalSpot;
  banner: FestivalBanner | null;
  own: readonly TextileCreation[];
  onChoose: (change: FestivalChange) => void;
}

export function FestivalImproveChoices({ lang, bookMotif, profile, spot, banner, own, onChoose }: FestivalImproveChoicesProps) {
  const rows = festivalImproveRows(profile, spot, banner, own);
  if (!rows.spots.length && !rows.cloths.length) return null;
  const c = festivalImproveCopy(lang);
  return <section className="fest-improve" data-festival-improve={profile} aria-label={c.heading}>
    <p className="fest-improve__heading">{c.heading}</p>
    {rows.spots.length > 0 && <div className="fest-improve__row" data-festival-improve-row="spot">
      {rows.spots.map((s) => <button key={s} type="button" className="fest-improve__choice" data-festival-spot={s} onClick={() => onChoose({ kind: "spot", spot: s })}>
        <span className="fest-mini" data-spot={s} dir="ltr" aria-hidden="true"><i className="fest-mini__roof" /><i className="fest-mini__box" /><i className="fest-mini__mark" /></span>
        <span>{c.spot[s].button}</span>
      </button>)}
    </div>}
    {rows.cloths.length > 0 && <div className="fest-improve__row" data-festival-improve-row="cloth">
      {rows.cloths.map((b, i) => <button key={`${b.source}:${i}`} type="button" className="fest-improve__choice" data-festival-cloth={b.source} onClick={() => onChoose({ kind: "cloth", banner: b })}>
        <span className="fest-improve__cloth" aria-hidden="true">{b.source === "ready" && bookMotif ? <FestivalBookHoop motif={bookMotif} /> : <TextileScene cloth={b.cloth.cloth} motifs={b.cloth.motifs.map((motif) => ({ motif }))} view="keptHoop" held={2} lang={lang} />}</span>
        <span>{b.source === "own" ? c.cloth.own : bookMotif ? bookMotifName(bookMotif, lang) : c.cloth.ready}</span>
      </button>)}
    </div>}
  </section>;
}
