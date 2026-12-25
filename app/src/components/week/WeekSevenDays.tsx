import React from "react";
import { COMING_DAYS, type ComingItem } from "../../lib/week/weekAtGlance";
import type { WeekCopy } from "./weekCopy";

/**
 * Now › Week: the next seven days as one picture. Seven columns, today first; each family date or
 * visit is one mark on its day (an open ring when no adult has it yet), named in words where the
 * column is wide enough. It draws the model's uncapped `seven` (Coming up below lists the first five),
 * so it adds no data and no control, and never calls a planned day empty. An empty day is an empty day, never a gap to fill.
 */
export function sevenDays(coming: readonly ComingItem[], now: Date): { ms: number; items: ComingItem[] }[] {
  return Array.from({ length: COMING_DAYS }, (_, i) => {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i).getTime();
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i + 1).getTime();
    return { ms: from, items: coming.filter((x) => x.at >= from && x.at < to) };
  });
}

export default function WeekSevenDays({ coming, now, lang, c, titleOf, pending }: {
  coming: readonly ComingItem[];
  now: Date;
  lang: "en" | "he";
  c: WeekCopy;
  titleOf: (item: ComingItem) => string;
  /** The dates are still being read (or could not be): the days say nothing about being free. */
  pending: boolean;
}) {
  const locale = lang === "he" ? "he-IL" : "en-GB";
  return (
    <section className="wk14-seven place-scene-lap" aria-labelledby="week-seven-title" data-testid="week-seven">
      <h2 id="week-seven-title" className="kicker wk14-hd wk14-hd-plain"><i aria-hidden="true" />{c.sevenTitle}</h2>
      <ol className="wk14-days">
        {sevenDays(coming, now).map((day, i) => {
          const date = new Date(day.ms);
          const long = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
          return (
            <li key={day.ms} className={`wk14-d${i === 0 ? " today" : ""}${day.items.length ? " has" : ""}`} data-testid="week-day" data-count={day.items.length}>
              <span className="sr-only">{pending ? long : c.dayAria(long, day.items.map(titleOf))}</span>
              <span className="wk14-d-name" aria-hidden="true">{i === 0 ? c.today : date.toLocaleDateString(locale, { weekday: "short" }).replace(/^יום /, "")}</span>
              <b className="wk14-d-n" aria-hidden="true">{date.getDate()}</b>
              <span className="wk14-d-marks" aria-hidden="true">
                {day.items.map((x) => (
                  <span key={x.key} className={`wk14-d-mark${x.who.kind === "nobody" && !x.done ? " open" : ""}${x.who.kind === "visit" ? " visit" : ""}`}><i /><bdi>{titleOf(x)}</bdi></span>
                ))}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
