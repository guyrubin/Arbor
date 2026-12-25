import { STUDIO3_HORIZON } from "../../../../../lib/studio3Art";
import { horizonCopy, type HorizonId } from "./catalogue";
import { HorizonBadge } from "./HorizonBadge";
import "./horizonShelf.css";

export function HorizonTile({ id, lang, open }: {
  id: HorizonId;
  lang: "en" | "he";
  open: (id: HorizonId) => void;
}) {
  return <button type="button" className="s3-tile" data-horizon-game={id} aria-label={horizonCopy[lang][id].title} aria-description={horizonCopy[lang][id].description} onClick={() => open(id)}>
    <span className="s3-tile__art hzn-shelf__scene" aria-hidden="true" style={{ backgroundImage: `url("${STUDIO3_HORIZON.cards[id]}")` }}>
      <HorizonBadge id={id} pin />
    </span>
    <span className="s3-tile__title">{horizonCopy[lang][id].title}</span>
    <span className="s3-tile__hint">{horizonCopy[lang][id].description}</span>
  </button>;
}
