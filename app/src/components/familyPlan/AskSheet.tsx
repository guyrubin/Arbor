import React, { useEffect, useState } from "react";
import type { FamilyPlanAdult, FamilyPlanDate } from "../../lib/familyPlan/model";
import { stateOf } from "../../lib/familyPlan/model";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { askableAdults } from "../../lib/familyPlan/coParentView";
import { Token } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import { FpDialog } from "./FpDialog";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultInitial, adultLabel, dayNum, weekdayShort, whenLabel, type Lang } from "./format";
import { carerApi, carerLink } from "../../lib/carerApi";
import { carerUid } from "../../lib/familyPlan/carerView";
import { dateChildNames, dateChildren, type PlanKid } from "./dateChildren";

/** H36: the "someone who isn't a parent" choice (a carer asked by email for this one date). */
const CARER_PICK: FamilyPlanAdult = { uid: "carer:new", role: "carer", email: null };

/**
 * "Who takes this?" — take it yourself, or ask one adult in the family. Only
 * co-parents who joined can be asked (an invited adult who has not joined
 * cannot answer yet, so their card is shown and disabled). Sent is not
 * accepted: the date shows "asked, no answer yet" until they say yes.
 * H36 (Release 2): or ask someone who is not a parent (a grandparent, a
 * sitter) by email: a carer grant for this ONE date, then the same ask; the
 * parent sends them the link. They see this task only, and their access ends
 * when it is done or handed back.
 */
export function AskSheet({ item, onClose, plan, lang, c, onInvite, childName, childId, kids, prefer = null }: { item: FamilyPlanDate | null; prefer?: string | null; onClose: () => void; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onInvite: () => void; childName?: string; childId?: string; kids?: readonly PlanKid[] }) {
  const { roster, me } = plan;
  // A carer is asked for one date only, never again from this sheet. A2-03: a co-parent only
  // for a date naming a child their grants cover (they could not see it otherwise).
  const others = (item ? askableAdults(item, roster) : roster.adults).filter((a) => a.uid !== me.uid && a.role !== "carer");
  const [pick, setPick] = useState<FamilyPlanAdult | null>(null);
  const [note, setNote] = useState("");
  const [carerEmail, setCarerEmail] = useState("");
  const [carerFailed, setCarerFailed] = useState(false);
  const [sentLink, setSentLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!item) return;
    // AB-Family-Week "Ask Savta Ruth": the adult Arbor suggested is picked first; the parent still sends.
    const first = others.find((a) => a.uid === prefer && a.uid !== item.holder?.uid) ?? others.find((a) => a.uid !== item.holder?.uid) ?? null;
    setPick(first ?? me);
    setNote(c.notePrefill(item.title, whenLabel(item, lang)));
    setCarerEmail(""); setCarerFailed(false); setSentLink(null); setCopied(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);
  if (!item) return <FpDialog open={false} onClose={onClose} title={c.askTitle}>{null}</FpDialog>;
  const carer = pick?.uid === CARER_PICK.uid;
  const carerValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(carerEmail.trim());
  const label = carer ? (carerEmail.trim().split("@")[0] || c.carerSomeone) : pick ? adultLabel(pick, me.uid, c) : "";
  const isMe = pick?.uid === me.uid;
  // A2-03: the date names its own children (never the child in view); a carer's grant is filed
  // under the date's first named child, else (a family date) the child in view.
  const household = kids?.length ? kids : childId ? [{ id: childId, name: childName ?? null }] : [];
  const forWho = dateChildNames(item, household, lang);
  const carerChildId = dateChildren(item, household)[0]?.id || childId;
  const submit = async () => {
    if (!pick) return;
    if (carer) {
      if (!carerChildId || !carerValid) return;
      setCarerFailed(false);
      try {
        const grant = await carerApi.invite(carerChildId, item.id, carerEmail.trim().toLowerCase(), item.date);
        const ok = await plan.ask(item.id, { uid: carerUid(grant.id), role: "carer", email: carerEmail.trim().toLowerCase(), grantId: grant.id }, note);
        if (ok) setSentLink(carerLink(grant.id)); else setCarerFailed(true);
      } catch { setCarerFailed(true); }
      return;
    }
    const ok = isMe ? await plan.take(item.id) : await plan.ask(item.id, pick, note);
    if (ok) onClose();
  };
  if (sentLink) {
    return (
      <FpDialog open onClose={onClose} title={c.askTitle}>
        <p role="status" className="fp-carer-sent" data-testid="family-carer-sent"><Icon name="check_circle" size={18} />{c.carerSent(label)}</p>
        <p className="small">{c.carerScope}</p>
        <code className="fp-carer-link" dir="ltr">{sentLink}</code>
        <button type="button" className="btn primary block" style={{ minHeight: 52 }} onClick={() => { void navigator.clipboard?.writeText(sentLink).then(() => setCopied(true)).catch(() => setCopied(false)); }}>
          <Icon name={copied ? "check" : "content_copy"} size={18} />{copied ? c.carerCopied : c.carerCopy}
        </button>
        <button type="button" className="btn ghost sm" onClick={onClose}>{c.carerDone}</button>
      </FpDialog>
    );
  }
  const state = stateOf(item);
  return (
    <FpDialog open={!!item} onClose={onClose} title={c.askTitle}>
      <div className="line" style={{ gap: 14, alignItems: "center", padding: 14, borderRadius: 18, background: "var(--card)", boxShadow: "inset 0 0 0 1px var(--rule)" }}>
        <div className={`fp-big ${state === "has" ? "has" : state === "none" ? "none" : ""}`} aria-hidden="true">
          <small>{weekdayShort(item.date, lang)}</small>
          <b>{dayNum(item.date)}</b>
          {item.time && <span>{item.time}</span>}
        </div>
        <div className="fp-col" style={{ gap: 4, minWidth: 0 }}>
          <b dir="auto" style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: "var(--fs-lede)", lineHeight: 1.2 }}>{item.title}</b>
          {/* FA-Ask: the child it is for, then what is asked (the day is in the tile). */}
          {forWho ? (
            <span className="small line" style={{ gap: 6, alignItems: "center" }}><span className="av sm" aria-hidden="true">{adultInitial(forWho)}</span><bdi>{forWho}</bdi> · {c.kinds[item.kind]}</span>
          ) : <span className="small">{c.kinds[item.kind]} · {whenLabel(item, lang)}</span>}
        </div>
      </div>
      <span className="kicker">{c.askOne}</span>
      <div className="fp-who" role="group" aria-label={c.askOne}>
        <button type="button" aria-pressed={isMe} onClick={() => setPick(me)}>
          <span className="av lg" aria-hidden="true">{adultInitial(c.you)}</span>
          <b>{c.you}</b>
          <small>{c.takeItYourself}</small>
        </button>
        {others.map((a) => {
          const name = adultLabel(a, me.uid, c);
          return (
            <button key={a.uid} type="button" aria-pressed={pick?.uid === a.uid} onClick={() => setPick(a)}>
              <span className="av lg b" aria-hidden="true">{adultInitial(name)}</span>
              <b dir="auto">{name}</b>
              {/* D5: their usual week, as a parent entered it (never inferred). */}
              <small>{plan.usual[a.uid] ? <bdi dir="auto">{`${c.usualLabel}: ${plan.usual[a.uid]}`}</bdi> : c.coParent}</small>
            </button>
          );
        })}
        {carerChildId && (
          <button type="button" aria-pressed={carer} onClick={() => setPick(CARER_PICK)} data-testid="family-ask-carer">
            <span className="av lg c" aria-hidden="true"><Icon name="person_add" size={18} /></span>
            <b>{c.carerSomeone}</b>
            <small>{c.carerSomeoneSub}</small>
          </button>
        )}
        {roster.invited.map((g) => (
          <button key={g.id} type="button" disabled aria-disabled="true">
            <span className="av lg c" aria-hidden="true">{adultInitial(g.recipientEmail)}</span>
            <b dir="auto">{g.recipientEmail.split("@")[0]}</b>
            <small>{c.invitedNotJoined}</small>
          </button>
        ))}
      </div>
      {others.length === 0 && (
        <button type="button" className="ds-link" onClick={onInvite}>
          <Icon name="person_add" size={16} />{c.inviteCoParent}
        </button>
      )}
      {carer && (
        <label className="fp-field" htmlFor="fp-carer-email">
          {c.carerEmail}
          <input id="fp-carer-email" type="email" autoComplete="off" dir="ltr" maxLength={254} value={carerEmail} onChange={(e) => setCarerEmail(e.target.value)} aria-describedby="fp-carer-scope" />
          <small id="fp-carer-scope">{c.carerScope}</small>
        </label>
      )}
      {carerFailed && <p role="alert" className="fp-err">{c.saveError}</p>}
      {!isMe && pick && (
        <>
          <div className="fp-flow" aria-hidden="true">
            <span><Token kind="date" state="none" size="sm" label="">{dayNum(item.date)}</Token>{c.askFlowNow}</span>
            <span><Token kind="date" state="open" size="sm" label="">{dayNum(item.date)}</Token>{c.askFlowAsked}</span>
            <span><Token kind="date" size="sm" label="">{dayNum(item.date)}</Token>{c.askFlowYes}</span>
          </div>
          <label className="fp-field" htmlFor="fp-ask-note">
            {c.noteTo(label)}
            <textarea id="fp-ask-note" dir="auto" rows={3} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </>
      )}
      {plan.error && <p role="alert" className="fp-err">{c.saveError}</p>}
      <button type="button" className="btn primary block" style={{ minHeight: 52 }} disabled={!pick || plan.busy || (carer && !carerValid)} onClick={() => void submit()}>
        {isMe ? c.takeButton : c.askButton(label)}
      </button>
      {!isMe && <p className="small">{c.askHint}</p>}
    </FpDialog>
  );
}
