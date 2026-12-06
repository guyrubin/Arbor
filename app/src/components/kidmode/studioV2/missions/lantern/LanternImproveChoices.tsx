/** The Lantern Run's improve choices on the arrival card (lanternImprove.ts): change one real
 *  thing (the road, the wool ball, the order of the winds) and carry the lantern again. Each
 *  button says, in one line, what will change. Optional: the arrival's own buttons stay as they are. */
import type { LanternRoute } from "./lanternRules";
import { lanternImproveChoices, lanternImproveCopy, lanternImproveWords, type LanternCourseRef, type LanternImprove } from "./lanternImprove";
import "./lanternImprove.css";

export interface LanternImproveChoicesProps {
  lang: "en" | "he";
  current: LanternCourseRef;
  routes: readonly LanternRoute[];
  onChoose: (choice: LanternImprove) => void;
}

export function LanternImproveChoices({ lang, current, routes, onChoose }: LanternImproveChoicesProps) {
  const choices = lanternImproveChoices(current, routes);
  if (!choices.length) return null;
  const c = lanternImproveCopy(lang);
  return <fieldset className="lantern-improve" data-lantern-improve="">
    <legend>{c.heading}</legend>
    {choices.map((choice) => {
      const words = lanternImproveWords(lang, choice);
      return <button key={`${choice.route}:${choice.seed}`} type="button" className="lantern-improve__choice" data-lantern-improve-choice={choice.change} data-route={choice.route} data-seed={choice.seed} onClick={() => onChoose(choice)}>
        <strong>{words.button}</strong><small>{words.line}</small>
      </button>;
    })}
  </fieldset>;
}
