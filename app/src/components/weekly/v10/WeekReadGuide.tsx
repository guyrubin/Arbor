import React from "react";
import Icon from "../../ui/Icon";
import { DrawDay, DrawHelped, DrawNext, DrawWeek } from "./weekReadDrawings";
import type { WeeklyCopy } from "./weeklyCopy";

/**
 * "How to read this week": the page's four sections as small drawings, each
 * with one line on how to read it, folded under the week. The drawings are
 * decor; the captions are the text. It shows no record and makes no claim
 * about the child.
 */
export default function WeekReadGuide({ copy }: { copy: WeeklyCopy }) {
  const items = [
    { title: copy.stopWeek, caption: copy.readWeek, draw: <DrawWeek /> },
    { title: copy.stopHelped, caption: copy.readHelped, draw: <DrawHelped /> },
    { title: copy.stopNext, caption: copy.readNext, draw: <DrawNext /> },
    { title: copy.stopDay, caption: copy.readDay, draw: <DrawDay /> },
  ];
  return (
    <details className="wk10-read" data-testid="weekly-read-guide">
      <summary>{copy.readTitle}<Icon name="expand_more" size={24} className="wk10-chev" /></summary>
      <ul className="wk10-read-list">
        {items.map((it) => (
          <li key={it.title}>
            <div className="wk10-read-draw">{it.draw}</div>
            <div>
              <h3 className="wk10-h3">{it.title}</h3>
              <p>{it.caption}</p>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
