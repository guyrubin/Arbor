/**
 * B-SHELL-39 — the "Tell Arbor more" door (My child, What Arbor knows): the
 * same guided conversation and readback as onboarding, with the items already
 * kept loaded, so an answer can replace or remove them. Milestones the
 * parent's words match go through the ArborContext milestone write (with
 * "Not this"); context lines become approved memory. Nothing is written
 * before "Keep these".
 *
 * v3 F-CHILD-3 — the About pill opens this same flow (never a fork): "Write"
 * as it was, "Tell Arbor by voice" with the mic first (`mode="voice"`), and an
 * area's "Tell more" / ?aspect=<id> with that area's fill pressed and the
 * opening asked about it. A bottom sheet below lg (the mock's sheet), the
 * centred dialog above it — the swap SettingsModal and PaywallModal make.
 *
 * F-TALK-2 (mock L680-700): a bottom sheet with its grab handle below lg, the
 * centred Modal above it (the MOB-28 surface seam, as Settings and Paywall).
 */
import React, { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { useArbor } from "../../context/ArborContext";
import { useProfile } from "../../context/ProfileContext";
import { useLanguage } from "../../context/LanguageContext";
import { DescribeSession } from "../../lib/describeChild";
import { describeServices, primeQuestionVoice, type QuestionVoice } from "../../lib/describeChildClient";
import { milestoneCandidateIds } from "../../lib/milestones/captureMatch";
import { comparisonMonthsOf } from "../../lib/age/forChild";
import { milestoneText } from "../../lib/milestoneData";
import type { AspectId } from "../../lib/aboutAspects";
import { UrgentSupport } from "../safety/UrgentSupport";
import DescribeChild from "./DescribeChild";
import DescribeReadback from "./DescribeReadback";
import DescribeThread from "./DescribeThread";
import { AiRecoveryCard, AiSlowNotice } from "../aiwait/AiWaitCards";
import { useAiWait } from "../aiwait/useAiWait";
import { aiWaitCopy } from "../aiwait/aiWaitCopy";
import { singleFlight } from "../../lib/aiWaitPolicy";
import Icon from "../ui/Icon";
import "./describe.css";

export default function TellArborMore({ onClose, aspect: openOn = null, mode = "write" }: {
  onClose: () => void;
  /** The area the conversation opens on (its fill pressed; the opening names it). */
  aspect?: AspectId | null;
  /** "voice": the mic comes first and takes the focus; dictation starts on the tap. */
  mode?: "write" | "voice";
}) {
  const { childProfile, milestones, setMilestoneObservation, restoreMilestone, retryMemoryReview, setActiveTab, openCaptureSheet } = useArbor();
  const { updateChild } = useProfile();
  const { t, aiLang, uiLang } = useLanguage();
  const Surface = useCompactSurface() ? Sheet : Modal;
  const lang: "en" | "he" = aiLang === "he" ? "he" : "en";
  const name = (childProfile.name || "").trim().split(/\s+/)[0] || childProfile.name;
  const [aspect, setAspect] = useState<AspectId | null>(openOn);
  const areaName = aspect ? t(`companion.about.aspect.${aspect}`) : "";
  const opening = aspect
    ? t("elev.describe.openingAspect", { name, area: uiLang === "he" ? areaName : areaName.toLocaleLowerCase("en") })
    : t("elev.describe.opening", { name });
  // The session reads the child and the milestones at call time, never a stale render.
  const live = useRef({ childProfile, milestones, lang });
  live.current = { childProfile, milestones, lang };
  const session = useMemo(() => new DescribeSession(describeServices({
    profile: () => live.current.childProfile,
    language: () => live.current.lang,
    updateChild: (id, patch) => updateChild(id, patch),
    milestoneCandidateIds: () => milestoneCandidateIds(live.current.milestones, comparisonMonthsOf(live.current.childProfile)),
    milestones: {
      find: (id) => live.current.milestones.find((m) => m.id === id),
      observe: (id) => setMilestoneObservation(id, "yes"),
      restore: restoreMilestone,
    },
    onMemoryChanged: retryMemoryReview,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [childProfile.id]);
  const state = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const [text, setText] = useState("");
  const [empty, setEmpty] = useState(false);
  const [viaMic, setViaMic] = useState(false);
  const primed = useRef<QuestionVoice | null>(null);
  const drafting = state.status === "drafting";
  const conversing = state.status === "asking" || (drafting && state.thread.length > 1);
  const showInput = !conversing && (state.status === "idle" || state.status === "drafting" || state.status === "failed");
  const showReadback = state.status === "ready" || state.status === "committing" || state.status === "kept";
  // V15 UX-05: the honest wait (opening answer only; the thread has its own)
  // and ONE request per tap — a second tap while one runs sends nothing.
  const wait = useAiWait(drafting && !conversing, "describe");
  const once = useRef(singleFlight()).current;
  const [stopped, setStopped] = useState(false);
  const waitCopy = aiWaitCopy(uiLang);
  const failedModel = state.status === "failed" && state.error === "model";
  const start = () => once(send);
  /** The approved non-AI path: the parent's own words, as a moment, through
   *  the capture sheet (its own receipt and Undo). Only on the parent's tap. */
  const keepAsMoment = () => {
    const words = text.trim();
    if (!words) return;
    onClose();
    openCaptureSheet({ initialText: words, initialTextParentWritten: true });
  };
  const send = async () => {
    setEmpty(false);
    setStopped(false);
    // Inside the tap: a mic answer primes the voice for the first question.
    primed.current?.cancel();
    primed.current = viaMic ? primeQuestionVoice() : null;
    const outcome = await session.start(text, opening);
    if (outcome === "empty") setEmpty(true);
    if (outcome !== "asking") { primed.current?.cancel(); primed.current = null; }
  };
  const milestoneTitle = (id: string) => {
    const milestone = live.current.milestones.find((m) => m.id === id);
    return milestone ? milestoneText(milestone, "title", t, { gender: childProfile.gender ?? null }) : undefined;
  };
  const waitNotice = <>
    {/* V15 UX-05: slow → the bounded wait and "Stop waiting" (the words stay). */}
    {drafting && wait.slow && <AiSlowNotice surface="describe" elapsedMs={wait.elapsedMs} onStop={() => { if (session.stop()) setStopped(true); }} testId="describe-slow" />}
    {stopped && state.status === "idle" && <p className="describe-note" role="status" data-testid="describe-stopped">{waitCopy.describe.stopped}</p>}
    {/* V15 UX-05: a failed draft says what happened, keeps the words, and
        offers ONE Retry and the approved non-AI path (keep as a moment). */}
    {failedModel && <AiRecoveryCard failure={state.failure || "error"} onRetry={text.trim() ? () => void start() : undefined} testId="describe-recovery">
      {text.trim() && <button type="button" className="aiwait-secondary" onClick={keepAsMoment} data-testid="describe-keep-moment">
        <Icon name="edit_note" size={18} /><span>{waitCopy.describe.keepMoment}</span>
      </button>}
      {text.trim() && <p className="aiwait-hint">{waitCopy.describe.keepMomentHint}</p>}
    </AiRecoveryCard>}
  </>;
  return <Surface open onClose={onClose} title={t("elev.describe.title", { name })} maxWidth="max-w-2xl">
    <div className="describe-modal" dir={uiLang === "he" ? "rtl" : "ltr"} data-testid="tell-arbor-more" data-aspect={aspect ?? undefined} data-mode={mode}>
      {showInput && <>
        <p className="describe-sub">{t("elev.describe.sub")}</p>
        <DescribeChild name={name} lang={lang} value={text} onChange={(next) => { setText(next); setEmpty(false); }} disabled={drafting} autoFocus onVoiceText={() => setViaMic(true)}
          aspect={aspect} onAspect={(id) => setAspect((current) => (current === id ? null : id))} opening={opening} voice={mode === "voice"} notice={waitNotice} />
        {/* B-ASKJB-49: the client screen or the route's 409: helplines in the request's language. */}
        {state.error === "crisis" && <UrgentSupport testId="describe-urgent-support" requestLang={lang} lead={t("elev.safety.paused")} onSafety={() => { onClose(); setActiveTab("safety"); }} />}
        {empty && <p className="describe-note" role="status">{t("elev.describe.empty")}</p>}
        <div className="describe-footer">
          <button type="button" className="describe-link" onClick={onClose} disabled={drafting}>{t("elev.describe.skip")}</button>
          {!failedModel && <button type="button" className="describe-keep-these" disabled={!text.trim() || drafting} onClick={() => void start()} data-testid="describe-play-back">
            {drafting ? t("elev.describe.drafting") : t("ob.step.continue")}
          </button>}
        </div>
      </>}
      {conversing && <DescribeThread name={name} lang={lang} session={session} primedVoice={primed} opening={opening} onSafety={() => { onClose(); setActiveTab("safety"); }} />}
      {showReadback && <DescribeReadback name={name} session={session} profile={childProfile} milestoneTitle={milestoneTitle} />}
      {state.status === "kept" && <div className="describe-footer">
        <button type="button" className="describe-link" onClick={onClose}>{t("elev.describe.close")}</button>
      </div>}
    </div>
  </Surface>;
}
