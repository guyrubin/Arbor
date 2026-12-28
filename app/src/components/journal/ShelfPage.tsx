import React from "react";
import { Icon } from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import type { Milestone } from "../../types";
import type { Practice } from "../../content/practices";
import { shelfLabel, type ShelfId } from "../../lib/shelves/registry";
import type { ObserveStatus, ObservedWhen } from "../../lib/milestones/observe";
import { practiceTitle } from "../../lib/practice/practiceTitle";
import { practiceText } from "../loop/PracticeCard";
import NoticeCard, { type NoticeCardProps } from "../loop/NoticeCard";
import type { NoticeActionProps } from "../../hooks/useNoticeActions";
import ChildStrip from "../companion/portrait/ChildStrip";
import { FreeText } from "../ui/FreeText";
import { shelfCountKey } from "./ShelfGrid";
import { SHELF_ART } from "../../lib/parentArt";
import "./shelfGrid.css";

/** One row of the shelf's thread, already labelled by the caller (the journal's own engine). */
export interface ShelfEntryRow {
  id: string;
  title: string;
  /** The parent's words when the row has them (shown in the editorial face). */
  words?: string;
  when: string;
  /** P7-DESIGN fix r1 (R5): the row the shelf's words lead with (first under its day head). */
  lead?: boolean;
  /** R5: the child's kept quote (Words) — not a journal signal, so the row opens nothing. */
  keptQuote?: boolean;
}

export interface ShelfDayGroup {
  key: string;
  label: string;
  rows: ShelfEntryRow[];
}

export interface ShelfNoticeHandlers extends Partial<Omit<NoticeActionProps, "onAnswer" | "onWhen" | "onKeepQuote" | "onUndo">> {
  onAnswer: (status: ObserveStatus) => void | Promise<unknown>;
  onWhen?: (when: ObservedWhen) => void | Promise<unknown>;
  onKeepQuote?: (text: string) => void | Promise<unknown>;
  onKeepPhoto?: () => void;
  onUndo?: NoticeCardProps["onUndo"];
}

export interface ShelfPageProps {
  shelf: ShelfId;
  childName: string;
  gender?: string | null;
  /** Entries on this shelf in the last 30 days (the tile's own count). */
  count: number;
  /** The shelf's next practice (the B-LOOP-09 chooser scoped to this shelf), or null. */
  practice: Practice | null;
  /** The practice is already today's (pinned or answered today). */
  practiceIsToday?: boolean;
  onTryToday: () => void;
  /** The shelf's next thing to notice (B-LOOP-04), or null. */
  notice: Milestone | null;
  noticeHandlers: ShelfNoticeHandlers;
  /** The shelf's entries, day-grouped by the journal engine, filtered by shelfOf only. */
  groups: ShelfDayGroup[];
  onOpenEntry: (id: string) => void;
  onBack: () => void;
  /** Opens the ONE capture sheet, pre-filed on this shelf. */
  onAdd: () => void;
  /** TimelineTab's ONE stamp literal — on this page it rides on the page's primary control. */
  primaryMoveProps?: Record<string, string>;
  /** P7-DESIGN fix r1 (R5): the shelf's own words as its grid tile shows them
   *  (lib/journal/shelfView ownWordsByShelf → tileWordsExcept). They lead the
   *  entries as the FIRST ordinary row under their day head — never a lifted
   *  accent. On Words they are the child's kept quote, which is not a signal row. */
  leadWords?: { id: string; text: string; day: string } | null;
  /** B-BOOK-77: this shelf's Everyday Plans (running + doors), after the entries. */
  plansSection?: React.ReactNode;
  /** B-NEXT-01: the Words shelf's hearing question (its caller owns the pilot flag). */
  askHearing?: React.ReactNode;
}

/** P7-DESIGN fix r1 (framer ruling R5): the entries with the shelf's words as
 *  the FIRST ordinary row under their day head — never lifted above the list,
 *  never a separate accent. `leadWords` (the tile's own words) wins: the row
 *  holding the same words moves to the top of its day; words that are no
 *  journal row (Words: the child's kept quote) open their own day group at
 *  the top. Without leadWords, the newest row with words leads its day. */
export function shelfEntryGroups(groups: readonly ShelfDayGroup[], leadWords?: { id: string; text: string; day: string } | null): ShelfDayGroup[] {
  const norm = (x: string) => x.replace(/\s+/g, " ").trim();
  const match = leadWords
    ? groups.find((g) => g.rows.some((r) => r.words && norm(r.words) === norm(leadWords.text)))
    : groups.find((g) => g.rows.some((r) => r.words));
  if (match) {
    const row = leadWords ? match.rows.find((r) => r.words && norm(r.words) === norm(leadWords.text))! : match.rows.find((r) => r.words)!;
    return groups.map((g) => (g === match ? { ...g, rows: [{ ...row, lead: true }, ...g.rows.filter((r) => r !== row)] } : g));
  }
  if (!leadWords) return [...groups];
  const kept: ShelfEntryRow = { id: leadWords.id, title: "", words: leadWords.text, when: "", lead: true, keptQuote: true };
  return [{ key: `lead:${leadWords.id}`, label: leadWords.day, rows: [kept] }, ...groups];
}

/**
 * B-LOOP-11 — a shelf page (`#/journal?shelf=<id>`, same route; Back returns
 * to the grid). Painted home (28 Dec 2026): the rug on the wall with the
 * shelf's name; on the sheet Back and the count, then two parts. First what to
 * do now: the shelf's practice with its say-line and "Try it today", then ONE
 * Notice card. Then the shelf's entries, the family's words large, as rows of
 * one white card under their days, led by the add-moment row. On a desk the two
 * parts sit side by side, the words in the wider one.
 *
 * FIREWALL: the only age statement is the Notice card's sourced line
 * (milestoneAgeLine); no count compares this shelf to another; an empty
 * shelf reads as normal, never as missing.
 */
export default function ShelfPage({
  shelf,
  childName,
  gender,
  count,
  practice,
  practiceIsToday = false,
  onTryToday,
  notice,
  noticeHandlers,
  groups,
  onOpenEntry,
  leadWords = null,
  onBack,
  onAdd,
  primaryMoveProps,
  plansSection,
  askHearing,
}: ShelfPageProps) {
  const { t, uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const name = shelfLabel(shelf, t);
  const countLine = count > 0 ? t(shelfCountKey(count).key, shelfCountKey(count).vars) : t("elev.shelfJournal.page.none");
  const doText = practice ? practiceText(practice, "do", lang, gender) : "";
  const sayText = practice ? practiceText(practice, "say", lang, gender) : "";
  const materials = practice ? practiceText(practice, "materials", lang, gender) : "";
  // The page's ONE stamp: "Try it today" when the shelf has a practice, else the add-moment row.
  const stampOnTry = !!practice && !practiceIsToday;
  // P5-LOOP c2 r1 (journal P1 G0): the empty line promises ONLY what renders —
  // "one small thing to try" with a practice, "one thing to notice" with a
  // Notice card, both only when both are on the page.
  const emptyBodyKey = practice && notice ? "elev.shelfJournal.page.empty.body"
    : practice ? "elev.shelfJournal.page.empty.bodyTry"
    : notice ? "elev.shelfJournal.page.empty.bodyNotice"
    : null;
  // B-LOOP-NEW-1d (2) → P7-DESIGN fix r1 (framer ruling R5, journal design
  // "lead quote" ruling): the shelf's words keep their place at the top of "On
  // this shelf" but lose the accent — they are the FIRST ordinary entry row
  // under their own day head (the bleed is the page's one accent). The words
  // are the tile's own (leadWords) when given, else the newest row with words.
  const listGroups = shelfEntryGroups(groups, leadWords);
  return (
    <div className="jg-page">
      <header data-module="shelf-header" className="jg-head">
        <ChildStrip data-testid="shelf-page-hero" title={name} />
        <button type="button" data-testid="shelf-back" onClick={onBack} className="jg-back min-h-11">
          <Icon name="arrow_back" size={20} aria-hidden className="rtl:-scale-x-100" />
          {t("elev.shelfJournal.back")}
        </button>
        <p data-testid="shelf-page-count" className="jg-count arbor-num">{countLine}</p>
        {count === 0 && (
          <p data-testid="shelf-page-empty" className="jg-empty">
            <b>{t("elev.shelfJournal.page.empty.lead")}</b>
            {emptyBodyKey && <>{" "}{t(emptyBodyKey)}</>}
          </p>
        )}
      </header>

      <div className="jg-two">
      <section data-module="shelf-suggested" className="jg-now">
        {practice ? (
          <article data-testid="shelf-practice" data-practice-id={practice.id} className="jg-card">
            <h2 className="jg-prac-h">
              <FreeText text={practiceTitle(doText, lang)} />
            </h2>
            <p data-testid="shelf-practice-caption" className="jg-quiet">
              {t("elev.shelfJournal.suggested")} · <span data-testid="shelf-practice-minutes" className="arbor-num">{t("elev.loop.practice.minutes", { n: practice.minutes })}</span>
            </p>
            {sayText && (
              <p data-testid="shelf-practice-say" className="jg-say">
                <span data-testid="shelf-practice-say-label" className="jg-quiet">{t("elev.loop.practice.say")}</span>{" "}
                <bdi dir="auto">{t("elev.loop.ms.quoted", { text: sayText })}</bdi>
              </p>
            )}
            {materials && <p className="jg-quiet">{materials}</p>}
            {practiceIsToday ? (
              <p data-testid="shelf-try-today-done" role="status" className="jg-done min-h-11">
                <Icon name="check" size={20} aria-hidden />
                {t("elev.shelfJournal.tryToday.done")}
              </p>
            ) : (
              <button type="button" data-testid="shelf-try-today" onClick={onTryToday} {...(stampOnTry ? primaryMoveProps ?? {} : {})} className="jg-go min-h-11">
                {t("elev.shelfJournal.tryToday")}
              </button>
            )}
          </article>
        ) : (
          <p data-testid="shelf-no-practice" className="jg-quiet">{t("elev.shelfJournal.noPractice")}</p>
        )}
        {(notice || askHearing) && (
          <div data-testid={notice ? "shelf-notice" : "shelf-hearing-card"} className="jg-card">
            {notice && (
              <>
                <h2 className="jg-quiet jg-now-h">{t("elev.shelfJournal.notice")}</h2>
                <NoticeCard
                  key={notice.id}
                  milestone={notice}
                  shelf={shelf}
                  gender={gender}
                  childName={childName}
                  variant="row"
                  hideShelf
                  answers="segmented"
                  {...noticeHandlers}
                />
              </>
            )}
            {/* B-NEXT-01: the hearing question folds into the shelf's one card
                (a hairline under the notice), never a second card. */}
            {askHearing && (
              <div data-testid="shelf-hearing-fold" className="jg-hearing" style={notice ? { borderBlockStart: "1px solid var(--arbor-rule)" } : undefined}>
                {askHearing}
              </div>
            )}
          </div>
        )}
      </section>

      <section data-module="shelf-entries" aria-labelledby="shelf-entries-title" className="min-w-0">
        <h2 id="shelf-entries-title" data-testid="shelf-entries-head" className="jg-h">{t("elev.shelfJournal.entries")}</h2>
        <div className="jg-card jg-list">
        <button type="button" data-testid="shelf-add-moment" onClick={onAdd} {...(!stampOnTry ? primaryMoveProps ?? {} : {})} className="jg-row jg-add min-h-11">
          <span className="jg-row-b">
            <span className="jg-door-t">{t("elev.shelfJournal.add", { shelf: name })}</span>
            <span className="jg-door-s">{t("elev.shelfJournal.add.sub", { shelf: name })}</span>
          </span>
          <Icon name="add" size={24} aria-hidden />
        </button>
        {listGroups.map((g) => (
          <div key={g.key} className="jg-day">
            <h3 className="jg-day-h">{g.label}</h3>
            {g.rows.map((r) => {
              const body = (
                <span className="jg-row-b">
                  {r.words ? (
                    <span data-testid="shelf-entry-words" className="jg-words"><bdi dir="auto">{t("elev.loop.ms.quoted", { text: r.words })}</bdi></span>
                  ) : (
                    <span className="jg-door-t"><bdi dir="auto">{r.title}</bdi></span>
                  )}
                  {(!!(r.words && r.title) || !!r.when) && (
                    <span className="jg-door-s">
                      {r.words && r.title ? <><bdi dir="auto">{r.title}</bdi>{r.when ? " · " : ""}</> : null}
                      {r.when && <bdi>{r.when}</bdi>}
                    </span>
                  )}
                </span>
              );
              return r.keptQuote ? (
                <div key={r.id} data-testid="shelf-entry" data-lead="true" data-kept-quote="true" className="jg-row min-h-11">
                  {body}
                </div>
              ) : (
                <button
                  key={r.id}
                  type="button"
                  data-testid="shelf-entry"
                  data-signal-id={r.id}
                  {...(r.lead ? { "data-lead": "true" } : {})}
                  onClick={() => onOpenEntry(r.id)}
                  className="jg-row min-h-11"
                >
                  {body}
                  <Icon name="chevron_right" size={22} aria-hidden className="rtl:-scale-x-100" />
                </button>
              );
            })}
          </div>
        ))}
        </div>
        {listGroups.length === 0 && (
          /* An empty shelf ends on its area's painting, below every action;
             decorative, the same picture for every child and count. */
          <figure aria-hidden="true" data-testid="shelf-page-art" className="jg-empty-art">
            <img src={SHELF_ART[shelf].src} srcSet={SHELF_ART[shelf].srcSet} width={SHELF_ART[shelf].width} height={SHELF_ART[shelf].height} alt="" loading="lazy" decoding="async" />
          </figure>
        )}
      </section>
      </div>
      {plansSection}
    </div>
  );
}
