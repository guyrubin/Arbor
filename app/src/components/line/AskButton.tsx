import React from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { selectionHaptic } from "../../lib/native";
import { Icon } from "../ui/Icon";
import { requestLineFocus } from "./ArborLine";
import "./arborLine.css";

/**
 * Painted home (28 Dec 2026): the one door to Arbor on every parent page. On the phone it is the
 * round button at the end of the tab bar; from md it is the pill at the foot of the page. It opens
 * the Arbor Line (type, talk, keep a photo, search), which stays out of sight until it is wanted.
 * It never opens a microphone: that is the Line's own button, one deliberate tap further.
 * Safety has no Line (COPY-RULES 8), so it has no Ask button either.
 */
export default function AskButton({ where }: { where: "tab-bar" | "page" }) {
  const { activeTab } = useArbor();
  const { t } = useLanguage();
  if (activeTab === "safety") return null;
  const open = () => { void selectionHaptic(); requestLineFocus(); };
  return (
    <button type="button" data-testid={`ask-button-${where}`} className={`ask-button is-${where} min-h-11 min-w-11`} onClick={open} aria-label={where === "tab-bar" ? t("companion.ask.button") : undefined}>
      <Icon name="chat_bubble" size={where === "tab-bar" ? 24 : 22} fill={1} />
      {where === "page" && <span>{t("companion.ask.button")}</span>}
    </button>
  );
}
