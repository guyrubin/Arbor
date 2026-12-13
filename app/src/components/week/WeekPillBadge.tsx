import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import { useFamilyWeek } from "./useFamilyWeek";
import { WEEK_COPY } from "./weekCopy";
import "./weekBadge.css";

/**
 * H14 (DS-Objects "Decision": Now shows its count as the badge on the Week
 * tab). The count of the one needs-you queue across the family, read lite
 * (each child's plan and visits; the active child's notes to check). Mounted
 * only inside Now's pill row; nothing when the queue is empty. A count of
 * things waiting for a person, never anything about a child.
 */
export default function WeekPillBadge() {
  const { uiLang } = useLanguage();
  const { model } = useFamilyWeek({ lite: true });
  const n = model.needs.length;
  if (n === 0) return null;
  return (
    <span className="week-pill-badge" data-testid="week-pill-badge">
      <span aria-hidden="true">{n}</span>
      <span className="sr-only">{WEEK_COPY[uiLang === "he" ? "he" : "en"].badge(n)}</span>
    </span>
  );
}
