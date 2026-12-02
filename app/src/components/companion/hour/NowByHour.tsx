import React from "react";
import Icon from "../../ui/Icon";
import type { HourFocus, HourItem, NowHour } from "./nowHour";
import type { NowHourCopy } from "./nowHourCopy";
import NowChildLines from "./NowChildLines";
import "./nowByHour.css";

/**
 * H04 — Now by the hour (board AB-Now-D, AB-Phone). Under the ONE Focus card
 * (the lead chain NowView draws, marked data-hour-focus): at most two items,
 * each an icon or date tile, an eyebrow, one line and ONE text action (never
 * a filled button: the screen keeps one primary), then the end line, then
 * the children, one line each. The items are glances that open their home;
 * the one exception is tonight's one-tap question, which answers in place
 * with its receipt (TonightAsk).
 */
export interface HourItemSpec {
  kind: HourItem;
  icon?: string;
  /** A date tile instead of the icon (Family plan dates, the visit). */
  date?: { weekday: string; day: number; none?: boolean } | null;
  eyebrow: string;
  title?: React.ReactNode;
  /** The title is the family's words (a say line), in the locale's quotes. */
  quoted?: boolean;
  sub?: React.ReactNode;
  action?: string;
  onAction?: () => void;
  /** A body in place of title/sub/action (tonight's question, tomorrow's rows). */
  body?: React.ReactNode;
}

export function NowHourEnd({ hour, copy }: { hour: NowHour; copy: NowHourCopy }) {
  return <p className="nh-end" role="note" data-testid="now-hour-end">{copy.end(copy.endWord[hour])}</p>;
}

export default function NowByHour({ hour, focus, items, copy, now, showChildren = true }: {
  hour: NowHour;
  focus: HourFocus;
  items: readonly HourItemSpec[];
  copy: NowHourCopy;
  now: Date;
  /** The children's lines (off beside the urgent help lines). */
  showChildren?: boolean;
}) {
  return <div className="nh" data-hour={hour} data-hour-list-focus={focus}>
    {items.length > 0 && <ol className="nh-list" aria-label={copy.region}>
      {items.map((item) => <li key={item.kind} className="nh-item" data-hour-item={item.kind}>
        {item.date ? <span className={item.date.none ? "nh-tile nh-date none" : "nh-tile nh-date"} aria-hidden="true">{item.date.weekday}<i>{item.date.day}</i></span>
          : <span className="nh-tile nh-ico" aria-hidden="true"><Icon name={item.icon ?? "event"} size={20} /></span>}
        <div className="nh-item-text">
          <p className="nh-item-eyebrow">{item.eyebrow}</p>
          {item.body ?? <>
            {item.title && (item.quoted
              ? <blockquote className="nh-item-title nh-item-say"><span dir="auto">{item.title}</span></blockquote>
              : <p className="nh-item-title"><span dir="auto">{item.title}</span></p>)}
            {item.sub && <p className="nh-item-sub"><span dir="auto">{item.sub}</span></p>}
            {item.action && item.onAction && <button type="button" className="companion-text-button nh-item-action" data-testid={`now-hour-action-${item.kind}`} onClick={item.onAction}>
              <span>{item.action}</span><Icon name="chevron_right" size={18} className="rtl:-scale-x-100" />
            </button>}
          </>}
        </div>
      </li>)}
    </ol>}
    <NowHourEnd hour={hour} copy={copy} />
    {showChildren && <NowChildLines now={now} />}
  </div>;
}
