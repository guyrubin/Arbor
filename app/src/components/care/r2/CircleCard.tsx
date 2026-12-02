import React, { useState } from "react";
import { Icon } from "../../ui/Icon";
import { useLanguage } from "../../../context/LanguageContext";
import { APPOINTMENT_PROFESSIONS, type AppointmentProfession } from "../../../lib/careTrack";
import { PROFESSION_KEY } from "../../../lib/appointmentLabel";
import { fmtDayTimeV10 } from "../../../lib/formatDate";
import { CIRCLE_NAME_MAX, CIRCLE_PHONE_MAX, type CircleContact, type CirclePerson } from "../../../lib/care/circle";
import { careR2Copy } from "./careR2Copy";

/* H21 — "Your circle · next touchpoint" (AB-Care-D left column; phone: one row
   of chips). Each person: who they are, the next visit, and that they are a
   stored contact with no access. + Add, Edit, Remove act on this phone only. */

export const ROLE_ICON: Record<AppointmentProfession, string> = {
  slp: "record_voice_over",
  teacher: "school",
  pediatrician: "stethoscope",
  ot: "front_hand",
  pt: "directions_run",
  psychologist: "psychology",
  other: "person",
};

export function personName(p: Pick<CirclePerson, "role" | "contact">, t: (k: string) => string): string {
  const role = t(PROFESSION_KEY[p.role]);
  return p.contact?.name ? `${role} · ${p.contact.name}` : role;
}

type Draft = { role: AppointmentProfession; name: string; phone: string };

export default function CircleCard({ childName, people, selected, onSelect, phone, nowMs, onAdd, onEdit, onRemove }: {
  childName: string;
  people: CirclePerson[];
  selected: string | null;
  onSelect: (key: string) => void;
  phone: boolean;
  nowMs: number;
  onAdd: (d: Draft) => void;
  onEdit: (id: string, d: Draft) => void;
  onRemove: (id: string) => void;
}) {
  const { t, uiLang } = useLanguage();
  const c = careR2Copy(uiLang).circle;
  const [form, setForm] = useState<{ mode: "add" } | { mode: "edit"; id: string } | null>(null);
  const [draft, setDraft] = useState<Draft>({ role: "slp", name: "", phone: "" });
  const sel = people.find((p) => p.key === selected) ?? null;

  const open = (mode: "add" | "edit") => {
    if (mode === "edit" && sel?.contact) {
      setDraft({ role: sel.contact.role, name: sel.contact.name ?? "", phone: sel.contact.phone ?? "" });
      setForm({ mode: "edit", id: sel.contact.id });
    } else {
      setDraft({ role: sel && !sel.contact ? sel.role : "slp", name: "", phone: "" });
      setForm({ mode: "add" });
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (form.mode === "add") onAdd(draft); else onEdit(form.id, draft);
    setForm(null);
  };
  const nextLine = (p: CirclePerson) => (p.next?.whenIso ? fmtDayTimeV10(p.next.whenIso, uiLang, new Date(nowMs)) : c.noVisit);

  const list = phone ? (
    <div className="c2-chips" role="group" aria-label={c.label}>
      {people.map((p) => (
        <button key={p.key} type="button" className="c2-pp" aria-pressed={p.key === selected} onClick={() => onSelect(p.key)} data-testid="care-circle-person">
          <b dir="auto">{personName(p, t)}</b>
        </button>
      ))}
      <button type="button" className="c2-pp" onClick={() => open("add")} data-testid="care-circle-add">{c.add}</button>
    </div>
  ) : (
    <ul className="c2-people" aria-label={c.label}>
      {people.map((p) => (
        <li key={p.key}>
          <button type="button" className="c2-pp" aria-pressed={p.key === selected} onClick={() => onSelect(p.key)} data-testid="care-circle-person">
            <span className="av" aria-hidden="true"><Icon name={ROLE_ICON[p.role]} size={22} /></span>
            <span className="min-w-0">
              <b dir="auto">{personName(p, t)}</b>
              <span className="s">{nextLine(p)}</span>
              <span className="s">{c.access}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  const formEl = form && (
    <form className="c2-form" onSubmit={submit} data-testid="care-circle-form" aria-label={form.mode === "add" ? c.addTitle : c.editTitle}>
      <label htmlFor="c2-role">{c.role}</label>
      <select id="c2-role" className="c2-input" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as AppointmentProfession })}>
        {APPOINTMENT_PROFESSIONS.map((r) => <option key={r} value={r}>{t(PROFESSION_KEY[r])}</option>)}
      </select>
      <label htmlFor="c2-name">{c.name}</label>
      <input id="c2-name" className="c2-input" dir="auto" maxLength={CIRCLE_NAME_MAX} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      <label htmlFor="c2-phone">{c.phone}</label>
      <input id="c2-phone" className="c2-input" dir="ltr" inputMode="tel" maxLength={CIRCLE_PHONE_MAX} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
      <div className="c2-row">
        <button type="submit" className="c2-btn fill" data-testid="care-circle-save">{c.save}</button>
        <button type="button" className="c2-btn line" onClick={() => setForm(null)}>{c.cancel}</button>
      </div>
    </form>
  );

  if (phone) return <div className="flex flex-col gap-2" data-testid="care-circle">{list}{formEl}</div>;

  return (
    <section className="c2-card tint" aria-labelledby="c2-circle-t" data-testid="care-circle">
      <h2 id="c2-circle-t" className="c2-hd"><i aria-hidden="true" />{c.title} <span className="c2-hd-sub">· {c.sub}</span></h2>
      {people.length === 0 && !form && <p className="c2-body">{c.empty(childName)}</p>}
      {list}
      {!form && (
        <div className="c2-row">
          <button type="button" className="c2-link" onClick={() => open("add")} data-testid="care-circle-add">{c.add}</button>
          {sel?.contact && <button type="button" className="c2-link" onClick={() => open("edit")}>{c.edit}</button>}
          {sel?.contact && <button type="button" className="c2-link" onClick={() => onRemove(sel.contact!.id)} data-testid="care-circle-remove">{c.remove}</button>}
          {sel?.contact?.phone && <a className="c2-link" href={`tel:${sel.contact.phone.replace(/[^\d+]/g, "")}`}>{c.call(sel.contact.name || t(PROFESSION_KEY[sel.role]))}</a>}
        </div>
      )}
      {formEl}
      <p className="c2-small">{c.note}</p>
    </section>
  );
}

export type { Draft as CircleDraft, CircleContact };
