import { useState } from "react";
import { ArrowRight, Check, Search, PawPrint } from "lucide-react";
import { useLanguage } from "../../../../context/LanguageContext";
import { useArborOptional } from "../../../../context/ArborContext";
import { STUDIO3_CAST, STUDIO3_ROOM_PLATES, STUDIO3_TOYS, type Studio3ToyId, type Studio3RoomId } from "../../../../lib/studio3Art";
import { GameFinish, GameShell } from "../../game/GameShell";
import { kidSfx } from "../../audio/kidAudio";
import { moveAmongPlaces } from "../studio3/workshopNav";
import { GAME_COPY } from "./gameCopy";
import "./adventures/adventures.css";
import "./adventures/bopStage.css";
import "./studioGames.css";
import "./findPepChock.css";

type Spot = [toy: Studio3ToyId, x: number, y: number];
const rooms: { place: Studio3RoomId; spots: Spot[] }[] = [
  { place: "trail", spots: [["ball", 16, 63], ["blocks", 51, 50], ["mouse", 80, 72]] },
  { place: "toybox", spots: [["crank", 17, 53], ["jack", 36, 76], ["ball", 61, 51], ["maracas", 83, 74]] },
  { place: "story", spots: [["blocks", 15, 47], ["feltCrown", 49, 41], ["teacup", 82, 48], ["mouse", 31, 75], ["jack", 67, 74]] },
  { place: "sound", spots: [["ball", 13, 42], ["jack", 47, 36], ["mouse", 82, 44], ["maracas", 25, 77], ["blocks", 51, 71], ["feltCrown", 76, 77]] },
  { place: "cozy", spots: [["teacup", 21, 44], ["mouse", 51, 30], ["ball", 78, 44], ["feltCrown", 13, 76], ["jack", 37, 70], ["crank", 62, 75], ["maracas", 87, 74]] },
];

const copy = {
  en: {
    title: "Find Pep & Chock",
    pep: "Pep", chock: "Chock", instruction: { pep: "Find Pep, the dog with pointy ears.", chock: "Find Chock, the dog with floppy ears." },
    places: { trail: "By the brook", toybox: "The toybox", story: "Puppet theatre", sound: "Music room", cozy: "Pillow fort" },
    toys: { ball: "Ball", blocks: "Blocks", mouse: "Wind-up mouse", maracas: "Maracas", jack: "Music box", teacup: "Teacup", feltCrown: "Crown", crank: "Gears", magnifier: "Magnifier" },
    clue: "Clue", show: "Show me", found: "Found", miss: "Keep looking for",
    next: "Next room", done: "All together!", finish: "Pep and Chock are home for a nap!",
    near: "Look here", warmer: "Getting closer!", colder: "Try the other way.", other: "You found",
  },
  he: {
    title: "איפה פפ וצ'וק?",
    pep: "פפ", chock: "צ'וק", instruction: { pep: "מחפשים את פפ עם האוזניים הזקופות.", chock: "מחפשים את צ'וק עם האוזניים השמוטות." },
    places: { trail: "ליד הנחל", toybox: "תיבת הצעצועים", story: "תיאטרון הבובות", sound: "חדר המוזיקה", cozy: "מבצר הכריות" },
    toys: { ball: "כדור", blocks: "קוביות", mouse: "עכבר צעצוע", maracas: "רעשנים", jack: "תיבת נגינה", teacup: "ספל", feltCrown: "כתר", crank: "גלגלי שיניים", magnifier: "זכוכית מגדלת" },
    clue: "רמז", show: "איפה?", found: "הנה", miss: "ממשיכים לחפש את",
    next: "לחדר הבא", done: "כולם יחד!", finish: "פפ וצ'וק חזרו הביתה לנמנם!",
    near: "מחפשים כאן", warmer: "מתקרבים!", colder: "ננסה בכיוון אחר.", other: "הנה",
  },
};

function hide(round: number, previous?: number) {
  const count = rooms[round].spots.length;
  const target = previous === undefined ? Math.floor(Math.random() * count)
    : (previous + 1 + Math.floor(Math.random() * (count - 1))) % count;
  return { round, target, hint: 0, checked: [] as number[], found: false, finished: false };
}

function DogHunt() {
  const lang = useLanguage().uiLang === "he" ? "he" : "en";
  const words = copy[lang];
  const [game, setGame] = useState(() => hide(0));
  const { round, target, hint, checked, found, finished } = game;
  const { place, spots } = rooms[round];
  const scene = STUDIO3_ROOM_PLATES[place];
  const toy = spots[target][0];
  const last = round === rooms.length - 1;
  const dog = round % 2 === 0 ? "pep" : "chock";
  const other = dog === "pep" ? "chock" : "pep";
  const instruction = words.instruction[dog];
  const companion = (target + round + 1) % spots.length;
  const distance = (i: number) => Math.hypot(spots[i][1] - spots[target][1], spots[i][2] - spots[target][2]);
  const lastTry = checked[checked.length - 1];
  const temperature = checked.length > 1 && lastTry !== companion
    ? (distance(lastTry) < distance(checked[checked.length - 2]) ? "warmer" : "colder") : undefined;
  const trail = lastTry === companion ? `${words.other} ${words[other]}! ${words.miss} ${words[dog]}.`
    : temperature ? words[temperature]
    : `${words.miss} ${words[dog]}`;
  const status = found ? `${words.found} ${words[dog]}!` : hint ? `${words.near} · ${words.toys[toy]}`
    : checked.length ? trail : words.places[place];
  function choose(i: number) {
    if (found || checked.includes(i)) return;
    if (i === target) {
      setGame({ ...game, found: true });
      kidSfx("correct");
    } else {
      setGame({ ...game, checked: [...checked, i] });
      kidSfx("tryAgain");
    }
  }
  return <GameShell worldId="find-pep-chock" title={words.title} instruction={finished ? undefined : instruction}
    hearIt={finished ? words.finish : `${instruction} ${status}`}
    >
    <section className="studio-game adventure adventure--bop" data-kit-shell="" dir={lang === "he" ? "rtl" : "ltr"}>
      {finished ? <GameFinish title={words.finish} onPlayAgain={() => setGame(hide(0))}
        playAgainLabel={GAME_COPY[lang].again} homeLabel={GAME_COPY[lang].home} /> : <>
        <div className="bop-stage hunt-scene" role="group" onKeyDown={moveAmongPlaces} aria-label={words.places[place]} key={place}>
          <img className="bop-scene" src={scene.src800} srcSet={`${scene.src800} 800w, ${scene.srcLarge} ${scene.largeWidth}w`} sizes="(max-width: 900px) 100vw, 860px" alt="" draggable={false} />
          {spots.map(([item, x, y], i) => {
            const correct = i === target;
            const friend = correct ? dog : i === companion ? other : null;
            return <button type="button" key={item} className="hunt-spot" autoFocus={i === 0 && round > 0} style={{ left: `${x}%`, top: `${y}%` }}
              aria-label={friend ? `${words.toys[item]} · ${words[friend]}` : words.toys[item]}
              data-trail={i === lastTry && !found && !hint ? temperature : undefined}
              data-checked={checked.includes(i)} data-found={found && correct} data-hint={hint === 2 && correct && !found}
              disabled={found || checked.includes(i)} onClick={event => {
                if (!correct && event?.detail === 0) {
                  const active = event.currentTarget;
                  const buttons = Array.from(active.parentElement!.querySelectorAll<HTMLButtonElement>("button"));
                  for (let step = 1; step < buttons.length; step++) {
                    const next = buttons[(i + step) % buttons.length];
                    if (!next.disabled) { next.focus(); break; }
                  }
                }
                choose(i);
              }}>
              {friend && <span className="hunt-friend" data-dog={friend}><img alt="" draggable={false} src={STUDIO3_CAST[friend].src360} /></span>}
              <img alt="" draggable={false} src={STUDIO3_TOYS[item]} />
              {i === lastTry && <PawPrint className="hunt-print" aria-hidden="true" />}
            </button>;
          })}
        </div>
        <div className="hunt-dock" data-found={found}>
          <span className="hunt-sample">{hint && !found ? <img alt="" src={STUDIO3_TOYS[toy]} /> : <img alt="" src={STUDIO3_CAST[dog].src360} />}</span>
          <span role="status">{status}</span>
          {found ? <button type="button" key="next" className="studio-game-button studio-game-button--go" autoFocus
            onClick={() => setGame(last ? { ...game, finished: true } : hide(round + 1, target))}>
            {last ? words.done : words.next}{last ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" style={lang === "he" ? { transform: "scaleX(-1)" } : undefined} />}
          </button> : <button type="button" className="studio-game-button" disabled={hint === 2}
            onClick={event => {
              if (hint === 1 && event?.detail === 0) {
                event.currentTarget.closest("section")?.querySelectorAll<HTMLButtonElement>(".hunt-spot")[target]?.focus();
              }
              setGame({ ...game, hint: hint + 1 });
            }}>
            <Search size={20} aria-hidden="true" />{hint ? words.show : words.clue}
          </button>}
        </div>
        <ol className="hunt-route" aria-label={words.title}>
          {rooms.map(({ place: room }, index) => {
            const done = index < round || (index === round && found);
            return <li key={room} aria-current={index === round ? "step" : undefined} data-done={done}>
              <img src={STUDIO3_ROOM_PLATES[room].src800} alt={words.places[room]} draggable={false} />
              {done && <Check size={18} strokeWidth={3} aria-hidden="true" />}
            </li>;
          })}
        </ol>
      </>}
    </section>
  </GameShell>;
}

export default function FindPepChock() {
  const childId = useArborOptional()?.childProfile?.id ?? "";
  return <DogHunt key={childId} />;
}
