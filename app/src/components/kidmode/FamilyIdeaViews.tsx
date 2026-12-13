import { translate } from "../../lib/i18n";
import { useState } from "react";
import type { Studio3RoomId } from "../../lib/studio3Art";
import { studio3Copy } from "./studioV2/studio3/studio3Copy";
import { familyIdeaCopy, familyIdeaForRooms, familyIdeaIds, type FamilyIdeaId } from "./studioFamilyIdea";
import "./studioFamilyIdea.css";

type Language = "en" | "he";

/** Parent setup. A choice is optional and never affects room or time access. */
export function FamilyIdeaPicker({ rooms, lang, choice, onChange }: {
  rooms: readonly Studio3RoomId[];
  lang: Language;
  choice: FamilyIdeaId | null;
  onChange: (choice: FamilyIdeaId | null) => void;
}) {
  const selected = choice && familyIdeaForRooms(choice, rooms, lang);
  const title = translate(lang, "kidsStudio.idea.title");
  return (
    <details className="ks-idea" data-ks-idea-picker="">
      <summary>{title} · {choice && selected ? familyIdeaCopy(choice, lang).title : translate(lang, "kidsStudio.idea.optional")}</summary>
      <div role="group" aria-label={title} className="ks-idea__options">
        {familyIdeaIds.map((id) => familyIdeaForRooms(id, rooms, lang) && (
          <button key={id} type="button" aria-pressed={choice === id} onClick={() => onChange(choice === id ? null : id)}>
            {familyIdeaCopy(id, lang).title}
          </button>
        ))}
      </div>
      {selected && <div role="status" className="ks-idea__prompt">
        <b>{studio3Copy(lang).rooms[selected.room].title}</b>
        <p>{selected.play}</p>
        <span>{translate(lang, "kidsStudio.idea.outro")}</span>
        <button type="button" className="ks-idea__skip" onClick={() => onChange(null)}>{translate(lang, "kidsStudio.idea.skip")}</button>
      </div>}
    </details>
  );
}

/** Independent of the child's counts. Keep and Share never receive this text. */
export function FamilyIdeaReturn({ idea, lang }: { idea: FamilyIdeaId; lang: Language }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const copy = familyIdeaCopy(idea, lang);
  const he = lang === "he";
  return (
    <section className="ks-idea ks-idea__prompt" data-ks-idea-return="" dir={he ? "rtl" : "ltr"}>
      <b>{translate(lang, "kidsStudio.idea.together")} · {copy.title}</b>
      <p>{copy.away}</p>
      <span>{copy.reflect}</span>
      <button type="button" className="ks-idea__skip" onClick={() => setHidden(true)}>{translate(lang, "kidsStudio.idea.skip")}</button>
    </section>
  );
}
