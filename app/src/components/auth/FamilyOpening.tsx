/** H09 (Arbor 2.0) "Help me with my family": a plan before any questions, one
 * account after. ON since Release 2 (familyFirstEnabled; B-GA-08/09, G-EVAL,
 * G-HE and G-PRIV lifted 2 Dec 2026).
 *
 *  1. Share — the parent pastes a message from school or the class chat. The
 *     existing extract endpoint reads it (auth required: sign-in stays first,
 *     the gated safe default). A crisis screen answer (409) shows UrgentSupport.
 *  2. Suggested · not saved — each item's phrase is marked in "Where each came from". Any row
 *     is changed in place (title, day, time, or removed); "Change something
 *     first" opens the first one. Nothing is written before a child exists:
 *     the kept rows are held on the first-run draft, which is written with
 *     the child, so a reload after the child exists keeps them (Release 2).
 *  3. Who are these for? — a first name and a birthday (the same fields and
 *     consent as the child path) create the first child; then the kept rows are
 *     written to the household's plan (A2-03, lib/scopeMigration.ts), and an optional
 *     co-parent invite goes through the existing co_parent share.
 *  4. The first plan — completion lands on #/family-plan?view=weeks (Next two weeks).
 *
 * Design gaps (AB-Onboard-Family): JOURNEY-09 — each suggested row has a date
 * column, its title and a sub line, and a status chip (Who? for a date an adult
 * joins, With it for a thing to bring, the parent's initial for a reminder);
 * the quotes move to one "Where each came from" card that highlights each used
 * phrase. JOURNEY-10 — "Who are these for?" holds name · age chips for each
 * child (+ Add), the pickup adult as a name with Invite (the email is asked in
 * the invite panel), one compact consent line for the family, and the kept
 * receipt under the cards.
 *
 * H05 S8 (ADR 0008): "Photo or screenshot" beside the message box reads a
 * school note's photo ON THIS DEVICE (lib/noteOcr) and puts its words in the
 * box for the parent to check; the photo is never uploaded or kept, and read()
 * below is unchanged (it sends only the text). No briefing scheduler: no 20:00 offer. */
import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { api, EscalationRequiredError } from "../../lib/api";
import { createDate, dayKey, isDay, isTime, type FamilyPlanDate, type FamilyPlanKind } from "../../lib/familyPlan/model";
import type { FamilyPlanExtractItem } from "../../lib/familyPlan/draft";
import { useHouseholdPlan } from "../../hooks/useFamilyPlan";
import { validAbout, type FirstRunController, type FirstRunState } from "../../lib/onboardingFirstRun";
import { whenLabel } from "../familyPlan/format";
import { itemKindLabel, type ItemKindLabel } from "../../lib/familyPlan/kindLabel";
import { ageLabelForMonths, ageMonthsFromBirthMonth } from "../../lib/childAge";
import { translate } from "../../lib/i18n";
import AiDisclosureLine from "../companion/AiDisclosureLine";
import { UrgentSupport } from "../safety/UrgentSupport";
import { PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import { NotePhotoButton, readTextCut, withReadText } from "../familyPlan/NotePhotoButton";

export type FamilyPhase = "share" | "review" | "names" | "saving";
export const FAMILY_PHASE_STEP: Record<FamilyPhase, 1 | 2 | 3 | 4> = { share: 1, review: 2, names: 3, saving: 4 };

/** A found item that can join a plan: dated, with a title and a valid time. */
export const keepableItem = (item: FamilyPlanExtractItem): boolean =>
  item.kind !== "note" && isDay(item.date) && (!item.time || isTime(item.time)) && item.title.trim().length > 0;

/** The held rows → the first child's plan dates (pure; byUid is the owner).
 *  `readAt` is the moment the message was read: ids derive from it once per
 *  read, so a retry after a partial write overwrites the same rows. */
export function familyDates(items: readonly FamilyPlanExtractItem[], byUid: string, now: Date, newId: (i: number) => string, readAt = now.getTime(), childIds?: readonly string[]): FamilyPlanDate[] {
  const messageId = `msg-${readAt.toString(36)}`;
  return items.filter(keepableItem).map((item, i) => createDate({ id: newId(i), kind: item.kind as FamilyPlanKind, title: item.title, date: item.date,
    time: item.time || undefined, sourceLine: item.sourceLine, sourceLineNo: item.line, messageId, origin: "message", ...(childIds ? { childIds } : {}) }, byUid, now.toISOString()));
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
  // A2-03: the opening has one child, so its dates are that child's (a child's erase takes them).
  const rows = familyDates(input.items, input.uid, input.now, i => `fp-${input.readAt.toString(36)}-${i}`, input.readAt, [input.childId]);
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

/** JOURNEY-09: what a found row is, for its sub line and chip (display only, never written). */
export type FoundRowKind = "join" | "bring" | ItemKindLabel;
const BRING = /\bbring\b|\bpack\b|\bwear\b|להביא|לארוז|ללבוש/i;
export function foundRowKind(item: Pick<FamilyPlanExtractItem, "kind" | "title" | "sourceLine" | "quote">): FoundRowKind {
  if (item.kind === "join") return "join";
  if (item.kind === "event" && BRING.test(`${item.title} ${item.quote}`)) return "bring";
  return itemKindLabel(item);
}
/** The chip a found row wears: Who? (an adult is needed), With it (a thing to bring), or the parent's initial (a reminder). */
export function foundRowChip(kind: FoundRowKind): "who" | "with" | "you" | null {
  return kind === "join" ? "who" : kind === "bring" ? "with" : kind === "date" ? null : "you";
}

/** JOURNEY-09: the message split into plain and highlighted runs, one mark per phrase a row used. */
export function sourceRuns(text: string, phrases: readonly string[]): { text: string; mark: boolean }[] {
  const ranges: [number, number][] = [];
  for (const phrase of phrases) {
    const p = phrase.trim();
    if (!p) continue;
    const at = text.indexOf(p);
    if (at >= 0 && !ranges.some(([a, b]) => at < b && at + p.length > a)) ranges.push([at, at + p.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const runs: { text: string; mark: boolean }[] = [];
  let i = 0;
  for (const [a, b] of ranges) {
    if (a > i) runs.push({ text: text.slice(i, a), mark: false });
    runs.push({ text: text.slice(a, b), mark: true });
    i = b;
  }
  if (i < text.length) runs.push({ text: text.slice(i), mark: false });
  return runs;
}

/** The date column: "Thu 19" / "ה׳ 19". */
function dayColumn(date: string, lang: "en" | "he"): { wd: string; d: string } | null {
  if (!isDay(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const at = new Date(y, m - 1, d);
  return { wd: new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "short" }).format(at), d: String(d) };
}

/** A child's short age for its chip: whole years from two, months before. */
export function childAgeShort(birthMonth: string, lang: "en" | "he", now = new Date()): string {
  const months = ageMonthsFromBirthMonth(birthMonth, now);
  if (months === null) return "";
  if (months < 24) return months === 1 ? translate(lang, "age.month1") : translate(lang, "age.months", { n: months });
  return ageLabelForMonths(Math.floor(months / 12) * 12, (key, vars) => translate(lang, key, vars));
}

/** JOURNEY-10: a second (third…) child, a name and a birth month only. */
export interface ExtraChild { id: string; name: string; birthMonth: string }
export const extraChildValid = (child: ExtraChild, now = new Date()): boolean => {
  const months = ageMonthsFromBirthMonth(child.birthMonth, now);
  return !!child.name.trim() && months !== null && months < 156;
};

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

export function FamilyOpening({ state, controller, uid, fields, consent, onAddChild, initial, phase, onPhase }: {
  state: FirstRunState; controller: Pick<FirstRunController, "next" | "finishFamily" | "snapshot" | "holdFamily">; uid: string;
  /** The first child's name and birthday (the compact child-path fields). */
  fields: React.ReactNode;
  /** JOURNEY-10: the family's one guardian-consent line (affirmative, recorded; gates Continue). */
  consent?: React.ReactNode;
  /** JOURNEY-10: writes one more child (after the first exists). */
  onAddChild?: (child: { name: string; birthMonth: string; languages: string[] }) => Promise<void>;
  /** The parent's initial for the reminder chip. */
  initial?: string;
  phase: FamilyPhase; onPhase: (phase: FamilyPhase) => void;
}) {
  const { t, uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const textNow = useRef(text);
  textNow.current = text;
  const [photoBusy, setPhotoBusy] = useState(false);
  const [crisis, setCrisis] = useState(false);
  const [failed, setFailed] = useState(false);
  // A reload after the child exists resumes with the rows held on the draft.
  const [items, setItems] = useState<FamilyPlanExtractItem[]>(() => state.worry.family?.items ?? []);
  const [editing, setEditing] = useState<string | null>(null);
  const [invite, setInvite] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [extras, setExtras] = useState<ExtraChild[]>([]);
  /** Which child's fields are open: "first", an extra's id, or none. */
  const [openChild, setOpenChild] = useState<string | null>("first");
  const added = useRef(new Set<string>());
  /** The address whose invite did not go: unchanged, the next save skips it. */
  const [inviteFailed, setInviteFailed] = useState<string | null>(null);
  const [readAt, setReadAt] = useState(() => state.worry.family?.readAt ?? 0);
  // A2-03: the kept dates land in the household's plan (users/{uid}/householdPlanDates).
  const dates = useHouseholdPlan(state.childId ?? "", { enabled: !!state.childId });
  const saving = useRef(false);
  const kept = items.filter(keepableItem);

  const read = async () => {
    if (!text.trim() || reading) return;
    setReading(true); setFailed(false); setCrisis(false);
    try {
      // A2-13: the children named on this screen are hidden from the model, as in the review sheet.
      const firstName = state.name.trim();
      const otherChildNames = extras.map((child) => child.name.trim()).filter(Boolean);
      const result = await api.extractFamilyPlan({ text, language: lang, today: dayKey(new Date()), ...(firstName ? { childName: firstName } : {}), ...(otherChildNames.length ? { otherChildNames } : {}) });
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

  const extrasValid = extras.every(child => extraChildValid(child));
  const toNames = async () => {
    if (!validAbout(state) || !extrasValid) return;
    if (!state.childId) await controller.next();
    if (!controller.snapshot().childId) return;
    // JOURNEY-10: each further child, once; a retry never writes one twice.
    try {
      for (const child of extras) {
        if (added.current.has(child.id) || !onAddChild) continue;
        await onAddChild({ name: child.name.trim(), birthMonth: child.birthMonth, languages: state.languages });
        added.current.add(child.id);
      }
    } catch { setFailed(true); return; }
    onPhase("saving");
  };

  if (phase === "share") return <section className="first-run-step" data-testid="onboarding-family" data-phase="share">
    <h1>{t("fp.open.title")}</h1>
    <p className="first-run-hint">{t("fp.open.sub")}</p>
    <label className="first-run-field">{t("fp.open.label")}
      <textarea id="family-opening-text" data-testid="family-opening-text" dir="auto" rows={6} maxLength={4000} value={text} disabled={reading}
        onChange={e => { setText(e.target.value); setCrisis(false); setFailed(false); }} /></label>
    <NotePhotoButton lang={lang} variant="opening" disabled={reading} onBusy={setPhotoBusy} onText={words => { const cut = readTextCut(textNow.current, words); setText(current => withReadText(current, words)); setCrisis(false); setFailed(false); return cut; }} />
    <AiDisclosureLine language={lang} />
    <div className="first-run-looks"><h2 className="first-run-subhead">{t("fp.open.looks")}</h2>
      <ul>{(["dates", "bring", "pay", "forms"] as const).map(key => <li key={key}><Icon name={{ dates: "event", bring: "backpack", pay: "credit_card", forms: "assignment" }[key]} size={18} /><span>{t(`fp.open.look.${key}`)}</span></li>)}</ul>
      <p className="first-run-hint">{t("fp.open.quotes")}</p>
    </div>
    {crisis && <UrgentSupport testId="family-opening-urgent-support" requestLang={lang} />}
    {failed && <p role="alert" className="first-run-error">{t("fp.open.error")}</p>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" disabled={!text.trim() || reading || photoBusy} aria-busy={reading} onClick={() => void read()}>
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
    <ul className="first-run-leaves first-run-found" data-testid="family-opening-rows">
      {items.map(item => {
        const kind = foundRowKind(item), chip = foundRowChip(kind), day = dayColumn(item.date, lang);
        return <li key={item.id} data-kind={item.kind} data-found={kind} data-editing={editing === item.id || undefined}>
          {editing === item.id
            ? <RowEditor item={item} onChange={patch => setItems(list => editHeldItem(list, item.id, patch))}
                onRemove={() => { setItems(list => editHeldItem(list, item.id, null)); setEditing(null); }} onDone={() => setEditing(null)} />
            : <button type="button" className="first-run-leaf-button first-run-found-row" disabled={editing !== null} onClick={() => setEditing(item.id)}
                aria-label={t("fp.open.changeRow", { title: item.title })}>
                <time className="first-run-found-day" dateTime={item.date}>{day ? <>{day.wd} {day.d}</> : item.date}</time>
                <span className="first-run-found-body">
                  <span className="first-run-leaf-title" dir="auto">{item.title}{item.time && isTime(item.time) ? `, ${item.time}` : ""}</span>
                  <span className="first-run-found-sub">{t(`fp.open.sub.${kind}`)}</span>
                </span>
                {chip && <span className="first-run-found-chip" data-chip={chip}>
                  <span className="first-run-found-chip-mark" aria-hidden="true">{chip === "you" ? (initial || "·") : "?"}</span>
                  <span>{t(`fp.open.chip.${chip}`)}</span>
                </span>}
              </button>}
        </li>;
      })}
    </ul>
    {items.length > 0 && <section className="first-run-from" data-testid="family-opening-from" aria-labelledby="family-opening-from">
      <h2 id="family-opening-from" className="first-run-hd" data-tone="neutral">{t("fp.open.from")}</h2>
      {text.trim()
        ? <p dir="auto">{sourceRuns(text, items.map(item => item.quote || item.sourceLine)).map((run, i) => run.mark ? <mark key={i}>{run.text}</mark> : <React.Fragment key={i}>{run.text}</React.Fragment>)}</p>
        : <ul>{items.map(item => <li key={item.id} dir="auto">{sourceRuns(item.sourceLine, [item.quote]).map((run, i) => run.mark ? <mark key={i}>{run.text}</mark> : <React.Fragment key={i}>{run.text}</React.Fragment>)}</li>)}</ul>}
    </section>}
    {items.length > 0 && <p className="first-run-hint">{t("fp.open.saved")} {t("fp.open.tap")}</p>}
    <div className="first-run-footer first-run-footer-pair">
      {kept.length > 0 && <button type="button" className="first-run-primary" disabled={editing !== null} onClick={keepAll}>{kept.length === 1 ? t("fp.open.keepOne") : t("fp.open.keepAll", { n: kept.length })}</button>}
      {items.length > 0
        ? editing === null && <button type="button" className="first-run-secondary first-run-wide" data-testid="family-opening-change" onClick={() => setEditing(items[0].id)}>{t("fp.open.change")}</button>
        : <button type="button" className="first-run-text" onClick={() => onPhase("share")}>{t("fp.open.another")}</button>}
    </div>
  </section>;

  const firstName = state.name.trim();
  const firstAge = childAgeShort(state.birthMonth, lang);
  const firstOpen = openChild === "first" || !(firstName && firstAge);
  const editExtra = (id: string, patch: Partial<ExtraChild>) => setExtras(list => list.map(child => child.id === id ? { ...child, ...patch } : child));
  const busy = phase === "saving";
  return <section className="first-run-step" data-testid="onboarding-family" data-phase={phase}>
    <h1>{t("fp.open.who")}</h1>
    {/* JOURNEY-10 (AB-Onboard-Family 3): a CHILDREN card of name · age chips with + Add. */}
    <div className="first-run-card" data-testid="family-opening-children">
      <h2 className="first-run-hd" data-tone="neutral">{t("fp.open.children")}</h2>
      <div className="first-run-child-chips">
        {firstName && firstAge && <button type="button" className="first-run-child-chip" aria-pressed={firstOpen} disabled={busy || !!state.childId}
          aria-label={t("fp.open.editChild", { name: firstName })} onClick={() => setOpenChild(firstOpen ? null : "first")} dir="auto">
          {t("fp.open.childAge", { name: firstName, age: firstAge })}</button>}
        {extras.map(child => {
          const age = childAgeShort(child.birthMonth, lang);
          const label = child.name.trim() ? (age ? t("fp.open.childAge", { name: child.name.trim(), age }) : child.name.trim()) : t("fp.open.newChild");
          return <button type="button" key={child.id} className="first-run-child-chip" aria-pressed={openChild === child.id} disabled={busy || added.current.has(child.id)} dir="auto"
            onClick={() => setOpenChild(openChild === child.id ? null : child.id)}>{label}</button>;
        })}
        <button type="button" className="first-run-link first-run-child-add" aria-label={t("fp.open.addChildAria")} disabled={busy || !validAbout({ ...state, consent: true }) || !extrasValid}
          onClick={() => { const id = `x${Date.now().toString(36)}`; setExtras(list => [...list, { id, name: "", birthMonth: "" }]); setOpenChild(id); }} data-testid="family-opening-add-child">
          <span aria-hidden="true">+ </span>{t("fp.open.addChild")}</button>
      </div>
      {firstOpen && !state.childId && <div className="first-run-child-fields" data-testid="family-opening-first-child">{fields}</div>}
      {extras.filter(child => child.id === openChild).map(child => {
        const [year = "", month = ""] = child.birthMonth.split("-");
        return <div key={child.id} className="first-run-child-fields first-run-extra-child" data-testid="family-opening-extra-child">
          <label className="first-run-field">{t("ob.tap.name")}<input autoComplete="off" value={child.name} maxLength={80} onChange={e => editExtra(child.id, { name: e.target.value })} /></label>
          <fieldset className="first-run-birthday"><legend>{t("ob.first.birthday")}</legend><div className="first-run-birthday-box">
            <label className="first-run-field"><span className="sr-only">{t("ob.first.month")}</span><select value={month} onChange={e => editExtra(child.id, { birthMonth: `${year}-${e.target.value}` })}>
              <option value="">{t("ob.first.monthShort")}</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{new Intl.DateTimeFormat(uiLang, { month: "long" }).format(new Date(2020, i, 1))}</option>)}
            </select></label>
            <label className="first-run-field"><span className="sr-only">{t("ob.first.year")}</span><input type="text" inputMode="numeric" maxLength={4} placeholder={t("ob.first.yearPlaceholder")} value={year}
              onChange={e => editExtra(child.id, { birthMonth: `${e.target.value.replace(/\D/g, "").slice(0, 4)}-${month}` })} /></label>
          </div></fieldset>
          <div className="first-run-footer-pair">
            <button type="button" className="first-run-secondary" disabled={!extraChildValid(child)} onClick={() => setOpenChild(null)}>{t("fp.open.childDone")}</button>
            <button type="button" className="first-run-text" onClick={() => { setExtras(list => list.filter(c => c.id !== child.id)); setOpenChild(null); }}>{t("fp.open.removeChild")}</button>
          </div>
        </div>;
      })}
      <p className="first-run-hint">{t("fp.open.whoSub")}</p>
    </div>
    {/* The pickup adult: a name with Invite; the email is asked in the invite panel. */}
    <div className="first-run-card" data-testid="family-opening-pickups">
      <h2 className="first-run-hd" data-tone="neutral">{t("fp.open.pickups")}</h2>
      <div className="first-run-pickup-row">
        <span className="first-run-avatar" aria-hidden="true">{(inviteName.trim()[0] ?? "?").toLocaleUpperCase()}</span>
        <label className="first-run-pickup-name"><span className="sr-only">{t("fp.open.pickupName")}</span>
          <input type="text" autoComplete="off" dir="auto" value={inviteName} maxLength={60} placeholder={t("fp.open.pickupName")} onChange={e => setInviteName(e.target.value)} disabled={busy} /></label>
        <button type="button" className="first-run-invite" aria-expanded={inviteOpen} onClick={() => setInviteOpen(open => !open)} disabled={busy} data-testid="family-opening-invite">{t("fp.open.inviteBtn")}</button>
      </div>
      {inviteOpen && <label className="first-run-field first-run-invite-email">{t("fp.open.inviteEmail")}
        <input type="email" autoComplete="off" value={invite} maxLength={200} onChange={e => setInvite(e.target.value)} disabled={busy} aria-describedby="family-invite-hint" /></label>}
      <p id="family-invite-hint" className="first-run-hint">{t("fp.open.inviteSheetHint")}</p>
    </div>
    {/* AB-Onboard-Family 3: the kept rows stay on the receipt under the cards, each with its day, with Undo all. */}
    <div className="first-run-receipt first-run-kept" role="status" data-testid="family-opening-kept">
      <p className="first-run-kept-head"><Icon name="check_circle" size={18} /><span>{t("fp.open.kept", { n: kept.length })}</span>
        {phase === "names" && <button type="button" className="first-run-link" onClick={() => { controller.holdFamily(null); onPhase("review"); }}>{t("fp.open.undo")}</button>}</p>
      <ul>{kept.map(item => <li key={item.id}><Icon name="check" size={16} /><span dir="auto">{item.title}</span><span className="first-run-kept-when">{whenLabel({ date: item.date, time: item.time || undefined }, lang)}</span></li>)}</ul>
    </div>
    {consent}
    {failed && <p role="alert" className="first-run-error">{t("fp.open.saveError")}</p>}
    {inviteFailed !== null && <p role="status" className="first-run-hint" data-testid="family-invite-failed">{t("fp.open.inviteFailed")}</p>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" disabled={busy || state.busy || !validAbout(state) || !extrasValid} aria-busy={busy} onClick={() => void toNames()}>
      {busy ? t("fp.open.saving") : inviteFailed !== null && invite.trim() === inviteFailed ? t("fp.open.continueNoInvite") : t("fp.open.done")}
    </button></div>
  </section>;
}
