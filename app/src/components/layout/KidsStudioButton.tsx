import React, { useSyncExternalStore } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { selectionHaptic } from "../../lib/native";
import { isKidModeActive, subscribeKidMode } from "../../lib/kidModeGate";
import { requestKidsStudio, type KidsStudioSource } from "../../lib/kidsStudioBus";
import { trackKidsStudioOpen } from "../../lib/kpiEvents";
import "./shellChrome.css";
import "./kidsStudioButton.css";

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
      <span className="kids-studio-sprout" aria-hidden="true"><KidsStudioBuddy size={variant === "round" ? 22 : 24} /></span>
      {variant === "label" && <span className="kids-studio-label">{label}</span>}
    </button>
  );
}

/** Polish 2 Dec (A-System §2, AB-Now-D): the Studio's buddy, the sprout-headed face the boards
 *  draw on the button — an illustration of the child's world, not an interface glyph. Its
 *  inks are the button's own scoped tokens (shellChrome.css .kids-studio-button). */
export function KidsStudioBuddy({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false" className="kids-studio-buddy">
    <ellipse cx="60" cy="74" rx="34" ry="30" fill="var(--ks-buddy, currentColor)" />
    <path d="M60 46c-4-16 6-28 22-30-2 16-10 26-22 30z" fill="var(--ks-leaf-a, currentColor)" />
    <path d="M58 46c-2-12-12-20-26-20 2 12 12 20 26 20z" fill="var(--ks-leaf-b, currentColor)" />
    <circle cx="48" cy="72" r="6" fill="var(--ks-face, currentColor)" />
    <circle cx="72" cy="72" r="6" fill="var(--ks-face, currentColor)" />
    <path d="M50 86c6 6 14 6 20 0" stroke="var(--ks-face, currentColor)" strokeWidth="5" fill="none" strokeLinecap="round" />
  </svg>;
}
