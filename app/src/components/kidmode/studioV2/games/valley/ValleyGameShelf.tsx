import { studioBopArt, studioMakerArt } from "../../../../../lib/kidThemeManifest";
import { STUDIO3_TOYS } from "../../../../../lib/studio3Art";
import type { GameLanguage, ValleyGame } from "./valleyGames";
import "./valleyShelf.css";

const covers = {
  "hoop-hop": [studioMakerArt("paper-boat-s3-sky-480"), STUDIO3_TOYS.ball, studioMakerArt("kit-pep-playful-480")],
  "bloom-brook": [studioMakerArt("tiny-builders-valley-480"), studioBopArt("flower-open"), studioMakerArt("kit-aya-delighted-480")],
  "star-stitch": [studioMakerArt("fox-trail-sky-night-480"), null, studioMakerArt("kit-chock-attentive-480")],
};

export function ValleyGameShelf({ games, lang, open }: { games: ValleyGame[]; lang: GameLanguage; open: (game: ValleyGame) => void }) {
  if (!games.length) return null;
  return <div className="vg-shelf">
    {games.map(game => {
      const [plate, toy, guide] = covers[game.id];
      return <button key={game.id} type="button" className="s3-tile" data-valley-game={game.id} onClick={() => open(game)}>
        <span className="vg-cover" aria-hidden="true">
          <img src={plate} alt="" draggable={false} />
          <img src={guide} alt="" draggable={false} />
          {toy ? <img src={toy} alt="" draggable={false} /> : <svg viewBox="0 0 40 56">
            <path d="M22 8 8 24 28 40" fill="none" stroke="currentColor" strokeDasharray="2 2" strokeWidth="2" />
            {[ [22,8], [8,24], [28,40] ].map(([x,y]) =>
              <path key={x} transform={"translate(" + x + " " + y + ")"} d="M0 -8 2 -2 8 0 2 2 0 8 -2 2 -8 0 -2 -2Z" fill="currentColor" />)}
          </svg>}
        </span>
        <span className="s3-tile__title">{game.title[lang]}</span>
      </button>;
    })}
  </div>;
}
