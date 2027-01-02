import { orders, type Round } from "./round";

/** Give one useful cue at a time. No new timers: the same state drives the art and the cue. */
export function playCue(game: Round, he: boolean): string | undefined {
  const say = (en: string, heb: string) => he ? heb : en;
  if (game.id === "skyshift") {
    if (game.gates[game.passed]?.fork)
      return game.passed + 1 === game.gates.length
        ? say("Wide blue or tiny gold?", "כחול רחב או זהב קטן?")
        : say("Blue guides you. Gold calls a gull!", "כחול מראה דרך. זהב מזמין שחף!");
    if (game.celebrate > 0 && game.route === "gulls" && game.gates[game.passed - 1]?.fork)
      return say("A gull joined your flight!", "שחף הצטרף לטיסה!");
    if (game.guide && game.pace !== "gentle")
      return say("Follow the arrow. A dot means stay level.", "עוקבים אחרי החץ. נקודה אומרת להישאר בגובה.");
    if (game.rush) return say("Double points! Fly through the rings.", "ניקוד כפול! עפים דרך הטבעות.");
    if (game.streak === 2 && game.passed + 1 < game.gates.length)
      return say("One more star for turbo!", "עוד כוכב אחד לטורבו!");
    if (game.hits && !game.streak)
      return say("Try little taps to stay level.", "הקשות קטנות עוזרות לעוף ישר.");
  } else if (game.id === "flip-fever") {
    if (game.done) return;
    if (game.settling) {
      if (game.served === game.tosses) return say("Every order served!", "כל ההזמנות מוכנות!");
      return game.missedOrders === 0
        ? say("Last order served!", "ההזמנה האחרונה מוכנה!")
        : say("Time to count the orders!", "סופרים את ההזמנות!");
    }
    if (game.ball && !game.canPuff) return say("Watch it land!", "איפה זה ינחת?");
    if (game.canPuff && game.pace !== "gentle") {
      if (game.fruit === "strawberry") return say("Tap for a soft puff right.", "מקישים לנשיפה קלה ימינה.");
      if (game.fruit === "lemon") return say("Tap for a big puff right!", "מקישים לנשיפה חזקה ימינה!");
    }
    if (game.ball || game.manualAim !== null) return;
    if (game.wait > 0) {
      return orders[game.shot + 1] ? say("Next up: a pancake hat!", "עכשיו כובע פנקייק!") : say("Next up: the plate!", "עכשיו לצלחת!");
    }
    if (game.lastToss) return orders[game.shot]
      ? say("Last pancake! Aim for Chock’s hat.", "פנקייק אחרון! מכוונים לכובע של צ׳וק.")
      : say("Last pancake! Aim for the plate.", "פנקייק אחרון! מכוונים לצלחת.");
    if (game.steady) return game.pace === "gentle"
      ? say("Ready to flip! Tap again to help it land.", "מקפיצים! עוד הקשה תעזור לנחות.")
      : say("Take your time. Drag the arrow to the ring.", "יש זמן. גוררים את החץ לטבעת.");
    if (game.combo === 2) return say("One more order for a bonus!", "עוד הזמנה אחת לבונוס!");
    return orders[game.shot]
      ? say("Aim for Chock’s hat. Drag to line up the arrow.", "מכוונים לכובע של צ׳וק. גוררים כדי לכוון את החץ.")
      : say("Flip when the arrow meets the plate.", "מקפיצים כשהחץ מגיע לצלחת.");
  } else if (game.carried) {
    if (game.seconds - game.time <= 6)
      return say("Bring the gems home now!", "עכשיו מחזירים את היהלומים הביתה!");
    if (game.guardLeft > 0) return say("Shield up! Follow the gold arrows.", "המגן פעיל! עוקבים אחרי החצים הזהובים.");
    if (game.danger) return game.recharge > 0
      ? say("Shadow close! Turn away.", "הצל קרוב! פונים הצידה.")
      : say("Dash away or add a second finger for a shield!", "מזנקים הצידה או מוסיפים אצבע למגן!");
    if (game.recovering && game.safe > 0) return say("Extra shield time. Try Bank!", "יש עוד זמן למגן. ננסה לשמור!");
    if (game.carried === 5) return say("Full bag! Tap the gold circle.", "התיק מלא! מקישים על העיגול הזהוב.");
  } else if (game.dropped && game.recovering) {
    return say("Collect, then Bank. The shield lasts longer.", "אוספים ואז שומרים. המגן מחזיק יותר זמן.");
  } else if (game.mirrors(2) && game.copies.length >= 2) {
    return say("The orange shadow mirrors your turns.", "הצל הכתום פונה לצד ההפוך.");
  }
}

/** One concrete next move on the result card, based only on this round. */
export function replayCue(game: Round, he: boolean): string | undefined {
  if (!game.done) return;
  const say = (en: string, heb: string) => he ? heb : en;
  if (game.id === "flip-fever") {
    if (game.served < game.tosses) return game.pace === "gentle"
      ? say("Tap again in the air to help it land.", "עוד הקשה באוויר תעזור לפנקייק לנחות.")
      : say("Drag the arrow to the yellow ring.", "גוררים את החץ אל הטבעת הצהובה.");
    return say("Can you catch both pieces of fruit?", "ננסה לתפוס את שני הפירות?");
  }
  if (game.id === "skyshift") {
    if (game.hits) return say("Try small taps between rings.", "בין הטבעות מנסים הקשות קטנות.");
    return game.gold ? say("Try three stars in a row!", "ננסה לאסוף שלושה כוכבים ברצף!")
      : say("Fly through gold to call a gull.", "טסים דרך הזהב כדי להזמין שחף.");
  }
  if (!game.banks) return say("Take one gem to the gold circle.", "מחזירים יהלום אחד לעיגול הזהוב.");
  return game.total === game.banks
    ? say("Can you bring two gems home together?", "אפשר להחזיר שני יהלומים יחד?")
    : say("Try a dash past your shadow.", "ננסה לעבור את הצל בזינוק.");
}

// A pass or a rematch must use the same gem map as the score being compared.
// A fresh solo replay still changes the route.
export function nextRound(previous: { key: number; course: number }, mark: number | null) {
  return { key: previous.key + 1, course: previous.course + Number(mark === null), mark };
}
