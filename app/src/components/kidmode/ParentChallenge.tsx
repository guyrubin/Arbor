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
import { Delete, X } from "lucide-react";
import { useCompactSurface } from "../ui/Sheet";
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

export function ParentChallenge({ onSuccess, onDismiss, portalRoot }: ParentChallengeProps) {
  const { t, uiLang } = useLanguage();
  const storedPin = useMemo(() => readParentPin(), []);
  // STORE-3: once a PIN exists, the exit gate is PIN-ONLY — no math fallback
  // (a school-age child can add). With no PIN, the math question remains the
  // exit UX, but that exit marks the session math-restricted (see parentGate).
  const mode: "pin" | "math" = storedPin ? "pin" : "math";
  const compact = useCompactSurface();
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
  const maxLen = isPin ? 4 : 3;
  // Polish 2 Dec (KS-Studio §4): the keypad types into the same field the
  // keyboard does, so every path (and every browser check) stays one input.
  const press = useCallback((key: string) => {
    setWrong(false);
    setInput((v) => (key === "del" ? v.slice(0, -1) : v.length < maxLen ? v + key : v));
  }, [maxLen]);
  const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"] as const;

  const content = (
    <div
      data-kid-parent-gate=""
      dir={uiLang === "he" ? "rtl" : "ltr"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "flex",
        alignItems: compact ? "flex-end" : "center",
        justifyContent: "center",
        padding: compact ? 0 : "20px",
        boxSizing: "border-box",
        overflowY: "auto",
        background: "rgba(20,34,90,0.45)",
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
          maxWidth: compact ? "560px" : "360px",
          maxHeight: "100%",
          overflowY: "auto",
          boxSizing: "border-box",
          // KS-Studio §4: on a phone the gate is a sheet from the bottom edge.
          borderRadius: compact ? "30px 30px 0 0" : "24px",
          background: "var(--arbor-paper-elevated)",
          boxShadow: "var(--shadow-sm)",
          padding: compact ? "16px 18px calc(18px + env(safe-area-inset-bottom, 0px))" : "20px 20px 22px",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          textAlign: "start",
          transform: entered ? "none" : "translateY(10px)",
          transition: "transform 0.25s ease",
        }}
      >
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

        {compact && <span aria-hidden="true" style={{ alignSelf: "center", width: "40px", height: "5px", borderRadius: "3px", background: "var(--arbor-rule-strong)" }} />}
        <span
          className="uppercase tracking-[0.08em] text-[11px] font-bold"
          style={{ color: "var(--arbor-muted)", marginInlineEnd: "44px" }}
        >
          {t("elev.gate.eyebrow")}
        </span>
        {/* The board's sans question (an <h2> here would take the app's display face). */}
        <p
          role="heading"
          aria-level={2}
          id="parent-challenge-title"
          style={{
            margin: 0,
            fontFamily: "var(--font-sans)",
            fontWeight: 800,
            fontSize: "18px",
            lineHeight: 1.3,
            color: "var(--arbor-ink)",
            marginInlineEnd: "44px",
          }}
        >
          {isPin ? t("elev.gate.pinTitle") : (
            <>
              {t("elev.gate.whatIs")}{" "}
              {/* The sum reads left-to-right in both languages. */}
              <bdi dir="ltr" aria-label={t("elev.gate.mathAria", { a: challenge.a, b: challenge.b })}>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{challenge.a} + {challenge.b}</span>
              </bdi>
              ?
            </>
          )}
        </p>
        {isPin && (
          <p style={{ margin: 0, fontSize: "var(--t-sm)", color: "var(--arbor-muted)" }}>
            {t("elev.gate.pinSub")}
          </p>
        )}

        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <input
            ref={inputRef}
            type={isPin ? "password" : "text"}
            // The keypad below is the phone's input; a hardware keyboard still types.
            inputMode="none"
            autoComplete="off"
            maxLength={maxLen}
            value={input}
            dir="ltr"
            onChange={(e) => { setInput(e.target.value.replace(/\D/g, "").slice(0, maxLen)); setWrong(false); }}
            aria-label={isPin ? t("elev.gate.pinAria") : t("elev.gate.answerAria")}
            aria-invalid={wrong || undefined}
            style={{ ...fieldStyle, width: "100%", boxSizing: "border-box", ...(isPin ? { letterSpacing: "0.4em" } : null) }}
          />

          {/* Wrong-answer line: polite, regenerated question already in place. */}
          <p
            aria-live="polite"
            style={{
              margin: 0,
              minHeight: "18px",
              fontSize: "var(--t-xs)",
              fontWeight: 700,
              color: PASTEL.coral.ink,
            }}
          >
            {wrong ? (isPin ? t("elev.gate.pinWrong") : t("elev.gate.wrong")) : ""}
          </p>

          {/* KS-Studio §4: the keypad, 1–9, then 0 and delete. Tonal keys; the
              one filled button on the card stays Confirm. */}
          <div dir="ltr" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px" }}>
            {KEYS.map((key, i) => key === "" ? <div key={i} aria-hidden="true" /> : (
              <button
                key={key}
                type="button"
                data-gate-key={key}
                onClick={() => press(key)}
                aria-label={key === "del" ? t("elev.gate.keyDelete") : undefined}
                style={{
                  display: "grid",
                  placeItems: "center",
                  minHeight: "52px",
                  borderRadius: "14px",
                  border: "none",
                  background: "var(--arbor-paper-deep)",
                  color: "var(--arbor-ink)",
                  fontFamily: "var(--font-sans)",
                  fontWeight: 600,
                  fontSize: "20px",
                  fontVariantNumeric: "tabular-nums",
                  cursor: "pointer",
                }}
              >
                {key === "del" ? <Delete aria-hidden="true" style={{ width: "22px", height: "22px" }} /> : key}
              </button>
            ))}
          </div>

          {/* STORE-3: no in-card PIN setup (PIN is set from the authenticated
              parent Settings surface) and NO math fallback once a PIN exists —
              the math path marks the session commerce-restricted instead. */}

          <button
            type="submit"
            style={{
              marginBlockStart: "4px",
              width: "100%",
              minHeight: "48px",
              borderRadius: "999px",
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
        <p style={{ margin: 0, fontSize: "12px", lineHeight: 1.4, color: "var(--arbor-muted)" }}>{t("elev.gate.after")}</p>
      </div>
    </div>
  );
  return portalRoot ? createPortal(content, portalRoot) : content;
}

export default ParentChallenge;
