import { labels } from "./familyBriefLabels";
import React, { useEffect, useRef, useState } from "react";
import { GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { isNativePlatform } from "../../lib/runtime";
import { isKidModeActive } from "../../lib/kidModeGate";
import { addDays, parseDay } from "../../lib/familyPlan/model";
import { askableAdults } from "../../lib/familyPlan/coParentView";
import { suggestAdults } from "../../lib/familyPlan/week";
import { busyDates, nextDecision, readBusy, type BusyWindow } from "../../lib/familyPlan/familyBrief";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, whenLabel, type Lang } from "./format";

type Props = {
  plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy;
  onAsk: (id: string, prefer?: string) => void; onOpen: (id: string) => void;
};

export function FamilyDecision({ plan, c, lang, onAsk, onOpen }: Props) {
  const next = nextDecision(plan.all, plan.window.today, plan.clash);
  if (!next) return null;
  const { item, action } = next;
  const suggestion = action === "assign" ? suggestAdults(item, askableAdults(item, plan.roster).filter((a) => a.role === "co_parent"), plan.usual, plan.all, plan.me.uid)[0] : null;
  const label = {
    assign: suggestion ? (labels[lang].ask) + adultLabel(suggestion.adult, plan.me.uid, c) : c.whoTakes,
    clash: labels[lang].checkTiming,
    waiting: labels[lang].reviewUnansweredRequest,
    prep: labels[lang].openChecklist,
  }[action];
  return (
    <div className="fi-decision">
      <button type="button" className="ds-link" onClick={() => action === "assign" ? onAsk(item.id, suggestion?.adult.uid) : onOpen(item.id)}>
        {label} · <bdi>{item.title}</bdi> · {whenLabel(item, lang)}
      </button>
      {suggestion && <small>{labels[lang].fromTheUsualWeek} · <bdi>{suggestion.line}</bdi></small>}
    </div>
  );
}

type Snapshot = { today: string; uid: string; busy: BusyWindow[]; checked: number };

/** An explicit one-off check. No refresh token, event details, account switch or household write. */
export function CalendarCheck({ plan, lang, onOpen }: Pick<Props, "plan" | "lang" | "onOpen">) {
  const user = auth?.currentUser;
  const { today } = plan.window;
  const he = lang === "he";
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [state, setState] = useState<"rest" | "working" | "error">("rest");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    setState("rest");
    setSnapshot(null);
    return () => controller.current?.abort();
  }, [user?.uid, today]);
  if (isNativePlatform || !user || user.uid !== plan.me.uid || !user.providerData.some((p) => p.providerId === "google.com")) return null;
  const end = addDays(today, 14);
  const items = plan.all.filter((d) => d.date >= today && d.date < end && d.status === "open" && d.time && d.holder?.uid === user.uid);
  if (!items.length) return null;
  const check = async () => {
    if (state === "working" || isKidModeActive()) return;
    controller.current?.abort();
    const { signal } = controller.current = new AbortController();
    setSnapshot(null);
    setState("working");
    const active = () => !signal.aborted && auth?.currentUser?.uid === user.uid && !isKidModeActive();
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope("https://www.googleapis.com/auth/calendar.freebusy");
      const result = await reauthenticateWithPopup(user, provider);
      if (!active() || result.user.uid !== user.uid) throw new Error("Account changed");
      const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
      if (!token) throw new Error("No access");
      const response = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
        method: "POST", redirect: "error", credentials: "omit", cache: "no-store", signal,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ timeMin: parseDay(today).toISOString(), timeMax: parseDay(end).toISOString(), items: [{ id: "primary" }] }),
      });
      if (!response.ok) throw new Error("Calendar unavailable");
      const busy = readBusy(await response.json());
      if (active()) setSnapshot({ busy, uid: user.uid, today, checked: Date.now() });
      if (!signal.aborted) setState("rest");
    } catch {
      if (!signal.aborted) setState("error");
    }
  };
  const current = snapshot?.uid === user.uid && snapshot.today === today ? snapshot : null;
  const matches = current ? busyDates(items, user.uid, current.busy) : [];
  return (
    <details className="fi-calendar">
      <summary>{labels[lang].checkMyGoogleCalendar}</summary>
      <p className="small">{labels[lang].compareYourStartTimesWith}</p>
      <button type="button" className="ds-link touch-target" disabled={state === "working"} onClick={() => void check()}>
        {state === "working" ? (labels[lang].checking) : (labels[lang].checkOnceWithGoogle)}
      </button>
      {state === "error" && <p role="alert">{labels[lang].checkIncompleteTryAgainOr}</p>}
      {current && (
        <div role="status">
          <p className="small">{new Intl.DateTimeFormat(he ? "he-IL" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(current.checked)} · {labels[lang].possibleOverlaps} ({matches.length})</p>
          {matches.map((d) => <button key={d.id} type="button" className="ds-link touch-target" onClick={() => onOpen(d.id)}><bdi>{d.title}</bdi> · {whenLabel(d, lang)}</button>)}
          <button type="button" className="ds-link touch-target" onClick={() => setSnapshot(null)}>{labels[lang].clearResults}</button>
        </div>
      )}
    </details>
  );
}
