import React, { useEffect, useMemo, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import type { LearnCard } from "../../learn/learnLibrary";
import type { DomainId } from "../../lib/domains/registry";
import { Icon } from "../ui/Icon";
import { markReadEntry } from "../companion/routineWhy";
import { readIdsFor } from "./recordsModel";

/**
 * The live, eligible Learn catalogue, loaded lazily (the catalogue is large).
 * `liveLearnCards` re-checks every pilot read against the clock, so a withdrawn
 * or expired read is never offered. Null until loaded.
 */
export function useLiveReads(): LearnCard[] | null {
  const [cards, setCards] = useState<LearnCard[] | null>(null);
  useEffect(() => {
    let live = true;
    void import("../../learn/learnCards").then((m) => { if (live) setCards(m.liveLearnCards()); }).catch(() => { if (live) setCards([]); });
    return () => { live = false; };
  }, []);
  return cards;
}

/** Read → its areas (shelf area, then any it also serves; learn/courseAreas), loaded with the catalogue. */
function useShelfArea(): ((c: LearnCard) => DomainId[]) | null {
  const [fn, setFn] = useState<((c: LearnCard) => DomainId[]) | null>(null);
  useEffect(() => {
    let live = true;
    void import("../../learn/courseAreas").then((m) => { if (live) setFn(() => (c: LearnCard) => m.readAreas(c)); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return fn;
}

export interface ConnectedReads { sub: LearnCard[]; area: LearnCard[] }

/** Eligible reads next to the given parts, then the areas' own shelves (at most `max`). */
export function useConnectedReads(subs: readonly (string | null)[], areas: readonly DomainId[], max = 4): ConnectedReads | null {
  const cards = useLiveReads();
  const shelfArea = useShelfArea();
  const key = `${subs.join(",")}|${areas.join(",")}|${max}`;
  return useMemo(() => {
    if (!cards || !shelfArea) return null;
    const byId = new Map(cards.map((c) => [c.id, c]));
    const areaReads = (d: DomainId) => cards.filter((c) => shelfArea(c).includes(d)).map((c) => c.id);
    const ids = readIdsFor(subs.filter((s) => s !== null), areas, areaReads, max);
    const resolve = (list: string[]) => list.map((id) => byId.get(id)).filter((c): c is LearnCard => !!c);
    return { sub: resolve(ids.sub), area: resolve(ids.area) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, shelfArea, key]);
}

/**
 * The connected reads, labelled as editorial navigation. A read opens through
 * the existing Learn seam (requestLearnRead); its own Back returns here.
 */
export function ReadList({ cards, lang, testId, source }: { cards: readonly LearnCard[]; lang: "en" | "he"; testId: string; source: string }) {
  const { requestLearnRead } = useArbor();
  if (!cards.length) return null;
  return (
    <ul className="rc-reads" role="list" data-testid={testId}>
      {cards.map((c) => (
        <li key={c.id}>
          <a className="rc-read" href="#/learn" data-card={c.id}
            onClick={(e) => { e.preventDefault(); requestLearnRead?.({ cardId: c.id, source }); markReadEntry(c.id); }}>
            <span className="rc-read-ic" aria-hidden="true"><Icon name="menu_book" size={18} /></span>
            <span className="rc-read-b">
              <span className="rc-read-t" dir="auto">{c.title[lang]}</span>
              <span className="rc-read-s" dir="auto">{c.hook[lang]}</span>
            </span>
            <Icon name="chevron_right" size={18} aria-hidden className="rtl:-scale-x-100" />
          </a>
        </li>
      ))}
    </ul>
  );
}
