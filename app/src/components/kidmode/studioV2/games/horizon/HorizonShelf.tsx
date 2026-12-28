import { PosterTile } from "../../studio3/PosterTile";
import { horizonCopy, type HorizonId } from "./catalogue";

export function HorizonTile({ id, lang, open }: {
  id: HorizonId;
  lang: "en" | "he";
  open: (id: HorizonId) => void;
}) {
  return <PosterTile id={id} data-horizon-game={id} title={horizonCopy[lang][id].title} hint={horizonCopy[lang][id].description} onOpen={() => open(id)} />;
}
