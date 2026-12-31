import { orders, type Round } from "./round";

/** Give one useful cue at a time. No new timers: the same state drives the art and the cue. */
export function playCue(game: Round, he: boolean): string | undefined {
  const say = (en: string, heb: string) => he ? heb : en;
  if (game.id === "skyshift") {
    if (game.gates[game.passed]?.fork)
      return say("Wide ring or gold? You choose!", "טבעת רחבה או זהב? אתם בוחרים!");
    if (game.rush) return say("Double points! Fly through the rings.", "ניקוד כפול! עפים דרך הטבעות.");
    if (game.streak === 2 && game.passed + 1 < game.gates.length)
      return say("One more star for turbo!", "עוד כוכב אחד לטורבו!");
    if (game.hits && !game.streak)
      return say("Try little taps to stay level.", "הקשות קטנות עוזרות לעוף ישר.");
  } else if (game.id === "flip-fever") {
    if (game.ball || game.manualAim !== null) return;
    if (game.wait > 0) {
      if (game.shot + 1 === game.tosses) return say("Last pancake!", "פנקייק אחרון!");
      return orders[game.shot + 1] ? say("Next up: a pancake hat!", "עכשיו כובע פנקייק!") : say("Next up: the plate!", "עכשיו לצלחת!");
    }
    if (game.combo === 2) return say("One more order for a bonus!", "עוד הזמנה אחת לבונוס!");
    return orders[game.shot]
      ? say("Aim for Chock’s hat. Drag to line up the arrow.", "מכוונים לכובע של צ׳וק. גוררים כדי לכוון את החץ.")
      : say("Flip when the arrow meets the plate.", "מקפיצים כשהחץ מגיע לצלחת.");
  } else if (game.carried) {
    if (game.seconds - game.time <= 6)
      return say("Bring the gems home now!", "עכשיו מחזירים את היהלומים הביתה!");
    if (game.carried === 5) return say("Full bag! Tap the gold circle.", "התיק מלא! מקישים על העיגול הזהוב.");
  }
}

// A pass or a rematch must use the same gem map as the score being compared.
// A fresh solo replay still changes the route.
export function nextRound(previous: { key: number; course: number }, mark: number | null) {
  return { key: previous.key + 1, course: previous.course + Number(mark === null), mark };
}
