import React from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { learnCardById } from "../../learn/learnCards";
import type { LearnCard } from "../../learn/learnLibrary";
import { routeHash } from "../../lib/routes";
import { localized, type Routine } from "../../lib/routines";
import type { RoutineCurrentStep } from "../plans/RoutineRunBoard";
import Icon from "../ui/Icon";
import { useAskAbout } from "../coach/objects/askAbout";

/* ════════════════════════════════════════════════════════════════════════════
   V15 IA-04 (Guy, 6 Dec 2026) — a routine step's quiet "why" door.

   Under the current step of a routine sheet: ONE quiet secondary control.
   - The routine has an approved Learn read (ROUTINE_WHY_CARD, resolved at
     render through learnCardById, which re-checks the pilot window): a link
     to that read. Leaving writes a child-scoped return marker (sessionStorage,
     registered in CHILD_DEVICE_KEY_PREFIXES) naming the child, routine, day
     key and step; Together › Routines reads it once on mount, reopens the
     routine and focuses the current-step block.
   - No eligible read (none mapped, expired, withdrawn): "Ask Arbor about this
     step" prefills a neutral draft through seedCoach (no send; the parent
     edits and sends), as LeafSource's askRecordDraft does.
   Never the sheet's primary move; no verdict, no diagnosis.
   ════════════════════════════════════════════════════════════════════════════ */

/** Each ready-made routine's matching Learn read (ids in learn/learnCards*). A
 *  routine left out (potty) has no read and falls back to Ask Arbor. */
export const ROUTINE_WHY_CARD: Readonly<Record<string, string>> = {
  morning: "transitions-warnings",
  goodbye: "separation-anxiety",
  reconnect: "serve-and-return",
  meal: "family-meals",
  tidy: "skill-not-will",
  screens: "ending-screen-time",
  bedtime: "bedtime-routine",
  nap: "nap-transitions",
  checkup: "fears-by-age",
  calm: "naming-feelings",
  gratitude: "empathy-development",
};

/** The routine's approved read at `now`, or undefined (unmapped, expired or withdrawn). */
export function routineWhyCard(routineId: string, now: Date = new Date()): LearnCard | undefined {
  const id = ROUTINE_WHY_CARD[routineId];
  return id ? learnCardById(id, now) : undefined;
}

/** The read's address (the Learn route; the card itself opens through the requestLearnRead seam). */
export const routineWhyHref = (): string => `#${routeHash("learn")}`;

/** Session key prefix of the return marker: `${prefix}.${childId}` (CHILD_DEVICE_KEY_PREFIXES). */
export const RETURN_ROUTINE_PREFIX = "arbor.routineWhy.return";
export const returnRoutineKey = (childId: string): string => `${RETURN_ROUTINE_PREFIX}.${childId}`;

export type RoutineReturn = { childId: string; routine: string; day: string; step: number };

export function writeRoutineReturn(mark: RoutineReturn): void {
  try { window.sessionStorage.setItem(returnRoutineKey(mark.childId), JSON.stringify(mark)); } catch { /* private mode */ }
}

/** Read the active child's marker once and drop it, whatever it holds. Restores
 *  only the same child on the same day key; anything else names nothing. */
export function takeRoutineReturn(childId: string, day: string): RoutineReturn | null {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(returnRoutineKey(childId));
    window.sessionStorage.removeItem(returnRoutineKey(childId));
  } catch { return null; }
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as Partial<RoutineReturn>;
    if (m.childId !== childId || m.day !== day || typeof m.routine !== "string" || typeof m.step !== "number") return null;
    return { childId, routine: m.routine, day, step: m.step };
  } catch { return null; }
}

/** The read's own back ("Back to library", LearnLibrary closeCard) retraces history
 *  only from an entry carrying `arborLearnCard`. requestLearnRead pushed the
 *  `#/learn` entry synchronously; naming the card on it makes that back return to
 *  the routine sheet (the entry before), as browser Back does. */
export function markReadEntry(cardId: string): void {
  try {
    if (!/^#\/?learn\b/.test(window.location.hash)) return;
    window.history.replaceState({ ...(window.history.state ?? {}), arborLearnCard: cardId }, "", window.location.href);
  } catch { /* history unavailable: the reader still opens */ }
}

/** The neutral draft Ask Arbor is seeded with: the routine and the step, nothing about the child. */
export function routineAskDraft(template: string, routineTitle: string, step: string): string {
  return template.split("{routine}").join(routineTitle).split("{step}").join(step.trim());
}

export function RoutineWhy({ routine, current, onAsk }: {
  routine: Routine;
  current: RoutineCurrentStep;
  /** Called before Ask Arbor opens. The wide host passes its close: a Modal shields
   *  the page, and the conversation panel would open inert behind it. The phone's
   *  Sheet passes nothing (the conversation stacks above it). */
  onAsk?: () => void;
}) {
  const { childProfile, requestLearnRead } = useArbor();
  const askAbout = useAskAbout();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const card = routineWhyCard(routine.id);
  const style: React.CSSProperties = { minBlockSize: "var(--touch-min)", color: "var(--arbor-clay-deep)" };
  const cls = "inline-flex items-center gap-1.5 rounded-full px-3 t-sm font-semibold underline-offset-4 hover:underline";
  if (card) {
    const title = localized(card.title, lang);
    return (
      <a href={routineWhyHref()} data-testid="routine-why-link" data-card={card.id} className={cls} style={style}
        aria-label={t("elev.plans.routineRun.why.aria", { card: title })}
        onClick={(e) => {
          e.preventDefault();
          const childId = childProfile?.id;
          if (childId) writeRoutineReturn({ childId, routine: routine.id, day: current.day, step: current.index });
          requestLearnRead?.({ cardId: card.id, source: "routine-why" });
          markReadEntry(card.id);
        }}>
        <Icon name="menu_book" size={18} /><span dir="auto">{t("elev.plans.routineRun.why.link")}</span>
      </a>
    );
  }
  const draft = routineAskDraft(t("elev.plans.routineRun.why.askDraft"), localized(routine.title, lang), current.text);
  return (
    <button type="button" data-testid="routine-why-ask" className={cls} style={style}
      onClick={() => { onAsk?.(); askAbout({ kind: "routine", id: routine.id, step: current.index + 1 }, draft, "routine-why"); }}>
      <Icon name="chat_bubble" size={18} /><span dir="auto">{t("elev.plans.routineRun.why.ask")}</span>
    </button>
  );
}
