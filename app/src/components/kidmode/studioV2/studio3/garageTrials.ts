import { garageOutcome, garagePower, type GarageBuild } from "./garageRules";

export const trials = ["flag", "bounce", "loop", "free"] as const;
export type GarageTrial = typeof trials[number];
export const trialWords = {
  en: {
    choose: "Choose a challenge", flag: "River · Carry the flag across", bounce: "Dock · Bounce off the barrier",
    loop: "Sky gate · Make a loop", free: "Free build", done: "Challenge complete!",
    last: "Dashed line · last run", current: "Solid line · this run",
    flagWin: "The spring and wheels carried the flag all the way.",
    bounceWin: "The bumper pushed the rover back from the dock.",
    loopWin: "The spring, soft wheels and wing made a full turn.",
    retry: "Another test", flagMissing: "The flag is still in the garage.", flagLow: "The flag needs more lift.",
    bounceMissing: "The rover needs a bumper to bounce.", bounceLow: "The bumper stopped short.",
    loopLow: "The rover needs a full turn.", flagFit: "Fit the flag.", bumper: "Fit the bumper.",
    wing: "Fit the wing.", soft: "Use bouncy wheels.", wind: "Wind the spring once.", twice: "Wind the spring twice.",
  },
  he: {
    choose: "בחירת אתגר", flag: "נהר · מעבירים את הדגל", bounce: "רציף · קופצים חזרה מהמחסום",
    loop: "שער בשמיים · סיבוב באוויר", free: "בנייה חופשית", done: "האתגר הושלם!",
    last: "קו מקווקו · קודם", current: "קו רציף · עכשיו",
    flagWin: "הקפיץ והגלגלים העבירו את הדגל לגדה השנייה.",
    bounceWin: "הפגוש החזיר את הרכב מהרציף.",
    loopWin: "הקפיץ, הגלגלים הקפיציים והכנף השלימו סיבוב שלם.",
    retry: "עוד ניסוי", flagMissing: "הדגל עדיין במוסך.", flagLow: "צריך עוד כוח כדי להעביר את הדגל.",
    bounceMissing: "הרכב צריך פגוש כדי לקפוץ בחזרה.", bounceLow: "הפגוש לא הגיע למחסום.",
    loopLow: "נשאר להשלים סיבוב באוויר.", flagFit: "מחברים את הדגל.", bumper: "מחברים פגוש.",
    wing: "מחברים כנף.", soft: "בוחרים גלגלים קפיציים.", wind: "מותחים את הקפיץ פעם אחת.", twice: "מותחים את הקפיץ פעמיים.",
  },
} as const;

export function trialMet(trial: GarageTrial, build: GarageBuild) {
  const result = garageOutcome(build);
  if (trial === "flag") return build.addon === "flag" && result === "jump";
  if (trial === "bounce") return result === "boing";
  return trial === "loop" && result === "loop";
}

// Describe only the missing requirements, accounting for power already
// supplied by the fitted wheels. The spoken and printed answer share this.
export function trialRepair(trial: GarageTrial, build: GarageBuild, lang: keyof typeof trialWords) {
  if (trial === "free" || trialMet(trial, build)) return null;
  const w = trialWords[lang];
  const missing = build.addon !== (trial === "flag" ? "flag" : trial === "loop" ? "wing" : "bumper");
  const cause = trial === "flag" ? missing ? w.flagMissing : w.flagLow
    : trial === "bounce" ? missing ? w.bounceMissing : w.bounceLow : w.loopLow;
  const changes: string[] = [];
  if (missing) changes.push(trial === "flag" ? w.flagFit : trial === "loop" ? w.wing : w.bumper);
  if (trial === "loop" && build.wheels !== "bouncy") changes.push(w.soft);
  const turns = trial === "loop" ? 3 - build.winds : (trial === "flag" ? 3 : 2) - garagePower(build);
  if (turns > 0) changes.push(turns === 1 ? w.wind : w.twice);
  return { title: w.retry, cause, hint: changes.join(" ") };
}

// Each point is the middle of the axle at ground level in the course
// illustration. This one curve drives the car, comparison and still frame.
// The fountain starts just after the launch ramp and ends at x=66.
export function trajectory(build: GarageBuild) {
  const outcome = garageOutcome(build);
  const { wheels, winds, addon } = build;
  const spring = winds - 1;
  const grip = wheels === "big" ? 1 : wheels === "bouncy" ? .45 : 0;
  const lift = addon === "wing" ? 8 : addon === "flag" ? 2 : 0;
  const bounce = wheels === "bouncy" ? 4.5 : 0;
  const runUp = .34 - .025 * spring - .018 * grip;
  const ground = 77;
  const end = 76 + spring * 4 + grip * 3 + lift * .3;
  const wave = (t: number) => 4 * t * (1 - t);
  return Array.from({ length: 61 }, (_,i) => {
    const t = i / 60;
    const start = Math.min(1, t / runUp);
    const air = Math.min(1, Math.max(0, (t - runUp) / (.78 - runUp)));
    const roll = Math.max(0, (t - .78) / .22);
    let x = 9.5 + 21 * start ** 1.5;
    let y = ground - bounce * .52 * Math.sin(start * 3 * Math.PI) ** 2;
    let angle = 0;
    if (outcome === "short") {
      x = 9.5 + (14 + grip * 3 - lift * .21) * (1 - (1 - t) ** 2);
      y = ground - bounce * (1 - t) * Math.sin(3 * Math.PI * t) ** 2;
    } else if (outcome === "boing") {
      const impact = .42 - .02 * spring;
      const recoil = Math.max(0, (t - impact) / (1 - impact));
      x = 9.5 + 20 * Math.min(1,t / impact) ** 1.35 - (5 + spring * 2 + grip) * (1 - (1 - recoil) ** 2);
      y -= (3 + spring * 2 + bounce) * Math.sin(Math.PI * recoil) ** 2;
      angle = -17 * Math.sin(2 * Math.PI * recoil) * (1 - recoil);
    } else if (t >= runUp) {
      if (outcome === "splash") {
        x += (27 + grip * 2) * air;
        y += 22 * air - (23 + bounce + 2 * spring) * wave(air);
        angle = -12 + 42 * air;
      } else {
        const loop = outcome === "loop";
        x += 39 * air + (end - 69.5) * (2 * roll - roll * roll);
        const height = 12 + lift + 3 * spring + grip * 2 + bounce + (loop ? 6 : 0);
        y -= height * wave(air) + (2 + bounce) * Math.sin(Math.PI * roll) ** 2;
        angle = loop ? -360 * air : -16 * Math.sin(2 * Math.PI * air) * (1 - .45 * air);
      }
    }
    return { t, x, y, angle };
  });
}
