import { Sparkles } from "lucide-react";
import { STUDIO3_HORIZON } from "../../../../../lib/studio3Art";
import { horizonCopy, newGamesLabel, type HorizonId } from "./catalogue";
import { HorizonBadge } from "./HorizonBadge";
import "./horizonShelf.css";

export function HorizonShelf({ games, lang, open }: {
  games: readonly { id: HorizonId }[];
  lang: "en" | "he";
  open: (id: HorizonId) => void;
}) {
  if (!games.length) return null;
  return (
    <section className="hzn-shelf" aria-label={newGamesLabel[lang]}>
      <h3><Sparkles size={18} aria-hidden="true" />{newGamesLabel[lang]}</h3>
      <div className="hzn-shelf__row">
        {games.map(({ id }) => (
          <button type="button" className="s3-tile" key={id} data-horizon-game={id} onClick={() => open(id)}>
            <span className="hzn-shelf__scene" aria-hidden="true" style={{ backgroundImage: `url("${STUDIO3_HORIZON.cards[id]}")` }}>
              <HorizonBadge id={id} pin />
            </span>
            <span className="s3-tile__title">{horizonCopy[lang][id].title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
