import React from "react";
import { challengePlanHref } from "../../lib/plans/challengeLinks";
import { usePlanVisibility } from "../../lib/plans/usePlanVisibility";

import { plansCopy } from "../plans/v10/plansCopy";

const topics = ["plan-poo-sit", "plan-sleep-alone", "plan-dropoff"] as const;

export function PracticeShelf({ lang }: { lang: "en" | "he" }) {
  const visibility = usePlanVisibility();
  const copy = plansCopy(lang);
  const title = copy.practiceTitle;
  const available = topics.map((id, index) => ({ id, label: copy.practiceTopics[index] }))
    .filter(({ id }) => visibility?.composable[id]?.[lang]);
  return (
    <nav aria-label={title} data-testid="now-challenge-door" style={{ marginBlock: 16, minWidth: 0 }}>
      <h2 className="h3">{title}</h2>
      <p style={{ marginBlock: "4px 10px" }}>{copy.practiceSub}</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {available.map(({ id, label }) => (
          <a className="btn ghost" key={id} href={challengePlanHref(id)} style={{ minHeight: 44, whiteSpace: "normal" }}>{label}</a>
        ))}
        <a href={challengePlanHref(null)} style={{ color: "inherit", display: "inline-flex", alignItems: "center", minHeight: 44, paddingInline: 8, textDecoration: "underline", textUnderlineOffset: 4 }}>
          {copy.practiceAll}
        </a>
      </div>
    </nav>
  );
}
