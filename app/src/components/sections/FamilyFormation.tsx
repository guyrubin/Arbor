import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import Icon from "../ui/Icon";
import { PageHeader, SectionCard, cardCls, IconBadge, type PastelKey } from "../ui/kit";
import { useLanguage } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { PendingLine, Receipt } from "../ui/Receipt";
import { FAMILY_RITUALS, type FamilyRitual } from "../../lib/familyRituals";
import RitualTurnCard from "../nextopen/RitualTurnCard";
import { hasSavedFamilyCharter, initialCharterValues, saveFamilyCharter } from "../../lib/familyCharter";
import { FAMILY_WAY_APPLIED_EVENT, noteFamilyWayChange } from "../../lib/familyWay";
// B-PLAY-21: the ONE tone sheet (B-ASKJB-12's) — same component, same store
// (selectedLens → the prompt's lens). No lens bodies are imported here.
import ToneSheet, { toneLabel } from "../coach/ToneSheet";
import type { FrameId } from "../../lib/masterclasses";

// Each ritual → its Material Symbols Rounded glyph (UC-2 visual-match).
const RITUAL_ICON: Record<string, string> = {
  "truth-practice-weekly": "verified_user",
  "responsibility-ladder": "checklist",
  "family-story-canon": "menu_book",
  "weekly-reflection-sunday-reset": "event",
};
const FRAME_TONE: Record<FrameId, PastelKey> = {
  aim: "sky", twoAxes: "mint", story: "lav", shadow: "coral", marriage: "pink", shepherd: "yellow",
};

/** Arbor Academy › Family Formation. The Family Charter is a real, persisted tool;
 *  the rituals are real, repeatable practices (family as the first institution).
 *
 *  LC-22 — the charter's persistence lives in `lib/familyCharter` (one owner,
 *  one key, one normaliser). This surface no longer reaches into the device
 *  store itself. Two defects went with the move:
 *   · the load ran in a mount EFFECT while the save ran in a second effect, so
 *     the first commit wrote the seeded defaults over the family's saved
 *     charter and only a re-render put it back. The values are now read
 *     synchronously in the state initialiser, and written only when the parent
 *     actually edits — there is no mount-time write left to clobber anything.
 *   · the load fed the raw stored value straight into state with no shape
 *     check, so anything that was not an array of strings made `values.map`
 *     throw and killed the only screen that could have repaired the charter.
 *     `initialCharterValues` always returns an array. */
/** W2-SHELLPLAY critic r1: the route's ONE primary-move stamp, spread onto the
 *  turn card's start control (check:framework counts it in this leaf). */
const RITUAL_MOVE = { "data-primary-move": "start-family-ritual" } as const;
type StartStatus = "saving" | "saved" | "failed";
type StartScope = { key: string; attempts: Map<string, StartStatus> };

/** `embedded`: the family ritual inside Together › Stories (v10.1) — a section
 *  heading instead of the page header, and no route stamps (Stories owns them). */
export default function FamilyFormation({ embedded = false }: { embedded?: boolean } = {}) {
  const { t, aiLang, uiLang } = useLanguage();
  // LC-22: the rituals were read-only prose — four repeatable practices with
  // no way to actually start one. "Start" accepts the ritual's FIRST step
  // into today through the existing action loop (the same seam the Learn
  // reader's "Add to today" uses), so the practice reaches the day.
  const { acceptTodayAction, actionLoop, actionLoopConfirmed, selectedLens, setSelectedLens, childProfile, activeFamilyTopic } = useArbor();
  const [toneOpen, setToneOpen] = useState(false);
  const he = aiLang === "he";
  const [values, setValues] = useState<string[]>(() => initialCharterValues(undefined, uiLang));
  // SHIP-FIX (W2-SHELLPLAY r3 product P1-1, truth): until the family saves a
  // charter, the values on screen are the language's STARTER words — labelled
  // as such, and never handed to the turn card as "on your charter" (the same
  // defect familyCharter.ts records and fixed on the hero strip).
  const [saved, setSaved] = useState<boolean>(() => hasSavedFamilyCharter());
  const [input, setInput] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // W2-SHELLPLAY critic r2: the ritual the turn card shows is not repeated in
  // the library below it; "Our family's way" opens its editor in place.
  const [turnId, setTurnId] = useState<string | null>(null);
  const onTurnChange = useCallback((id: string | null) => setTurnId(id), []);
  const [wayOpen, setWayOpen] = useState(false);

  // Persist on the edit, and render exactly what a reload will show.
  // B-PLAY-21: the parent's edit stamps the family way (it follows the account when sync is on).
  const commit = (next: string[]) => { setValues(saveFamilyCharter(next)); setSaved(true); noteFamilyWayChange(); };
  const add = () => { const v = input.trim(); if (v && !values.includes(v)) { commit([...values, v]); setInput(""); } };
  const remove = (v: string) => commit(values.filter((x) => x !== v));
  // B-PLAY-21: a newer charter from another signed-in device lands in the
  // store after this page mounted; show it without a reload.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const reload = () => { setValues(initialCharterValues(undefined, uiLang)); setSaved(hasSavedFamilyCharter()); };
    window.addEventListener(FAMILY_WAY_APPLIED_EVENT, reload);
    return () => window.removeEventListener(FAMILY_WAY_APPLIED_EVENT, reload);
  }, [uiLang]);

  /** The ritual's first step, in the family's language — the thing to do next. */
  const firstStep = (r: FamilyRitual) => ((he ? r.stepsHe : r.steps)[0] ?? "").trim();
  // A Firestore snapshot may echo a queued write before it is acknowledged.
  // Own attempts override that echo, including a rejected row awaiting rollback.
  // After retirement/remount, only a confirmed ledger may restore a saved label.
  // Changing child/topic/language retires the whole attempt lifetime, even on
  // A → B → A; finishing an issued write can never revive its old feedback.
  const scopeKey = JSON.stringify([childProfile.id, activeFamilyTopic?.id ?? null, uiLang, aiLang]);
  const currentScope = useRef<StartScope>({ key: scopeKey, attempts: new Map() });
  if (currentScope.current.key !== scopeKey) currentScope.current = { key: scopeKey, attempts: new Map() };
  const scope = currentScope.current;
  const [, refreshStart] = useState(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const isCurrent = () => mounted.current && currentScope.current === scope;
  const startPending = () => [...scope.attempts.values()].some(status => status === "saving");
  const ritualStarted = (r: FamilyRitual) => {
    const attempt = scope.attempts.get(r.id);
    if (attempt) return attempt === "saved";
    return actionLoopConfirmed === true && actionLoop.some((a) => a.source === "family-ritual" && a.recommendation === firstStep(r));
  };
  const startRitual = async (r: FamilyRitual) => {
    const step = firstStep(r);
    if (!isCurrent() || !step || startPending() || ritualStarted(r)) return;
    // Lock before the first await so repeated taps in one render stay one write.
    scope.attempts.set(r.id, "saving");
    refreshStart(value => value + 1);
    try {
      await acceptTodayAction(step, "tiny", "family-ritual", undefined, { awaitServer: true, isCurrent });
      if (!isCurrent()) return;
      scope.attempts.set(r.id, "saved");
    } catch {
      if (!isCurrent()) return;
      scope.attempts.set(r.id, "failed");
    }
    refreshStart(value => value + 1);
  };
  const startFeedback = (r: FamilyRitual) => {
    const status = scope.attempts.get(r.id);
    if (!status) return null;
    return (
      <div key={`${scopeKey}:${r.id}`} className="mt-2">
        <PendingLine active={status === "saving"} testId={`ritual-pending-${r.id}`}>{t("elev.learnCare.ritual.pending")}</PendingLine>
        {status === "saved" && (
          <Receipt testId={`ritual-receipt-${r.id}`} link={{ href: "#/overview", where: t("nav.today") }}>
            {t("elev.learnCare.ritual.added")}
          </Receipt>
        )}
        {status === "failed" && (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="t-sm" style={{ color: "var(--arbor-ink-soft)" }}>{t("elev.learnCare.ritual.failed")}</p>
            <button type="button" data-testid={`ritual-retry-${r.id}`} onClick={() => startRitual(r)} disabled={startPending()}
              className="inline-flex min-h-11 items-center rounded-xl px-3 t-sm font-semibold" style={{ color: "var(--arbor-clay)" }}>
              {t("elev.learnCare.ritual.retry")}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={embedded ? "space-y-6" : "space-y-6 max-w-[1180px]"}>
      {embedded
        ? <div><h2 className="h3" style={{ margin: 0 }}>{t("sec.family.title")}</h2><p className="small">{t("sec.family.sub")}</p></div>
        : <PageHeader title={t("sec.family.title")} subtitle={t("sec.family.sub")} />}

      {/* Family Charter — the real, editable tool (names the family's aim) */}
      {/* Item 11 (IA-02): the surface contract reaches the DOM. `data-module`
          marks a top-level sibling module (what moduleBudget counts);
          `data-primary-move` marks the ONE control that performs the move
          surfaceContract.ts declares for this route. */}
      {/* W2-SHELLPLAY critic r1: a real block (display:contents rendered no
          box, so space-y-6 collapsed to ~6 px above the rituals). */}
      <div data-module={embedded ? undefined : "family-charter"}>
      {/* W2-SHELLPLAY critic r2 (B-PLAY-21 target order): ONE compact "Our
          family's way" line between the header and the ritual turn — the
          charter values as text, the current tone, and a 44 px Edit that opens
          the charter editor + the tone row in place. Device-local until Guy's
          gate §8 rules on the synced charter; the line claims nothing more. */}
      <section data-testid="family-way" className={`${cardCls} p-4`} aria-labelledby="family-way-title">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <h2 id="family-way-title" className="t-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--arbor-green-ink)" }}>{t("elev.family.way.title")}</h2>
              {!saved && values.length > 0 && (
                <span data-testid="family-way-starter" className="t-xs" style={{ color: "var(--arbor-muted)" }}>· {t("elev.family.way.starter")}</span>
              )}
            </div>
            {/* r3 P2-2: each separator rides on the value before it, so a wrap
                never opens a line with "·". */}
            <p className="t-sm font-bold mt-1" dir="auto" style={{ color: "var(--arbor-ink)" }}>
              {values.length > 0 ? (
                <bdi>
                  {values.map((v, i) => (
                    <React.Fragment key={v}>
                      <span className="whitespace-nowrap">{v}{i < values.length - 1 ? " ·" : ""}</span>
                      {i < values.length - 1 ? " " : null}
                    </React.Fragment>
                  ))}
                </bdi>
              ) : t("elev.family.way.empty")}
            </p>
            <p className="t-xs mt-0.5" style={{ color: "var(--arbor-muted)" }}>{t("elev.family.way.tone", { tone: toneLabel(selectedLens, t) })}</p>
          </div>
          <button
            type="button"
            data-testid="family-way-edit"
            aria-expanded={wayOpen}
            onClick={() => setWayOpen((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 t-sm font-bold flex-shrink-0"
            style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}
          >
            <Icon name={wayOpen ? "expand_less" : "edit"} size={16} /> {t(wayOpen ? "elev.family.way.done" : "elev.family.way.edit")}
          </button>
        </div>
      </section>
      {wayOpen && (
      <div className="mt-3">
      <SectionCard title={he ? "מגילת המשפחה" : "Family Charter"} icon={<Icon name="history_edu" size={20} />} tone="mint">
        <p className="text-sm mb-4" dir="auto" style={{ color: "var(--arbor-muted)" }}>
          {he
            ? "תנו שם לערכים שאתם מגדלים סביבם את המשפחה. ארבור משתמש בהם כדי לשמור שההכוונה והסיפורים נשארים מחוברים למה שחשוב לכם."
            : "Name the values you're forming your family around. Arbor uses these to keep guidance and stories aligned with what matters to you."}
        </p>
        <div className="flex flex-wrap gap-2 mb-4">
          {values.map((v) => (
            <span key={v} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold" dir="auto" style={{ background: "var(--arbor-green-soft)", color: "var(--arbor-green-ink)" }}>
              {v}
              <button onClick={() => remove(v)} aria-label={t("elev.charter.remove", { value: v })} className="inline-flex items-center justify-center min-h-11 min-w-11 -my-2.5 -me-2"><Icon name="close" size={14} /></button>
            </span>
          ))}
          {values.length === 0 && <span className="text-sm" style={{ color: "var(--arbor-muted)" }}>{he ? "הוסיפו ערך כדי להתחיל." : "Add a value to begin your charter."}</span>}
        </div>
        <div className="flex gap-2 max-w-md">
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={he ? "הוסיפו ערך (למשל סבלנות)…" : "Add a value (e.g. Patience)…"} dir="auto" className="flex-1 min-h-11 rounded-xl px-3 py-2.5 text-sm" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)" }} />
          {/* W2-SHELLPLAY critic r1: 44 px, and a ghost — the page's one
              filled CTA is the ritual start above. */}
          <button onClick={add} className="inline-flex min-h-11 items-center gap-1 font-bold text-sm rounded-xl px-4" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-clay-deep)", border: "1px solid var(--arbor-rule)" }}><Icon name="add" size={16} /> {he ? "הוסיפו" : "Add"}</button>
        </div>
        {/* B-PLAY-21: "Our family's way" — how Arbor talks with you sits beside
            the charter. The SAME sheet Ask opens, writing the same selectedLens
            the companion prompt already reads. */}
        <div className="mt-5 pt-4 flex flex-wrap items-center justify-between gap-3" style={{ borderTop: "1px solid var(--arbor-rule)" }} data-testid="family-tone-row">
          <div className="min-w-0">
            <p className="text-sm font-bold" style={{ color: "var(--arbor-ink)" }}>{t("coach.tone.title")}</p>
            <p className="text-xs mt-0.5" style={{ color: "var(--arbor-muted)" }}>{toneLabel(selectedLens, t)}</p>
          </div>
          <button type="button" onClick={() => setToneOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}>
            <Icon name="tune" size={16} /> {t("coach.tone.change")}
          </button>
        </div>
      </SectionCard>
      </div>
      )}
      <ToneSheet open={toneOpen} onClose={() => setToneOpen(false)} selectedLens={selectedLens} onSelect={setSelectedLens} t={t} />

      </div>

      {/* Family rituals — real, repeatable practices. W2-SHELLPLAY critic r1:
          the module leads the page (the charter follows), and the declared
          move is stamped on ONE real control — the turn card's "Start it this
          week" — not on this wrapper. */}
      <div data-module={embedded ? undefined : "family-rituals"}>
        <h2 className="t-lg font-extrabold mb-3" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>{he ? "טקסי משפחה" : "Family rituals"}</h2>
        {/* B-GROWTH-03 / ENG-25 — the ritual whose turn has come round, beside
            the rituals it belongs to (moved from #/development). Renders
            nothing when no ritual is due. */}
        <div className="mb-4 empty:hidden"><RitualTurnCard onStart={startRitual} started={ritualStarted} primaryMoveProps={embedded ? undefined : RITUAL_MOVE} onTurnChange={onTurnChange} charterValues={saved ? values : []} childName={childProfile?.name} childAge={childProfile?.age} startDisabled={startPending()} startFeedback={startFeedback} /></div>
        <div className="grid sm:grid-cols-2 gap-4">
          {FAMILY_RITUALS.filter((r) => r.id !== turnId).map((r) => {
            const glyph = RITUAL_ICON[r.id] ?? "history_edu";
            const isOpen = openId === r.id;
            return (
              <div key={r.id} className={`${cardCls} p-5`}>
                <button
                  onClick={() => setOpenId(isOpen ? null : r.id)}
                  aria-expanded={isOpen}
                  aria-controls={`ritual-${r.id}`}
                  className="w-full flex items-start gap-4 text-start"
                >
                  <IconBadge tone={FRAME_TONE[r.frame]}><Icon name={glyph} size={20} /></IconBadge>
                  <div className="min-w-0 flex-1">
                    <h3 className="t-base font-extrabold flex items-center justify-between gap-2" dir="auto" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>
                      <span>{he ? r.titleHe : r.title}</span>
                      <Icon name="expand_more" size={16} className={`flex-shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} style={{ color: "var(--arbor-muted)" }} />
                    </h3>
                    <p className="text-xs mt-1 leading-relaxed" dir="auto" style={{ color: "var(--arbor-muted)" }}>{he ? r.purposeHe : r.purpose}</p>
                    <span className="inline-block text-[12px] font-bold mt-2 px-2 py-0.5 rounded-full" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-muted)" }}>{he ? r.cadenceHe : r.cadence}</span>
                  </div>
                </button>

                {isOpen && (
                  <div id={`ritual-${r.id}`} className="mt-4 pt-4 space-y-3" style={{ borderTop: "1px solid var(--arbor-rule)" }}>
                    <ol className="space-y-2">
                      {(he ? r.stepsHe : r.steps).map((s, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-[13px] leading-relaxed" dir="auto" style={{ color: "var(--arbor-ink-soft)" }}>
                          <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-[12px] font-extrabold" style={{ background: "var(--arbor-clay)", color: "var(--arbor-on-accent)" }}>{i + 1}</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                    <div className="rounded-xl p-3" style={{ background: "var(--arbor-green-soft)" }}>
                      <p className="text-[12px] uppercase tracking-widest font-bold mb-1" style={{ color: "var(--arbor-green-ink)" }}>{he ? "למה זה חשוב" : "Why it matters"}</p>
                      <p className="text-[12px] leading-relaxed" dir="auto" style={{ color: "var(--arbor-ink)" }}>{he ? r.whyHe : r.why}</p>
                    </div>
                    {/* LC-22 — the one move this surface was missing. Capacity
                        "tiny": a first step is meant to be doable tonight. */}
                    <button
                      onClick={() => startRitual(r)}
                      disabled={startPending() || ritualStarted(r)}
                      data-testid={`ritual-start-${r.id}`}
                      className="inline-flex items-center gap-1.5 font-bold text-[13px] rounded-xl px-4 min-h-11 transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 disabled:opacity-70"
                      style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-green-ink)", border: "1px solid var(--arbor-rule)" }}
                    >
                      <Icon name={ritualStarted(r) ? "check_circle" : "add_task"} size={16} fill={ritualStarted(r) ? 1 : 0} />
                      {ritualStarted(r) ? t("elev.learnCare.ritual.started") : t("elev.learnCare.ritual.start")}
                    </button>
                    {startFeedback(r)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

    </motion.div>
  );
}
