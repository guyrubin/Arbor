import { PosterTile } from "../../studio3/PosterTile";
import type { GameLanguage, ValleyGame } from "./valleyGames";

export function ValleyGameTile({ game, lang, open }: { game: ValleyGame; lang: GameLanguage; open: (game: ValleyGame) => void }) {
  return <PosterTile id={game.id} data-valley-game={game.id} title={game.title[lang]} hint={game.invite[lang]} onOpen={() => open(game)} />;
}
