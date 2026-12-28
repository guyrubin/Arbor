import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import Icon from "../ui/Icon";
import PlaceScene from "../scene/PlaceScene";
import "../together/togetherStrip.css";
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
import { ritualArt } from "../nextopen/ritualArt";
import "./familyFormation.css";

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

  // The charter comes first in the file and second on the page: the ritual is the page's one move.
  const way = (
    <div data-module={embedded ? undefined : "family-charter"}>
      {/* ONE compact "Our family's way": the charter values as text, the current tone, and an Edit
          that opens the charter editor and the tone row in place. */}
      <section data-testid="family-way" className="ffm-way" aria-labelledby="family-way-title">
        <h2 id="family-way-title" className="ffm-h">{t("elev.family.way.title")}</h2>
        {!saved && values.length > 0 && (<p data-testid="family-way-starter">{t("elev.family.way.starter")}</p>)}
        {/* r3 P2-2: each separator rides on the value before it, so a wrap never opens a line with "·". */}
        <p className="ffm-values" dir="auto">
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
        <p>{t("elev.family.way.tone", { tone: toneLabel(selectedLens, t) })}</p>
        <button type="button" data-testid="family-way-edit" aria-expanded={wayOpen} onClick={() => setWayOpen((v) => !v)} className="ffm-link min-h-11" style={{ color: "var(--arbor-clay)" }}>
          <Icon name={wayOpen ? "expand_less" : "edit"} size={18} /> {t(wayOpen ? "elev.family.way.done" : "elev.family.way.edit")}
        </button>
      </section>
      {wayOpen && (
        <section className="ffm-edit" aria-label={he ? "מגילת המשפחה" : "Family Charter"}>
          <p dir="auto">
            {he
              ? "תנו שם לערכים שאתם מגדלים סביבם את המשפחה. ארבור משתמש בהם כדי לשמור שההכוונה והסיפורים נשארים מחוברים למה שחשוב לכם."
              : "Name the values you're forming your family around. Arbor uses these to keep guidance and stories aligned with what matters to you."}
          </p>
          <div className="ffm-vals">
            {values.map((v) => (
              <span key={v} dir="auto">
                {v}
                <button onClick={() => remove(v)} aria-label={t("elev.charter.remove", { value: v })} className="inline-flex items-center justify-center min-h-11 min-w-11"><Icon name="close" size={14} /></button>
              </span>
            ))}
            {values.length === 0 && <span>{he ? "הוסיפו ערך כדי להתחיל." : "Add a value to begin your charter."}</span>}
          </div>
          <div className="ffm-add">
            <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} aria-label={he ? "הוסיפו ערך (למשל סבלנות)…" : "Add a value (e.g. Patience)…"} placeholder={he ? "הוסיפו ערך (למשל סבלנות)…" : "Add a value (e.g. Patience)…"} dir="auto" className="min-h-11" />
            {/* A ghost: the page's one filled CTA is the ritual start. */}
            <button onClick={add} className="ffm-quiet min-h-11"><Icon name="add" size={18} /> {he ? "הוסיפו" : "Add"}</button>
          </div>
          {/* B-PLAY-21: how Arbor talks with you sits beside the charter. The SAME sheet Ask opens,
              writing the same selectedLens the companion prompt already reads. */}
          <div className="ffm-tone" data-testid="family-tone-row">
            <div className="min-w-0">
              <b>{t("coach.tone.title")}</b>
              <p>{toneLabel(selectedLens, t)}</p>
            </div>
            <button type="button" onClick={() => setToneOpen(true)} className="ffm-quiet min-h-11">
              <Icon name="tune" size={18} /> {t("coach.tone.change")}
            </button>
          </div>
        </section>
      )}
      <ToneSheet open={toneOpen} onClose={() => setToneOpen(false)} selectedLens={selectedLens} onSelect={setSelectedLens} t={t} />
    </div>
  );

  /* Family rituals: real, repeatable practices. The declared move is stamped on ONE real control,
     the turn card's "Start it this week". */
  const rituals = (
    <div className="ffm-main" data-module={embedded ? undefined : "family-rituals"}>
      <h2 className="ffm-h">{he ? "טקסי משפחה" : "Family rituals"}</h2>
      {/* B-GROWTH-03 / ENG-25 — the ritual whose turn has come round, beside the rituals it belongs to. */}
      <div className="empty:hidden"><RitualTurnCard onStart={startRitual} started={ritualStarted} primaryMoveProps={embedded ? undefined : RITUAL_MOVE} onTurnChange={onTurnChange} charterValues={saved ? values : []} childName={childProfile?.name} childAge={childProfile?.age} startDisabled={startPending()} startFeedback={startFeedback} /></div>
      <div className="ffm-rows">
        {FAMILY_RITUALS.filter((r) => r.id !== turnId).map((r) => {
          const isOpen = openId === r.id;
          const art = ritualArt(r.id);
          return (
            <div key={r.id} className="ffm-row">
              <button onClick={() => setOpenId(isOpen ? null : r.id)} aria-expanded={isOpen} aria-controls={`ritual-${r.id}`}>
                <span className="ffm-art" aria-hidden="true" data-art><img src={art.src} srcSet={art.srcSet} width={art.width} height={art.height} alt="" loading="lazy" decoding="async" /></span>
                <span className="ffm-row-words">
                  <h3 dir="auto">{he ? r.titleHe : r.title}</h3>
                  <span dir="auto">{he ? r.cadenceHe : r.cadence}</span>
                </span>
                <Icon name="expand_more" size={24} className="ffm-row-chev" />
              </button>
              {isOpen && (
                <div id={`ritual-${r.id}`} className="ffm-row-body">
                  <p dir="auto">{he ? r.purposeHe : r.purpose}</p>
                  <ol className="ffm-steps">
                    {(he ? r.stepsHe : r.steps).map((s, i) => (
                      <li key={i} dir="auto"><span>{i + 1}</span><span>{s}</span></li>
                    ))}
                  </ol>
                  <p dir="auto"><b>{he ? "למה זה חשוב" : "Why it matters"}</b><br />{he ? r.whyHe : r.why}</p>
                  {/* LC-22: the ritual's first step onto today. Capacity "tiny": meant to be doable tonight. */}
                  <button onClick={() => startRitual(r)} disabled={startPending() || ritualStarted(r)} data-testid={`ritual-start-${r.id}`} className="ffm-quiet min-h-11">
                    <Icon name={ritualStarted(r) ? "check_circle" : "add_task"} size={18} fill={ritualStarted(r) ? 1 : 0} />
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
  );

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      {!embedded && (
        <PlaceScene scene="together" size="strip" className="tg-strip">
          <h1 className="display-title">{t("sec.family.title")}</h1>
        </PlaceScene>
      )}
      <div className={embedded ? "ffm is-embedded" : "ffm"}>
        {embedded && <div><h2 className="ffm-h">{t("sec.family.title")}</h2><p className="ffm-lede">{t("sec.family.sub")}</p></div>}
        {rituals}
        <div className="ffm-way">
          {way}
          {!embedded && <p className="ffm-lede">{t("sec.family.sub")}</p>}
        </div>
      </div>
    </motion.div>
  );
}
