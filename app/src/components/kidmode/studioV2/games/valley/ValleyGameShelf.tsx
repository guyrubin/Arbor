import { studioBopArt, studioMakerArt } from "../../../../../lib/kidThemeManifest";
import { STUDIO3_TOYS, STUDIO3_WOOL } from "../../../../../lib/studio3Art";
import type { GameLanguage, ValleyGame } from "./valleyGames";
import "./valleyShelf.css";

const covers = {
  "hoop-hop": [studioMakerArt("paper-boat-s3-sky-480"), STUDIO3_TOYS.ball, studioMakerArt("kit-pep-playful-480")],
  "bloom-brook": [studioMakerArt("tiny-builders-valley-480"), studioBopArt("flower-open"), studioMakerArt("kit-aya-delighted-480")],
  // A picture of the game itself: ball, yarn and basket are already in it.
  "wool-run": [STUDIO3_WOOL.card, null, null],
  "star-stitch": [studioMakerArt("fox-trail-sky-night-480"), null, studioMakerArt("kit-chock-attentive-480")],
};

export function ValleyGameTile({ game, lang, open }: { game: ValleyGame; lang: GameLanguage; open: (game: ValleyGame) => void }) {
  const [plate, toy, guide] = covers[game.id];
  return <button type="button" className="s3-tile" data-valley-game={game.id} aria-label={game.title[lang]} aria-description={game.invite[lang]} onClick={() => open(game)}>
    <span className="s3-tile__art vg-cover" aria-hidden="true">
      <img src={plate} alt="" draggable={false} />
      {guide && <img src={guide} alt="" draggable={false} />}
      {toy ? <img src={toy} alt="" draggable={false} /> : guide && <svg viewBox="0 0 40 56">
        <path d="M22 8 8 24 28 40" fill="none" stroke="currentColor" strokeDasharray="2 2" strokeWidth="2" />
        {[ [22,8], [8,24], [28,40] ].map(([x,y]) =>
          <path key={x} transform={"translate(" + x + " " + y + ")"} d="M0 -8 2 -2 8 0 2 2 0 8 -2 2 -8 0 -2 -2Z" fill="currentColor" />)}
      </svg>}
    </span>
    <span className="s3-tile__title">{game.title[lang]}</span>
    <span className="s3-tile__hint">{game.invite[lang]}</span>
  </button>;
}
