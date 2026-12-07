/**
 * H36 (Arbor 2.0 Release 2) — the caregiver task view (AB-FamilyWeek-Phone 4,
 * "The everyday caregiver"). A carer who is not a parent opens the link the
 * parent sent (`?carer-ask=<grant>`), signs in with the invited email, and sees
 * ONE ask: what, when and for whom (the child's first name), the parent's note
 * and the get-ready lines, "Yes, I'll take it" / "Can't this time", then only
 * what the task needs, "Hand it back" and one tap "Picked up". Never the
 * child's record, portrait, Care or the plan. Access ends when the task is
 * done or handed back, or two days after the date. Rendered BEFORE child
 * onboarding: a carer has no child of their own and creates no profile.
 */
import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { carerApi, CarerError } from "../../lib/carerApi";
import type { CarerTask } from "../../lib/familyPlan/carerView";
import Icon from "../ui/Icon";
import "./carer.css";
import { trackPlanDateCovered } from "../../lib/arborEvents";

export const CARER_COPY = {
  en: {
    kicker: "Arbor · one ask",
    askedBy: (who: string) => `Asked by ${who}`,
    forChild: (name: string) => `for ${name}`,
    canYou: "Can you take this one?",
    yes: "Yes, I’ll take it",
    no: "Can’t this time",
    yesMeans: "It is yours only after you say yes.",
    need: "Only what you need",
    noNotes: "Nothing else to bring or know.",
    changes: "If something changes",
    handBack: "Hand it back",
    cantAfterAll: "Can’t make it after all",
    handBackHint: (who: string) => `Handing back returns it to Nobody yet and tells ${who} at once.`,
    pickedUp: "Picked up",
    pickedUpAt: (time: string) => `Picked up · ${time}`,
    seesTime: (who: string) => `${who} sees the time.`,
    declined: "You said you can’t this time. Thank you for saying so.",
    handedBack: "Handed back. It is with Nobody yet again.",
    closed: "This ask is closed.",
    scope: (name: string) => `You see this one task, not ${name}’s records, Care or the family plan.`,
    ends: (when: string) => `Your access ends ${when}, or when the task is done.`,
    ended: "Your access to this ask has ended.",
    loading: "Opening the ask…",
    verify: "Confirm your email address first: open the link Arbor sent you, then come back to this page.",
    wrongAccount: "This ask is for another email address. Sign in with the address it was sent to.",
    error: "That didn’t work. Try again.",
    retry: "Try again",
    signOut: "Sign out",
    leave: "Close",
    open: "Open the ask",
    saving: "Saving…",
  },
  he: {
    kicker: "ארבור · בקשה אחת",
    askedBy: (who: string) => `בקשה מ־${who}`,
    forChild: (name: string) => `בשביל ${name}`,
    canYou: "אפשר לקחת את זה?",
    yes: "כן, זה עליי",
    no: "לא מתאים הפעם",
    yesMeans: "זה שלכם רק אחרי שאומרים כן.",
    need: "רק מה שצריך",
    noNotes: "אין עוד מה להביא או לדעת.",
    changes: "אם משהו משתנה",
    handBack: "להחזיר",
    cantAfterAll: "בכל זאת לא מסתדר",
    handBackHint: (who: string) => `החזרה מעבירה את זה ל״עוד אף אחד״ ומודיעה ל${who} מיד.`,
    pickedUp: "אספתי",
    pickedUpAt: (time: string) => `נאסף · ${time}`,
    seesTime: (who: string) => `${who} רואה את השעה.`,
    declined: "אמרתם שהפעם זה לא מתאים. תודה שאמרתם.",
    handedBack: "הוחזר. זה שוב אצל ״עוד אף אחד״.",
    closed: "הבקשה הזאת סגורה.",
    scope: (name: string) => `אתם רואים את המשימה הזאת בלבד, לא את הרשומות של ${name}, לא את הטיפול ולא את התוכנית המשפחתית.`,
    ends: (when: string) => `הגישה מסתיימת ב${when}, או כשהמשימה הושלמה.`,
    ended: "הגישה לבקשה הזאת הסתיימה.",
    loading: "פותחים את הבקשה…",
    verify: "קודם צריך לאשר את כתובת המייל: פתחו את הקישור שארבור שלח, וחזרו לעמוד הזה.",
    wrongAccount: "הבקשה הזאת נשלחה לכתובת מייל אחרת. התחברו עם הכתובת שאליה נשלחה.",
    error: "זה לא הצליח. נסו שוב.",
    retry: "לנסות שוב",
    signOut: "התנתקות",
    leave: "סגירה",
    open: "לפתוח את הבקשה",
    saving: "שומרים…",
  },
} as const;

const PARAM = "carer-ask";

/** Invented, synthetic preview content (DEV-only QA states below). */
const PREVIEW = {
  en: { child: "Dylan", by: "Maya", title: "Early pickup, staff day", note: "Kindergarten closes early (staff day). Yoav is busy until 15:00.",
    lines: ["Sunflower group, gate B. Teacher Hila knows you’re coming.", "Lunch: he eats at kindergarten at 11:30, so a snack at home is enough."] },
  he: { child: "דילן", by: "מאיה", title: "איסוף מוקדם, יום צוות", note: "הגן נסגר מוקדם (יום צוות). יואב עסוק עד 15:00.",
    lines: ["קבוצת החמניות, שער ב׳. הגננת הילה יודעת שאתם מגיעים.", "ארוחת צהריים: הוא אוכל בגן ב־11:30, אז חטיף בבית מספיק."] },
} as const;

/** Labelled, invented QA states (`?carer-preview=asked|accepted|done`); removed from production builds. */
function CarerPreview({ state }: { state: string }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const p = PREVIEW[lang];
  const task: CarerTask = { grantId: "preview", childFirstName: p.child, askedBy: p.by, title: p.title,
    date: "2026-11-24", time: "13:00", version: 1, status: state === "done" ? "done" : state === "accepted" ? "accepted" : "asked",
    note: p.note, instructions: [...p.lines],
    ...(state === "done" ? { doneAt: "2026-11-24T11:04:00.000Z" } : {}), endsAt: "2026-11-26T00:00:00.000Z" };
  const noop = () => {};
  return <CarerTaskBody task={task} failure={null} busy={false} lang={lang} c={CARER_COPY[lang]} onYes={noop} onNo={noop} onPickedUp={noop} onHandBack={noop} onRetry={noop} onClose={noop} onSignOut={noop} />;
}

export default function CarerGate({ children }: { children: React.ReactNode }) {
  const [grantId] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(PARAM)));
  const [preview] = useState(() => (import.meta.env.DEV && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("carer-preview") : null));
  const [closed, setClosed] = useState(false);
  const { user } = useAuth();
  // `import.meta.env.DEV &&` here too, so production bundles drop the preview and its invented data.
  if (import.meta.env.DEV && preview) return <CarerPreview state={preview} />;
  if (!grantId || closed || !user || user.uid === "local-sandbox") return <>{children}</>;
  return <CarerTaskPage key={`${user.uid}:${grantId}`} grantId={grantId} onClose={() => {
    const url = new URL(window.location.href); url.searchParams.delete(PARAM);
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setClosed(true);
  }} />;
}

type Failure = "verify" | "wrong" | "ended" | "error";

export function CarerTaskPage({ grantId, onClose }: { grantId: string; onClose: () => void }) {
  const { signOut } = useAuth();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = CARER_COPY[lang];
  const [task, setTask] = useState<CarerTask | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setFailure(e instanceof CarerError ? (e.code === "verify_email" ? "verify" : e.status === 403 ? (task ? "ended" : "wrong") : "error") : "error");
  const load = useCallback(async () => {
    setFailure(null);
    try { await carerApi.accept(grantId); setTask(await carerApi.task(grantId)); }
    catch (e) { fail(e); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grantId]);
  useEffect(() => { void load(); }, [load]);
  const act = async (run: () => Promise<CarerTask | null>) => {
    if (busy) return;
    setBusy(true); setFailure(null);
    try { const next = await run(); if (next) setTask(next); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return <CarerTaskBody task={task} failure={failure} busy={busy} lang={lang} c={c}
    onYes={() => void act(async () => {
      const wasAsked = task?.status === "asked";
      const next = await carerApi.answer(grantId, "yes", task!.version);
      // A2-01: the carer's yes landed and the date is theirs now.
      if (wasAsked && next?.status === "accepted") trackPlanDateCovered("carer");
      return next;
    })}
    onNo={() => void act(() => carerApi.answer(grantId, "no", task!.version))}
    onPickedUp={() => void act(() => carerApi.pickedUp(grantId))}
    onHandBack={() => void act(() => carerApi.handBack(grantId))}
    onRetry={() => void load()} onClose={onClose} onSignOut={() => void signOut()} />;
}

type Copy = (typeof CARER_COPY)["en" | "he"];

/** The view itself (pure props; rendered by the page and by its tests). */
export function CarerTaskBody({ task, failure, busy, lang, c, onYes, onNo, onPickedUp, onHandBack, onRetry, onClose, onSignOut }: {
  task: CarerTask | null; failure: Failure | null; busy: boolean; lang: "en" | "he"; c: Copy;
  onYes: () => void; onNo: () => void; onPickedUp: () => void; onHandBack: () => void; onRetry: () => void; onClose: () => void; onSignOut: () => void;
}) {
  const locale = lang === "he" ? "he-IL" : "en-GB";
  const day = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(new Date(y, (m || 1) - 1, dd || 1)); };
  const clock = (iso: string) => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  const ends = (iso: string) => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
  const who = task?.askedBy || "";
  const live = task && (task.status === "asked" || task.status === "accepted");
  return <main className="arbor-app arbor-parent carer-page" dir={lang === "he" ? "rtl" : "ltr"} lang={lang} data-testid="carer-task">
    <div className="carer-shell">
      <p className="carer-top"><span className="carer-kicker">{c.kicker}</span>{task && <span className="carer-kicker carer-asked-by"><bdi>{c.askedBy(task.askedBy)}</bdi></span>}</p>
      {!task && !failure && <p role="status" className="carer-muted">{c.loading}</p>}
      {failure && <section role="alert" className="carer-card">
        <p>{failure === "verify" ? c.verify : failure === "wrong" ? c.wrongAccount : failure === "ended" ? c.ended : c.error}</p>
        {failure === "error" && <button type="button" className="carer-primary" onClick={onRetry}>{c.retry}</button>}
      </section>}
      {task && <>
        <header className="carer-head">
          {task.status === "asked" && <p className="carer-q">{c.canYou}</p>}
          <h1 className="carer-title" dir="auto">{task.title}</h1>
          <p className="carer-when"><time dateTime={task.date}>{day(task.date)}</time>{task.time ? ` · ${task.time}` : ""}{task.childFirstName ? <> · <bdi>{c.forChild(task.childFirstName)}</bdi></> : null}</p>
          {task.note && <blockquote className="carer-note" dir="auto">{task.note}</blockquote>}
        </header>
        {task.status === "asked" && <section className="carer-card" aria-label={c.canYou}>
          <div className="carer-actions">
            <button type="button" className="carer-primary" disabled={busy} onClick={onYes} data-testid="carer-yes">{busy ? c.saving : c.yes}</button>
            <button type="button" className="carer-secondary" disabled={busy} onClick={onNo} data-testid="carer-no">{c.no}</button>
          </div>
          <p className="carer-muted">{c.yesMeans}</p>
        </section>}
        {(task.status === "accepted" || task.status === "done") && <section className="carer-card" aria-labelledby="carer-need">
          <h2 id="carer-need" className="carer-h2 carer-h2-need">{c.need}</h2>
          {task.instructions.length ? <ul className="carer-list">{task.instructions.map((line, i) => <li key={i}><Icon name="check" size={18} /><span dir="auto">{line}</span></li>)}</ul> : <p className="carer-muted">{c.noNotes}</p>}
        </section>}
        {task.status === "accepted" && <>
          <button type="button" className="carer-primary carer-block" disabled={busy} onClick={onPickedUp} data-testid="carer-picked-up"><Icon name="check" size={20} />{busy ? c.saving : c.pickedUp}</button>
          <p className="carer-muted">{c.seesTime(who)}</p>
          <section className="carer-card" aria-labelledby="carer-changes">
            <h2 id="carer-changes" className="carer-h2 carer-h2-changes">{c.changes}</h2>
            <div className="carer-row"><span>{c.cantAfterAll}</span><button type="button" className="carer-link" disabled={busy} onClick={onHandBack} data-testid="carer-hand-back">{c.handBack}</button></div>
            <p className="carer-muted">{c.handBackHint(who)}</p>
          </section>
        </>}
        {task.status === "done" && <p role="status" className="carer-done" data-testid="carer-done"><Icon name="check_circle" size={20} />{c.pickedUpAt(task.doneAt ? clock(task.doneAt) : "")} · {c.seesTime(who)}</p>}
        {task.status === "declined" && <p role="status" className="carer-done">{c.declined}</p>}
        {task.status === "handed_back" && <p role="status" className="carer-done">{c.handedBack}</p>}
        {task.status === "closed" && <p role="status" className="carer-done">{c.closed}</p>}
        <p className="carer-muted carer-scope">{c.scope(task.childFirstName || "")}{" "}{live && task.endsAt ? c.ends(ends(task.endsAt)) : !live ? c.ended : ""}</p>
      </>}
      <footer className="carer-foot">
        <button type="button" className="carer-text" onClick={onClose}>{c.leave}</button>
        <button type="button" className="carer-text" onClick={onSignOut}>{c.signOut}</button>
      </footer>
    </div>
  </main>;
}
