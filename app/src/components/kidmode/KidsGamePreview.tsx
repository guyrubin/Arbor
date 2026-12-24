import { useState } from "react";
import { translate } from "../../lib/i18n";
import { useArbor } from "../../context/ArborContext";
import { STUDIO3_GARAGE, STUDIO3_HORIZON } from "../../lib/studio3Art";
import { StudioActivityArt } from "./studioV2/StudioActivityArt";
import { studioCopy } from "./studioV2/studioCopy";
import { studio3Copy } from "./studioV2/studio3/studio3Copy";
import { studioGameVoice } from "./studioV2/studioGameVoice";
import { STUDIO_GAME_SELECTION, STUDIO_MAKER_IDS, type StudioLanguage } from "./studioV2/studioCatalog";
import { HorizonGame } from "./studioV2/games/horizon/HorizonGame";
import { HORIZON, horizonCopy, horizonPace, newGamesLabel, type Pace, type HorizonId } from "./studioV2/games/horizon/catalogue";
import { VALLEY_GAMES } from "./studioV2/games/valley/valleyGames";
import { gameWords } from "./studioV2/games/valley/gameCopy";
import { studioMakerArt } from "../../lib/kidThemeManifest";
import "./studioV2/studioTokens.css";
import "./kidsGamePreview.css";

const paces: Pace[] = ["gentle", "classic", "expert"];

/** Parent-only. Mount just the arcade mechanic. No handover, game session,
 * timer, microphone, completion provider, saved creation or progress write.
 * Other games share their own illustrated opening and instructions. */
export default function KidsGamePreview({ lang, onClose }: { lang: StudioLanguage; onClose: () => void }) {
  const { childProfile } = useArbor();
  const he = lang === "he";
  const [pace, setPace] = useState(() => horizonPace(childProfile));
  const [game, setGame] = useState<HorizonId | null>("skyshift");
  return (
    <div className="ks-preview" dir={he ? "rtl" : "ltr"} data-kid-studio="">
      <p className="ks-line">{translate(lang, "kidsStudio.preview.intro")}</p>
      <div className="ks-preview__tabs" role="group" aria-label={newGamesLabel[lang]}>
        {HORIZON.map(({ id }) => (
          <button type="button" key={id} data-preview-game={id} aria-pressed={game === id} onClick={() => setGame(id)}>
            <img src={STUDIO3_HORIZON.badges[id]} alt="" />{horizonCopy[lang][id].title}
          </button>
        ))}
      </div>
      {game && <>
        <div className="ks-preview__paces" role="group" aria-label={translate(lang, "kidsStudio.preview.pace")}>
          {paces.map(p => (
            <button type="button" key={p} data-preview-pace={p} aria-pressed={pace === p} onClick={() => setPace(p)}>
              {translate(lang, `kidsStudio.preview.${p}`)}
            </button>
          ))}
        </div>
        <div className="ks-preview__play">
          <HorizonGame key={game + pace} id={game} previewPace={pace} onBack={onClose} />
        </div>
      </>}
      <button type="button" className="ks-pin" aria-expanded={!game} onClick={() => setGame(game ? null : "skyshift")}>
        {game ? translate(lang, "kidsStudio.preview.other") : newGamesLabel[lang]}
      </button>
      {!game && <GameGuide lang={lang} />}
      <button type="button" className="ks-pin" onClick={onClose}>{translate(lang, "kidsStudio.preview.back")}</button>
    </div>
  );
}

export function GameGuide({ lang }: { lang: StudioLanguage }) {
  const [selected, setSelected] = useState("hoop-hop");
  const names = studioCopy(lang).activities;
  const { garage } = studio3Copy(lang);
  const words = gameWords[lang];
  const short = {
    "hoop-hop": { art: "kit-pep-playful-480", hint: words.aim },
    "bloom-brook": { art: "kit-aya-delighted-480", hint: words.water },
    "star-stitch": { art: "kit-chock-attentive-480", hint: words.trace },
    "wool-run": { art: "kit-aya-delighted-480", hint: words.wool.how },
  } as const;
  const games = [
    ...VALLEY_GAMES.map(({ id, title, invite }) => ({
      id, title: title[lang], art: <img alt="" src={studioMakerArt(short[id].art)} />,
      description: invite[lang], instruction: short[id].hint, beats: [] as readonly string[],
    })),
    ...[...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS].map(id => ({
      id, ...names[id], art: <StudioActivityArt id={id} />, beats: studioGameVoice(id, lang).beats,
    })),
    {
      id: "chaos-garage", title: garage.title, art: <img alt="" src={STUDIO3_GARAGE.plate.src800} />,
      description: garage.mission, instruction: [garage.wheels, garage.addon, garage.wind, garage.testDrive].join(" · "), beats: [],
    },
  ];
  const game = games.find(g => g.id === selected) ?? games[0];
  return <section className="ks-preview__guide">
    <select aria-label={translate(lang, "kidsStudio.preview.choose")} value={game.id} onChange={e => setSelected(e.target.value)}>
      {games.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
    </select>
    <div className="ks-preview__art">{game.art}</div>
    <div aria-live="polite">
      <strong>{game.description}</strong>
      <p className="ks-line">{game.beats.length ? game.beats.join(" · ") : game.instruction}</p>
    </div>
  </section>;
}
