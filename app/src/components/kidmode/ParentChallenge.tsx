/**
 * E10: ParentChallenge — the parent verification card summoned by the 3s hold.
 *
 * Flow (STORE-3 hardened): hold-to-exit completes → this card appears →
 * with a parent PIN set (from the authenticated Settings surface — never from
 * this card): PIN entry ONLY, no math fallback. With no PIN: the 2-digit
 * addition question (deterministic from today's date; a wrong answer
 * regenerates it) — but a math-earned exit marks the session
 * commerce-restricted (see parentGate.ts) → exit fires.
 *
 * Safety contract (unchanged from AP-048): NO child data, NO Firestore, NO
 * network. Escape is already blocked at the overlay level; this card also
 * swallows Escape locally and traps focus while open. Dismissing the card
 * returns to Kid Mode — never out of it.
 *
 * Styling: TOKEN-ONLY (var(--arbor-*) / PASTEL var strings, zero raw hex),
 * logical properties for RTL; entrance motion gated on prefers-reduced-motion.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { prefersReducedMotion } from "../../lib/devscore";
import { PASTEL } from "../../lib/tokens";
import {
  challengeFor,
  dateSeedKey,
  newGateNonce,
  isChallengeAnswer,
  markMathExit,
  readParentPin,
  verifyParentPin,
} from "./parentGate";

interface ParentChallengeProps {
  /** The active Kids layer; never portal into the unguarded parent shell. */
  portalRoot?: HTMLElement;
  /** Parent verified — the actual exit action (e.g. closeKidMode). */
  onSuccess: () => void;
  /** Card dismissed — stays safely inside Kid Mode. */
  onDismiss: () => void;
  /** KS-Studio §4: "sheet" rises from the foot (a handle, top corners rounded, a light scrim) so
   *  Sprout's goodbye stays visible above it. Layout only: the challenge itself is unchanged. */
  placement?: "center" | "sheet";
}

const fieldStyle: React.CSSProperties = {
  minHeight: "44px",
  borderRadius: "var(--r)",
  border: "1px solid var(--arbor-rule-strong)",
  background: "var(--arbor-paper)",
  color: "var(--arbor-ink)",
  fontWeight: 800,
  fontSize: "var(--t-lg)",
  textAlign: "center",
  fontVariantNumeric: "tabular-nums",
};

export function ParentChallenge({ onSuccess, onDismiss, portalRoot, placement = "center" }: ParentChallengeProps) {
  const { t, uiLang } = useLanguage();
  const storedPin = useMemo(() => readParentPin(), []);
  // STORE-3: once a PIN exists, the exit gate is PIN-ONLY — no math fallback
  // (a school-age child can add). With no PIN, the math question remains the
  // exit UX, but that exit marks the session math-restricted (see parentGate).
  const mode: "pin" | "math" = storedPin ? "pin" : "math";
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState("");
  const [wrong, setWrong] = useState(false);

  // KID-21: the seed is the day PLUS a nonce minted once per mounted
  // challenge, so the sums are not a function of the calendar date that every
  // device (and every child who watched yesterday) shares.
  const seed = useMemo(() => `${dateSeedKey()}#${newGateNonce()}`, []);
  const challenge = useMemo(() => challengeFor(seed, attempt), [seed, attempt]);

  const cardRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Entrance rise-fade — collapses to an instant render under reduced motion
  // or in a hidden document (F-07: rAF never ticks there, and a timer-driven
  // entrance is pointless when nothing paints). The 50ms wall-clock fallback
  // means the card can NEVER mount invisible, whatever the frame loop does.
  const [entered, setEntered] = useState(
    () => prefersReducedMotion() || (typeof document !== "undefined" && document.hidden)
  );
  useEffect(() => {
    if (entered) return;
    const id = window.setTimeout(() => setEntered(true), 50);
    return () => window.clearTimeout(id);
  }, [entered]);

  // Focus the answer field on mount and whenever the mode flips.
  useEffect(() => {
    inputRef.current?.focus();
  }, [mode]);

  // Local focus trap + Escape swallow (the overlay blocks Escape too; this
  // keeps the card self-contained if ever mounted elsewhere).
  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key !== "Tab") return;
    const root = cardRef.current;
    if (!root) return;
    const focusables = Array.from(
      root.querySelectorAll<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.hasAttribute("disabled"));
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey && (active === first || !root.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  const submit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (mode === "pin") {
        // verifyParentPin also lifts any math-exit restriction on success.
        if (verifyParentPin(input)) {
          onSuccess();
        } else {
          setWrong(true);
          setInput("");
          inputRef.current?.focus();
        }
        return;
      }
      if (isChallengeAnswer(challenge, input)) {
        // STORE-3: a math-earned exit restricts commerce/PIN-setup for this
        // session (age-hard gate) — PIN setup lives in the parent Settings.
        markMathExit();
        onSuccess();
      } else {
        setAttempt((a) => a + 1); // deterministic regeneration
        setWrong(true);
        setInput("");
        inputRef.current?.focus();
      }
    },
    [mode, input, challenge, onSuccess]
  );

  const isPin = mode === "pin";
  const sheet = placement === "sheet";

  const content = (
    <div
      data-kid-parent-gate=""
      data-kid-parent-gate-placement={placement}
      dir={uiLang === "he" ? "rtl" : "ltr"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "flex",
        alignItems: sheet ? "flex-end" : "center",
        justifyContent: "center",
        padding: sheet ? "0" : "20px",
        boxSizing: "border-box",
        overflowY: "auto",
        // One scrim colour; the hand-over sheet dims less (KS-Studio).
        background: `rgba(41,51,63,${sheet ? 0.12 : 0.45})`,
        opacity: entered ? 1 : 0,
        transition: "opacity 0.25s ease",
      }}
      onKeyDown={onKeyDown}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="parent-challenge-title"
        style={{
          position: "relative",
          width: "100%",
          maxWidth: sheet ? "480px" : "340px",
          maxHeight: "100%",
          overflowY: "auto",
          boxSizing: "border-box",
          borderRadius: sheet ? "22px 22px 0 0" : "22px",
          ...(sheet ? { paddingBlockEnd: "max(24px, env(safe-area-inset-bottom))" } : null),
          border: "1px solid var(--arbor-rule)",
          background: "var(--arbor-paper-elevated)",
          boxShadow: "var(--shadow-sm)",
          padding: "24px",
          textAlign: "start",
          transform: entered ? "none" : "translateY(10px)",
          transition: "transform 0.25s ease",
        }}
      >
        {sheet && <span aria-hidden="true" data-kid-parent-gate-handle="" style={{ display: "block", width: "40px", height: "4px", borderRadius: "999px", background: "var(--arbor-rule-strong)", margin: "-12px auto 14px" }} />}
        {/* Dismiss = stay in Kid Mode (never an exit path). */}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("elev.gate.stay")}
          style={{
            position: "absolute",
            insetInlineEnd: "8px",
            insetBlockStart: "8px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "44px",
            height: "44px",
            borderRadius: "50%",
            border: "none",
            background: "transparent",
            color: "var(--arbor-muted)",
            cursor: "pointer",
          }}
        >
          <X aria-hidden="true" style={{ width: "20px", height: "20px" }} />
        </button>

        <h2
          id="parent-challenge-title"
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 900,
            fontSize: "var(--t-xl)",
            color: "var(--arbor-ink)",
            marginInlineEnd: "44px",
          }}
        >
          {isPin ? t("elev.gate.pinTitle") : t("elev.gate.title")}
        </h2>
        <p style={{ marginBlockStart: "6px", fontSize: "var(--t-sm)", color: "var(--arbor-muted)" }}>
          {isPin ? t("elev.gate.pinSub") : t("elev.gate.sub")}
        </p>

        <form onSubmit={submit} style={{ marginBlockStart: "16px" }}>
          {isPin ? (
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={input}
              onChange={(e) => { setInput(e.target.value.replace(/\D/g, "")); setWrong(false); }}
              aria-label={t("elev.gate.pinAria")}
              aria-invalid={wrong || undefined}
              style={{ ...fieldStyle, width: "100%", letterSpacing: "0.4em" }}
            />
          ) : (
            /* The sum reads left-to-right in both languages. */
            <div
              dir="ltr"
              aria-label={t("elev.gate.mathAria", { a: challenge.a, b: challenge.b })}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                fontFamily: "var(--font-display)",
                fontWeight: 900,
                fontSize: "var(--t-xl)",
                color: "var(--arbor-ink)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <span aria-hidden="true">{challenge.a} + {challenge.b} =</span>
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                value={input}
                onChange={(e) => { setInput(e.target.value.replace(/\D/g, "")); setWrong(false); }}
                aria-label={t("elev.gate.answerAria")}
                aria-invalid={wrong || undefined}
                style={{ ...fieldStyle, width: "84px" }}
              />
            </div>
          )}

          {/* Wrong-answer line: polite, regenerated question already in place. */}
          <p
            aria-live="polite"
            style={{
              minHeight: "18px",
              marginBlockStart: "8px",
              fontSize: "var(--t-xs)",
              fontWeight: 700,
              color: PASTEL.coral.ink,
            }}
          >
            {wrong ? (isPin ? t("elev.gate.pinWrong") : t("elev.gate.wrong")) : ""}
          </p>

          {/* STORE-3: no in-card PIN setup (PIN is set from the authenticated
              parent Settings surface) and NO math fallback once a PIN exists —
              the math path marks the session commerce-restricted instead. */}

          <button
            type="submit"
            style={{
              marginBlockStart: "12px",
              width: "100%",
              minHeight: "44px",
              borderRadius: "var(--r)",
              border: "none",
              background: "var(--arbor-clay)",
              color: "var(--arbor-on-accent)",
              fontWeight: 800,
              fontSize: "var(--t-sm)",
              cursor: "pointer",
            }}
          >
            {t("elev.gate.confirm")}
          </button>
        </form>
      </div>
    </div>
  );
  return portalRoot ? createPortal(content, portalRoot) : content;
}

export default ParentChallenge;
