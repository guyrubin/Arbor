import { translate as inputText } from "../../lib/i18n";
import React, { useId, useRef, useState } from "react";
import Icon from "../ui/Icon";
import type { CoachContract, CouncilTake } from "../../types";
import type { UiLang } from "../../lib/i18n";
import { translate } from "../../lib/i18n";
import { SayThis } from "../ui/AiBlock";
import { MarkdownBlock } from "../ui/MarkdownBlock";
import type { KeepableField } from "../../lib/captureProposals";
import "./coachReport.css";
import { TrustLink } from "../trust/TrustLink";
import type { BasedOnModel } from "../trust/BasedOnReceipt";
import WhatArborUsed from "./WhatArborUsed";
import { trackShareInitiated, trackShareCompleted } from "../../lib/loopEvents";
import { track } from "../../lib/analytics";
import { toDomains, domainLabel } from "../../lib/domains/registry";
import AnswerActions, { answerButtonsFor, type AnswerHost } from "./AnswerActions";
import AnswerSide from "./AnswerSide";
import { answerViewCopy } from "./answerViewCopy";
import { AnswerSectionFrame } from "./AnswerParts";
import { ANSWER_MAX_STEPS, answerEscalationLines, answerPlan, type AnswerSection } from "./answerModel";

export type { AnswerHost } from "./AnswerActions";

/** The buttons that open a short form (the others act at once: read aloud, the timer, keep the moment). */
const FORM_BUTTONS = new Set(["save", "routine", "remind", "askVisit", "visitNotes", "calendar"]);

/**
 * Pure helper: returns the G2-safe disclosure header for N sources.
 * "Grounded in N sources" — mechanism/source only, never an outcome claim.
 * Exported so tests can cover it without mounting the full component.
 */
export function sourcesLabel(n: number, lang: UiLang = "en"): string {
  if (n <= 0) return "";
  if (n === 1) return translate(lang, "cite.drawer.header.one");
  return translate(lang, "cite.drawer.header", { n, plural: lang === "he" ? "ות" : "s" });
}

/** B-ASKJB-04 — today's step as the answer card sees it (ids/status/text only). */
export type CoachTodayStep = { id: string; recommendation: string; status: "accepted" | "completed" | "superseded" };

/**
 * Pure helper (B-ASKJB-04): what the "I'll try it" control under step 1 shows.
 *  - "accepted": this step IS today's step and still waits for an outcome →
 *    "Today's step · we'll ask how it went" + Undo.
 *  - "replace": another step is accepted today and unrated → "Make this
 *    today's step" with the one-line "Replaces …" confirm (B-AI-05 marks the
 *    old row superseded; a completed row is never overwritten).
 *  - "hidden": today's step already has an outcome — one step per day.
 *  - "accept": no step today → "I'll try it".
 */
export function tryItState(step: string, today: CoachTodayStep | null | undefined): "accept" | "replace" | "accepted" | "hidden" {
  if (!today || today.status === "superseded") return "accept";
  if (today.status === "completed") return "hidden";
  return today.recommendation.trim() === step.trim() ? "accepted" : "replace";
}

/** B-ASKJB-04 — the control under step 1 that enters the action loop. */
/** Extra props a host surface puts on the "I'll try it" button — its own
 *  contract stamp and, when the step IS that surface's primary move, the
 *  primary fill (critic r1, W2-ASKJB plans). The host owns both spellings. */
export type TryItButtonProps = { style?: React.CSSProperties } & { [attr: `data-${string}`]: string };

export function CoachTryIt({ step, today, lang, onTryIt, onUndo, buttonProps }: {
  step: string;
  today: CoachTodayStep | null | undefined;
  lang: UiLang;
  onTryIt: (step: string) => void;
  onUndo: (id: string) => void;
  buttonProps?: TryItButtonProps;
}) {
  const { style: hostStyle, ...hostAttrs } = buttonProps ?? {};
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const state = tryItState(step, today);
  if (state === "hidden") return null;
  if (state === "accepted" && today) {
    return (
      <div data-testid="coach-try-it" data-state="accepted" role="status" className="mt-2 flex flex-wrap items-center gap-x-2 pt-2" style={{ borderTop: "1px solid var(--arbor-rule)" }}>
        <span className="inline-flex flex-1 min-w-0 items-center gap-1.5 text-[12px] font-bold" style={{ color: "var(--arbor-k-plan-i)" }}>
          <Icon name="check_circle" size={14} /> {t("coach.tryIt.accepted")}
        </span>
        <button type="button" {...hostAttrs} onClick={() => onUndo(today.id)} className="inline-flex min-h-11 items-center px-2 text-[12px] font-bold underline underline-offset-2" style={{ color: "var(--arbor-muted)" }}>
          {t("coach.tryIt.undo")}
        </button>
      </div>
    );
  }
  return (
    <div data-testid="coach-try-it" data-state={state} className="mt-2 space-y-1 pt-2" style={{ borderTop: "1px solid var(--arbor-rule)" }}>
      <button
        type="button"
        {...hostAttrs}
        onClick={() => onTryIt(step)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-extrabold"
        style={{ background: "var(--arbor-k-plan-w)", color: "var(--arbor-k-plan-i)", border: "1px solid var(--arbor-rule-strong)", ...hostStyle }}
      >
        <Icon name="flag" size={14} /> {state === "replace" ? t("coach.tryIt.replace") : t("coach.tryIt")}
      </button>
      {state === "replace" && today && (
        <p className="text-[12px] leading-snug" style={{ color: "var(--arbor-muted)" }}>{t("coach.tryIt.replaces", { current: today.recommendation })}</p>
      )}
    </div>
  );
}

/** COACH-6: one resolved citation drawer row. `title`/`type` are null when the
 *  server sent no metadata for the id (the row falls back to slug rendering). */
export type CitationRow = { id: string; title: string | null; type: string | null };

/**
 * Pure helper (COACH-6): the citation drawer rows for a contract. Ids from
 * sourceCardsUsed lead (compatibility); each is enriched with the real title +
 * card type the server resolved into sourceCards. Ids without metadata keep a
 * null title so the renderer can fall back to the legacy slug row. Exported so
 * tests can cover it without a DOM harness.
 */
export function citationRows(contract: CoachContract): CitationRow[] {
  const byId = new Map((contract.sourceCards ?? []).map((card) => [card.id, card]));
  const ids = contract.sourceCardsUsed?.length
    ? contract.sourceCardsUsed
    : (contract.sourceCards ?? []).map((card) => card.id);
  return ids.map((id) => {
    const card = byId.get(id);
    return card
      ? { id, title: card.title, type: card.type || null }
      : { id, title: null, type: null };
  });
}

/**
 * Pure helper (ASK-6): the calm memory-visibility footer label. COUNT ONLY —
 * the clinical firewall shape: never fact content, never a percentage or
 * confidence figure. Empty string when nothing grounded the answer, so no
 * false "uses your memory" claim renders on ungrounded answers.
 * Exported so tests can cover it without mounting the full component.
 */
export function memoryFooterLabel(n: number | undefined, lang: UiLang = "en"): string {
  if (typeof n !== "number" || n <= 0) return "";
  if (n === 1) return translate(lang, "coach.memory.grounded.one");
  return translate(lang, "coach.memory.grounded", { n });
}

/**
 * EXTRA-TALK: the one muted provenance line under a settled answer. COUNT-FREE
 * by construction: the contract carries no grounded observation ids, so there
 * is nothing honest to count, and no digit ever reaches this line (the memory
 * row below keeps its own approved-fact count). Each clause is claimed only
 * when it is true for THIS answer:
 *   "what you kept"        the server says approved facts grounded it
 *                          (approvedMemoryFactsUsed > 0 or a plan step built
 *                          from one, todayPlanProvenance);
 *   "the question you chose"  the parent's turn went out with a family
 *                          question (the topic flag, stamped on the user turn).
 * Neither → the plain "Arbor suggests; you decide." line.
 */
export type CoachProvenance = { topic: boolean };
export function provenanceKey(contract: Pick<CoachContract, "approvedMemoryFactsUsed" | "todayPlanProvenance">, topic: boolean): string {
  const kept = (contract.approvedMemoryFactsUsed ?? 0) > 0 || (contract.todayPlanProvenance?.length ?? 0) > 0;
  if (kept) return topic ? "companion.talk.provenance.topic" : "companion.talk.provenance";
  return topic ? "companion.talk.provenance.topic-only" : "companion.talk.provenance.general";
}

/**
 * Pure helper: presentation tier for the "Reach out for help if" footer.
 * Low (or absent) risk → "quiet": a calm, collapsed disclosure so routine
 * questions don't read as alarms. Anything else — including unrecognized
 * levels, which fail safe upward — → "prominent": the full warning panel.
 * The escalateIf CONTENT is always rendered; only the framing is tiered.
 * Exported so tests can cover it without mounting the full component.
 */
export function escalationTier(riskLevel?: string): "quiet" | "prominent" {
  return (riskLevel || "low").toLowerCase() === "low" ? "quiet" : "prominent";
}

/**
 * B-AI-14 (reopened 6 Oct): the lines the escalation slot shows. A seeded
 * hard-moment answer carries the governed card's sentence in its own field,
 * `governedEscalation` (server-set, byte-identical); then that string is the
 * slot's ONLY line, untouched — the model's escalateIf is never shown beside
 * it. Without it, the model's escalateIf renders as before.
 */
export function escalationLines(contract: Pick<CoachContract, "escalateIf" | "governedEscalation">): string[] {
  return answerEscalationLines(contract);
}

/**
 * OBJ-ASK-02 — the attribution chips printed the model's own identifiers.
 * `domains` are framework ids (`independence_adaptive_skills`) and the chip
 * rendered `d.replace(/_/g, " ")`, so a parent read "independence adaptive
 * skills"; `ageBand` is the retrieval vocabulary ("3-5y") and was printed raw.
 *
 * Both now resolve through dictionaries that already exist: the domain
 * registry (B-GROWTH-26: every framework id → its registry domain name(s),
 * EN + HE, the same names Growth and Milestones print) and
 * `elev.band.*` (the five KNOWLEDGE_AGE_BANDS). A value outside either
 * vocabulary — the model can emit one — is de-identified into words rather
 * than rendered as an id, and never as a raw key: translate() falls back to
 * the key, so the fallback is taken on key-identity, not on emptiness.
 * Exported so tests cover them without mounting the component.
 */
export function domainChipLabel(domain: string, lang: UiLang = "en"): string {
  if (toDomains("developmental", domain).length > 0) {
    return domainLabel("developmental", domain, (k) => translate(lang, k));
  }
  const words = domain.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function ageBandChipLabel(band: string, lang: UiLang = "en"): string {
  const key = "elev.band." + band;
  const label = translate(lang, key);
  if (label !== key) return label;
  // A band outside the vocabulary ("3-4y" is emitted by stubs and by the model)
  // still reads as a range, not as a token. The hyphen is MEANINGFUL here, so
  // it is parsed rather than blanked — blanking it turns "3-4y" into "3 4y".
  const range = /^(\d{1,2})\s*-\s*(\d{1,3})\s*([ym])$/i.exec(band.trim());
  if (range) {
    return translate(lang, range[3].toLowerCase() === "y" ? "elev.band.rangeYears" : "elev.band.rangeMonths", {
      from: range[1],
      to: range[2],
    });
  }
  return band.trim();
}

/* ══ AI-10 — in-product quality signal on a coach answer ═════════════════════
   Before this, answer quality was unmeasured in production: a parent who got a
   bad answer had no way to tell us, so nothing about answer quality reached us
   except churn. This is a thumbs up / down about THE ANSWER.

   CLINICAL FIREWALL. This is a signal about Arbor's output, never a judgement
   about the child. Nothing here scores, rates, grades or renders a verdict on
   a child, and nothing about the child is stored: the emitted props are the
   answer fingerprint, the vote, the scholar lens, which coach surface produced
   it, the UI language, and the COUNT of sources — no question text, no answer
   text, no name, no age band, no domains, no risk level. `feedbackProps` is
   the single place those props are built, and its test asserts the exclusions.

   The signal goes through the EXISTING first-party telemetry seam
   (lib/analytics `track`), which writes to the signed-in parent's own
   Firestore collection `users/{uid}/events` — fire-and-forget, best effort,
   and a no-op when Firebase is unconfigured or the parent is anonymous. No new
   store was invented for it. ═════════════════════════════════════════════ */

/** The analytics event name. Stable — retrieval queries key on this string. */
export const COACH_FEEDBACK_EVENT = "coach_answer_feedback";

export type CoachAnswerVote = "up" | "down";

/**
 * FNV-1a, 32-bit. A ONE-WAY fingerprint: it is what identifies an answer in
 * the telemetry stream (so a vote and its later un-vote are the same answer),
 * and it is NOT a way to recover what the answer said. The source text never
 * leaves the device.
 */
function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Stable per-answer id. Derived from the answer's own prose so the same
 * rendered answer keeps the same id across remounts (the vote survives leaving
 * and reopening the thread) while two different answers do not collide.
 * Exported so tests can cover it without mounting the component.
 */
export function answerSignature(contract: CoachContract): string {
  const basis = [contract.text ?? "", contract.parentScript ?? "", ...(contract.todayPlan ?? [])].join(" ");
  return `a-${fnv1a(basis)}`;
}

/**
 * Pure helper: the telemetry props for one vote. ALLOW-LIST shaped — the
 * returned object is built field by field and never spreads the contract, so a
 * new contract field cannot silently start shipping child data.
 * `vote: "cleared"` is the un-vote, recorded rather than merely forgotten:
 * a parent taking a downvote back is itself a signal.
 */
export function feedbackProps(args: {
  answerId: string;
  vote: CoachAnswerVote | "cleared";
  lens?: string;
  surface: "coach" | "council";
  lang: UiLang;
  sources: number;
}): Record<string, string | number> {
  return {
    answer_id: args.answerId,
    vote: args.vote,
    lens: args.lens || "default",
    surface: args.surface,
    lang: args.lang,
    sources: args.sources,
  };
}

const VOTE_KEY_PREFIX = "arbor.coachVote.";

/** Per-device memory of this parent's vote. Every access is guarded: a private
 *  window, blocked site data or a non-browser render must degrade to "no vote
 *  recorded", never throw into the answer render. */
export function readStoredVote(answerId: string): CoachAnswerVote | null {
  try {
    const raw = localStorage.getItem(VOTE_KEY_PREFIX + answerId);
    return raw === "up" || raw === "down" ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredVote(answerId: string, vote: CoachAnswerVote | null): void {
  try {
    if (vote) localStorage.setItem(VOTE_KEY_PREFIX + answerId, vote);
    else localStorage.removeItem(VOTE_KEY_PREFIX + answerId);
  } catch {
    /* storage unavailable — the vote still sends, it just isn't remembered */
  }
}

/**
 * The control itself. Deliberately the quietest row on the card: it must never
 * compete with the answer, never block it, and never delay it — it renders
 * after the answer has already settled and every write is fire-and-forget.
 */
function AnswerFeedback({ contract, lens, surface, lang, sources }: {
  contract: CoachContract;
  lens?: string;
  surface: "coach" | "council";
  lang: UiLang;
  sources: number;
}) {
  const answerId = answerSignature(contract);
  const [vote, setVote] = useState<CoachAnswerVote | null>(() => readStoredVote(answerId));
  const t = (key: string) => translate(lang, key);

  const cast = (next: CoachAnswerVote) => {
    // Reversible: tapping the active thumb clears the vote.
    const resolved = vote === next ? null : next;
    setVote(resolved);
    writeStoredVote(answerId, resolved);
    try {
      track(COACH_FEEDBACK_EVENT, feedbackProps({ answerId, vote: resolved ?? "cleared", lens, surface, lang, sources }));
    } catch {
      /* telemetry is never allowed to break an answer */
    }
  };

  const buttonStyle = (active: boolean) =>
    active
      ? { background: "var(--arbor-green-soft)", color: "var(--arbor-green-ink)", border: "1px solid var(--arbor-green-ink)" }
      : { background: "var(--arbor-paper-elevated)", color: "var(--arbor-muted)", border: "1px solid var(--arbor-rule)" };

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
      <span className="text-[12px] font-bold" style={{ color: "var(--arbor-muted)" }}>
        {vote ? t("elev.coachcontract.feedback.thanks") : t("elev.coachcontract.feedback.prompt")}
      </span>
      <button
        type="button"
        onClick={() => cast("up")}
        aria-pressed={vote === "up"}
        aria-label={t("elev.coachcontract.feedback.up")}
        title={vote === "up" ? t("elev.coachcontract.feedback.undo") : t("elev.coachcontract.feedback.up")}
        className="inline-flex items-center gap-1 text-[12px] font-bold px-3 py-1 min-h-11 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
        style={buttonStyle(vote === "up")}
      >
        <Icon name="thumb_up" size={13} aria-hidden /> {t("elev.coachcontract.feedback.up")}
      </button>
      <button
        type="button"
        onClick={() => cast("down")}
        aria-pressed={vote === "down"}
        aria-label={t("elev.coachcontract.feedback.down")}
        title={vote === "down" ? t("elev.coachcontract.feedback.undo") : t("elev.coachcontract.feedback.down")}
        className="inline-flex items-center gap-1 text-[12px] font-bold px-3 py-1 min-h-11 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
        style={buttonStyle(vote === "down")}
      >
        <Icon name="thumb_down" size={13} aria-hidden /> {t("elev.coachcontract.feedback.down")}
      </button>
      {/* States plainly what the control is about, so a thumb is never read as
          a judgement on the child (clinical firewall, stated in the UI). */}
      <span className="text-[12px] w-full" style={{ color: "var(--arbor-muted)" }}>
        {t("elev.coachcontract.feedback.note")}
      </span>
    </div>
  );
}

/** H01 — Arbor's answer. One reading path: the calm safety line (urgent
 * signs only), "Arbor, about {name} · See them", then at most four coloured
 * headers on one rail (answerModel: explains → to do → to say → ask someone;
 * Right now leads with Say this), then the three buttons (only the first
 * filled) and the one receipt line. Optional depth (reasons, more steps,
 * the document, the council) and the secondary uses ("More ways to use this":
 * per-line keep/edit, teacher and professional notes, Go deeper, reads) sit
 * in closed, named disclosures underneath. Nothing competes inside the card:
 * the lens, age band and area chips live behind "See them". */
export default function CoachAnswerCards({
  contract, lens, council, lang = "en", onGoDeeper,
  onAddToHandoff, onManageMemory, reviewUnavailable = false,
  todayStep, onTryIt, onUndoTryIt, renderKeepAction, onProposeMemory, provenance, basedOn, onOpenFact,
  onPrepareVisit, goDeeperReads, onRead, childName, childFirstName, host, sideSlot, depthAsked = false, objects,
}: {
  /** V15 AI-02: the existing objects this answer points to (AnswerObjects), shown in the card under its steps. */
  objects?: React.ReactNode;
  /** S6: the host shows the "why" / "what else" follow-ups under this answer,
   *  so its reasons and further steps are asked for, not listed again. */
  depthAsked?: boolean;
  /** S6: the answer view's side column (desk); the side content portals into it. */
  sideSlot?: HTMLElement | null;
  contract: CoachContract;
  /** EXTRA-TALK: opt-in provenance line for a settled Talk answer. Absent →
   *  no line (history renders and the markup snapshots stay byte-identical). */
  provenance?: CoachProvenance;
  /** Settled-answer receipt: approved fact names, profile field names, weekly counts. Absent → no receipt. */
  basedOn?: BasedOnModel;
  onOpenFact?: (memoryId: string) => void;
  /** V77: the child's first name for the "What Arbor used" child line. */
  childName?: string;
  /** H01: the child's first name for "Arbor, about {name}". */
  childFirstName?: string;
  /** F-TALK-2: the visit handoff ("Build a summary") in the answer's actions. */
  onPrepareVisit?: () => void;
  /** F-TALK-2 / LL-A1: the Learn reads for the latest answer. */
  goDeeperReads?: { id: string; title: string }[];
  onRead?: (cardId: string) => void;
  todayStep?: CoachTodayStep | null;
  onTryIt?: (step: string) => void;
  onUndoTryIt?: (id: string) => void;
  lens?: string;
  council?: CouncilTake[];
  lang?: UiLang;
  onGoDeeper?: () => void;
  /** One prefill seam for every note; the audience defaults to the teacher. */
  onAddToHandoff: (note: string, audience?: "teacher" | "pediatrician") => void;
  onManageMemory?: () => void;
  /** A document's suggested fact, chosen by the parent: proposes it to the
   *  PENDING memory queue (Profile › Child Memory approves; nothing is used
   *  before that). Rejects on failure so the row can offer a retry. */
  onProposeMemory?: (fact: string) => Promise<void>;
  reviewUnavailable?: boolean;
  /** Only provide this for the latest settled typed turn. Persistence remains
   *  in CaptureProposalsTray's shared explicit commit / edit / undo seam. */
  renderKeepAction?: (field: KeepableField, text: string) => React.ReactNode;
  /** H01: the three buttons' host. Only a SETTLED answer gets one; without
   *  it (history renders, a live bubble) no button renders. */
  host?: AnswerHost;
}) {
  const [copyState, setCopyState] = useState<{ contract: CoachContract; copied: string | null; fallback: string | null }>({ contract, copied: null, fallback: null });
  const copied = copyState.contract === contract ? copyState.copied : null;
  const copyFallback = copyState.contract === contract ? copyState.fallback : null;
  const reportId = useId();
  const [openPanels, setOpenPanels] = useState<Record<string, boolean>>({});
  const toggle = (panel: string) => setOpenPanels((state) => ({ ...state, [panel]: !state[panel] }));
  // The host can reuse a message index after changing child or conversation.
  // Scope receipts and in-flight callbacks to this contract instance, not a
  // document row number; an old promise may never mark a new answer saved.
  const proposalScope = useRef({ contract, pending: new Set<number>() });
  if (proposalScope.current.contract !== contract) proposalScope.current = { contract, pending: new Set<number>() };
  const scope = proposalScope.current;
  type ProposalRows = Record<number, "saving" | "saved" | "error">;
  const [proposalState, setProposalState] = useState<{ scope: typeof scope; rows: ProposalRows }>({ scope, rows: {} });
  const proposed = proposalState.scope === scope ? proposalState.rows : {};
  const doc = contract.fileDeclined ? undefined : contract.document;
  const proposeFact = async (fact: string, index: number) => {
    if (!onProposeMemory || scope.pending.has(index) || proposed[index] === "saved") return;
    scope.pending.add(index);
    const update = (status: ProposalRows[number]) => {
      if (proposalScope.current !== scope) return;
      setProposalState((state) => ({ scope, rows: { ...(state.scope === scope ? state.rows : {}), [index]: status } }));
    };
    update("saving");
    try { await onProposeMemory(fact); update("saved"); }
    catch { update("error"); }
    finally { scope.pending.delete(index); }
  };
  const docNote = doc ? [doc.handoffNote, ...doc.questionsForProfessional.map((q) => `- ${q}`)].filter(Boolean).join("\n") : "";
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const sources = citationRows(contract);
  const escalation = escalationLines(contract);
  const prominentHelp = escalation.length > 0 && escalationTier(contract.riskLevel) === "prominent";
  const plan = answerPlan(contract, { prominent: prominentHelp });
  const { kind, sections, remainder } = plan;
  const showLens = lens && lens !== "Integrated Balanced";
  const reads = onRead && goDeeperReads?.length ? goDeeperReads : [];
  const keepable = [
    ...(contract.todayPlan ?? []).map((text, index) => ({ field: "todayPlan" as const, text, label: t("coach.report.step", { n: index + 1 }), sourceId: `${reportId}-step-${index}` })),
    ...(contract.parentScript ? [{ field: "parentScript" as const, text: contract.parentScript, label: t("coach.cards.sayThis"), sourceId: `${reportId}-script` }] : []),
    ...(contract.observe ?? []).map((text, index) => ({ field: "observe" as const, text, label: t("coach.report.observation", { n: index + 1 }), sourceId: `${reportId}-observe-${index}` })),
  ];
  // A host may decline a candidate (for example after applying its proposal
  // cap). Do not emit orphaned labels. Preserve the original candidate key and
  // source id when earlier candidates disappear; retained actions keep state.
  const keepActions = renderKeepAction ? keepable.flatMap((candidate, index) => {
    const action = renderKeepAction(candidate.field, candidate.text);
    return React.Children.toArray(action).length > 0
      ? [{ ...candidate, key: `${candidate.field}-${index}`, action }]
      : [];
  }) : [];
  // H01: the old "Turn into a plan" door left the screen (B-ASKJB-04/05); the
  // answer's buttons now start a routine or save it in place. The remaining
  // secondary uses live in "More ways to use this".
  const hasTools = Boolean(contract.handoffNotes?.teacher || contract.handoffNotes?.professional || docNote || onPrepareVisit || (!council?.length && onGoDeeper));
  const door = hasTools || keepActions.length > 0 || reads.length > 0;
  const chips = [
    ...(showLens ? [<span key="lens">{t("coach.alignedWith", { lens: lens! })}</span>] : []),
    ...(contract.ageBand ? [<span key="age-band">{ageBandChipLabel(contract.ageBand, lang)}</span>] : []),
    ...Array.from(new Set(contract.domains ?? [])).slice(0, 3).map((d) => (
      <span key={d}>{domainChipLabel(d, lang)}</span>
    )),
  ];
  const memoryLabel = memoryFooterLabel(contract.approvedMemoryFactsUsed, lang);
  const memoryRow = memoryLabel !== "" && (
    <div className="coach-report__memory">
      <div>
        <Icon name="psychology" size={17} aria-hidden />
        <span>{memoryLabel}</span>
        {onManageMemory && <button type="button" onClick={onManageMemory}>{t("coach.memory.manage")}</button>}
      </div>
    </div>
  );
  const feedback = (
    <AnswerFeedback
      key={answerSignature(contract)}
      contract={contract} lens={lens} surface={council && council.length > 0 ? "council" : "coach"}
      lang={lang} sources={sources.length}
    />
  );
  const setCopied = (value: string | null) => {
    if (proposalScope.current !== scope) return;
    setCopyState((state) => ({ contract, copied: value, fallback: state.contract === contract ? state.fallback : null }));
  };
  const setCopyFallback = (value: string | null) => {
    if (proposalScope.current !== scope) return;
    setCopyState((state) => ({ contract, copied: state.contract === contract ? state.copied : null, fallback: value }));
  };
  const copy = async (text: string, key: string) => {
    setCopied(null);
    setCopyFallback(null);
    trackShareInitiated("answer_card", "coach");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      trackShareCompleted("answer_card", "clipboard");
      setCopied(key);
    } catch {
      // A success label must mean the clipboard actually received the text.
      setCopyFallback(text);
    }
  };

  // "See them": what Arbor used, one tap away, in place. WhatArborUsed (the
  // parent's own record) leads; the guides and the chips follow.
  const used = basedOn && !prominentHelp
    ? <WhatArborUsed basedOn={basedOn} guides={sources} childName={childName} onOpenFact={onOpenFact} program={contract.activeProgramUsed} />
    : null;
  const sourceList = sources.length > 0 && (
    <section className="coach-report__section" data-testid="coach-report-sources">
      <h4><Icon name="menu_book" size={17} />{sourcesLabel(sources.length, lang)}</h4>
      <ul className="coach-report__source-list">
        {sources.map((src) => (
          <li key={src.id}>
            <span>{src.title || t("cite.based", { source: src.id.replace(/-/g, " ") })}</span>
            {src.type && <span className="coach-report__meta">{src.type.replace(/_/g, " ")}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
  const seeId = `${reportId}-see`;
  const seeOpen = Boolean(openPanels.see);

  // The steps: each row is a 44 px button that makes it today's step
  // (B-ASKJB-04 CoachTryIt seam); step 1's number is filled; the step taken
  // today shows a quiet green tick ("tried", never a grade) and Undo.
  const interactive = Boolean(onTryIt && onUndoTryIt);
  const stepRows = (items: string[]) => {
    const states = items.map((step) => (interactive ? tryItState(step, todayStep) : null));
    const anyAccepted = states.includes("accepted");
    const status = !interactive ? null : anyAccepted ? "accepted" : states[0] === "hidden" ? "hidden" : states[0] === "replace" ? "replace" : "accept";
    return (
      <>
        <ol className="answer-steps">
          {items.map((step, index) => {
            const state = states[index];
            const accepted = state === "accepted";
            const number = (
              <span className={`answer-step__n${index === 0 ? " is-first" : ""}${accepted ? " is-tried" : ""}`} aria-hidden="true">
                {accepted ? <Icon name="check" size={16} /> : index + 1}
              </span>
            );
            const words = <span className="answer-step__text" id={`${reportId}-step-${index}`} dir="auto">{step}</span>;
            if (accepted && todayStep) {
              return (
                <li key={index} className="answer-step" data-state="accepted">
                  <div className="answer-step__row">
                    {number}{words}
                    <button type="button" className="answer-step__undo" onClick={() => onUndoTryIt!(todayStep.id)}>{t("coach.tryIt.undo")}</button>
                  </div>
                </li>
              );
            }
            if (interactive && (state === "accept" || state === "replace")) {
              return (
                <li key={index} className="answer-step" data-state={state}>
                  <button type="button" className="answer-step__row" data-testid="answer-step" onClick={() => onTryIt!(step)}
                    aria-describedby={`${reportId}-step-hint`}>
                    {number}{words}
                  </button>
                </li>
              );
            }
            return <li key={index} className="answer-step"><div className="answer-step__row">{number}{words}</div></li>;
          })}
        </ol>
        {status && status !== "hidden" && (
          // ANSWER-07: the helper line shows only once a step is today's ("tried today");
          // before that it stays the rows' spoken description, not a visible line.
          <p className={status === "accepted" ? "answer-step__hint" : "answer-step__hint sr-only"} id={`${reportId}-step-hint`} data-testid="coach-try-it" data-state={status} role={status === "accepted" ? "status" : undefined}>
            {status === "accepted" ? t("coach.tryIt.accepted")
              : status === "replace" && todayStep ? t("coach.tryIt.replaces", { current: todayStep.recommendation })
              : t("answer.step.tryHint")}
          </p>
        )}
      </>
    );
  };

  const sectionBody = (section: AnswerSection) => {
    switch (section.role) {
      case "explain":
        return <MarkdownBlock text={section.text} className={`coach-report__lead answer-read${section.text.split(/\n{2,}/)[0].length > 220 ? " is-long" : ""}`} />;
      case "do":
        if (section.field === "todayPlan") return stepRows(section.items);
        return (
          <ul className="answer-lines">
            {section.items.map((line, index) => (
              <li key={index} id={section.field === "observe" ? `${reportId}-observe-${index}` : undefined} dir="auto">{line}</li>
            ))}
          </ul>
        );
      case "say":
        return (
          <SayThis
            presentation="bubble"
            text={section.text}
            title={t("coach.cards.sayThis")}
            lang={lang}
            copyLabel={t("coach.action.copy")}
            copiedLabel={t("coach.cards.copied")}
            copied={copied === "script"}
            onCopy={() => void copy(section.text, "script")}
          />
        );
      case "ask":
        // B-AI-14: the escalation lines are the escalationLines() result,
        // verbatim (the governed sentence alone on a seeded answer).
        return section.source === "escalation"
          ? <ul className="answer-lines answer-lines--soft">{escalation.map((e, i) => <li key={i}>{e}</li>)}</ul>
          : <ul className="answer-lines answer-lines--soft">{section.lines.map((line, index) => <li key={index} dir="auto">{line}</li>)}</ul>;
    }
  };
  const SECTION_TESTID: Record<AnswerSection["role"], string> = {
    explain: "coach-report-opening", do: "coach-report-next", say: "coach-report-say", ask: "coach-report-help",
  };
  const moreSteps = remainder.moreSteps;
  const hasDetails = moreSteps.length > 0 || remainder.observe.length > 0 || (contract.avoid?.length ?? 0) > 0;
  const stepOffset = sections.some((s) => s.role === "do" && s.field === "todayPlan") ? ANSWER_MAX_STEPS : 0;
  const docQuestions = doc && !remainder.documentQuestionsShown ? doc.questionsForProfessional : [];
  const docHandoff = doc && !remainder.documentNoteShown ? doc.handoffNote : "";

  // S6 (T-Answer-D, T-Answer-States §4 "Depth comes from asking, not from
  // opening panels"): the card is the reading path, the buttons and the one
  // receipt. Beside it sit exactly two groups, What Arbor used (the dated
  // record and one sources line) and What each button makes; a phone's
  // "See them" sheet carries only the first. "Why" and "more steps" are the
  // two follow-ups under the latest answer (depthAsked), so they are not also
  // listed; the answer's remaining tools wait behind one quiet link under it.
  const view = answerViewCopy(lang);
  const makes = host ? answerButtonsFor(contract, kind, host) : [];
  const allForms = makes.every((b) => FORM_BUTTONS.has(b.id));
  const sideGroup = (key: string, title: string, tone: string, children: React.ReactNode, testId?: string) => (
    <section className="answer-side__card" data-side={key} data-testid={testId} aria-labelledby={`${seeId}-${key}`}>
      <h3 className="answer-side__head" id={`${seeId}-${key}`} style={{ color: tone }}><i aria-hidden="true" style={{ background: tone }} />{title}</h3>
      {children}
    </section>
  );
  const usedGroup = sideGroup("used", view.usedTitle, "var(--arbor-a-explain)", <>
    {used}
    {sourceList}
    <footer className="coach-report__footer answer-side__foot" data-testid="coach-answer-footer">
      {/* One sources line: the non-diagnostic note and, since the composer
          collapses to the Line over an answer, the AI disclosure with it. */}
      <p className="coach-report__meta">{t("answer.sources.note")} <span data-testid="answer-ai-line">{view.aiLine}</span></p>
    </footer>
  </>);
  const makesGroup = makes.length > 0 ? sideGroup("makes", view.makesTitle, "var(--arbor-a-do)", <>
    <ul className="answer-makes" data-testid="answer-makes">
      {makes.map((b) => (
        <li key={b.id} className="answer-makes__row" data-answer-button={b.id}>
          <span className="answer-makes__icon" aria-hidden="true"><Icon name={b.icon} size={17} /></span>
          <span className="answer-makes__text"><b>{t(b.labelKey)}</b><span>{t(b.landsKey)}</span></span>
        </li>
      ))}
    </ul>
    <p className="answer-side__note">{allForms ? view.makesNote : view.makesNoteMixed}</p>
  </>) : null;
  const moreId = `${reportId}-more`;
  const moreOpen = Boolean(openPanels.more);
  const more = (
    <>
        {remainder.context && (
          <section className="coach-report__section" data-testid="coach-report-context">
            <h4>{t("coach.report.context")}</h4>
            <MarkdownBlock text={remainder.context} className="coach-report__lead" />
          </section>
        )}
        {!depthAsked && contract.nonDiagnosticHypotheses?.length > 0 && (
          <section className="coach-report__section" data-testid="coach-report-understanding">
            <h4>{t("coach.cards.why")}</h4>
            <ul className="coach-report__understanding">
              {contract.nonDiagnosticHypotheses.map((h, i) => (
                <li key={i} dir="auto"><strong>{h.label}</strong>{h.rationale && <p>{h.rationale}</p>}</li>
              ))}
            </ul>
          </section>
        )}
        {!depthAsked && hasDetails && (
          <section className="coach-report__section" data-testid="coach-report-details">
            <h4>{t("coach.report.details")}</h4>
            {moreSteps.length > 0 && (
              <ol className="coach-report__steps" start={stepOffset + 1}>
                {moreSteps.map((step, index) => (
                  <li key={index}>
                    <span className="coach-report__step-number" aria-hidden="true">{stepOffset + index + 1}</span>
                    <div className="coach-report__step-content"><p id={`${reportId}-step-${stepOffset + index}`} dir="auto">{step}</p></div>
                  </li>
                ))}
              </ol>
            )}
            {remainder.observe.length > 0 && (
              <section className="coach-report__section" data-testid="coach-report-observe">
                <h4><Icon name="visibility" size={18} />{t("coach.cards.watchFor")}</h4>
                <ul className="coach-report__list">
                  {remainder.observe.map((line, index) => <li key={index} id={`${reportId}-observe-${index}`} dir="auto">{line}</li>)}
                </ul>
              </section>
            )}
            {contract.avoid?.length > 0 && (
              <section className="coach-report__section" data-testid="coach-report-avoid">
                <h4>{t("coach.cards.avoid")}</h4>
                <ul className="coach-report__list">{contract.avoid.map((line, index) => <li key={index} dir="auto">{line}</li>)}</ul>
              </section>
            )}
          </section>
        )}
        {doc && (
          <section className="coach-report__section coach-report__document" data-testid="coach-report-document">
            <h4><Icon name="description" size={18} />{doc.documentType ? t("coach.doc.titleTyped", { type: doc.documentType }) : t("coach.doc.title")}</h4>
            {doc.keyPoints.length > 0 && <section className="coach-report__section">
              <h4>{t("coach.doc.keyPoints")}</h4>
              <ul className="coach-report__list">{doc.keyPoints.map((point, i) => <li key={i} dir="auto">{point}</li>)}</ul>
            </section>}
            {docQuestions.length > 0 && <section className="coach-report__section">
              <h4>{t("coach.doc.askPro")}</h4>
              <ul className="coach-report__list">{docQuestions.map((q, i) => <li key={i} dir="auto">{q}</li>)}</ul>
            </section>}
            {docHandoff && <p dir="auto">{docHandoff}</p>}
            {doc.suggestedMemory.length > 0 && onProposeMemory && <section className="coach-report__section">
              <h4>{t("coach.doc.remember")}</h4>
              <ul className="coach-report__list" data-testid="coach-doc-memory">
                {doc.suggestedMemory.map((fact, i) => (
                  <li key={i}>
                    <p dir="auto">{fact}</p>
                    <button type="button" aria-busy={proposed[i] === "saving"} disabled={proposed[i] === "saving" || proposed[i] === "saved"} onClick={() => void proposeFact(fact, i)}>
                      <Icon name={proposed[i] === "saved" ? "check" : "bookmark_add"} size={16} />
                      {proposed[i] === "saving" ? t("coach.doc.saving") : proposed[i] === "saved" ? t("coach.doc.saved") : proposed[i] === "error" ? t("coach.doc.retry") : t("coach.doc.save")}
                    </button>
                    {proposed[i] === "saved" && <span className="sr-only" role="status">{t("coach.doc.saved")}</span>}
                    {proposed[i] === "error" && <p role="alert" className="coach-report__meta">{t("coach.doc.error")}</p>}
                  </li>
                ))}
              </ul>
              <p className="coach-report__meta">{t("coach.doc.pendingNote")}</p>
            </section>}
          </section>
        )}
        {council && council.length > 0 && (
          <section className="coach-report__section" data-testid="coach-report-council">
            <h4>{t("coach.cards.council", { n: council.length })}</h4>
            <ul className="coach-report__understanding">
              {council.map((c) => (
                <li key={c.scholarId} dir="auto">
                  <strong>{c.name}</strong><span className="coach-report__meta"> · {c.concept}</span>
                  {c.takeaway && <p>{c.takeaway}</p>}
                  {c.suggestion && <p>{c.suggestion}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {door && (
          <section className="coach-report__section" data-testid="coach-report-actions">
            <h4>{t("coach.report.actions")}</h4>
            {keepActions.length > 0 && (
              <section className="coach-report__section coach-report__save-advice">
                <h4>{t("coach.report.keepAdvice")}</h4>
                <div className="coach-report__save-list">
                  {keepActions.map(({ key, label, sourceId, action }) => (
                    <div key={key} className="coach-report__save-row" role="group" aria-label={label} aria-describedby={sourceId}>
                      <span className="coach-report__save-label">{label}</span>
                      {action}
                    </div>
                  ))}
                </div>
              </section>
            )}
            {hasTools && <div className="coach-report__tools">
              {contract.handoffNotes?.teacher && (
                <button type="button" onClick={() => onAddToHandoff(contract.handoffNotes.teacher)}>
                  <Icon name="send" size={17} />{t("coach.cards.teacherNote")}
                </button>
              )}
              {contract.handoffNotes?.professional && (
                <button type="button" data-testid="coach-professional-note" onClick={() => onAddToHandoff(contract.handoffNotes.professional, "pediatrician")}>
                  <Icon name="send" size={17} />{t("coach.cards.professionalNote")}
                </button>
              )}
              {docNote && (
                <button type="button" className="coach-report__doc-handoff" data-testid="coach-doc-handoff" onClick={() => onAddToHandoff(docNote, "pediatrician")}>
                  <Icon name="send" size={17} />{t("coach.doc.toConsult")}
                </button>
              )}
              {onPrepareVisit && (
                <button type="button" data-testid="coach-prepare-visit" onClick={onPrepareVisit} aria-label={t("coach.specialist.aria")}>
                  <Icon name="stethoscope" size={17} />{t("coach.specialist.cta")}
                </button>
              )}
              {!council?.length && onGoDeeper && (
                <button type="button" data-testid="coach-go-deeper" onClick={onGoDeeper}>
                  <Icon name="group" size={18} />{t("coach.cards.goDeeper")}
                </button>
              )}
            </div>}
            {reads.length > 0 && (
              <div className="coach-report__reads" data-testid="coach-go-deeper-reads">
                <span className="coach-report__meta">{t("learn.goDeeper")}</span>
                {reads.map((card) => (
                  <button key={card.id} type="button" onClick={() => onRead?.(card.id)}>
                    <Icon name="local_library" size={17} /><span dir="auto">{card.title}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
        {onManageMemory && !reviewUnavailable && (contract.memoryProposals?.length ?? 0) > 0 && (
          <button type="button" className="coach-report__review" onClick={onManageMemory}>{t("coach.memory.reviewChip")}</button>
        )}
        {memoryRow}
        {feedback}
      {/* How this answer was made: the lens and area chips, the count-free
          "you decide" line (EXTRA-TALK) and the way to how Arbor decides. An
          answer led by the urgent safety line carries no "you decide" line. */}
      {chips.length > 0 && <div className="coach-report__chips">{chips}</div>}
      {provenance && !prominentHelp && (
        <p className="coach-provenance" data-testid="coach-provenance">
          <Icon name="verified" size={14} />
          <span>{t(provenanceKey(contract, provenance.topic))}</span>
        </p>
      )}
      <div className="coach-report__attribution">
        <TrustLink surface="coach-answer" />
      </div>
    </>
  );
  const seeLabel = sideSlot ? view.listedBeside : seeOpen ? t("answer.sources.hide") : t("answer.sources.see");

  return (
    <div className="answer-wrap" data-testid="coach-answer-wrap" data-split={sideSlot ? "true" : undefined}>
    <article
      className="coach-report answer"
      data-testid="coach-answer-cards"
      data-answer-kind={kind}
      dir={lang === "he" ? "rtl" : "ltr"}
      aria-label={t("answer.title")}
    >
      {/* H01: urgent signs only — one calm line in ink with the way to the
          Safety page; the server-governed sentence follows verbatim (B-AI-14),
          never rewritten, scored, coloured as a verdict or made keepable. */}
      {prominentHelp && (
        <section className="answer-safety" data-testid="coach-report-urgent-help">
          <div className="answer-safety__row">
            <Icon name="health_and_safety" size={20} className="answer-safety__icon" />
            <p className="answer-safety__line">{t("answer.safety.line")}</p>
            <a className="answer-safety__open" href="#/safety" data-testid="answer-safety-open">{t("answer.safety.open")}</a>
          </div>
          <p className="answer-safety__head">{t("coach.escalate.headline")}</p>
          <ul className="answer-safety__lines">{escalation.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </section>
      )}

      {/* Polish 2 Dec (T-Answer-Phone): a Right-now answer always opens on the calm
          "Anyone hurt?" line with the way to Safety; the urgent tier above replaces it. */}
      {!prominentHelp && kind === "right_now" && (
        <div className="answer-safety answer-safety--quiet" data-testid="answer-safety-quiet">
          <div className="answer-safety__row">
            <Icon name="error" size={18} className="answer-safety__icon" />
            <p className="answer-safety__line">{t("answer.safety.short")}</p>
            <a className="answer-safety__open" href="#/safety" data-testid="answer-safety-open">{t("answer.safety.go")}</a>
          </div>
        </div>
      )}

      <header className="answer-about" data-testid="answer-about">
        <span className="answer-about__mark" aria-hidden="true">
          <img src="/brand/arbor-mark-128.webp" srcSet="/brand/arbor-mark-128.webp 1x, /brand/arbor-mark-256.webp 2x" width={30} height={30} alt="" loading="lazy" decoding="async" draggable={false} />
        </span>
        <div className="answer-about__text">
          <b>{childFirstName ? t("answer.about", { name: childFirstName }) : t("answer.title")}</b>
          <span className="answer-about__from">
            {basedOn ? t("answer.sources.record") : t("answer.sources.general")}
            {" · "}
            <button type="button" className="answer-about__see" aria-expanded={sideSlot ? undefined : seeOpen} aria-controls={seeId} id={`${seeId}-toggle`} data-testid="answer-see-them"
              onClick={() => {
                if (!sideSlot) { toggle("see"); return; }
                const column = document.getElementById(seeId);
                column?.focus?.({ preventScroll: true });
                column?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
              }}>
              {seeLabel}
            </button>
          </span>
        </div>
      </header>

      {sections.length > 0 && (
        <div className="answer-path" data-testid="answer-path" data-sections={sections.length}>
          {sections.map((section, index) => (
            <AnswerSectionFrame
              key={section.role}
              role={section.role}
              title={t(section.headerKey)}
              next={sections[index + 1]?.role ?? null}
              testId={SECTION_TESTID[section.role]}
              id={section.role === "say" ? `${reportId}-script` : undefined}
            >
              {sectionBody(section)}
            </AnswerSectionFrame>
          ))}
        </div>
      )}

      {objects}
      {/* The receipt (inside AnswerActions) is the card's last element. */}
      {host && <AnswerActions contract={contract} kind={kind} lang={lang} host={host} />}
      {copyFallback !== null && (
        <label className="coach-report__copy-fallback">
          <span>{inputText(lang, "companion.input.select-the-text-to-copy-it")}</span>
          <textarea readOnly value={copyFallback} dir="auto" autoFocus onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
    </article>
    <AnswerSide id={seeId} toggleId={`${seeId}-toggle`} open={seeOpen} onClose={() => toggle("see")} slot={sideSlot} title={view.sheetTitle} makes={makesGroup}>
      {usedGroup}
    </AnswerSide>
    {/* The answer's remaining tools: one quiet link, closed until asked. */}
    <div className="answer-more">
      <button type="button" className="answer-more__toggle" id={`${moreId}-toggle`} aria-expanded={moreOpen} aria-controls={moreId} data-testid="answer-more-toggle" onClick={() => toggle("more")}>
        {view.moreTitle}
        <Icon name="expand_more" size={18} className="answer-more__chev" />
      </button>
      <div id={moreId} role="region" aria-labelledby={`${moreId}-toggle`} hidden={!moreOpen} className="answer-more__body" data-testid="answer-more">
        {more}
      </div>
    </div>
    </div>
  );
}
