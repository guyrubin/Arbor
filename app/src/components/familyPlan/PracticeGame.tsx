import { translate } from "../../lib/i18n";
import { useState } from "react";

type Lang = "en" | "he";
type Mode = "sound" | "movement";

const words = {
  en: {
    title: "Take turns with an echo game", choose: "Pick sounds or movements. You lead the rhythm and your child echoes it. Then switch roles.",
    sound: "Sounds", movement: "Movements", sounds: ["Ta", "Boom"], moves: ["Clap", "Wave"],
    lead: "Your turn to lead", follow: "Your child leads this time. Copy their rhythm.",
    hint: "Show a hint", hide: "Hide hint", help: "Leave a pause after each beat and echo it together before trying the whole rhythm.",
    slow: "Shorter rhythm", more: "Add a beat", again: "Another rhythm", reset: "Start over",
    finish: "One last turn away from the screen. Make up a secret goodbye rhythm together.", replay: "Play again",
  },
  he: {
    title: "משחק הד בתורות", choose: "בוחרים צלילים או תנועות. מתחילים בקצב קצר והילדים חוזרים עליו. אחר כך מתחלפים.",
    sound: "צלילים", movement: "תנועות", sounds: ["טָה", "בּוּם"], moves: ["מחיאה", "נפנוף"],
    lead: "עכשיו תורכם להוביל", follow: "עכשיו הילדים מובילים. חזרו על הקצב שלהם.",
    hint: "להציג רמז", hide: "להסתיר רמז", help: "עצרו אחרי כל פעימה וחזרו עליה יחד לפני שמנסים את הקצב כולו.",
    slow: "קצב קצר יותר", more: "להוסיף פעימה", again: "קצב אחר", reset: "להתחיל מחדש",
    finish: "תור אחרון בלי המסך. המציאו יחד קצב סודי לפרידה.", replay: "לשחק שוב",
  },
};

export function echoBeats(lang: Lang, mode: Mode, round: number, length: number) {
  const labels = mode === "sound" ? words[lang].sounds : words[lang].moves;
  return [[0, 1, 0, 0], [1, 0, 1, 1], [0, 0, 1, 0]][round].slice(0, length).map(i => labels[i]);
}

// A parent leads the game. Only explicit choices shape the next rhythm.
export default function PracticeGame({ lang }: { lang: Lang }) {
  const c = words[lang];
  const [game, setGame] = useState<{ mode: Mode; round: number; length: number; hint: boolean } | null>(null);
  const button = "min-h-11 rounded-full border px-4 text-sm font-semibold";
  function next(change: number) {
    if (game) setGame({ ...game, round: game.round + 1, length: game.length + change, hint: change < 0 });
  }
  return <details dir={lang === "he" ? "rtl" : "ltr"} data-practice-game=""
    onToggle={event => { if (!event.currentTarget.open) setGame(null); }}>
    <summary className="cursor-pointer py-3 font-semibold">{c.title}</summary>
    <div className="grid gap-3 pb-3" aria-live="polite">
      {!game ? <>
        <p>{c.choose}</p>
        <div className="flex flex-wrap gap-2">
          {(["sound", "movement"] as const).map(mode => <button key={mode} type="button" className={button}
            onClick={() => setGame({ mode, round: 0, length: 3, hint: false })}>{c[mode]}</button>)}
        </div>
      </> : game.round === 3 ? <>
        <p>{c.finish}</p>
        <button type="button" className={button} onClick={() => setGame(null)}>{c.replay}</button>
      </> : <>
        <p>{game.round === 1 ? c.follow : c.lead}</p>
        <ol className="flex flex-wrap gap-2">
          {echoBeats(lang, game.mode, game.round, game.length).map((beat, i) =>
            <li key={i} className="rounded-xl bg-black/5 p-2 font-semibold">{beat}</li>)}
        </ol>
        <button className="min-h-11 text-start underline" type="button" aria-expanded={game.hint}
          onClick={() => setGame({ ...game, hint: !game.hint })}>{game.hint ? c.hide : c.hint}</button>
        {game.hint && <p>{c.help}</p>}
        <div className="flex flex-wrap gap-2">
          {game.round === 2 ? <button type="button" className={button} onClick={() => next(0)}>{translate(lang, "familyPractice.PracticeGame.finish-game")}</button> : <>
            {game.length > 2 && <button type="button" className={button} onClick={() => next(-1)}>{c.slow}</button>}
            <button type="button" className={button} onClick={() => next(0)}>{c.again}</button>
            {game.length < 4 && <button type="button" className={button} onClick={() => next(1)}>{c.more}</button>}
          </>}
          <button type="button" className="min-h-11 underline" onClick={() => setGame(null)}>{c.reset}</button>
        </div>
      </>}
    </div>
  </details>;
}
