/**
 * V15 AI-05 — the coach's approved non-AI fallback: up to two Learn reads
 * that match the parent's own question, through the EXISTING question-first
 * search (lib/searchIndex searchCatalog: static, reviewed/live catalogue only,
 * KN-01 live gate, no AI inference on the query). The module is lazy-imported
 * exactly as the search surfaces do, so it never joins the eager parse. A row
 * opens THAT card through the Library's deep-link seam (requestLearnRead).
 * No match → nothing renders (never a filler list).
 */
import React, { useEffect, useState } from "react";
import Icon from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { aiWaitCopy } from "./aiWaitCopy";
import type { SearchEntry } from "../../lib/searchIndex";

export const APPROVED_READS_MAX = 2;

/** The Learn entries the existing search ranks for `question` (pure over the module). */
export function approvedReadsFor(searchCatalog: (q: string, limit?: number) => SearchEntry[], question: string): SearchEntry[] {
  const q = question.trim();
  if (!q) return [];
  return searchCatalog(q, 24).filter((e) => e.kind === "learn").slice(0, APPROVED_READS_MAX);
}

export function ApprovedReads({ question, onRead, title, testId = "aiwait-reads" }: {
  question: string;
  onRead: (cardId: string) => void;
  /** Heading override (e.g. while waiting); defaults to "Approved reads on this, no AI needed". */
  title?: string;
  testId?: string;
}) {
  const { uiLang } = useLanguage();
  const he = uiLang === "he";
  const copy = aiWaitCopy(uiLang);
  const [rows, setRows] = useState<SearchEntry[]>([]);
  useEffect(() => {
    let alive = true;
    import("../../lib/searchIndex")
      .then((m) => { if (alive) setRows(approvedReadsFor(m.searchCatalog, question)); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [question]);
  if (!rows.length) return null;
  return <div className="aiwait-reads" data-testid={testId}>
    <p className="aiwait-reads-title">{title ?? copy.coach.readsTitle}</p>
    <ul>
      {rows.map((e) => <li key={e.id}>
        <button type="button" className="aiwait-read" onClick={() => onRead(e.id.slice("learn:".length))} data-read={e.id}>
          <span className="aiwait-read-glyph" aria-hidden><Icon name="menu_book" size={18} /></span>
          <span className="aiwait-read-words">
            <span className="aiwait-read-title" dir="auto">{he ? e.title.he : e.title.en}</span>
            <span className="aiwait-read-sub" dir="auto">{he ? e.sub.he : e.sub.en}</span>
          </span>
          <span className="aiwait-read-go">{copy.coach.read}</span>
        </button>
      </li>)}
    </ul>
  </div>;
}
