import React, { useSyncExternalStore } from "react";
import { Icon } from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { selectionHaptic } from "../../lib/native";
import { isKidModeActive, subscribeKidMode } from "../../lib/kidModeGate";
import { requestKidsStudio, type KidsStudioSource } from "../../lib/kidsStudioBus";
import { trackKidsStudioOpen } from "../../lib/kpiEvents";
import "./shellChrome.css";

/**
 * H13 (Arbor 2.0; reverses B-SHELL-35) — the Kids Studio button, top right of every
 * adult screen: the desktop band's last control ("label": the sprout and the words) and
 * the phone header row's round button ("round": the sprout alone, its name in the label).
 * It never opens Kid Mode itself: it asks for the ONE Kids Studio sheet (kidsStudioBus),
 * which holds the existing hand-over and the grown-up gate. It is a door to a dialog,
 * never a place, so it says aria-haspopup and never aria-current.
 *
 * Shown for every child: the sheet carries the "from 3" line for a toddler. Like the
 * Safety ring it renders nothing while Kid Mode is open.
 */
export default function KidsStudioButton({ variant, source }: { variant: "round" | "label"; source: KidsStudioSource }) {
  const { t } = useLanguage();
  const kidLocked = useSyncExternalStore(subscribeKidMode, isKidModeActive, isKidModeActive);
  if (kidLocked) return null;
  const label = t("kidsStudio.button");
  const open = () => {
    void selectionHaptic();
    trackKidsStudioOpen(source);
    requestKidsStudio({ source });
  };
  return (
    <button
      type="button"
      data-testid="kids-studio-button"
      data-variant={variant}
      onClick={open}
      aria-haspopup="dialog"
      aria-label={variant === "round" ? label : undefined}
      title={variant === "round" ? label : undefined}
      className={`kids-studio-button min-h-11 min-w-11 ${variant === "round" ? "is-round" : "is-label"}`}
    >
      <span className="kids-studio-sprout" aria-hidden="true"><Icon name="psychiatry" size={variant === "round" ? 20 : 18} fill={1} /></span>
      {variant === "label" && <span className="kids-studio-label">{label}</span>}
    </button>
  );
}
