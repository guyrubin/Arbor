import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, EscalationRequiredError, PaywallError } from "../../lib/api";
import { track } from "../../lib/analytics";
import { dayKey, isDay, isTime, type FamilyPlanDate, type FamilyPlanKind, FAMILY_PLAN_KINDS } from "../../lib/familyPlan/model";
import { matchDraft, type MatchResult } from "../../lib/familyPlan/match";
import { itemKindLabel } from "../../lib/familyPlan/kindLabel";
import { keepable, reviewMessage, reviewed, toKeep, type ReviewKeep, type ReviewRow, type ReviewChoice } from "../../lib/familyPlan/draft";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { Token, PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import { UrgentSupport } from "../safety/UrgentSupport";
import AiDisclosureLine from "../companion/AiDisclosureLine";
import { reaskedAdult } from "./PlanChange";
import { FpDialog } from "./FpDialog";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, dayNum, whenLabel, type Lang } from "./format";
import { MessagePane } from "./FamilyInbox";
import { SchoolEmail } from "./SchoolEmail";
import { VoiceNote, voiceCopy } from "./VoiceNote";
import { NotePhotoButton, readTextCut, withReadText } from "./NotePhotoButton";

type Phase = { at: "paste" } | { at: "reading" } | { at: "review"; lineCount: number } | { at: "error"; message: string; crisis?: boolean };

/** The line with the quoted words marked: the parent's words in ink, never the model's. */
export function ThreadLine({ n, line, quote }: { n?: number; line: string; quote: string }) {
  const i = quote && quote !== line ? line.indexOf(quote) : -1;
  return (
    <div className="fp-thread">
      {n != null ? <span className="nx-n" aria-hidden="true">{n}</span> : <Icon name="description" size={18} />}
      <q dir="auto">
        {i >= 0 ? <>{line.slice(0, i)}<mark>{quote}</mark>{line.slice(i + quote.length)}</> : line}
      </q>
    </div>
  );
}

function DateFields({ row, onChange, c, withKind = true }: { row: { title: string; kind: string; date: string; time: string }; onChange: (patch: Partial<{ title: string; kind: FamilyPlanKind; date: string; time: string }>) => void; c: FamilyPlanCopy; withKind?: boolean }) {
  const id = React.useId();
  return (
    <div className="fp-col" style={{ gap: 10 }}>
      <label className="fp-field" htmlFor={`${id}-t`}>
        {c.fieldName}
        <input id={`${id}-t`} dir="auto" value={row.title} maxLength={120} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      {withKind && (
        <label className="fp-field" htmlFor={`${id}-k`}>
          {c.fieldKind}
          <select id={`${id}-k`} value={row.kind === "note" ? "event" : row.kind} onChange={(e) => onChange({ kind: e.target.value as FamilyPlanKind })}>
            {FAMILY_PLAN_KINDS.map((k) => <option key={k} value={k}>{c.kinds[k]}</option>)}
          </select>
        </label>
      )}
      <div className="fp-fields">
        <label className="fp-field" htmlFor={`${id}-d`}>
          {c.fieldDay}
          <input id={`${id}-d`} type="date" value={row.date} onChange={(e) => onChange({ date: e.target.value })} />
        </label>
        <label className="fp-field" htmlFor={`${id}-h`}>
          {c.fieldTime}
          <input id={`${id}-h`} type="time" value={row.time} aria-describedby={`${id}-hh`} onChange={(e) => onChange({ time: e.target.value })} />
        </label>
      </div>
      <span id={`${id}-hh`} className="small">{c.fieldTimeHint}</span>
    </div>
  );
}

/** A match is a question for the parent. Never apply the first of several plausible dates. */
export function DateComparison({ match, row, plan, lang, c, onKeepBoth, onApplied, onHeld, onSkip, onEdit, fromBatch = false }: {
  match: Extract<MatchResult, { kind: "change" }>;
  row: ReviewKeep & { quote?: string };
  plan: FamilyPlanApi;
  lang: Lang;
  c: FamilyPlanCopy;
  onKeepBoth: () => void;
  onApplied: () => void;
  onHeld?: () => void;
  onSkip?: () => void;
  onEdit?: () => void;
  fromBatch?: boolean;
}) {
  const name = React.useId();
  const candidates = match.candidates ?? [match.existing];
  const choose = !fromBatch && candidates.length > 1;
  const [picked, setPicked] = useState<Pick<FamilyPlanDate, "id" | "version"> | null>(null);
  const target = fromBatch ? null : choose ? candidates.find((d) => d.id === picked?.id && d.version === picked.version) : match.existing;
  const who = target && reaskedAdult(target, plan.me.uid);
  const label = who && adultLabel(who, plan.me.uid, c);
  const change = { title: row.title, kind: row.kind, date: row.date, time: row.time || undefined, sourceLine: row.sourceLine };
  const apply = async () => {
    if (!target || target.pendingChange) return;
    const note = who ? c.notePrefill(row.title, whenLabel(change, lang)) : "";
    if (await plan.change(target.id, change, note, target.version)) onApplied();
  };
  return (
    <div className="fp-col" style={{ gap: 8 }} data-testid="family-review-change">
      <div className="fp-col" style={{ gap: 6 }} role={choose ? "radiogroup" : "group"} aria-label={choose ? c.reviewChoose : c.reviewChange}>
        <b className="small">{fromBatch ? c.reviewEarlier : choose ? c.reviewChoose : c.reviewSaved}</b>
        {candidates.map((item) => (
          <div className="fp-col" key={item.id} style={{ gap: 4 }}>
            <label className="fp-check">
              {choose && <input type="radio" name={name} checked={target?.id === item.id} onChange={() => setPicked(reviewed(item))} />}
              <span><bdi>{item.title}</bdi> · {whenLabel(item, lang)}</span>
            </label>
            {item.sourceLine && <ThreadLine line={item.sourceLine} quote={item.sourceLine} />}
          </div>
        ))}
      </div>
      {row.sourceLine && <>
        <b className="small">{c.reviewIncoming}</b>
        <ThreadLine n={row.sourceLineNo} line={row.sourceLine} quote={row.quote ?? row.sourceLine} />
      </>}
      {target && <span className="small">{target.pendingChange ? c.reviewWaiting : label ? c.reviewIfApply(label) : c.reviewIfApplyNobody}</span>}
      <div className="fp-actions">
        {!fromBatch && (
          <button type="button" className="btn primary sm grow" data-testid="family-review-apply" disabled={plan.busy || !target || !!target.pendingChange} onClick={() => void apply()}>
            {label ? c.reviewApplyAsk(label) : c.reviewApply}
          </button>
        )}
        <button type="button" className="btn ghost sm" data-testid="family-review-keep-both" disabled={plan.busy} onClick={onKeepBoth}>{c.reviewKeepBoth}</button>
        {onEdit && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={onEdit}>{c.reviewEdit}</button>}
        {onHeld && !fromBatch && (
          <button type="button" className="btn ghost sm" disabled={plan.busy || !target || !!target.pendingChange} onClick={async () => {
            if (target && await plan.hold(target.id, change, target.version)) onHeld();
          }}>{c.reviewLater}</button>
        )}
        {onSkip && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={onSkip}>{c.reviewSkip}</button>}
      </div>
    </div>
  );
}

/** "Add a school message": paste → Arbor's draft → the parent keeps, edits or drops each item. */
export function ReviewSheet({ open, onClose, plan, childName, otherChildNames, lang, c, onSafety, inbound = null, inline = false, onDraft, intakeCurrent }: {
  intakeCurrent?: () => boolean;
  open: boolean; onClose: () => void; plan: FamilyPlanApi; childName?: string;
  /** A2-13: the household's other children, hidden from the model too. */
  otherChildNames?: readonly string[]; lang: Lang; c: FamilyPlanCopy; onSafety: () => void;
  /** FAMILY-04 (AB-Family-D): desk reviews the read inline on the inbox, in pencil, instead of a dialog. */
  inline?: boolean;
  /** The items in pencil (what would join if kept), for the inbox's "Where it lands" strip. */
  onDraft?: (items: { id: string; title: string; date: string; time?: string }[]) => void;
  /** H26 / H30: words shared from a chat app or heard by the voice assistant. The sheet opens with
   *  them as they came in. Only a parent can request extraction or keep a date. */
  inbound?: { text: string; via: "share" | "voice"; at: number } | null;
}) {
  const disclosureId = React.useId();
  const [text, setText] = useState("");
  const [entry, setEntry] = useState<"paste" | "listen" | "voice" | "emailPaste" | "email">("paste");
  const v = voiceCopy[lang];
  const voiceDraft = entry === "voice";
  const emailDraft = entry === "email";
  const selectDates = !!inbound || voiceDraft || emailDraft;
  const intakeAllowed = !!intakeCurrent?.();
  // The extraction route caps each line separately. Don't silently drop the end of a spoken note.
  const lines = selectDates ? text.split(/\r?\n/).filter(line => line.trim()) : [];
  const tooLong = selectDates && (text.length > 4000 || lines.length > 60 || lines.some(line => line.length > 400));
  const field = useRef<HTMLTextAreaElement>(null);
  const voiceButton = useRef<HTMLButtonElement>(null);
  const emailButton = useRef<HTMLButtonElement>(null);
  const activeRead = useRef<AbortController | null>(null);
  React.useLayoutEffect(() => () => activeRead.current?.abort(), [open, intakeAllowed]);
  const textNow = useRef(text);
  textNow.current = text;
  const [photoBusy, setPhotoBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ at: "paste" });
  const [choices, setChoices] = useState<ReviewChoice[]>([]);
  const rows = reviewMessage(choices, plan.all, plan.childrenForTitle);
  const [editing, setEditing] = useState<string | null>(null);
  // H05 "Edit first": every kept row opens its fields at once.
  const [editAll, setEditAll] = useState(false);
  const [prepFor, setPrepFor] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open || !intakeAllowed) {
      setEntry("paste");
      setText("");
      setChoices([]);
      setEditing(null);
      setEditAll(false);
      setPrepFor({});
      setPhase({ at: "paste" });
    }
  }, [open, intakeAllowed]);
  // H26: a link supplies text, never permission to make a metered AI request.
  const inboundAt = open && intakeAllowed && inbound ? inbound.at : null;
  useEffect(() => {
    if (inboundAt != null && inbound) setText(inbound.text);
  }, [inboundAt]);

  const read = async () => {
    const words = text;
    if (!words.trim() || !intakeCurrent?.() || tooLong || phase.at === "reading") return;
    activeRead.current?.abort();
    const request = activeRead.current = new AbortController();
    const beforeDispatch = () => {
      if (!intakeCurrent()) throw new Error("family_plan_scope_changed");
    };
    if (typeof navigator !== "undefined" && navigator.onLine === false) { setPhase({ at: "error", message: c.reviewOffline }); return; }
    setPhase({ at: "reading" });
    try {
      const result = await api.extractFamilyPlan({ text: words, language: lang, today: dayKey(new Date()), ...(childName ? { childName } : {}), ...(otherChildNames?.length ? { otherChildNames: [...otherChildNames] } : {}) }, request.signal, beforeDispatch);
      if (request.signal.aborted || !intakeCurrent()) return;
      const drafts = result.items.map((it) => ({ ...it, keep: !selectDates && it.kind !== "note" && isDay(it.date) }));
      const next = reviewMessage(drafts, plan.all, plan.childrenForTitle);
      setChoices(drafts);
      setPhase({ at: "review", lineCount: result.lineCount });
      track("family_plan_message_read", { found: next.length, dated: next.filter((r) => isDay(r.date)).length, duplicates: next.filter((r) => r.match.kind === "duplicate").length, changes: next.filter((r) => r.match.kind === "change").length });
    } catch (e) {
      if (request.signal.aborted) return;
      if (e instanceof EscalationRequiredError) { setPhase({ at: "error", message: c.reviewCrisis, crisis: true }); return; }
      const message = e instanceof PaywallError && e.feature === "trial_ended" ? c.reviewTrialEnded
        : e instanceof PaywallError ? c.reviewQuota
        : e instanceof ApiError && e.status === 429 ? c.reviewQuota
        : e instanceof ApiError && e.status === 422 ? c.reviewBlocked
        : c.reviewError;
      setPhase({ at: "error", message });
    }
  };

  const patch = (id: string, p: Partial<ReviewChoice>) => setChoices((rs) => rs.map((r) => {
    if (r.id !== id || r.outcome) return r;
    const next = { ...r, ...p };
    if (p.date !== undefined || p.time !== undefined || p.title !== undefined || p.kind !== undefined) {
      if (p.date !== undefined && isDay(p.date) && r.kind === "note") next.kind = "event";
      // An edit can resolve a match, or create a different one. Ask again for the new details.
      next.keepBoth = undefined;
      if (!selectDates) next.keep = true;
    }
    return next;
  }));

  const toAdd = rows.filter((r) => r.include);
  const undecided = rows.some((r) => r.match.kind === "change" && r.keep && !r.include);
  const resolved = rows.some((r) => r.outcome);
  // Only preview dates that will actually join the plan.
  const draftKey = JSON.stringify(phase.at === "review" && open
    ? toAdd.map(({ id, title, date, time }) => ({ id, title, date, time: time || undefined })) : []);
  useEffect(() => {
    onDraft?.(JSON.parse(draftKey));
  }, [draftKey, onDraft]);
  const dated = rows.filter((r) => r.kind !== "note");
  const notes = rows.filter((r) => r.kind === "note");
  const prepTargets = toAdd;
  const dupCount = rows.filter((r) => r.match.kind === "duplicate").length;

  const add = async () => {
    if (undecided || !intakeCurrent?.() || plan.busy) return;
    if (!toAdd.length) { onClose(); return; }
    const keep = toAdd.map((r) => ({
      ...toKeep(r),
      prep: notes.filter((n) => prepFor[n.id] === r.id).map((n) => n.title),
    }));
    const res = await plan.addDates(keep, "message", voiceDraft ? "voice" : emailDraft ? "email" : inbound?.via);
    if (res.added === keep.length) onClose();
  };

  const newCount = toAdd.length;
  // AB-Family-D: the message as Arbor numbered it (server messageLines: the non-empty lines), each marked with its items.
  const msgLines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean)
    .map((line, i) => ({ line, items: rows.map((r, j) => (r.line === i + 1 ? j + 1 : 0)).filter(Boolean) }));
  const stateOfRow = (r: ReviewRow) => (r.match.kind === "duplicate" ? (r.fromBatch ? c.reviewInMessage : c.sugMerged) : r.kind === "note" ? c.sugWith : !r.keep ? c.reviewNotKept : itemKindLabel(r) === "date" ? c.sugNeeds : c.sugPlain);
  const needCount = toAdd.filter((r) => itemKindLabel(r) === "date").length;
  const reviewText = (words: string, source: "voice" | "email") => {
    if (!intakeCurrent?.()) return;
    setText(words);
    setEntry(source);
    requestAnimationFrame(() => field.current?.focus());
  };
  const body = !intakeAllowed && (entry !== "paste" || phase.at !== "paste" || inbound) ? (
    <div className="fp-col"><p role="status" className="small">{v.scope}</p>
      <button type="button" className="btn ghost" onClick={onClose}>{c.reviewNotNow}</button>
    </div>
  ) : entry === "listen" && intakeCurrent ? (
    <VoiceNote key={lang} lang={lang} current={intakeCurrent}
      onCancel={() => { setEntry("paste"); requestAnimationFrame(() => voiceButton.current?.focus()); }}
      onText={words => reviewText(words, "voice")} />
  ) : entry === "emailPaste" ? (
    <SchoolEmail lang={lang} onText={words => reviewText(words, "email")}
      onCancel={() => { setEntry("paste"); requestAnimationFrame(() => emailButton.current?.focus()); }} />
  ) : (
    <>
      {(phase.at === "paste" || phase.at === "reading" || phase.at === "error") && (
        <>
          <label className="fp-field" htmlFor="fp-message">
            {emailDraft ? v.emailText : voiceDraft ? c.inboundLabel.voice : inbound ? c.inboundLabel[inbound.via] : c.reviewPaste}
            <textarea ref={field} id="fp-message" dir="auto" rows={5} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} disabled={!intakeAllowed || phase.at === "reading"} aria-describedby={`${disclosureId} fp-message-hint`} autoComplete="off" spellCheck={false} />
          </label>
          {/* H09 / B-GA-11: every way in uses the same text-only AI read. */}
          <AiDisclosureLine language={lang} id={disclosureId} />
          <span id="fp-message-hint" className="small">{!intakeAllowed ? v.scope : selectDates ? v.review : c.reviewPasteHint}</span>
          {tooLong && <p className="fp-err" role="alert">{v.long}</p>}
          {!selectDates && !text && intakeAllowed && (
            <div className="fp-actions">
              <button ref={voiceButton} aria-describedby={disclosureId} type="button" className="btn ghost sm" data-testid="family-voice-open"
                disabled={photoBusy || phase.at === "reading"} onClick={() => { setPhase({ at: "paste" }); setEntry("listen"); }}>
                <Icon name="mic" size={18} />{c.mediumVoice}
              </button>
              <button ref={emailButton} aria-describedby={disclosureId} type="button" className="btn ghost sm" data-testid="family-email-open"
                disabled={photoBusy || phase.at === "reading"} onClick={() => { setPhase({ at: "paste" }); setEntry("emailPaste"); }}>
                <Icon name="mail" size={18} />{v.email}
              </button>
            </div>
          )}
          {/* H05 (ADR 0008): a note's photo or screenshot, read on this device into the box above; the parent checks it, then Read. */}
          {!selectDates && <NotePhotoButton lang={lang} disabled={!intakeAllowed || phase.at === "reading"} onBusy={setPhotoBusy} onText={(words) => { const cut = readTextCut(textNow.current, words); setText((cur) => withReadText(cur, words)); if (phase.at === "error") setPhase({ at: "paste" }); return cut; }} />}
          {phase.at === "error" && phase.crisis && <UrgentSupport testId="family-plan-urgent-support" className="fp-col" requestLang={lang} lead={c.reviewCrisis} onSafety={() => { onClose(); onSafety(); }} />}
          {phase.at === "error" && !phase.crisis && <p role="alert" className="fp-err">{phase.message}</p>}
          <div className="fp-actions">
            <button type="button" className="btn primary" disabled={!intakeAllowed || !text.trim() || tooLong || phase.at === "reading" || photoBusy} aria-describedby={disclosureId} onClick={() => void read()}>
              {phase.at === "reading" ? c.reviewReading : c.reviewRead}
            </button>
            <button type="button" className="btn ghost" onClick={onClose}>{c.reviewNotNow}</button>
          </div>
          {phase.at === "reading" && <p role="status" className="small">{c.reviewReading}</p>}
        </>
      )}

      {phase.at === "review" && (
        <>
          {/* FA-Review: the message's head — how many things, the figures, then "tick what joins the plan". */}
          {rows.length ? (
            <div className="fp-col" style={{ gap: 8 }}>
              <span className="fw-hd fi-kick">{emailDraft ? c.mediumEmail : c.pendingFrom(inbound?.via === "share" ? "shared" : voiceDraft || inbound?.via === "voice" ? "voice" : "pasted")}{dupCount > 0 ? ` · ${c.reviewSummary(newCount, dupCount)}` : ""}</span>
              <h3 className={inline ? "fi-head" : "title"} style={inline ? undefined : { fontSize: "var(--fs-h3)", lineHeight: 1.15 }}>{inline && newCount ? c.readHead(newCount, needCount) : c.reviewThings(rows.length)}</h3>
              <p className="fp-visually-hidden" role="status">{c.reviewFound(dated.length, notes.length)}</p>
            </div>
          ) : <p className="h3" role="status">{c.reviewNothing}</p>}
          <div className={inline && msgLines.length ? "fi-split" : "fp-col"} style={inline && msgLines.length ? undefined : { gap: 10 }}>
          {inline && msgLines.length > 0 && (
            <>
              <MessagePane title={c.readYourMessage} lines={msgLines} />
              <span className="fi-arrow" aria-hidden="true"><Icon name="arrow_forward" size={22} className="rtl:-scale-x-100" /><small>{c.arborReadIt}</small></span>
            </>
          )}
          <div className="fp-col" style={{ gap: 8, minWidth: 0 }}>
          {selectDates && rows.length > 0 && <p className="small">{v.choose}</p>}
          {rows.map((r, j) => {
            const isDup = r.match.kind === "duplicate";
            const isChange = r.match.kind === "change" && r.keep && !r.include;
            // AB-Family-D / AB-Family-Phone 2: each item one compact dashed row in pencil; its fields open on Edit.
            if (!isChange && !r.outcome && editing !== r.id && !(editAll && r.kind !== "note" && !isDup)) {
              const when = !isDay(r.date) ? c.reviewNoDate : r.kind === "deadline" ? c.dueOn(whenLabel({ date: r.date, time: r.time || undefined }, lang)) : whenLabel({ date: r.date, time: r.time || undefined }, lang);
              return (
                <div key={r.id} className={`fi-item pencil${isDup ? " merged" : ""}`} data-kind={itemKindLabel(r)} data-testid="family-review-row">
                  <span className="nx-n" aria-hidden="true">{j + 1}</span>
                  <span className="k">{c.kindLabel[itemKindLabel(r)]}</span>
                  <span className="w">
                    <b dir="auto">{r.title}</b>
                    <span>{when}{itemKindLabel(r) === "pay" && !isDup ? ` · ${c.payNote}` : ""}</span>
                    {!inline && <q dir="auto" className="fi-q">{selectDates ? r.sourceLine : r.quote || r.sourceLine}</q>}
                    {selectDates && !isDup && keepable(r) && (
                      <label className="fp-check">
                        <input type="checkbox" checked={r.keep} aria-label={c.reviewAddToPlan + " · " + r.title}
                          onChange={(e) => patch(r.id, { keep: e.target.checked })} />
                        {c.reviewAddToPlan}
                      </label>
                    )}
                  </span>
                  <span className="st">
                    <span className="small fi-sug">{stateOfRow(r)}</span>
                    <button type="button" className="fw-open" onClick={() => setEditing(r.id)} aria-label={`${c.reviewEdit}: ${r.title}`}>{c.reviewEdit}</button>
                  </span>
                </div>
              );
            }
            return (
              <article key={r.id} className={`fp-row ${r.kind === "note" ? "nx-found nod" : "draft"}${isDup ? " dup" : ""}`} style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14 }} aria-label={r.title}>
                <div className="line between" style={{ gap: 8, flexWrap: "wrap" }}>
                  <PencilChip>{isChange ? c.reviewChange : c.reviewDraft}</PencilChip>
                  {/* H05: the display label (Date / Bring / Pay / Form / Due), derived on the device, never stored. */}
                  <span className="nx-tag" data-kind={itemKindLabel(r)}>{c.kindLabel[itemKindLabel(r)]}</span>
                </div>
                <div className="line" style={{ gap: 12, alignItems: "center" }}>
                  {isDay(r.date)
                    ? <Token kind="date" state="ai" size="lg" label={`${r.title}, ${whenLabel({ date: r.date, time: r.time || undefined }, lang)}`}>{dayNum(r.date)}</Token>
                    : <span className="gi" aria-hidden="true"><Icon name="description" size={18} /></span>}
                  <div className="fp-col grow" style={{ gap: 2, minWidth: 0 }}>
                    <b dir="auto" style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: "var(--fs-lede)", lineHeight: 1.2 }}>{r.title}</b>
                    <span className="small">{!isDay(r.date) ? c.reviewNoDate : r.kind === "deadline" ? c.dueOn(whenLabel({ date: r.date, time: r.time || undefined }, lang)) : r.kind === "join" ? `${whenLabel({ date: r.date, time: r.time || undefined }, lang)} · ${c.kinds.join.toLowerCase()}` : whenLabel({ date: r.date, time: r.time || undefined }, lang)}</span>
                  </div>
                </div>
                {isChange && r.match.kind === "change" && keepable(r) ? (
                  <DateComparison
                    key={`${r.title}|${r.date}|${r.time}|${r.kind}`} row={{ ...toKeep(r), quote: r.quote }}
                    match={r.match} fromBatch={r.fromBatch} plan={plan} lang={lang} c={c}
                    onApplied={() => patch(r.id, { outcome: "applied" })}
                    onHeld={() => patch(r.id, { outcome: "held" })}
                    onSkip={() => patch(r.id, { keep: false })}
                    onEdit={editing === r.id || editAll ? undefined : () => setEditing(r.id)}
                    onKeepBoth={() => {
                      if (r.match.kind === "change") patch(r.id, { keep: true, keepBoth: reviewed(r.match.existing) });
                    }}
                  />
                ) : <ThreadLine n={r.line} line={r.sourceLine} quote={r.quote} />}
                {isDup && <p className="small" role="note">{r.fromBatch ? c.reviewInMessage : c.reviewMerged}</p>}
                {itemKindLabel(r) === "pay" && !isDup && <p className="small">{c.payNote}</p>}
                {r.outcome && <p className="small" role="status">{r.outcome === "held" ? c.receipt.held(1) : c.receipt.changed(1)}</p>}
                {!r.outcome && (editing === r.id || (editAll && r.kind !== "note" && !isDup)) && (
                  <DateFields row={r} c={c} onChange={(p) => patch(r.id, p)} />
                )}
                {(isDup || isChange) && editing === r.id && <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}>{c.reviewDone}</button>}
                {!isChange && !r.outcome && !isDup && r.kind !== "note" && (
                  <div className="line between" style={{ gap: 8 }}>
                    <label className="fp-check">
                      <input type="checkbox" checked={r.keep} disabled={!keepable(r)} onChange={(e) => patch(r.id, { keep: e.target.checked })} />
                      {c.reviewAddToPlan}
                    </label>
                    <button type="button" className="btn ghost sm" aria-expanded={editing === r.id} onClick={() => setEditing(editing === r.id ? null : r.id)}>{editing === r.id ? c.reviewDone : c.reviewEdit}</button>
                  </div>
                )}
                {r.kind === "note" && (
                  <div className="fp-col" style={{ gap: 8 }}>
                    {prepTargets.length > 0 && (
                      <label className="fp-field">
                        {c.reviewKeepAsPrep}
                        <select value={prepFor[r.id] ?? ""} onChange={(e) => setPrepFor((m) => ({ ...m, [r.id]: e.target.value }))}>
                          <option value="">{c.reviewNotNow}</option>
                          {prepTargets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                        </select>
                      </label>
                    )}
                    <button type="button" className="btn ghost sm" style={{ alignSelf: "flex-start" }} aria-expanded={editing === r.id} onClick={() => { setEditing(editing === r.id ? null : r.id); }}>{c.reviewAddADate}</button>
                  </div>
                )}
              </article>
            );
          })}
          </div>
          </div>
          {!selectDates && rows.length > 0 && <p className="small" style={{ color: "var(--ink)" }}>{c.pendingNote} {c.keepsTitle}; {c.keepsSub.charAt(0).toLocaleLowerCase() + c.keepsSub.slice(1)}</p>}
          {plan.error && <p role="alert" className="fp-err">{c.saveError}</p>}
          {undecided && <p className="small" role="status">{c.reviewDecide}</p>}
          <div className="fp-actions">
            <button type="button" className="btn primary grow" disabled={undecided || (!toAdd.length && !resolved) || plan.busy} onClick={() => void add()}>{toAdd.length ? c.reviewKeepN(toAdd.length) : c.reviewDone}</button>
            {!resolved && <button type="button" className="btn ghost" disabled={plan.busy} onClick={() => {
              setChoices([]); setEditing(null); setEditAll(false); setPrepFor({}); setPhase({ at: "paste" });
              requestAnimationFrame(() => field.current?.focus());
            }}>{voiceDraft ? v.edit : v.editText}</button>}
            {dated.length > 0 && <button type="button" className="btn ghost" aria-pressed={editAll} onClick={() => setEditAll((v) => !v)}>{editAll ? c.reviewDone : c.reviewEditFirst}</button>}
            <button type="button" className="btn ghost" onClick={onClose}>{c.reviewNotNow}</button>
          </div>
        </>
      )}
    </>
  );
  if (inline) {
    if (!open) return null;
    return (
      <div className="fi-read pencil" data-testid="family-inbox-pending" role="region" aria-label={c.reviewTitle}>
        {phase.at !== "review" && <h2 className="fi-head" style={{ fontSize: "var(--fs-h3)" }}>{c.reviewTitle}</h2>}
        {body}
      </div>
    );
  }
  return (
    <FpDialog open={open} onClose={onClose} title={c.reviewTitle} wide>
      {body}
    </FpDialog>
  );
}

/** "Add a date": typed by hand, no Arbor reading; the same duplicate check. */
export function AddDateSheet({ open, onClose, plan, lang, c }: { open: boolean; onClose: () => void; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy }) {
  const blank = useMemo(() => ({ title: "", kind: "event" as FamilyPlanKind, date: dayKey(new Date()), time: "" }), [open]);
  const [row, setRow] = useState(blank);
  useEffect(() => setRow(blank), [blank]);
  const valid = row.title.trim() && isDay(row.date) && (!row.time || isTime(row.time));
  const input = { ...row, time: row.time || undefined };
  const match = valid ? matchDraft({ ...input, childIds: plan.childrenForTitle(row.title) }, plan.all) : { kind: "new" as const };
  const save = async () => {
    if (!valid || match.kind === "duplicate") return;
    const keepBoth = match.kind === "change" ? reviewed(match.existing) : undefined;
    const res = await plan.addDates([{ ...input, keepBoth }], "manual");
    if (res.added) onClose();
  };
  return (
    <FpDialog open={open} onClose={onClose} title={c.manualTitle}>
      <DateFields row={row} c={c} onChange={(p) => setRow((r) => ({ ...r, ...p }))} />
      {match.kind === "duplicate" && <p className="small" role="note">{c.reviewDuplicate}</p>}
      {match.kind === "change" && (
        <DateComparison key={`${row.title}|${row.date}|${row.time}|${row.kind}`} match={match} row={input}
          plan={plan} lang={lang} c={c} onApplied={onClose} onKeepBoth={() => void save()} />
      )}
      {plan.error && <p role="alert" className="fp-err">{c.saveError}</p>}
      <div className="fp-actions">
        {match.kind !== "change" && <button type="button" className="btn primary grow" disabled={!valid || match.kind === "duplicate" || plan.busy} onClick={() => void save()}>{c.save}</button>}
        <button type="button" className="btn ghost" onClick={onClose}>{c.cancel}</button>
      </div>
    </FpDialog>
  );
}

export { DateFields };
