import { translate } from "../../lib/i18n";
import React, { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { programMeta, programById, programWeek } from "../../content/programs";
import { PRACTICES } from "../../content/practices";
import { practiceRenderable } from "../../content/pilotRenderable";
import { programPageModel } from "../../lib/programPage";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { programPilotText } from "../../content/hardMomentPilotText";
import { readTodayPin } from "../../lib/practice/todayPin";

type Lang = "he" | "en";

// A short window is for the parent to rehearse, never a shortened dose or a completion.
export function skillForWindow(rows: readonly unknown[], childId: string, months: number | null, lang: Lang,
  now: Date, gender?: string | null, pin?: string | null) {
  const model = programPageModel(rows, { childId }, now, lang, gender);
  if (!model || model.status !== "active") return null;
  const program = programById(model.programId);
  const band = programMeta(model.programId)?.builtFor;
  if (!program || !band || months === null || !Number.isFinite(months) || months < band.fromMonths || months > band.toMonths) return null;
  const week = programWeek(program, model.week);
  const practice = week?.practices.map(id => PRACTICES.find(p => p.id === id))
    .find(p => p && (!pin || p.id === pin) && p.shelf === model.shelf && p.ageMonths <= months && practiceRenderable(p, now));
  if (!practice) return null;
  const local = (text: string) => lang === "he" ? resolveHebrewSlash(text, gender ?? null) : text;
  return {
    id: practice.id, skill: model.skill, week: model.week, name: model.name,
    say: local(practice.say[lang]), action: local(practice.do[lang]), minutes: practice.minutes,
    materials: practice.materials && local(practice.materials[lang]),
    pilot: program.reviewStatus === "draft" || practice.reviewStatus === "draft",
  };
}

export default function SkillPractice({ lang }: { lang: Lang }) {
  const { childProfile } = useArbor();
  const { id, gender } = childProfile;
  const rows = useChildCollection<{ id: string }>(id, "programs");
  const [expanded, setExpanded] = useState("");
  const he = lang === "he";
  if (!rows.confirmed) return null;
  const now = new Date();
  const step = skillForWindow(rows.items, id, ageMonthsFromProfile(childProfile), lang, now, gender, readTodayPin(id, now));
  if (!step) return <a className="ds-link" href="#/development?view=program">{translate(lang, "familyPractice.SkillPractice.explore-practice-programs")}</a>;
  const key = JSON.stringify([id, step.id, step.week, lang]);
  const full = expanded === key;
  return <section className="space-y-2" dir={he ? "rtl" : "ltr"} data-testid="skill-practice">
    <p className="small">{step.name} · {translate(lang, "familyPractice.SkillPractice.week")} {step.week}{step.pilot && <> · {programPilotText(lang, "one").status}</>}</p>
    <p className="font-semibold">{step.skill}</p>
    <p>{full ? step.action : translate(lang, "familyPractice.SkillPractice.only-two-minutes-rehearse-this")}</p>
    {full && step.materials && <p>{step.materials}</p>}
    <blockquote>{step.say}</blockquote>
    <button type="button" className="ds-link min-h-11" aria-expanded={full} onClick={() => setExpanded(full ? "" : key)}>
      {full ? (translate(lang, "familyPractice.SkillPractice.back-to-one-line")) : (translate(lang, "familyPractice.SkillPractice.full-practice-step-minutes-min", { minutes: step.minutes }))}
    </button>
  </section>;
}
