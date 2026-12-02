import React, { useId, useState } from "react";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import type { FamilyPlanAdult } from "../../lib/familyPlan/model";
import { USUAL_MAX } from "../../lib/familyPlan/model";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel } from "./format";

/**
 * D5 (Arbor 2.0 Release 2; H05/H06/H08): one adult's usual week — "Usually ·
 * free Thursday mornings" — shown in the family week and the next two weeks,
 * where a parent entered it. Typed by a parent, never inferred: no calendar is
 * read and nothing is guessed. A text field, 16px; Save keeps it with one
 * receipt and Undo (useFamilyPlan.setUsual). Never a filled button: the page's
 * one primary stays "Who takes this?".
 */
export function UsualWeek({ plan, adult, c, compact = false }: { plan: FamilyPlanApi; adult: FamilyPlanAdult; c: FamilyPlanCopy; compact?: boolean }) {
  const id = useId();
  const name = adultLabel(adult, plan.me.uid, c);
  const line = plan.usual[adult.uid] ?? "";
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(line);
  const open = () => { setText(line); setEditing(true); };
  const save = async (value: string) => { if (await plan.setUsual(adult.uid, value)) setEditing(false); };
  if (editing) {
    return (
      <form className="fp-usual fp-usual-edit" data-testid="family-usual-edit" onSubmit={(e) => { e.preventDefault(); void save(text); }}>
        <label htmlFor={`${id}-usual`} className="small" style={{ fontWeight: 600, color: "var(--ink)" }}><bdi>{c.usualField(name)}</bdi></label>
        <input id={`${id}-usual`} className="fp-usual-input" type="text" dir="auto" maxLength={USUAL_MAX} value={text} placeholder={c.usualHint}
          aria-describedby={`${id}-usual-note`} onChange={(e) => setText(e.target.value)} disabled={plan.busy} />
        <p id={`${id}-usual-note`} className="small">{c.usualNote}</p>
        <div className="fp-actions">
          <button type="submit" className="btn ghost sm" disabled={plan.busy || text.trim() === line}>{c.usualSave}</button>
          {line && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void save("")}>{c.usualClear}</button>}
          <button type="button" className="btn ghost sm" onClick={() => setEditing(false)}>{c.usualCancel}</button>
        </div>
      </form>
    );
  }
  return (
    <div className="fp-usual" data-testid="family-usual" data-entered={line ? "true" : undefined}>
      {line ? <p className="small fp-usual-line"><b>{c.usualLabel}</b> <bdi dir="auto">{line}</bdi></p> : null}
      {!compact && line && <p className="small">{c.usualNote}</p>}
      <button type="button" className="fp-usual-edit-btn" onClick={open} aria-label={line ? `${c.usualEdit}: ${c.usualField(name)}` : `${c.usualAdd}: ${name}`}>{line ? c.usualEdit : c.usualAdd}</button>
    </div>
  );
}
