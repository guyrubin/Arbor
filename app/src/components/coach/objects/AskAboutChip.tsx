import React from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { markReadEntry } from "../../companion/routineWhy";
import Icon from "../../ui/Icon";
import { askAboutHref, type AskAbout } from "./askAbout";
import { answerObjectsCopy } from "./answerObjectsCopy";
import "./answerObjects.css";

const ICON: Record<AskAbout["kind"], string> = { learn: "menu_book", routine: "checklist", program: "flag", area: "interests", record: "bookmark" };

/**
 * V15 context-in — the composer's removable "About: Calm bedtime · step 2"
 * chip (`variant="composer"`), and its quiet echo on the asked turn
 * (`variant="turn"`). Tapping the label reopens the object's canonical place;
 * ✕ removes the context and leaves the draft as it is. Nothing is sent.
 */
export default function AskAboutChip({ about, variant = "composer", onRemove }: { about: AskAbout; variant?: "composer" | "turn"; onRemove?: () => void }) {
  const { requestLearnRead } = useArbor();
  const { uiLang } = useLanguage();
  const c = answerObjectsCopy(uiLang === "he" ? "he" : "en");
  const href = askAboutHref(about);
  const inner = (
    <>
      <span className="about-chip-ic" aria-hidden><Icon name={ICON[about.kind]} size={15} /></span>
      <span className="about-chip-k">{c.about}:</span>
      <span className="about-chip-t" dir="auto">{about.label}</span>
    </>
  );
  return (
    <div className={`about-chip${variant === "turn" ? " turn" : ""}`} data-kind={about.kind} data-testid={variant === "turn" ? "about-turn-chip" : "about-chip"} data-object={`${about.kind}.${about.id}`}
      role={variant === "composer" ? "group" : undefined} aria-label={variant === "composer" ? `${c.about}: ${about.label}` : undefined}>
      {href ? (
        <a className="about-chip-open" href={href} aria-label={c.aboutOpen(about.label)} data-testid="about-chip-open"
          onClick={about.kind === "learn" ? (e) => { e.preventDefault(); requestLearnRead?.({ cardId: about.id, source: "about-chip" }); markReadEntry(about.id); } : undefined}>
          {inner}
        </a>
      ) : <span className="about-chip-open">{inner}</span>}
      {variant === "composer" && onRemove && (
        <button type="button" className="about-chip-x" onClick={onRemove} aria-label={c.aboutRemove(about.label)} data-testid="about-chip-remove">
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}
