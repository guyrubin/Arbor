/** H09 (Arbor 2.0) "Help me with my family": a plan before any questions, one
 * account after. ON since Release 2 (familyFirstEnabled; B-GA-08/09, G-EVAL,
 * G-HE and G-PRIV lifted 2 Dec 2026).
 *
 *  1. Share — the parent pastes a message from school or the class chat. The
 *     existing extract endpoint reads it (auth required: sign-in stays first,
 *     the gated safe default). A crisis screen answer (409) shows UrgentSupport.
 *  2. Suggested · not saved — each item quotes its line (ThreadLine). Any row
 *     is changed in place (title, day, time, or removed); "Change something
 *     first" opens the first one. Nothing is written before a child exists:
 *     the kept rows are held on the first-run draft, which is written with
 *     the child, so a reload after the child exists keeps them (Release 2).
 *  3. Who are these for? — a first name and a birthday (the same fields and
 *     consent as the child path) create the first child; then the kept rows are
 *     written to that child's existing `familyPlanDates` (no household model,
 *     collection or migration — that waits for the gate), and an optional
 *     co-parent invite goes through the existing co_parent share.
 *  4. The first plan — completion lands on #/family-plan.
 *
 * A school-note photo (D4: read on the device, then discarded) needs on-device
 * OCR, which does not exist: text only. No briefing scheduler: no 20:00 offer. */
import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { api, EscalationRequiredError } from "../../lib/api";
import { createDate, dayKey, isDay, isTime, type FamilyPlanDate, type FamilyPlanKind } from "../../lib/familyPlan/model";
import type { FamilyPlanExtractItem } from "../../lib/familyPlan/draft";
import { useChildCollection } from "../../hooks/useChildCollection";
import { validAbout, type FirstRunController, type FirstRunState } from "../../lib/onboardingFirstRun";
import { ThreadLine } from "../familyPlan/ReviewSheet";
import { whenLabel } from "../familyPlan/format";
import AiDisclosureLine from "../companion/AiDisclosureLine";
import { UrgentSupport } from "../safety/UrgentSupport";
import { PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";

export type FamilyPhase = "share" | "review" | "names" | "saving";
export const FAMILY_PHASE_STEP: Record<FamilyPhase, 1 | 2 | 3 | 4> = { share: 1, review: 2, names: 3, saving: 4 };

/** A found item that can join a plan: dated, with a title and a valid time. */
export const keepableItem = (item: FamilyPlanExtractItem): boolean =>
  item.kind !== "note" && isDay(item.date) && (!item.time || isTime(item.time)) && item.title.trim().length > 0;

/** The held rows → the first child's plan dates (pure; byUid is the owner).
 *  `readAt` is the moment the message was read: ids derive from it once per
 *  read, so a retry after a partial write overwrites the same rows. */
export function familyDates(items: readonly FamilyPlanExtractItem[], byUid: string, now: Date, newId: (i: number) => string, readAt = now.getTime()): FamilyPlanDate[] {
  const messageId = `msg-${readAt.toString(36)}`;
  return items.filter(keepableItem).map((item, i) => createDate({ id: newId(i), kind: item.kind as FamilyPlanKind, title: item.title, date: item.date,
    time: item.time || undefined, sourceLine: item.sourceLine, sourceLineNo: item.line, messageId, origin: "message" }, byUid, now.toISOString()));
}

/** After the first child exists: write the held rows to its plan, send the
 * optional co-parent invite, then complete. Resolves "invite-failed" — and does
 * NOT complete — when only the invite did not go, so the parent sees it on this
 * step (the plan is kept; a retry rewrites the same rows). Throws when a date
 * was not written (the caller stays on the names step; nothing is completed). */
export async function saveFamilyOpening(input: {
  items: readonly FamilyPlanExtractItem[]; uid: string; childId: string; childName: string; invite: string; now: Date;
  /** When the message was read (stable row ids per read). */
  readAt: number;
  upsert: (row: FamilyPlanDate) => Promise<void>;
  createShare: (payload: { childId: string; childName?: string; recipientEmail: string; role: "co_parent" }) => Promise<unknown>;
  finish: () => Promise<void>;
}): Promise<"saved" | "invite-failed"> {
  const rows = familyDates(input.items, input.uid, input.now, i => `fp-${input.readAt.toString(36)}-${i}`, input.readAt);
  for (const row of rows) await input.upsert(row);
  const email = input.invite.trim();
  if (email) {
    try { await input.createShare({ childId: input.childId, childName: input.childName, recipientEmail: email, role: "co_parent" }); }
    catch { return "invite-failed"; }
  }
  await input.finish();
  return "saved";
}

/** H09 (Release 2): one row changed in place; the rest of the list is untouched. */
export function editHeldItem(items: readonly FamilyPlanExtractItem[], id: string, patch: Partial<Pick<FamilyPlanExtractItem, "title" | "date" | "time">> | null): FamilyPlanExtractItem[] {
  return patch === null ? items.filter(item => item.id !== id) : items.map(item => item.id === id ? { ...item, ...patch } : item);
}

/** H09 (Release 2): the review row's in-place editor. "Done" closes it only
 *  while the row can join the plan (a title, a real day, a valid time). */
function RowEditor({ item, onChange, onRemove, onDone }: { item: FamilyPlanExtractItem; onChange: (patch: Partial<Pick<FamilyPlanExtractItem, "title" | "date" | "time">>) => void; onRemove: () => void; onDone: () => void }) {
  const { t } = useLanguage();
  const base = `family-row-${item.id}`;
  return <div className="first-run-row-edit" data-testid="family-opening-row-edit">
    <label className="first-run-field" htmlFor={`${base}-title`}>{t("fp.open.edit.title")}
      <input id={`${base}-title`} type="text" dir="auto" maxLength={120} value={item.title} onChange={e => onChange({ title: e.target.value })} /></label>
    <div className="first-run-row-edit-when">
      <label className="first-run-field" htmlFor={`${base}-date`}>{t("fp.open.edit.date")}
        <input id={`${base}-date`} type="date" value={item.date} onChange={e => onChange({ date: e.target.value })} /></label>
      <label className="first-run-field" htmlFor={`${base}-time`}>{t("fp.open.edit.time")}
        <input id={`${base}-time`} type="time" value={item.time} onChange={e => onChange({ time: e.target.value })} /></label>
    </div>
    <div className="first-run-footer-pair">
      <button type="button" className="first-run-secondary" disabled={!keepableItem(item)} onClick={onDone}>{t("fp.open.edit.done")}</button>
      <button type="button" className="first-run-text" onClick={onRemove}>{t("fp.open.edit.remove")}</button>
    </div>
  </div>;
}

export function FamilyOpening({ state, controller, uid, fields, phase, onPhase }: {
  state: FirstRunState; controller: Pick<FirstRunController, "next" | "finishFamily" | "snapshot" | "holdFamily">; uid: string;
  /** The child path's own name, birthday, languages and consent fields. */
  fields: React.ReactNode;
  phase: FamilyPhase; onPhase: (phase: FamilyPhase) => void;
}) {
  const { t, uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const [crisis, setCrisis] = useState(false);
  const [failed, setFailed] = useState(false);
  // A reload after the child exists resumes with the rows held on the draft.
  const [items, setItems] = useState<FamilyPlanExtractItem[]>(() => state.worry.family?.items ?? []);
  const [editing, setEditing] = useState<string | null>(null);
  const [invite, setInvite] = useState("");
  /** The address whose invite did not go: unchanged, the next save skips it. */
  const [inviteFailed, setInviteFailed] = useState<string | null>(null);
  const [readAt, setReadAt] = useState(() => state.worry.family?.readAt ?? 0);
  // The literal name keeps the CHILD_SUBCOLLECTIONS sink scan exact (FAMILY_PLAN_COLLECTION).
  const dates = useChildCollection<FamilyPlanDate>(state.childId ?? "", "familyPlanDates");
  const saving = useRef(false);
  const kept = items.filter(keepableItem);

  const read = async () => {
    if (!text.trim() || reading) return;
    setReading(true); setFailed(false); setCrisis(false);
    try {
      const result = await api.extractFamilyPlan({ text, language: lang, today: dayKey(new Date()) });
      setItems(result.items.filter(keepableItem)); setEditing(null); setReadAt(Date.now()); onPhase("review");
    } catch (error) {
      if (error instanceof EscalationRequiredError) setCrisis(true); else setFailed(true);
    } finally { setReading(false); }
  };

  // Once the first child exists, write the held rows, invite, then complete.
  useEffect(() => {
    if (phase !== "saving" || !state.childId || !dates.loaded || dates.error || saving.current) return;
    saving.current = true;
    const skipInvite = inviteFailed !== null && invite.trim() === inviteFailed;
    void saveFamilyOpening({ items: kept, uid, childId: state.childId, childName: state.name.trim(), invite: skipInvite ? "" : invite, now: new Date(), readAt: readAt || Date.now(),
      upsert: row => dates.upsert(row), createShare: payload => api.createShare(payload), finish: () => controller.finishFamily() })
      .then(outcome => { if (outcome === "invite-failed") { setInviteFailed(invite.trim()); saving.current = false; onPhase("names"); } })
      .catch(() => { setFailed(true); saving.current = false; onPhase("names"); });
  }, [phase, state.childId, dates.loaded, dates.error]);

  const toNames = async () => {
    if (!validAbout(state)) return;
    if (!state.childId) await controller.next();
    if (!controller.snapshot().childId) return;
    onPhase("saving");
  };

  if (phase === "share") return <section className="first-run-step" data-testid="onboarding-family" data-phase="share">
    <h1>{t("fp.open.title")}</h1>
    <p className="first-run-hint">{t("fp.open.sub")}</p>
    <label className="first-run-field">{t("fp.open.label")}
      <textarea id="family-opening-text" data-testid="family-opening-text" dir="auto" rows={6} maxLength={4000} value={text} disabled={reading}
        onChange={e => { setText(e.target.value); setCrisis(false); setFailed(false); }} /></label>
    <AiDisclosureLine language={lang} />
    <div className="first-run-looks"><h2 className="first-run-subhead">{t("fp.open.looks")}</h2>
      <ul>{(["dates", "bring", "pay", "forms"] as const).map(key => <li key={key}><Icon name={{ dates: "event", bring: "backpack", pay: "credit_card", forms: "assignment" }[key]} size={18} /><span>{t(`fp.open.look.${key}`)}</span></li>)}</ul>
      <p className="first-run-hint">{t("fp.open.quotes")}</p>
    </div>
    {crisis && <UrgentSupport testId="family-opening-urgent-support" requestLang={lang} />}
    {failed && <p role="alert" className="first-run-error">{t("fp.open.error")}</p>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" disabled={!text.trim() || reading} aria-busy={reading} onClick={() => void read()}>
      {reading ? t("fp.open.reading") : t("fp.open.read")}
    </button></div>
  </section>;

  const keepAll = () => {
    if (!kept.length || editing) return;
    controller.holdFamily({ items: kept, readAt: readAt || Date.now() });
    onPhase("names");
  };
  if (phase === "review") return <section className="first-run-step" data-testid="onboarding-family" data-phase="review">
    <PencilChip>{t("fp.open.suggested")}</PencilChip>
    <h1>{items.length === 1 ? t("fp.open.thing") : items.length ? t("fp.open.things", { n: items.length }) : t("fp.open.none")}</h1>
    {items.length > 0 && <p className="first-run-hint">{t("fp.open.tap")}</p>}
    <ul className="first-run-leaves" data-testid="family-opening-rows">
      {items.map(item => <li key={item.id} data-kind={item.kind} data-editing={editing === item.id || undefined}>
        {editing === item.id
          ? <RowEditor item={item} onChange={patch => setItems(list => editHeldItem(list, item.id, patch))}
              onRemove={() => { setItems(list => editHeldItem(list, item.id, null)); setEditing(null); }} onDone={() => setEditing(null)} />
          : <button type="button" className="first-run-leaf-body first-run-leaf-button" disabled={editing !== null} onClick={() => setEditing(item.id)}
              aria-label={t("fp.open.changeRow", { title: item.title })}>
              <span className="first-run-leaf-title" dir="auto">{item.title}</span>
              <span className="first-run-hint"><time dateTime={item.date}>{isDay(item.date) && (!item.time || isTime(item.time)) ? whenLabel({ date: item.date, time: item.time || undefined }, lang) : item.date}</time></span>
              <ThreadLine n={item.line} line={item.sourceLine} quote={item.quote} />
            </button>}
      </li>)}
    </ul>
    <div className="first-run-footer first-run-footer-pair">
      {kept.length > 0 && <button type="button" className="first-run-primary" disabled={editing !== null} onClick={keepAll}>{kept.length === 1 ? t("fp.open.keepOne") : t("fp.open.keepAll", { n: kept.length })}</button>}
      {items.length > 0
        ? editing === null && <button type="button" className="first-run-secondary first-run-wide" data-testid="family-opening-change" onClick={() => setEditing(items[0].id)}>{t("fp.open.change")}</button>
        : <button type="button" className="first-run-text" onClick={() => onPhase("share")}>{t("fp.open.another")}</button>}
    </div>
  </section>;

  return <section className="first-run-step" data-testid="onboarding-family" data-phase={phase}>
    {/* AB-Onboard-Family 3: the kept rows stay on the receipt, each with its day, with Undo all. */}
    <div className="first-run-receipt first-run-kept" role="status" data-testid="family-opening-kept">
      <p className="first-run-kept-head"><Icon name="check_circle" size={18} /><span>{t("fp.open.kept", { n: kept.length })}</span>
        {phase === "names" && <button type="button" className="first-run-link" onClick={() => { controller.holdFamily(null); onPhase("review"); }}>{t("fp.open.undo")}</button>}</p>
      <ul>{kept.map(item => <li key={item.id}><Icon name="check" size={16} /><span dir="auto">{item.title}</span><span className="first-run-kept-when">{whenLabel({ date: item.date, time: item.time || undefined }, lang)}</span></li>)}</ul>
    </div>
    <h1>{t("fp.open.who")}</h1>
    <p className="first-run-hint">{t("fp.open.whoSub")}</p>
    {fields}
    <label className="first-run-field">{t("fp.open.invite")}
      <input type="email" autoComplete="off" value={invite} maxLength={200} onChange={e => setInvite(e.target.value)} disabled={phase === "saving"} aria-describedby="family-invite-hint" /></label>
    <p id="family-invite-hint" className="first-run-hint">{t("fp.open.inviteHint")}</p>
    {failed && <p role="alert" className="first-run-error">{t("fp.open.saveError")}</p>}
    {inviteFailed !== null && <p role="status" className="first-run-hint" data-testid="family-invite-failed">{t("fp.open.inviteFailed")}</p>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" disabled={phase === "saving" || state.busy || !validAbout(state)} aria-busy={phase === "saving"} onClick={() => void toNames()}>
      {phase === "saving" ? t("fp.open.saving") : inviteFailed !== null && invite.trim() === inviteFailed ? t("fp.open.continueNoInvite") : t("fp.open.done")}
    </button></div>
  </section>;
}
