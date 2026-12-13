/**
 * KS-09 KS-11 — the parent hand-back card (PARENT register; kid tokens stop at the gate).
 *
 * "KIDS STUDIO · BACK WITH YOU", "<name> played for N minutes", three counts (minutes · places ·
 * made and kept), a preview of one kept creation (only if the child kept one), then Keep in
 * Moments (writes one Moment), Share (prepares a text draft the parent sends themselves: the OS
 * share sheet, else the clipboard; never sent by Arbor) and Not now (nothing written), and the
 * footnote "Counts only. Arbor does not score play or read anything into it."
 *
 * FIREWALL: counts only. No result, score, band, trend or verdict colour. Mounted by
 * KidModeProvider only while Kid Mode is CLOSED.
 */
import { FamilyIdeaReturn } from "./FamilyIdeaViews";
import { useEffect, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { shareWordsText } from "../../lib/share";
import { CreationPreview } from "./studioV2/StudioCreationResult";
import { kidSessionCopy } from "./kidSessionCopy";
import { dismissKidsStudioHandBack, studioHandBackMatchesScope, useKidsStudioHandBack, type KidsStudioHandBack } from "./kidsStudioHandBack";
import "./kidsStudioHandBack.css";

export interface KidsStudioHandBackViewProps {
  card: KidsStudioHandBack;
  lang: "en" | "he";
  status: "idle" | "keeping" | "kept" | "notKept" | "copied";
  onKeep: () => void;
  onShare: () => void;
  onClose: () => void;
}

export function KidsStudioHandBackView({ card, lang, status, onKeep, onShare, onClose }: KidsStudioHandBackViewProps) {
  const copy = kidSessionCopy(lang).handBack;
  const name = card.name || (lang === "he" ? "הילד" : "Your child");
  const [before, after] = copy.played(name, card.gender);
  const counts: { n: number; label: string; key: string }[] = [
    { key: "minutes", n: card.minutes, label: copy.minutes(card.minutes) },
    { key: "places", n: card.places, label: copy.places(card.places) },
    { key: "made", n: card.made, label: copy.made(card.made) },
  ];
  return (
    <section role="region" aria-labelledby="ks-handback-title" className="ks-handback" data-kids-studio-hand-back="" dir={lang === "he" ? "rtl" : "ltr"}>
      <span className="ks-handback__eyebrow">{copy.eyebrow}</span>
      <h2 id="ks-handback-title" className="ks-handback__title"><bdi>{before}</bdi><i>{card.minutes} {copy.minutes(card.minutes)}</i>{after}</h2>
      <ul className="ks-handback__counts">
        {counts.map((c) => <li key={c.key} data-ks-count={c.key}><span className="ks-handback__num">{c.n}</span><span>{c.label}</span></li>)}
      </ul>
      {card.creation && (
        <div className="ks-handback__preview" data-ks-handback-preview={card.creation.kind}>
          <CreationPreview creation={card.creation} childId={card.childId} />
        </div>
      )}
      {card.ledgerLine && <p className="ks-handback__line" dir="auto">{card.ledgerLine}</p>}
      {card.familyIdea && <FamilyIdeaReturn idea={card.familyIdea} lang={lang} />}
      <div className="ks-handback__actions">
        <button type="button" className="ks-handback__btn is-pri" data-ks-handback-keep="" disabled={status === "keeping" || status === "kept"} onClick={onKeep}>{status === "kept" ? copy.kept : copy.keep}</button>
        <button type="button" className="ks-handback__btn is-sec" data-ks-handback-share="" onClick={onShare}>{copy.share}</button>
        <button type="button" className="ks-handback__btn is-ghost" data-ks-handback-close="" onClick={onClose}>{copy.notNow}</button>
      </div>
      {status === "notKept" && <p role="alert" className="ks-handback__status">{copy.keepFailed}</p>}
      {status === "copied" && <p role="status" className="ks-handback__status">{copy.copied}</p>}
      <span className="ks-handback__foot">{copy.footnote}</span>
    </section>
  );
}

/** Mounted by KidModeProvider only while Kid Mode is CLOSED. */
export default function KidsStudioHandBackCard() {
  const card = useKidsStudioHandBack();
  const { addMoment, childProfile } = useArbor();
  const { user, firebaseEnabled, loading } = useAuth();
  const { uiLang } = useLanguage();
  const [status, setStatus] = useState<KidsStudioHandBackViewProps["status"]>("idle");
  const liveScope = firebaseEnabled
    ? (loading || !user ? null : JSON.stringify([user.uid, childProfile.id]))
    : JSON.stringify(["local-sandbox", childProfile.id]);
  const current = studioHandBackMatchesScope(card, liveScope) && card?.childId === childProfile.id;
  useEffect(() => {
    if (card && !current) {
      setStatus("idle");
      dismissKidsStudioHandBack();
    }
  }, [card, current]);
  if (!card || !current) return null;
  const lang = uiLang === "he" ? "he" : "en";
  const copy = kidSessionCopy(lang).handBack;
  const name = card.name || (lang === "he" ? "הילד" : "Your child");
  const line = copy.keepLine(name, card.gender, card.minutes, card.places, card.made);
  const keepText = card.ledgerLine ? `${line}. ${card.ledgerLine}` : line;
  return (
    <KidsStudioHandBackView
      card={card}
      lang={lang}
      status={status}
      onKeep={async () => {
        setStatus("keeping");
        if (await addMoment(keepText, { callerShowsFailure: true })) { setStatus("idle"); dismissKidsStudioHandBack(); }
        else setStatus("notKept");
      }}
      onShare={async () => {
        // A draft the parent sends themselves (Level 3): the OS share sheet, else the clipboard.
        const result = await shareWordsText(copy.shareText(name, card.gender, card.minutes, card.places, card.made));
        if (result === "copied") setStatus("copied");
      }}
      onClose={() => { setStatus("idle"); dismissKidsStudioHandBack(); }}
    />
  );
}
