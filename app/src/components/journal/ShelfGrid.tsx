import React from "react";
import { Icon } from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { SHELVES, shelfLabel, type ShelfId } from "../../lib/shelves/registry";
import { shelfTone } from "../ui/ShelfGlyph";
import { SHELF_ART } from "../../lib/parentArt";
import ChildStrip from "../companion/portrait/ChildStrip";
import "./shelfGrid.css";

/** The tile's count line: "{n} noticed", or the one-thing-to-try line for 0 — never "0", never "empty". */
export function shelfCountKey(n: number): { key: string; vars?: Record<string, number> } {
  if (n <= 0) return { key: "elev.shelfJournal.nothingYet" };
  if (n === 1) return { key: "elev.loop.shelf.noticed.one" };
  return { key: "elev.loop.shelf.noticed", vars: { n } };
}

/** P5-LOOP c2 r2 (journal product P1 G1-1, B-LOOP-NEW-2c): a tile's ONE
 *  second line, in order — (a) the family's own latest words on that shelf
 *  (the Words tile includes the child's kept quotes; the header's entry is
 *  already excluded by the caller), (b) the shelf's next thing to notice,
 *  (c) its practice. An empty shelf keeps its practice line only. Each tile
 *  reads only its own shelf: never a comparison. */
export type TileNext =
  | { kind: "words"; text: string; date: string }
  | { kind: "notice"; title: string }
  | { kind: "try"; title: string }
  | null;

export function tileNext(
  n: number,
  words?: { text: string; date: string },
  notice?: string,
  tryTitle?: string,
): TileNext {
  if (n <= 0) return tryTitle ? { kind: "try", title: tryTitle } : null;
  if (words) return { kind: "words", text: words.text, date: words.date };
  if (notice) return { kind: "notice", title: notice };
  if (tryTitle) return { kind: "try", title: tryTitle };
  return null;
}

export interface ShelfGridProps {
  childName: string;
  /** Entries per shelf over the last 30 days (lib/milestones/selectByShelf shelfCoverage). */
  counts: Partial<Record<ShelfId, number>>;
  onOpenShelf: (shelf: ShelfId) => void;
  onOpenPro: () => void;
  onOpenAll: () => void;
  /** TimelineTab's ONE stamp literal (open-shelf). B-OCCL-04: spread on the
   *  FIRST tile in registry order (the control that opens a shelf), never on
   *  the grid — the grid is ~875 px at 375 and ran under the capture dock. */
  primaryMoveProps?: Record<string, string>;
  /** B-LOOP-NEW-1d (1): the parent's latest own entry, verbatim, with its
   *  shelf and a relative day; absent on first open (never a placeholder). */
  latest?: { text: string; shelf: ShelfId; day: string } | null;
  /** B-LOOP-NEW-1c (1): per tile, the parent's latest words on that shelf
   *  (verbatim, dated) — or, on an empty shelf, its practice's title. */
  tileWords?: Partial<Record<ShelfId, { text: string; date: string }>>;
  tileTry?: Partial<Record<ShelfId, string>>;
  /** c2 r2 (B-LOOP-NEW-2c): per shelf, the title of its next thing to notice
   *  (lib/journal/shelfView shelfNotice) — a filled tile's line when it has
   *  no words of its own. */
  tileNotice?: Partial<Record<ShelfId, string>>;
  /** B-LOOP-NEW-1c (2) / critic c2 r1 (journal product P1): the capture dock,
   *  unfiled — the grid's third module (budget 3). */
  captureDock?: React.ReactNode;
  /** B-BOOK-77/78: the Everyday Plans section (running plans + doors), after the dock. */
  plansSection?: React.ReactNode;
}

/** B-DESIGN-04 (blend frame 02): the detail line leads with its verb in ink
 *  ("Try:", "Next to notice:") — the whole localized line (with its bidi
 *  isolates) renders unchanged; only its verb prefix is set apart. */
function VerbLine({ line, verb }: { line: string; verb: string }) {
  if (!verb || !line.startsWith(verb)) return <>{line}</>;
  return (
    <>
      <span data-testid="shelf-tile-verb" className="font-semibold" style={{ color: "var(--arbor-ink)" }}>{verb}</span>
      {line.slice(verb.length)}
    </>
  );
}

/** B-DESIGN-04 (P7-DESIGN [B] element 2, framer ruling 7 Oct): a tile sits on
 *  its SHELF's fixed-strength wash (the -wash token; hands = the paper well).
 *  Painted home, 28 Dec 2026: flat, with no ring and no shadow. The tone is read from the shelf id ALONE —
 *  never from the count, the words or an answer — so a wash names the shelf
 *  and never grades the child (chromaticVerdict.firewall pins it). */
export function shelfTileStyle(shelf: ShelfId): React.CSSProperties {
  const tone = shelfTone(shelf);
  return {
    background: tone.wash,
  };
}

/**
 * B-LOOP-11 — the journal is nine shelves, not a list. Painted home (28 Dec
 * 2026): the rug on the wall, the family's newest words large on the sheet,
 * then nine equal shelves in registry order (two columns on a phone, three on
 * a desk). Each is its shelf's own painting edge to edge over a flat block of
 * the shelf's fixed wash, with the name, ONE count line and ONE line of the
 * family's words, the next thing to notice or a thing to try. Family is a wide
 * row on a phone; "Everything by date" is the door to the full dated thread.
 *
 * FIREWALL: every tile is drawn the same way whatever its count; the wash is
 * the shelf's identity, never a state; the order is the registry's `order`,
 * never the count; a shelf with nothing shows the one-thing-to-try line,
 * never "0", "empty", a colour or a comparison.
 */
export default function ShelfGrid({ childName, counts, onOpenShelf, onOpenPro, onOpenAll, primaryMoveProps, latest = null, tileWords = {}, tileTry = {}, tileNotice = {}, captureDock, plansSection }: ShelfGridProps) {
  const { t } = useLanguage();
  const ordered = [...SHELVES].sort((a, b) => a.order - b.order);
  return (
    <div className="jg-page">
      <header data-module="journal-shelves-header" className="jg-head">
        <ChildStrip title={t("elev.shelfJournal.h1", { name: childName })} />
        {latest && (
          <button type="button" data-testid="journal-latest-words" onClick={() => onOpenShelf(latest.shelf)} className="jg-latest min-h-11">
            <span dir="auto" data-testid="journal-latest-quote" className="jg-latest-q">{t("elev.loop.ms.quoted", { text: latest.text })}</span>
            <span className="jg-latest-by"><bdi>{shelfLabel(latest.shelf, t)}</bdi> · <bdi>{latest.day}</bdi></span>
          </button>
        )}
      </header>

      <section data-module="journal-shelves" aria-label={t("elev.shelfJournal.gridAria", { name: childName })} className="min-w-0">
        <h2 className="jg-h">{t("elev.shelfJournal.eyebrow")}</h2>
        <div data-testid="shelf-grid" className="jg-grid">
          {ordered.map((def, i) => {
            const n = counts[def.id] ?? 0;
            const next = tileNext(n, tileWords[def.id], tileNotice[def.id], tileTry[def.id]);
            const line = n <= 0 && next ? { key: "elev.shelfJournal.nothingYetShort", vars: undefined } : shelfCountKey(n);
            const family = def.id === "family";
            return (
              <button
                key={def.id}
                type="button"
                data-testid="shelf-tile"
                data-shelf={def.id}
                {...(i === 0 ? primaryMoveProps ?? {} : {})}
                onClick={() => onOpenShelf(def.id)}
                className={family ? "jg-tile wide" : "jg-tile"}
                style={shelfTileStyle(def.id)}
              >
                <img data-testid="shelf-tile-art" className="jg-tile-art" src={SHELF_ART[def.id].src} srcSet={SHELF_ART[def.id].srcSet} sizes="(min-width: 1024px) 400px, 50vw" width={SHELF_ART[def.id].width} height={SHELF_ART[def.id].height} alt="" loading="lazy" decoding="async" />
                <span className="jg-tile-b">
                  <span data-testid="shelf-tile-name" className="jg-tile-name">{shelfLabel(def.id, t)}</span>
                  <span data-testid="shelf-tile-count" className="jg-tile-count arbor-num">
                    {family ? `${t("elev.shelfJournal.family.sub", { name: childName })} · ` : ""}
                    {t(line.key, line.vars)}
                  </span>
                  {/* ONE second line per tile, two rows at most: the family's words, else the
                      next thing to notice, else a thing to try, its verb first in ink. */}
                  {next && (
                    <span data-testid="shelf-tile-next" data-next={next.kind} title={next.kind === "words" ? next.text : undefined} className="jg-tile-next">
                      {next.kind === "words" ? (
                        <><span dir="auto" data-testid="shelf-tile-quote" className="jg-tile-q">{t("elev.loop.ms.quoted", { text: next.text })}</span><span data-testid="shelf-tile-date" className="jg-tile-date"><bdi>{next.date}</bdi></span></>
                      ) : (
                        <span className="jg-tile-q"><VerbLine line={t(next.kind === "notice" ? "elev.shelfJournal.nextNotice" : "elev.shelfJournal.tryLine", { title: next.title })} verb={t(next.kind === "notice" ? "elev.shelfJournal.nextNoticeVerb" : "elev.shelfJournal.tryVerb")} /></span>
                      )}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <p className="jg-lede">{t("elev.shelfJournal.lede")}</p>
        <div className="jg-doors">
          <button
            type="button"
            data-testid="shelf-all-by-date"
            onClick={onOpenAll}
            className="jg-door min-h-16"
          >
            <span className="jg-door-b">
              <span className="jg-door-t">{t("elev.shelfJournal.all")}</span>
              <span className="jg-door-s">{t("elev.shelfJournal.all.sub")}</span>
            </span>
            <Icon name="chevron_right" size={22} aria-hidden className="rtl:-scale-x-100" />
          </button>
          <button type="button" data-testid="journal-flip-pro" onClick={onOpenPro} className="jg-door min-h-11">
            <span className="jg-door-b"><span className="jg-door-t">{t("elev.shelfJournal.flip")}</span></span>
            <Icon name="chevron_right" size={22} aria-hidden className="rtl:-scale-x-100" />
          </button>
        </div>
      </section>
      {captureDock && (
        <section data-module="journal-capture" aria-label={t("elev.shelfJournal.captureAria", { name: childName })} className="min-w-0">
          {captureDock}
        </section>
      )}
      {plansSection}
    </div>
  );
}
