import React from "react";
import { useArborOptional } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { careR2Copy } from "./careR2Copy";

/* polish 2 Dec (AB-Family-Week, the Speech date): a Care visit in Family ›
   Next two weeks says where it came from — "Care › Speech therapist" — and
   opens Care, where its visit screen and questions are prepared. Family owns
   who takes the child; Care owns the visit (lib/care/visitPlanSync). */
export default function VisitPlanSource({ title }: { title: string }) {
  const arbor = useArborOptional();
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang).plan;
  return (
    <div data-testid="fp-visit-source" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", padding: "10px 12px", borderRadius: 14, background: "var(--arbor-paper-deep)" }}>
      <span dir="auto" style={{ flex: "1 1 200px", fontSize: "var(--fs-sm, 13px)", lineHeight: 1.4, color: "var(--arbor-ink-soft)" }}>{c.from(title)}</span>
      <button type="button" onClick={() => arbor?.setActiveTab("consult")} data-testid="fp-visit-open-care"
        style={{ minHeight: 44, padding: "0 4px", border: 0, background: "none", font: "inherit", fontSize: "var(--fs-sm, 13px)", fontWeight: 600, color: "var(--arbor-sky-ink)", cursor: "pointer" }}>{c.open} ›</button>
    </div>
  );
}
