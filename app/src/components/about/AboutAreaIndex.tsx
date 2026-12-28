import React, { useEffect, useRef } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { isTold, type AspectId, type AspectState } from "../../lib/aboutAspects";
import { aboutCopy } from "./aboutViewCopy";

/**
 * The areas of the notebook as one row of pills (painted home, 28 Dec 2026):
 * the pressed one is the area shown below. A pill carries the area's name, how
 * many things the parent told or approved there (a count of their record, never
 * a share, and no number for zero) and "Waiting for you" when a proposal waits.
 * An area with nothing told is quiet, never a deficit; only a screen reader
 * hears "Nothing told yet" here, because the open area says it in words.
 */
export default function AboutAreaIndex({ aspects, selected, waiting, onSelect, phone }: {
  aspects: readonly AspectState[];
  selected: AspectId;
  /** Areas where a proposal waits for the parent. */
  waiting: ReadonlySet<AspectId>;
  onSelect: (id: AspectId) => void;
  phone?: boolean;
}) {
  const { t, uiLang } = useLanguage();
  const copy = aboutCopy(uiLang);
  const rowRef = useRef<HTMLDivElement>(null);
  // V77 (N-About-M): on the phone the selected area is scrolled into the row's view.
  useEffect(() => {
    if (!phone) return;
    const row = rowRef.current;
    const tile = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !tile || typeof row.scrollBy !== "function") return;
    const r = row.getBoundingClientRect();
    const b = tile.getBoundingClientRect();
    // Scroll the row alone (scrollIntoView would also slide the band's clipped box).
    if (b.left < r.left || b.right > r.right) row.scrollBy({ left: b.left + b.width / 2 - (r.left + r.width / 2) });
  }, [phone, selected]);
  return (
    <div ref={rowRef} className="about-areas" role="group" aria-label={copy.pickArea} data-testid="about-area-index">
      {aspects.map((state) => {
        const told = isTold(state);
        const on = state.id === selected;
        const waits = waiting.has(state.id);
        return (
          <button
            key={state.id}
            type="button"
            className={`about-area touch-target${on ? " on" : ""}${told ? "" : " quiet"}`}
            aria-pressed={on}
            data-testid={`about-area-${state.id}`}
            onClick={() => onSelect(state.id)}
          >
            <span>{t(`companion.about.aspect.${state.id}`)}</span>
            {state.toldCount > 0 && <b aria-label={copy.tileCount(state.toldCount)}>{state.toldCount}</b>}
            {waits && <small>{copy.statusWaiting}</small>}
            {!told && !waits && <span className="sr-only">{copy.statusNothing}</span>}
          </button>
        );
      })}
    </div>
  );
}
