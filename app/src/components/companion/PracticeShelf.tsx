import React from "react";
import { challengePlanHref } from "../../lib/plans/challengeLinks";
import { usePlanVisibility } from "../../lib/plans/usePlanVisibility";

const topics = [
  ["plan-poo-sit", "Using the toilet", "ישיבה בשירותים"],
  ["plan-sleep-alone", "Falling asleep alone", "להירדם לבד"],
  ["plan-dropoff", "Goodbyes at drop-off", "פרידה בגן"],
] as const;

export function PracticeShelf({ lang }: { lang: "en" | "he" }) {
  const visibility = usePlanVisibility();
  const he = lang === "he";
  const title = he ? "מה נתרגל היום?" : "What shall we practice today?";
  const available = topics.filter(([id]) => visibility?.composable[id]?.[lang]);
  return (
    <nav aria-label={title} data-testid="now-challenge-door" style={{ marginBlock: 16, minWidth: 0 }}>
      <h2 className="h3">{title}</h2>
      <p style={{ marginBlock: "4px 10px" }}>{he ? "סיפור אישי ושלושה צעדים לתרגול יחד" : "A personal story and three steps to try together"}</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {available.map(([id, en, hebrew]) => (
          <a className="btn ghost" key={id} href={challengePlanHref(id)} style={{ minHeight: 44, whiteSpace: "normal" }}>{he ? hebrew : en}</a>
        ))}
        <a href={challengePlanHref(null)} style={{ color: "inherit", display: "inline-flex", alignItems: "center", minHeight: 44, paddingInline: 8, textDecoration: "underline", textUnderlineOffset: 4 }}>
          {he ? "לכל התוכניות" : "All plans"}
        </a>
      </div>
    </nav>
  );
}
