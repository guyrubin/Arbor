import { studioBopArt, studioMakerArt } from "../../../../../lib/kidThemeManifest";
import { STUDIO3_TOYS } from "../../../../../lib/studio3Art";
import type { GameLanguage, ValleyGame } from "./valleyGames";
import "./valleyShelf.css";

const covers = {
  "hoop-hop": [studioMakerArt("paper-boat-s3-sky-480"), STUDIO3_TOYS.ball, studioMakerArt("kit-pep-playful-480")],
  "bloom-brook": [studioMakerArt("tiny-builders-valley-480"), studioBopArt("flower-open"), studioMakerArt("kit-aya-delighted-480")],
  "star-stitch": [studioMakerArt("fox-trail-sky-night-480"), studioBopArt("sun-lit"), studioMakerArt("kit-chock-attentive-480")],
};

export function ValleyGameShelf({ games, lang, open }: { games: ValleyGame[]; lang: GameLanguage; open: (game: ValleyGame) => void }) {
  if (!games.length) return null;
  return <div className="vg-shelf">
    {games.map(game => {
      const [plate, toy, guide] = covers[game.id];
      return <button key={game.id} type="button" className="s3-tile" data-valley-game={game.id} onClick={() => open(game)}>
        <span className="vg-cover" aria-hidden="true">
          {[plate, guide, toy].map(src => <img key={src} src={src} alt="" draggable={false} />)}
        </span>
        <span className="s3-tile__title">{game.title[lang]}</span>
      </button>;
    })}
  </div>;
}
