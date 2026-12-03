import React, { useEffect, useState } from "react";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { renderSayThis, type HardMomentCard, type HardMomentCategory } from "../../content/hardMomentCards";
import { HARD_MOMENT_CATEGORIES, buildHardMomentSeedPrompt, locText, recentBehaviorTypes } from "../../content/hardMomentSurface";
import { availableHardMomentCards, matchToRecentBehaviors } from "../../content/selectCards";
import type { HardMomentContext } from "../../content/pilotRelease";
import { ageMonthsFromProfile, ageYearsFromProfile } from "../../lib/childAge";
import { matchLearnCards } from "../../learn/learnLibrary";
import { LEARN_CARDS } from "../../learn/learnCards";
import { acceptHardMomentStep } from "../overview/hardMomentStep";
import { tryItState } from "../coach/CoachAnswerCards";
import { HardMomentGuideContent } from "./HardMomentsSection";
import type { BehaviorLog } from "../../types";
import { useAuth } from "../../context/AuthContext";
import { lastTimeFor } from "./hardMomentLastTime";
import { LastTimeLead, SendWordsButton } from "./HardMomentWords";
import { PublicGuideShare } from "./PublicGuideShare";
import { ParentBreathPacer } from "./ParentBreathPacer";
import { SayThis } from "../ui/AiBlock";
import { startConversationVoice } from "../../lib/companionConversation";
import "./hardMomentSheet.css";

/**
 * B-ASKJB-31 — "Hard moment now": ONE sheet over the governed pilot guides,
 * opened from Ask (fast-start chip), Behaviors (a shelf card) and Today (the
 * capture-bar tile, B-TODAY-10) through the context seam `openHardMomentNow`.
 *
 * Rules the item fixes (and the guard tests pin):
 *  - neutral ink: the title is the parent's plain words, never red/coral,
 *    never "SOS";
 *  - situation chips by category, the card matched to the parent's own
 *    recent moment types first (matchToRecentBehaviors(recentBehaviorTypes));
 *  - the selected card renders the governed HardMomentGuideContent (do now ·
 *    say this through SayThis · avoid · escalation, pilot label included);
 *  - "Try this tonight" books the card's doNow through the ONE accept seam
 *    with source "hard-moment" (acceptHardMomentStep re-checks availability
 *    at tap time); "Talk it through in Ask" opens Ask with the card as a
 *    reference card above the composer — NEVER seeded into the prompt
 *    (clinical veto; coach-hardmoment-seed-v1 untouched);
 *  - opening or reading a card makes no request of any kind; every door hides
 *    when availableHardMomentCards is empty (age misfit, after expiry). The
 *    SafetyRing stays the human-escalation path.
 *
 * FEAT-06 (v3): a fresh open leads with the "you first" view (HardMomentFirstView)
 * above the picker; the picker stays below it, every card one tap away. Back
 * from a card, the picker shows the plain B-ASKJB-40 breath row instead.
 *
 * F-TALK-2 (mock L469-487, L897-909): a bottom sheet with its grab handle below
 * lg, the centred Modal above it (the MOB-28 surface seam). The surface is the
 * peach wash with no visible dialog title: the kicker leads, and "Hard moment
 * now" stays the dialog's accessible name (hardMomentSheet.css hides it
 * visually, never from assistive tech). After the first view the picker waits
 * behind one "Choose what's happening" disclosure, still behind the same gate.
 */

/** F-TALK-2: the picker behind one disclosure after the first view; shown
 *  directly when the parent came back from a card. */
function PickerFold({ folded, label, children }: { folded: boolean; label: string; children: React.ReactNode }) {
  if (!folded) return <>{children}</>;
  return (
    <details data-testid="hard-moment-now-choose" className="group/choose">
      <summary
        className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 px-1 text-sm font-bold [&::-webkit-details-marker]:hidden"
        style={{ color: "var(--arbor-ink)" }}
      >
        {label}
        <Icon name="expand_more" size={16} className="transition group-open/choose:rotate-180" />
      </summary>
      <div className="mt-3 space-y-4">{children}</div>
    </details>
  );
}

/** Pure: the sheet's order — the matched cards first (in match order), then
 *  every other available card in catalogue order. Never drops a card. */
export function hardMomentSheetOrder<T extends { id: string }>(available: readonly T[], matched: readonly T[]): T[] {
  const ids = new Set(available.map((card) => card.id));
  const lead = matched.filter((card) => ids.has(card.id));
  const leadIds = new Set(lead.map((card) => card.id));
  return [...lead, ...available.filter((card) => !leadIds.has(card.id))];
}

/** NEXTLEVEL critic r1 (overview · design · P1): the picker leads with at
 *  most this many record matches; every other card stays one tap away behind
 *  "Something else" (Law 6: nothing is dropped). */
export const SHEET_LEAD_MAX = 3;

/** Pure: split the matched cards into the lead (≤ SHEET_LEAD_MAX) and the
 *  rest, which joins the disclosure with the category groups. */
export function hardMomentSheetLead<T extends { id: string }>(matched: readonly T[], max: number = SHEET_LEAD_MAX): { lead: T[]; rest: T[] } {
  return { lead: matched.slice(0, max), rest: matched.slice(max) };
}

/**
 * FEAT-06 (v3) — the "you first" view: what a parent meets before any
 * situation picker. One sentence to say (through SayThis, the one "Say this"
 * grammar, B-ASKJB-24, set as a quote behind an inline-start rule), one step
 * (a user-started 30 s breath with a visible clock), two quiet ways on (talk
 * it through, keep this moment) and ONE "Help and safety" link to the Safety
 * & escalation tab, where the helplines and the crisis script live. The
 * helplines are not listed here: most hard moments are an ordinary meltdown,
 * and emergency and child-protection numbers on every open would read as an
 * accusation (crisis wording gets them in place, see CoachTab).
 * Neutral ink only (the sheet's colour pins cover this file); nothing here is
 * recorded, requested or seeded into Ask. The sheet mounts once (Shell), so
 * the heading id is fixed.
 */
export const HARD_MOMENT_FIRST_TITLE_ID = "hard-moment-first-title";

export function HardMomentFirstView({ childName, lang, t, onTalk, onKeep, onSafety, matches = [], onPick, picker }: {
  childName: string;
  lang: "en" | "he";
  t: (key: string, vars?: Record<string, string | number>) => string;
  onTalk: () => void;
  onKeep: () => void;
  onSafety: () => void;
  /** v10.1: the parent's own pattern on the first view — the situations that
   *  match what they have noted (≤ SHEET_LEAD_MAX, production's own labels). */
  matches?: { id: string; label: string }[];
  onPick?: (id: string) => void;
  /** O-HardMoment (V77): "Something else" — every other situation, folded, right under the matches. */
  picker?: React.ReactNode;
}) {
  const action = "inline-flex min-h-11 min-w-11 flex-1 basis-40 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1";
  return (
    <section data-testid="hard-moment-first" aria-labelledby={HARD_MOMENT_FIRST_TITLE_ID} className="min-w-0 space-y-4 pb-5" style={{ borderBlockEnd: "1px solid var(--arbor-rule)" }}>
      <div className="space-y-1.5">
        <p data-testid="hard-moment-first-kicker" className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: "var(--arbor-ink-soft)" }}>
          <Icon name="support" size={18} />{t("hm.first.kicker")}
        </p>
        <h4 id={HARD_MOMENT_FIRST_TITLE_ID} className="hm-first-title break-words text-[1.375rem] font-semibold leading-tight sm:text-2xl" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>
          {childName ? t("hm.first.title", { name: childName }) : t("hm.first.titleBare")}
        </h4>
      </div>
      <div data-testid="hard-moment-first-say" className="min-w-0">
        <SayThis presentation="quote" text={t("hm.first.say")} title={t("hm.section.sayThis")} lang={lang} copyLabel={t("coach.action.copy")} copiedLabel={t("coach.cards.copied")} />
      </div>
      <div data-testid="hard-moment-first-step">
        <ParentBreathPacer t={t} showClock label={t("hm.first.stepTitle")} sub={t("hm.first.stepBody")} />
      </div>
      {matches.length > 0 && onPick && (
        <div className="space-y-2" data-testid="hard-moment-first-matched">
          <p className="hm-first-label">{t("hm.now.matched")}</p>
          <div className="flex flex-wrap gap-2">
            {matches.map((m) => (
              <button key={m.id} type="button" data-testid="hard-moment-now-chip" onClick={() => onPick(m.id)} className="hm-first-chip min-h-11 min-w-11">
                <span className="min-w-0 break-words">{m.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {picker}
      <div className="hm-first-ways flex flex-col gap-2">
        <button
          type="button"
          data-testid="hard-moment-first-talk"
          onClick={onTalk}
          className={`${action} w-full flex-none basis-auto`}
          style={{ background: "var(--arbor-ink)", color: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-ink)" }}
        >
          <Icon name="graphic_eq" size={18} />{t("hm.first.talk")}
        </button>
        <button
          type="button"
          data-testid="hard-moment-first-keep"
          onClick={onKeep}
          className={`${action} w-full flex-none basis-auto`}
          style={{ background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule-strong)" }}
        >
          <Icon name="edit_note" size={18} />{t("hm.first.keep")}
        </button>
      </div>
      {/* The one door to Safety & escalation: a quiet link in plain ink pinned
          at the foot (never an alarm colour, never a list of numbers). */}
      <div className="hm-first-foot">
        <button
          type="button"
          data-testid="hard-moment-first-safety"
          onClick={onSafety}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
          style={{ color: "var(--arbor-ink)" }}
        >
          <Icon name="gpp_maybe" size={18} />{t("hm.first.safety")}
        </button>
      </div>
    </section>
  );
}

/** Pure: the cards the sheet offers for a child right now (the doors' gate). */
export function hardMomentSheetCards(ctx: HardMomentContext, logs: Pick<BehaviorLog, "behaviorType" | "timestamp">[]): { ordered: HardMomentCard[]; matchedIds: string[] } {
  const available = availableHardMomentCards(ctx);
  if (available.length === 0) return { ordered: [], matchedIds: [] };
  const matched = matchToRecentBehaviors(recentBehaviorTypes(logs, ctx.now), available, ctx.now, ctx.ageMonths, ctx.locale);
  return { ordered: hardMomentSheetOrder(available, matched), matchedIds: matched.map((card) => card.id) };
}

export default function HardMomentNowSheet() {
  const {
    hardMomentNow, closeHardMomentNow, childProfile, behaviorLogs,
    acceptTodayAction, activeTodayAction, setActiveTab, setAskHardMomentRef, requestLearnRead,
    actionLoop, openCaptureSheet, talkThroughHardMoment,
  } = useArbor();
  const { t, uiLang } = useLanguage();
  const { user } = useAuth();
  const Surface = useCompactSurface() ? Sheet : Modal;
  const locale = uiLang === "he" ? "he" : "en";
  const open = hardMomentNow.open;
  // Opened on a card, the first paint is that card (the effect below re-syncs
  // every later open); no frame of the "you first" view flashes before it.
  const [selectedId, setSelectedId] = useState<string | null>(() => (open ? hardMomentNow.cardId ?? null : null));
  const [booked, setBooked] = useState<string | null>(null);
  // FEAT-06: the "you first" view leads a fresh open; once the parent has
  // opened a card (or arrived on one) the picker shows the plain breath row.
  const [pastFirst, setPastFirst] = useState(() => open && Boolean(hardMomentNow.cardId));

  useEffect(() => {
    if (open) { setSelectedId(hardMomentNow.cardId ?? null); setBooked(null); setPastFirst(Boolean(hardMomentNow.cardId)); }
    else setPastFirst(false);
  }, [open, hardMomentNow.cardId]);
  useEffect(() => { if (selectedId) setPastFirst(true); }, [selectedId]);

  if (!open) return null;
  const now = new Date();
  const context: HardMomentContext = { now, ageMonths: ageMonthsFromProfile(childProfile, now), locale };
  const { ordered, matchedIds } = hardMomentSheetCards(context, behaviorLogs || []);
  const childFirst = (childProfile.name || "").split(" ")[0];
  const card = ordered.find((c) => c.id === selectedId) ?? null;
  const matched = ordered.filter((c) => matchedIds.includes(c.id));
  // The matches past the lead fall back into their category groups.
  const { lead } = hardMomentSheetLead(matched);
  const leadIds = new Set(lead.map((c) => c.id));
  const groups = HARD_MOMENT_CATEGORIES
    .map((category) => [category, ordered.filter((c) => c.category === category && !leadIds.has(c.id))] as [HardMomentCategory, HardMomentCard[]])
    .filter(([, cards]) => cards.length > 0);

  const chip = (c: HardMomentCard) => (
    <button
      key={c.id}
      type="button"
      data-testid="hard-moment-now-chip"
      onClick={() => setSelectedId(c.id)}
      className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-full px-3.5 py-2 text-start text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
      style={{ background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule-strong)" }}
    >
      <span className="min-w-0 break-words">{locText(c.title, locale)}</span>
    </button>
  );

  const doNow = card ? locText(card.doNow, locale) : "";
  const tryState = card ? (booked === card.id ? "accepted" : tryItState(doNow, activeTodayAction)) : "accept";
  // B-ASKJB-33: the newest "held the plan calmly" answer for this card;
  // B-DATA-16: else the last hard moment logged with these words (as "used").
  const lastTime = card ? lastTimeFor(card, actionLoop || [], behaviorLogs || []) : null;
  const parentFirst = (user?.displayName || t("nav.parent")).split(" ")[0];

  // O-HardMoment (V77): one picker, under the matches on the first view, in the body after it.
  const pickerFold = (
            <PickerFold folded={!pastFirst} label={!pastFirst && lead.length > 0 ? t("hm.now.else") : t("companion.hard.choose")}>
    <p className="text-sm font-bold" style={{ color: "var(--arbor-ink)" }}>{t("hm.now.pick")}</p>
    {/* v10.1: on the first view the matches sit in the view itself, so
        the fold holds everything else (it is "Something else"). */}
    {pastFirst && lead.length > 0 && (
      <div className="space-y-2" data-testid="hard-moment-now-matched">
        <p className="text-xs font-bold" style={{ color: "var(--arbor-k-moment-i)" }}>{t("hm.now.matched")}</p>
        <div className="flex flex-wrap gap-2">{lead.map(chip)}</div>
      </div>
    )}
    {/* NEXTLEVEL critic r1: one thing in a hard moment — the record's
        matches lead (≤ 3); the categories wait behind one disclosure.
        With no match the categories show directly (nothing to lead). */}
    {pastFirst && lead.length > 0 ? (
      <details data-testid="hard-moment-now-else" className="group">
        <summary
          className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 px-1 text-sm font-bold [&::-webkit-details-marker]:hidden"
          style={{ color: "var(--arbor-k-moment-i)" }}
        >
          {t("hm.now.else")}
          <Icon name="expand_more" size={16} className="transition group-open:rotate-180" />
        </summary>
        <div className="mt-2 space-y-4">
          {groups.map(([category, cards]) => (
            <div key={category} className="space-y-2">
              <p className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t(`hm.cat.${category}`)}</p>
              <div className="flex flex-wrap gap-2">{cards.map(chip)}</div>
            </div>
          ))}
        </div>
      </details>
    ) : groups.map(([category, cards]) => (
      <div key={category} className="space-y-2">
        <p className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t(`hm.cat.${category}`)}</p>
        <div className="flex flex-wrap gap-2">{cards.map(chip)}</div>
      </div>
    ))}
    </PickerFold>
  );
  return (
    <Surface open={open} onClose={closeHardMomentNow} title={t("hm.now.title")}>
      <div data-testid="hard-moment-now-sheet" lang={locale} dir={locale === "he" ? "rtl" : "ltr"} className="hard-moment-sheet min-w-0 space-y-4 text-start">
        {ordered.length === 0 ? (
          // The door is hidden in this case; a stale open (expiry mid-session)
          // closes honestly instead of rendering an empty sheet.
          <p role="status" className="text-sm" style={{ color: "var(--arbor-ink-soft)" }}>{t("hm.now.none")}</p>
        ) : !card ? (
          <>
            {/* FEAT-06: "you first" — words, one timed step, and the ways on, above the picker. */}
            {!pastFirst && (
              <HardMomentFirstView
                childName={childFirst}
                lang={locale}
                t={t}
                onTalk={() => { setAskHardMomentRef(null); closeHardMomentNow(); startConversationVoice({ source: "hard-moment", opening: t("hm.first.say") }); }}
                onKeep={() => { closeHardMomentNow(); openCaptureSheet({ mode: "text" }); }}
                onSafety={() => { closeHardMomentNow(); setActiveTab("safety"); }}
                matches={lead.map((c) => ({ id: c.id, label: locText(c.title, locale) }))}
                onPick={(id) => setSelectedId(id)}
                picker={pickerFold}
              />
            )}
            {/* B-ASKJB-40: an optional breath for the parent first — collapsed, skippable, never a gate. */}
            {pastFirst && <ParentBreathPacer t={t} />}
            {pastFirst && pickerFold}
          </>
        ) : (
          <>
            {/* B-ASKJB-33: "Last time, this helped with {name}" leads the card. */}
            {lastTime && <LastTimeLead card={card} childName={childFirst} at={lastTime.at} basis={lastTime.basis} locale={locale} t={t} />}
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex min-h-11 items-center gap-1 px-1 text-sm font-bold"
              style={{ color: "var(--arbor-k-moment-i)" }}
            >
              <Icon name="arrow_back" size={16} className="rtl:-scale-x-100" /> {t("hm.now.back")}
            </button>
            <h4 className="text-base font-extrabold" style={{ color: "var(--arbor-ink)" }}>{locText(card.title, locale)}</h4>
            <HardMomentGuideContent card={card} context={context} childName={childFirst} t={t} />
            <div className="space-y-2">
              {tryState === "accepted" ? (
                <p role="status" data-testid="hard-moment-now-booked" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold" style={{ color: "var(--arbor-k-moment-i)" }}>
                  <Icon name="check_circle" size={16} /> {t("coach.tryIt.accepted")}
                </p>
              ) : tryState !== "hidden" && (
                <>
                  <button
                    type="button"
                    data-testid="hard-moment-now-try"
                    onClick={() => {
                      if (acceptHardMomentStep(card.id, { now: new Date(), ageMonths: context.ageMonths, locale }, "standard", acceptTodayAction)) setBooked(card.id);
                    }}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition"
                    style={{ background: "var(--arbor-k-step-w)", color: "var(--arbor-k-step-i)", border: "1px solid var(--arbor-k-step-i)" }}
                  >
                    <Icon name="flag" size={16} /> {t("hm.now.tryTonight")}
                  </button>
                  {tryState === "replace" && activeTodayAction && (
                    <p className="text-xs leading-snug" style={{ color: "var(--arbor-muted)" }}>{t("coach.tryIt.replaces", { current: activeTodayAction.recommendation })}</p>
                  )}
                </>
              )}
              {/* B-DATA-16: the two actions about these words share one row —
                  "I used these words" (the ONE capture sheet opens on the
                  hard-moment form with this guide's words, removable; Save
                  stores coRegulationScript) beside "Send these words". */}
              <div data-testid="hard-moment-now-words-row" className="grid min-w-0 grid-cols-2 items-stretch gap-2">
                <button
                  type="button"
                  data-testid="hard-moment-now-used"
                  onClick={() => { closeHardMomentNow(); openCaptureSheet({ mode: "text", coRegulationScript: card.id }); }}
                  className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold transition"
                  style={{ color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule-strong)", background: "var(--arbor-paper-elevated)" }}
                >
                  <Icon name="bookmark_add" size={16} /> <span className="min-w-0">{t("elev.closeloop.hm.usedKeep")}</span>
                </button>
                <SendWordsButton card={card} locale={locale} parentName={parentFirst} childName={childFirst} t={t} inRow />
              </div>
              <PublicGuideShare key={`${card.id}-${locale}`} card={card} locale={locale} />
              <button
                type="button"
                data-testid="hard-moment-now-talk"
                onClick={() => {
                  // H01 (Release 2, G-CLIN lifted): the governed entry. The
                  // catalogue card's governed seed opens a fresh conversation,
                  // so the server stamps the card's escalation line and the
                  // answer is a Right-now answer: Say this first, then Do now,
                  // then If it gets worse (T-Answer-D "Screaming at the door").
                  const prompt = buildHardMomentSeedPrompt(card, locale, childFirst, { ageMonths: context.ageMonths, now: new Date() });
                  closeHardMomentNow();
                  if (talkThroughHardMoment({ prompt, displayText: t("hm.now.talkSent", { title: locText(card.title, locale) }) })) return;
                  // A card this age no longer publishes: the reference card and voice, as before.
                  setAskHardMomentRef(card.id);
                  startConversationVoice({ source: "hard-moment", opening: locText(renderSayThis(card, childFirst), locale) });
                }}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition"
                style={{ color: "var(--arbor-k-moment-i)", border: "1px solid var(--arbor-k-moment-i)", background: "var(--arbor-paper-elevated)" }}
              >
                <Icon name="graphic_eq" size={16} /> {t("hm.now.talk")}
              </button>
              {/* Law 6: the Learn read the shelf's guide modal offered stays one tap away. */}
              {(() => {
                const read = matchLearnCards(LEARN_CARDS, { concerns: card.concerns, ageYears: ageYearsFromProfile(childProfile) }, 1)[0];
                if (!read) return null;
                return (
                  <button
                    type="button"
                    onClick={() => { requestLearnRead({ cardId: read.id, source: "hard-moment-card" }); closeHardMomentNow(); }}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition"
                    style={{ color: "var(--arbor-k-moment-i)", border: "1px solid var(--arbor-k-moment-i)", background: "var(--arbor-k-moment-w)" }}
                  >
                    <Icon name="local_library" size={16} /> {t("learn.understandWhy")}
                  </button>
                );
              })()}
            </div>
          </>
        )}
      </div>
    </Surface>
  );
}
