import { translate as inputText } from "../../lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import ConfirmCaptureReview from "./ConfirmCaptureReview";
import type { CaptureSource } from "./ConfirmCaptureReview";
import { MarkdownBlock } from "../ui/MarkdownBlock";
import { UrgentSupport } from "../safety/UrgentSupport";
import { Icon } from "../ui/Icon";
import RecordingIndicator from "../ui/RecordingIndicator";
import { useArbor } from "../../context/ArborContext";
import { abandonCaptureRequest, captureRequestPending, trackCaptureStarted } from "../../lib/kpiEvents";
import type { CaptureMode } from "../../context/ArborContext";
import { useToast } from "../../context/ToastContext";
import { useLanguage } from "../../context/LanguageContext";
import { api, EscalationRequiredError, getAiLanguage } from "../../lib/api";
import { raiseLineCrisis } from "../../lib/lineCrisis";
import { escalationCategories, renderEscalationMarkdown } from "../../safety/escalation";
import { BEHAVIOR_TYPES, DEFAULT_BEHAVIOR_TYPE, EXTRACT_CONTEXTS, behaviorTypeLabel, extractionNeedsIncidentType, extractionOpensIncidentReview, isIncidentType, normalizeExtractedLog, validateLogDraft } from "../../content/behaviorTaxonomy";
import type { BehaviorContext } from "../../types";
import type { DictationPhase } from "../../lib/speech";
import { speechSupported, startDictation } from "../../lib/speech";
import { microphoneRecovery } from "../../lib/microphoneRecovery";
import MicrophoneNotice from "../ui/MicrophoneNotice";
import { fileToThumbnail } from "../../lib/image";
import { HardMomentGuideContent } from "../behaviors/HardMomentsSection";
import { recentBehaviorTypes } from "../../content/hardMomentSurface";
import { availableHardMomentCards, matchToRecentBehaviors } from "../../content/selectCards";
import type { HardMomentContext } from "../../content/pilotRelease";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { patternEchoFor } from "../../lib/patternEcho";
import { undoSavedCapture } from "../../lib/savedCaptureUndo";
import { dayKey } from "../../practice/signals";
import { SayThis } from "../ui/AiBlock";
import { hardMomentPilotText } from "../../content/hardMomentPilotText";
import { hardMomentPublication } from "../../content/pilotRelease";
import { renderSayThis, type HardMomentCard } from "../../content/hardMomentCards";
import { scriptCard } from "../behaviors/hardMomentLastTime";
import { locText } from "../../content/hardMomentSurface";
import { isolate } from "../../lib/bidi";
import type { BehaviorLog } from "../../types";
import MilestoneProposalRow from "../loop/MilestoneProposalRow";
import { milestoneCandidateIds, milestoneMatchAllowed, requestMilestoneProposal } from "../../lib/milestones/captureMatch";
import { declineMilestoneProposal } from "../../lib/milestones/proposalLedger";
import type { MilestoneCaptureProposal } from "../../lib/captureProposals";
import { milestoneText } from "../../lib/milestoneData";
import { comparisonMonthsOf } from "../../lib/age/forChild";
import { createCaptureSession } from "../../lib/captureSession";
import { contextLabel } from "../behaviors/contextLabel";
import type { ShelfId } from "../../lib/shelves/registry";
import type { DomainId } from "../../lib/domains/registry";
import CaptureWhereArea, { areaFromHash, shelfForArea } from "./CaptureWhereArea";
// B-STATUS-01: the one receipt line and the one pending line of parent mode.
import { PendingLine, Receipt, carryReceipt, clearCarriedReceipt, undoThen } from "../ui/Receipt";
import { routeHash } from "../../lib/routes";
import { RECORD_DAY_ERROR_KEYS, moveRecordToDay, recordDayBounds, recordDayOf, validateRecordDay } from "../../lib/recordDate";
import { freshCaptureKeep, typedCaptureKeep, selectedCaptureKeep } from "../../lib/kept/captureKeep";
// F-CHILD-2: the hard-moment slider names its ends in words (aria-valuetext
// and the two anchors under it) instead of a bare number out of five; the
// review stepper and the evidence sheet read the same five words.
import { INTENSITY_WORDS, intensityWordKey } from "../../lib/intensityWords";
import AiDisclosureLine from "../companion/AiDisclosureLine";

/** Lightweight behavior log capture that can be opened from anywhere (e.g. Overview).
 *
 *  TJB-08 + B-TODAY-19: `mode` opens the ONE capture sheet in the modality
 *  the parent tapped — text, voice (already dictating) or photo (the file
 *  picker opens, with a preview and a remove control) — so Today and the
 *  Journal never hand a capture to another hub. The photo is the same
 *  in-doc thumbnail the Behaviors form stores (lib/image fileToThumbnail;
 *  Firebase Storage stays Guy's INF-6 gate). `promptKey` is the promptBank
 *  question the parent is answering: shown as a visible cue, never draft
 *  text, and stored on the log so "prompt answered" is a fact. */
export default function QuickLogModal({
  open,
  onClose,
  mode = "text",
  promptKey,
  hardMomentNow = false,
  hardMomentForm = false,
  review,
  editLogId,
  shelf: openedShelf,
  initialText,
  initialTextParentWritten = false,
  initialPhoto,
}: {
  open: boolean;
  initialText?: string;
  /** B-ASKJB-43: the opener vouches that `initialText` is the parent's own
   *  words (Ask's composer: typed or dictated from an empty field). Absent ⇒
   *  unknown provenance, saved with the negative "unverified" lineage. */
  initialTextParentWritten?: boolean;
  initialPhoto?: string;
  onClose: () => void;
  mode?: CaptureMode;
  /** B-TODAY-19: the elev.prompt.* key of the question being answered. */
  promptKey?: string | null;
  /** B-TODAY-10: opened from the "Hard moment" tile — the sheet leads with
   *  the pilot guide matched to the parent's recent moments (say this ·
   *  do now · escalation, zero model calls), then the hard-moment form. */
  hardMomentNow?: boolean;
  /** H01 "Keep the moment" (a Right-now answer): open straight into the
   *  hard-moment form, without the guide lead (Arbor's answer already gave
   *  the words). */
  hardMomentForm?: boolean;
  /** B-ASKJB-30: the draft is already filled (an AI extraction) — open
   *  straight into ConfirmCaptureReview with this provenance. The only write
   *  is Confirm (fail-closed: an AI draft never saves unreviewed). */
  review?: CaptureSource;
  /** B-ASKJB-30: edit this log in place — the incident form opens prefilled
   *  (openCaptureSheet ran startEditLog); Save updates the row through
   *  handleAddLog's editingLogId branch. */
  editLogId?: string;
  /** B-LOOP-11: opened from a journal shelf page — the plain moment is filed
   *  on that shelf (addMoment's shelf seam); a milestone proposal still asks
   *  the parent to confirm. */
  shelf?: ShelfId;
}) {
  const {
    newLogType,
    setNewLogType,
    newLogIntensity,
    setNewLogIntensity,
    newLogTrigger,
    setNewLogTrigger,
    newLogResponse,
    setNewLogResponse,
    newLogDuration,
    setNewLogDuration,
    newLogContext,
    setNewLogContext,
    newLogNotes,
    setNewLogNotes,
    newLogPhoto,
    setNewLogPhoto,
    newLogScript,
    setNewLogScript,
    childProfile,
    behaviorLogs,
    handleAddLog,
    autofillLogTemplate,
    addMoment,
    deleteLog,
    restoreLog,
    seedCoach,
    cancelEditLog,
    milestones,
    setMilestoneObservation,
    fileMomentOnShelf,
    setActiveTab,
  } = useArbor();
  const { toast } = useToast();
  // V15 UX-03: an edit may correct the record's day — any past day back to
  // the birth date, never a future one. The row's own timestamp is the only
  // date; no reason field, no new ledger.
  const editedLog = editLogId ? behaviorLogs.find((l) => l.id === editLogId) ?? null : null;
  const [recordDay, setRecordDay] = useState("");
  useEffect(() => {
    if (open && editedLog) setRecordDay(recordDayOf(editedLog.timestamp) ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editedLog?.id]);
  const dayBounds = recordDayBounds(childProfile.birthDate);
  const dayProblem = editedLog ? validateRecordDay(recordDay, { birthDate: childProfile.birthDate }) : null;
  /** False (and says why, focusing the day) when the edited day is not allowed. */
  const editDayAllowed = (): boolean => {
    if (!dayProblem) return true;
    toast(t(RECORD_DAY_ERROR_KEYS[dayProblem]), "error");
    if (typeof document !== "undefined") document.getElementById("quick-log-day")?.focus();
    return false;
  };
  const { t, uiLang } = useLanguage();
  const sessionRef = useRef(createCaptureSession());
  sessionRef.current.sync(`${childProfile.id}:${editLogId ?? "new"}`, open);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [photoPreparing, setPhotoPreparing] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  useEffect(() => () => { sessionRef.current.invalidate(); stopRef.current?.(); }, []);
  const [reviewing, setReviewing] = useState(false);
  // AI-CAP-3: factual provenance of the current draft — 'ai-draft' whenever
  // the extraction seam filled the fields (the review line must never claim
  // the parent wrote what the model drafted), 'text' for a hand-filled form.
  const [source, setSource] = useState<CaptureSource>("text");
  const [drafting, setDrafting] = useState(false);
  // TJB-01: the modal opens as a ONE-field moment ("What happened?") — the
  // Journal's "catch the moment" promise. The incident form (type, intensity,
  // what you tried) is opt-in behind "This was a hard moment", so a joyful
  // moment never has to invent a challenge type or a parent response.
  const [hardMoment, setHardMoment] = useState(false);
  // F-CHILD-2: the optional Area chip files a plain moment on that area's
  // shelf (else the shelf the sheet was opened from); opened from a filtered
  // Moments view, the chip starts on that view's area. Never inferred.
  const [area, setArea] = useState<DomainId | null>(null);
  const shelf = (area ? shelfForArea(area) : undefined) ?? openedShelf;
  // F-CHILD-2: Write · Dictate · Photo. Dictate is "on" while listening;
  // Photo shows the picker tile and its note.
  const [captureMode, setCaptureMode] = useState<"text" | "photo">(mode === "photo" ? "photo" : "text");
  const [keepDraft, setKeepDraft] = useState(() => initialText !== undefined ? freshCaptureKeep(initialText, initialTextParentWritten) : freshCaptureKeep(newLogTrigger));
  const keepAllowed = !editLogId && !review && source !== "ai-draft" && keepDraft.parentWritten && keepDraft.text === newLogTrigger && !!newLogTrigger.trim();
  const kept = keepAllowed ? selectedCaptureKeep(keepDraft, newLogTrigger, hardMoment) : undefined;
  // Full translation keys keep grammatical variants explicit. These are
  // wording choices, not icon names or a different capture/persistence kind.
  const keepLabels = childProfile.gender === "girl"
    ? { said: "kept.capture.said.female", by_herself: "kept.capture.by_herself.female" }
    : childProfile.gender === "boy"
      ? { said: "kept.capture.said.male", by_herself: "kept.capture.by_herself.male" }
      : { said: "kept.capture.said.neutral", by_herself: "kept.capture.by_herself.neutral" };
  // Extraction may fill notes/response too, so its negative lineage lasts
  // for this capture even if the parent replaces only the main text.
  const contentSource: BehaviorLog["contentSource"] = source === "ai-draft" ? "ai_draft"
    : keepDraft.parentWritten && keepDraft.text === newLogTrigger ? undefined
    : initialText !== undefined || source === "photo" ? "unverified" : undefined;
  const contentProvenance = contentSource ? { contentSource } : {};
  // B-TODAY-01: the dictation callback outlives the render that armed it, so
  // the branch it was spoken into is read through a ref, not a stale closure.
  const hardMomentRef = useRef(false);
  hardMomentRef.current = hardMoment;
  const toggleHardMoment = (on: boolean) => {
    setHardMoment(on);
    if (on) setKeepDraft(draft => ({ ...draft, selected: undefined, manual: true }));
    if (on && !isIncidentType(newLogType)) { setNewLogType(DEFAULT_BEHAVIOR_TYPE); setNewLogDuration(15); }
    if (!on) { setNewLogType("Moment"); setNewLogDuration(0); }
  };
  // AI-CAP-3 firewall condition: a 409 on the TYPED path renders the FULL
  // crisis-resources surface (never a toast) and writes ZERO draft fields —
  // the ApiError must not fall through to sentence-into-trigger.
  const [escalationMarkdown, setEscalationMarkdown] = useState<string | null>(null);
  // B-ASKJB-49: a kept moment whose words the milestone match's extract
  // screened as crisis (409): its reply carries the crisis card.
  const [replyCrisisLogId, setReplyCrisisLogId] = useState<string | null>(null);
  // TJB-08: dictation state, mirroring BehaviorsTab's contract exactly —
  // continuous with generous endpointing (AI-CAP-6), live interim caption
  // (AI-V7), and the parent's UI language (AI-CAP-2), so a Hebrew parent's
  // speech is never transcribed as English garbage.
  const [capturePhase, setCapturePhase] = useState<DictationPhase | null>(null);
  const listening = capturePhase !== null;
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voiceInterim, setVoiceInterim] = useState("");
  const stopRef = useRef<(() => void) | null>(null);
  // B-TODAY-15: Today's text tile and voice tile open this sheet directly, so
  // neither emitted capture_started and a voice save was counted as "text".
  // The sheet now starts the funnel on open — unless a request is already in
  // flight (the ENG-01 nudge reaches it through requestCapture) — and a close
  // without a save abandons the request so a later save is not misattributed.
  // (A save consumes the request in trackCaptureSaved, so abandoning after a
  // save is a no-op.)
  const startedHere = useRef(false);
  useEffect(() => {
    if (open) {
      if (!captureRequestPending()) {
        trackCaptureStarted(mode === "voice" ? "voice" : mode === "photo" ? "photo" : "text");
        startedHere.current = true;
      }
      return;
    }
    if (startedHere.current) abandonCaptureRequest();
    startedHere.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // B-TODAY-19: the photo rides the moment in place (in-doc thumbnail). It is
  // mirrored into the shared draft too, so the hard-moment form's
  // handleAddLog keeps it if the parent flips the toggle.
  const [photo, setPhoto] = useState("");
  const captureChildRef = useRef(childProfile.id);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const attachPhoto = (value: string) => {
    setPhoto(value);
    setNewLogPhoto(value);
  };
  const onPhotoPicked = async (file: File | undefined) => {
    if (!file || busyRef.current) return;
    const isCurrent = sessionRef.current.lease("photo");
    setPhotoPreparing(true);
    try {
      const thumbnail = await fileToThumbnail(file);
      if (isCurrent()) attachPhoto(thumbnail);
    } catch {
      if (isCurrent()) toast(t("beh.toast.imageError"), "error");
    } finally {
      if (isCurrent()) setPhotoPreparing(false);
    }
  };
  useEffect(() => {
    if (!open) return;
    if (initialText !== undefined) {
      setNewLogTrigger(initialText);
      setKeepDraft(freshCaptureKeep(initialText, initialTextParentWritten));
    }
    if (initialPhoto) attachPhoto(initialPhoto);
    else if (editLogId) setPhoto(newLogPhoto);
  }, [open, initialText, initialPhoto]);
  useEffect(() => {
    const childChanged = captureChildRef.current !== childProfile.id;
    captureChildRef.current = childProfile.id;
    if (childChanged) onClose();
    if (!open || childChanged) {
      setReply(null);
      setMsProposal(null);
      setMsDone(false);
      setReviewing(false);
      setDrafting(false);
      setSaving(false);
      busyRef.current = false;
      setSaveError(null);
      setPhotoPreparing(false);
      setDetailsOpen(false);
      setCapturePhase(null);
      setVoiceInterim("");
      setSource("text");
      setKeepDraft(freshCaptureKeep());
      setEscalationMarkdown(null);
      setHardMoment(false);
      setArea(null);
      setCaptureMode("text");
      setVoiceNotice(null);
      stopRef.current?.();
      setPhoto((had) => {
        if (had) setNewLogPhoto("");
        return "";
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, childProfile.id]);
  // B-TODAY-10: the tile's sheet opens on the hard-moment branch, with the
  // guide matched to the parent's own recent moment types preselected
  // (matchToRecentBehaviors(recentBehaviorTypes(logs))[0]); with no match,
  // the first guide available for this child's age. Zero model calls.
  // B-ASKJB-30: arrive in the right state. A review opens on the review
  // step over the shared draft; an edit opens the incident form as-is (the
  // type stays the log's own — never forced to the default incident type).
  useEffect(() => {
    if (!open) return;
    if (review) {
      setSource(review);
      setHardMoment(true);
      setReviewing(true);
    } else if (editLogId) {
      setHardMoment(isIncidentType(newLogType));
      setDetailsOpen(Boolean(newLogNotes || newLogContext));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, review, editLogId]);
  useEffect(() => {
    if (!open) return;
    setCaptureMode(mode === "photo" ? "photo" : "text");
    if (!editLogId) setArea(areaFromHash());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const closeSheet = () => {
    sessionRef.current.invalidate();
    setKeepDraft(freshCaptureKeep());
    // B-DATA-16: an abandoned capture never carries its guide into the next one.
    if (newLogScript) setNewLogScript("");
    stopRef.current?.();
    // An edit that is closed without saving must not leave editingLogId armed.
    if (editLogId) cancelEditLog();
    onClose();
  };
  useEffect(() => {
    if (open && hardMomentNow) toggleHardMoment(true);
    // B-DATA-16: a guide's "I used these words" opens the hard-moment form.
    else if (open && !editLogId && !review && newLogScript) toggleHardMoment(true);
    // H01: Keep the moment from a Right-now answer opens the hard-moment form.
    else if (open && !editLogId && !review && hardMomentForm) toggleHardMoment(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hardMomentNow, hardMomentForm]);
  // B-DATA-16: the guide the parent said they used — its Say-this words,
  // quoted, and where they came from ("From the Refusal guide"); removable.
  const usedScript = scriptCard(newLogScript, new Date(), uiLang === "he" ? "he" : "en");
  const scriptLang = uiLang === "he" ? "he" : "en";
  const usedScriptTitle = usedScript ? locText(usedScript.title, scriptLang) : "";
  const usedScriptWords = usedScript ? locText(renderSayThis(usedScript, (childProfile.name || "").split(" ")[0]), scriptLang) : "";
  const usedScriptQuote = usedScriptWords ? t("elev.loop.ms.quoted", { text: usedScriptWords }) : "";
  const usedScriptFrom = usedScriptTitle ? t("elev.closeloop.hm.usedFrom", { guide: usedScriptTitle }) : "";
  const hardGuide = (() => {
    if (!open || !hardMomentNow) return null;
    const now = new Date();
    const context: HardMomentContext = { now, ageMonths: ageMonthsFromProfile(childProfile, now), locale: uiLang === "he" ? "he" : "en" };
    const card =
      matchToRecentBehaviors(recentBehaviorTypes(behaviorLogs, now), undefined, now, context.ageMonths, context.locale)[0] ??
      availableHardMomentCards(context)[0];
    return card ? { card, context } : null;
  })();

  /* B-TODAY-20 — the sheet replies after Save. It swaps to one beat and stays
     open until "Done": line 1 is the count-only pattern echo (patternEchoFor,
     ≥3 of the same type in 21 days) or "Kept in {name}'s journal"; line 2 is
     ONE next move — the matched pilot guide's Say-this for a hard moment, or
     "Talk it through" (seedCoach, source post-capture, prefill only) for
     a plain one; Undo removes the row (lib/savedCaptureUndo).
     Zero model calls. F-TALK-2: this is the post-capture offer's only home;
     the floating strip Shell used to mount is deleted. */
  const [reply, setReply] = useState<null | { log: BehaviorLog; hard: boolean; seed: string }>(null);
  const [sayCopied, setSayCopied] = useState(false);
  const logIdsRef = useRef<string[]>([]);
  logIdsRef.current = behaviorLogs.map((l) => l.id);
  // B-LOOP-06 — a saved plain moment may come back with ONE milestone
  // proposal (the extract seam with the child's open in-window candidates;
  // server-validated). Nothing writes until the parent taps Add / File it.
  const [msProposal, setMsProposal] = useState<MilestoneCaptureProposal | null>(null);
  const [msDone, setMsDone] = useState(false);
  useEffect(() => {
    if (!open) {
      setReply(null);
      setSayCopied(false);
      setMsProposal(null);
      setMsDone(false);
    }
  }, [open]);
  const msTitle = (() => {
    const id = msProposal?.milestoneId;
    const m = id ? milestones.find((x) => x.id === id) : undefined;
    return m ? milestoneText(m, "title", t, { gender: childProfile.gender }) : undefined;
  })();
  const acceptMilestoneProposal = async () => {
    if (!msProposal || busyRef.current) return;
    const isCurrent = sessionRef.current.lease("write");
    busyRef.current = true; setSaving(true); setSaveError(null);
    try {
      if (msProposal.kind === "milestone" && msProposal.milestoneId) {
        await setMilestoneObservation(msProposal.milestoneId, "yes", { source: "ai_proposed_parent_confirmed", provenance: msProposal.logId });
      }
      await fileMomentOnShelf(msProposal.logId, msProposal.shelf, msProposal.kind === "milestone" ? msProposal.milestoneId : undefined, reply?.log);
      if (isCurrent()) setMsDone(true);
    } catch {
      if (isCurrent()) setSaveError(t("companion.capture.saveError"));
    } finally {
      if (isCurrent()) { busyRef.current = false; setSaving(false); }
    }
  };
  const declineMilestoneProposalRow = () => {
    if (!msProposal) return;
    declineMilestoneProposal(childProfile.id, msProposal.logId);
    setMsProposal(null);
  };
  const firstName = (childProfile.name || "").split(" ")[0];
  const replyLocale = uiLang === "he" ? "he" : "en";
  const replyEcho = reply
    ? patternEchoFor([...behaviorLogs.filter((l) => l.id !== reply.log.id), reply.log], reply.log.behaviorType, dayKey(new Date()))
    : null;
  const replyCard: HardMomentCard | null = (() => {
    if (!reply?.hard) return null;
    const now = new Date();
    const ctx: HardMomentContext = { now, ageMonths: ageMonthsFromProfile(childProfile, now), locale: replyLocale };
    return (
      matchToRecentBehaviors([reply.log.behaviorType], undefined, now, ctx.ageMonths, ctx.locale)[0] ??
      (hardGuide?.card && hardMomentPublication(hardGuide.card, ctx) ? hardGuide.card : null)
    );
  })();
  const undoReply = async () => {
    if (!reply || busyRef.current) return;
    const isCurrent = sessionRef.current.lease("write");
    busyRef.current = true; setSaving(true); setSaveError(null);
    try {
      const result = await undoSavedCapture(reply.log.id, { readLogIds: () => logIdsRef.current, removeLog: deleteLog });
      if (!isCurrent()) return;
      if (!result.undone) { setSaveError(t("companion.capture.undoError")); return; }
      setReply(null);
      closeSheet();
      toast(t("elev.capture.reply.undone"), "info");
    } catch {
      if (isCurrent()) setSaveError(t("companion.capture.undoError"));
    } finally {
      if (isCurrent()) { busyRef.current = false; setSaving(false); }
    }
  };

  // F-CHILD-2: "Another moment" returns the saved sheet to an empty form.
  // The saved row stays saved; a new capture starts its own funnel.
  const anotherMoment = () => {
    setReply(null);
    setSayCopied(false);
    setMsProposal(null);
    setMsDone(false);
    setSaveError(null);
    // the next moment starts where this one did: a filtered Moments view's area stays prefilled
    setArea(areaFromHash());
    setCaptureMode("text");
    setKeepDraft(freshCaptureKeep());
    setSource("text");
    setReviewing(false);
    toggleHardMoment(hardMomentNow);
    if (!captureRequestPending()) {
      trackCaptureStarted("text");
      startedHere.current = true;
    }
  };
  const focusMomentField = () => {
    if (typeof document === "undefined") return;
    document.getElementById(hardMoment ? "quick-log-trigger" : "quick-log-moment")?.focus();
  };
  const segment = (on: boolean) => on
    ? { background: "var(--arbor-ink)", color: "var(--arbor-paper)" }
    : { background: "transparent", color: "var(--arbor-ink)" };

  // Photo mode opens the picker on arrival — the tap on the tile is the
  // gesture (same 120 ms hand-off the Behaviors form uses); the visible
  // "Add a photo" control stays for browsers that block the programmatic tap.
  useEffect(() => {
    if (!open || mode !== "photo") return;
    const timer = window.setTimeout(() => photoInputRef.current?.click(), 120);
    return () => window.clearTimeout(timer);
  }, [open, mode]);
  // TODAY-3: the review step is the SHARED ConfirmCaptureReview contract
  // (also rendered by BehaviorsTab for voice/photo/handoff captures — one
  // contract, never a forked path). CODEX-7: its provenance line states only
  // the factual source ("written by you" / "drafted by Arbor"); NO static
  // confidence/certainty wording may return (firewall generative-honesty
  // rule; guarded by todayConsolidation.test.ts + confirmCaptureReview.test.ts).

  // AI-CAP-3: typed capture through the ONE hardened extraction seam — a messy
  // sentence + Enter yields a fully-prefilled review card in one model
  // round-trip. Every field is clamped via the shared taxonomy module
  // (AI-CAP-8); an empty extracted response prefills a neutral, editable
  // placeholder. Extraction failure (non-escalation) leaves today's manual
  // form untouched — the typed sentence stays in the trigger field.
  const TYPED_EXTRACT_MIN_CHARS = 25;
  // The typed or dictated words are already in the field when extraction
  // escalates. An escalated transcript may never survive in an ordinary
  // editable draft: dismissing the alert must not hand back a saveable form
  // holding the crisis text (the contract the Behaviors form kept before it
  // moved to this sheet). Clears only; never fills a field.
  // B-INF-13: the ONE draft reset — Discard and the escalation branch both run it.
  const resetDraft = () => {
    setNewLogTrigger(""); setNewLogNotes(""); setNewLogResponse("");
    setKeepDraft(freshCaptureKeep()); setReviewing(false); setSource("text");
  };
  // B-TODAY-01: `from` names the form the words were captured in. From the
  // ONE-field moment form, the incident review opens ONLY when the model's
  // label really is an incident type (extractionOpensIncidentReview);
  // otherwise the parent's words stay verbatim in the moment field
  // (source "voice") and Save writes a Moment at intensity 1 via addMoment.
  // The hard-moment form's path is unchanged. Zero added model calls.
  // B-ASKJB-46: one request, two leases. "extract" fills fields and is retired
  // the moment the parent edits (stale model words never overwrite theirs).
  // "screen" carries the escalation verdict on the words that were sent and
  // outlives an edit: only closing, a child change or a replacement
  // extraction retires it. Typing during the drafting pause therefore cannot
  // swallow a 409 — the alert still shows and every text field is cleared —
  // and Save stays locked (drafting) until the server has answered.
  const extractFromTyped = async (text: string, from: "moment" | "incident" = "incident") => {
    if (busyRef.current) return;
    const isCurrent = sessionRef.current.lease("extract");
    const screenCurrent = sessionRef.current.lease("screen");
    setDrafting(true);
    setEscalationMarkdown(null);
    try {
      const d = await api.extractLog({ message: text, childProfile, language: getAiLanguage() });
      if (!isCurrent()) return;
      // B-ASKJB-48: a free label that names only a context (sibling, dinner,
      // bedtime, tablet) is a neutral Moment; from the hard-moment form the
      // parent's own toggle is the incident cue (incidentDeclared).
      const n = normalizeExtractedLog(d, text, { incidentDeclared: from === "incident" });
      if (from === "moment" && !extractionOpensIncidentReview(n)) return;
      // An unmatched label never replaces the incident type the parent chose
      // (the incident select lists incident types only). A concern with no
      // canonical type opens the hard-moment form with no type preset.
      const chooseType = from === "moment" && extractionNeedsIncidentType(n);
      if (isIncidentType(n.behaviorType)) setNewLogType(n.behaviorType);
      else if (chooseType) setNewLogType("");
      if (typeof n.intensity === "number") setNewLogIntensity(n.intensity);
      setNewLogDuration(n.durationMinutes);
      setNewLogContext(n.context as BehaviorContext);
      setNewLogTrigger(n.trigger);
      setKeepDraft(freshCaptureKeep(n.trigger));
      setNewLogResponse(n.response || t("beh.extract.noResponse"));
      if (n.notes) setNewLogNotes(n.notes);
      setSource("ai-draft");
      setHardMoment(true);
      // The parent picks the type in the form; Save then opens the review.
      if (chooseType) return;
      setReviewing(true);
    } catch (err) {
      // FAIL-CLOSED: the escalation branch runs FIRST, on the screening lease
      // (an edit does not retire it), and writes no draft field.
      if (err instanceof EscalationRequiredError) {
        if (!screenCurrent()) return;
        // H03 · B-ASKJB-49: the helplines also wait on the Arbor Line after the sheet closes.
        raiseLineCrisis({ childId: childProfile.id, requestLang: getAiLanguage() });
        resetDraft();
        const match =
          escalationCategories.find((c) => c.category === err.category) ??
          escalationCategories[0];
        setEscalationMarkdown(renderEscalationMarkdown({ category: match.category, label: match.label, resources: match.resources }));
      } else {
        if (!isCurrent()) return;
        // Only AFTER the escalation branch: degrade to today's manual form —
        // the sentence is already in the trigger field, nothing is lost.
        toast(t("beh.toast.voiceFallback"), "info");
      }
    } finally {
      if (screenCurrent()) setDrafting(false);
    }
  };

  /* TJB-08 — voice capture, in place.
     The finalized transcript lands in the ONE moment field, exactly where a
     typed sentence lands, and then takes the SAME hardened path: long enough
     and it goes through api.extractLog into the shared ConfirmCaptureReview;
     too short and it simply sits in the field for the parent to finish. So the
     escalation screen, the taxonomy clamp and the explicit-confirm gate all
     apply unchanged — there is no second capture path, only a second way of
     filling the same field. Provenance is honest on both branches: "voice"
     for a transcript the parent finishes themselves, and "ai-draft" the moment
     extraction fills the fields — the review line must never claim the parent
     wrote what the model drafted (CODEX-7). */
  const startVoice = () => {
    if (busyRef.current) return;
    if (listening) {
      stopRef.current?.();
      return;
    }
    if (!speechSupported()) {
      // Not an error to recover from — the modal stays open on the typed form,
      // which is a strictly better outcome than the old hub switch.
      setVoiceNotice(microphoneRecovery("unsupported", uiLang));
      return;
    }
    const isCurrent = sessionRef.current.lease("voice");
    setVoiceNotice(null);
    setCapturePhase("starting");
    setVoiceInterim("");
    stopRef.current = startDictation(
      {
        onResult: (text) => {
          if (!isCurrent() || busyRef.current) return;
          const said = text.trim();
          if (!said) return;
          setNewLogTrigger(said);
          setKeepDraft(freshCaptureKeep(said, true));
          setSource(current => current === "ai-draft" ? current : "voice");
          if (said.length >= TYPED_EXTRACT_MIN_CHARS) void extractFromTyped(said, hardMomentRef.current ? "incident" : "moment");
        },
        onPhase: phase => { if (isCurrent()) setCapturePhase(phase); },
        onInterim: (text) => { if (isCurrent()) setVoiceInterim(text); },
        onError: (reason) => { if (isCurrent()) setVoiceNotice(microphoneRecovery(reason, uiLang)); },
        onEnd: () => {
          if (!isCurrent()) return;
          setCapturePhase(null);
          setVoiceInterim("");
          stopRef.current = null;
        },
      },
      uiLang === "he" ? "he-IL" : "en-US",
      { continuous: true },
    );
  };

  // Opening the modal in voice mode starts dictating immediately — the tap on
  // Today's mic tile IS the consent, and asking for a second tap inside the
  // modal would make the in-place path slower than the hub switch it replaces.
  const armedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      armedRef.current = false;
      return;
    }
    if (mode !== "voice" || armedRef.current) return;
    // StrictMode can dispose and replay a freshly opened sheet. Only its
    // surviving effect may claim the microphone.
    let current = true;
    queueMicrotask(() => {
      if (!current) return;
      armedRef.current = true;
      startVoice();
    });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  // TJB-01: the plain-moment save — one field, one tap, no review step (there
  // is nothing drafted to review; the parent wrote every word).
  // B-ASKJB-46: `drafting` is NOT reset here. It is owned by the screening
  // lease and lifts only when the server has answered for the words that were
  // sent (or the sheet closes), so Save cannot run between an edit and a 409.
  const stopCaptureWork = () => {
    sessionRef.current.retire("voice");
    sessionRef.current.retire("extract");
    stopRef.current?.(); stopRef.current = null;
    setCapturePhase(null); setVoiceInterim("");
  };
  const changeTrigger = (text: string) => {
    stopCaptureWork();
    setNewLogTrigger(text);
    setKeepDraft(draft => typedCaptureKeep(draft, newLogTrigger, text));
  };
  const saveMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current || drafting || photoPreparing) return;
    if (editLogId) { await confirm(e); return; }
    const words = newLogTrigger.trim() || (photo ? t("elev.capture.photo.caption") : "");
    if (!words) { toast(t("beh.toast.fillTrigger"), "error"); return; }
    const typedWords = newLogTrigger.trim();
    stopCaptureWork();
    const isCurrent = sessionRef.current.lease("write");
    busyRef.current = true; setSaving(true); setSaveError(null);
    try {
      const written = await addMoment(words, {
        ...(photo ? { photoAttachment: photo } : {}),
        ...(promptKey ? { promptKey } : {}),
        ...(shelf ? { shelf } : {}),
        ...(kept ? { kept } : {}),
        ...contentProvenance,
        ...(newLogContext ? { context: newLogContext } : {}),
        ...(newLogNotes.trim() ? { notes: newLogNotes.trim() } : {}),
        // The inline alert below is this failure's one message (draft kept).
        callerShowsFailure: true,
      });
      if (!isCurrent()) return;
      if (!written) { setSaveError(t("companion.capture.saveError")); return; }
      setNewLogTrigger(""); setNewLogNotes(""); setNewLogContext(""); attachPhoto("");
      setKeepDraft(freshCaptureKeep());
      setReply({ log: written, hard: false, seed: t("elev.capture.reply.seed", { name: firstName, text: written.trigger }) });
      setMsProposal(null); setMsDone(false);
      if (milestoneMatchAllowed(written, { childId: childProfile.id, hard: false, photoOnly: !typedWords })) {
        const proposalCurrent = sessionRef.current.lease("proposal");
        const candidateIds = milestoneCandidateIds(milestones, comparisonMonthsOf(childProfile));
        void requestMilestoneProposal({ extract: api.extractLog, log: written, childProfile, language: getAiLanguage(), candidateIds })
          .then((p) => { if (proposalCurrent() && p) setMsProposal(p); })
          .catch((err) => {
            // The moment is saved; an optional proposal may be unavailable.
            // B-ASKJB-49: a 409 is the crisis screen on the kept words.
            if (err instanceof EscalationRequiredError && proposalCurrent()) setReplyCrisisLogId(written.id);
          });
      }
    } catch {
      if (isCurrent()) setSaveError(t("companion.capture.saveError"));
    } finally {
      if (isCurrent()) { busyRef.current = false; setSaving(false); }
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current || drafting || photoPreparing) return;
    stopCaptureWork();
    // B-ASKJB-48: no type preset yet (a concern Arbor could not type): the
    // parent chooses it before the review; the select says so.
    if (hardMoment && !isIncidentType(newLogType)) {
      if (typeof document !== "undefined") document.getElementById("quick-log-type")?.focus();
      return;
    }
    if (validateLogDraft({ behaviorType: newLogType, trigger: newLogTrigger, response: newLogResponse })) {
      toast(t("ql.errToast"), "error");
      return;
    }
    if (!editDayAllowed()) return;
    setReviewing(true);
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current || drafting || photoPreparing) return;
    stopCaptureWork();
    // AI-CAP-5: inline review editing can empty a required field — keep the
    // review open with a calm error instead of a silent failed write.
    if (validateLogDraft({ behaviorType: newLogType, trigger: newLogTrigger, response: newLogResponse })) {
      e.preventDefault();
      toast(t("ql.errToast"), "error");
      return;
    }
    if (!editDayAllowed()) return;
    // AI-CAP-7 → B-TODAY-20: snapshot the confirmed fields BEFORE
    // handleAddLog resets the form; the seed is the reply panel's fallback
    // move when no pilot guide matches (prefill only, source post-capture).
    const confirmedPrompt = t("beh.postCapture.prompt", {
      name: firstName,
      type: behaviorTypeLabel(newLogType, t),
      trigger: newLogTrigger,
      response: newLogResponse,
    });
    // V15 UX-03: only a changed day rewrites the row's time (the same day keeps it exactly).
    const movedAt = editedLog && recordDay ? moveRecordToDay(editedLog.timestamp, recordDay) : null;
    const correctedDay = movedAt && movedAt !== editedLog?.timestamp ? { timestamp: movedAt } : {};
    const isCurrent = sessionRef.current.lease("write");
    // B-STATUS-01: the row as it was, for the edit receipt's Undo.
    const beforeEdit = editLogId ? behaviorLogs.find((l) => l.id === editLogId) ?? null : null;
    busyRef.current = true; setSaving(true); setSaveError(null);
    try {
      const written = await handleAddLog(e, { callerShowsFailure: true, ...contentProvenance, ...correctedDay });
      if (!isCurrent()) return;
      if (!written) { setSaveError(t("companion.capture.saveError")); return; }
      setReviewing(false); setSource("text");
      if (editLogId) {
        // B-STATUS-01: the sheet closes onto the page the edit came from; the
        // answer is carried there (Shell's receipt slot, this child only),
        // with a link to the Journal and Undo back to the row as it was.
        carryReceipt({
          text: t("elev.loop.receipt.momentEdited"),
          link: { where: t("nav.tab.journal"), href: `#${routeHash("journal")}`, testId: "moment-edited-open" },
          undo: beforeEdit ? { label: t("elev.keep.undo"), testId: "moment-edited-undo", onUndo: undoThen(() => restoreLog(beforeEdit), () => clearCarriedReceipt("app")) } : null,
        }, "app", { childId: childProfile.id });
        closeSheet();
        return;
      }
      setReply({ log: written, hard: isIncidentType(written.behaviorType), seed: confirmedPrompt });
    } catch {
      if (isCurrent()) setSaveError(t("companion.capture.saveError"));
    } finally {
      if (isCurrent()) { busyRef.current = false; setSaving(false); }
    }
  };

  const discard = () => {
    resetDraft();
    closeSheet();
  };

  const optionalDetails = (
    <details open={detailsOpen} onToggle={(e) => setDetailsOpen(e.currentTarget.open)} className="rounded-xl px-3" style={{ border: "1px solid var(--arbor-rule)" }}>
      <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold" style={{ color: "var(--arbor-ink-soft)" }}>{t("companion.capture.details")}</summary>
      <div className="space-y-3 pb-3">
        {hardMoment && <div data-testid="quicklog-starters" className="space-y-2">
          <p className="t-sm font-bold">{t("beh.quickFill")}</p>
          <p className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("beh.starters.hint")}</p>
          <div className="flex flex-wrap gap-2">
            {(["morning", "screen", "sibling"] as const).map((starter) => (
              <button key={starter} type="button" data-log-starter={starter} onClick={() => { stopCaptureWork(); autofillLogTemplate(starter); }} className="min-h-11 rounded-xl px-3 t-sm font-semibold" style={{ border: "1px solid var(--arbor-rule)", color: "var(--arbor-ink)", background: "var(--arbor-paper-elevated)" }}>
                {t(`beh.qf.${starter}`)}
              </button>
            ))}
          </div>
        </div>}

        {hardMoment && <div className="space-y-1">
          <label htmlFor="quick-log-context" className="block text-xs font-bold">{t("ql.review.context")}</label>
          <select id="quick-log-context" value={newLogContext} onChange={(e) => setNewLogContext(e.target.value as BehaviorContext | "")} className="min-h-11 w-full rounded-xl p-2 text-sm" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)" }}>
            <option value="">{t("companion.capture.noPlace")}</option>
            {EXTRACT_CONTEXTS.map((context) => <option key={context} value={context}>{contextLabel(context, t)}</option>)}
          </select>
        </div>}
        {hardMoment && <div className="space-y-1">
          <label htmlFor="quick-log-duration" className="block text-xs font-bold">{t("ql.review.duration")}</label>
          <input id="quick-log-duration" type="number" min={0} value={newLogDuration} onChange={(e) => setNewLogDuration(Math.max(0, Number(e.target.value) || 0))} className="min-h-11 w-full rounded-xl p-2 text-sm" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)" }}/>
        </div>}
        <div className="space-y-1">
          <label htmlFor="quick-log-notes" className="block text-xs font-bold">{t("beh.notes")}</label>
          <textarea id="quick-log-notes" dir="auto" value={newLogNotes} onChange={(e) => setNewLogNotes(e.target.value)} rows={3} className="min-h-11 w-full rounded-xl p-2 text-sm" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)" }}/>
        </div>
      </div>
    </details>
  );

  // V15 UX-03: one native day control, in the existing edit sheet only.
  const editDayField = editedLog ? (
    <div className="space-y-1">
      <label htmlFor="quick-log-day" className="block text-xs font-bold">{t("elev.waveR.record.dateLabel")}</label>
      <input
        id="quick-log-day" type="date" data-testid="quicklog-edit-day" value={recordDay}
        min={dayBounds.min} max={dayBounds.max} required
        aria-invalid={Boolean(dayProblem)} aria-describedby={dayProblem && recordDay ? "quick-log-day-error" : undefined}
        onChange={(e) => setRecordDay(e.target.value)}
        className="min-h-[44px] w-full rounded-xl p-2 text-sm"
        style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}
      />
      {dayProblem && recordDay && <p id="quick-log-day-error" data-testid="quicklog-edit-day-error" role="alert" className="text-xs" style={{ color: "var(--arbor-ink)" }}>{t(RECORD_DAY_ERROR_KEYS[dayProblem])}</p>}
    </div>
  ) : null;

  const Surface = useCompactSurface() ? Sheet : Modal;
  return (
    <Surface open={open} onClose={closeSheet} scrimBlur title={editLogId ? t("beh.editMoment") : hardMomentNow ? t("elev.capture.hard.title") : t("companion.capture.keepTitle")}>
      {!editLogId && !hardMomentNow && !reply && <p data-testid="quicklog-keep-sub" className="-mt-2 mb-4 text-[13px] leading-snug" style={{ color: "var(--arbor-muted)" }}>{t("companion.capture.keepSub")}</p>}
      {saveError && <p role="alert" className="mb-4 rounded-xl p-3 text-sm" style={{ color: "var(--arbor-peach-ink)", background: "var(--arbor-peach-soft)" }}>{saveError}</p>}
      <fieldset disabled={saving} className="min-w-0 border-0 p-0">
      {reply ? (
        <section data-testid="quicklog-reply" aria-live="polite" className="space-y-4 text-sm">
          {/* F-CHILD-2: a plain moment reads back the parent's own words above
              the one confirmation line (the Receipt below); a hard moment keeps
              its own reply as it was. */}
          {!reply.hard && !!reply.log.trigger?.trim() && <p dir="auto" data-testid="quicklog-reply-words" className="text-[15px] leading-relaxed" style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-display)", borderInlineStart: "3px solid var(--arbor-rule-strong)", paddingInlineStart: 12 }}>{reply.log.trigger}</p>}
          {/* B-STATUS-01: the capture confirm is the ONE Receipt line (its
              direction and lang from the page language, the words unchanged),
              with a link to where the moment went; the sheet's own Undo ·
              Done row stays below. */}
          <Receipt
            testId="quicklog-reply-line1"
            tone="ink"
            strong
            icon="check_circle"
            link={{ where: t("nav.tab.journal"), href: `#${routeHash("journal")}`, onOpen: closeSheet, testId: "quicklog-reply-open" }}
          >
            {replyEcho
              ? t("elev.closeloop.echo.title", {
                  type: isolate(behaviorTypeLabel(replyEcho.type, t), replyLocale),
                  n: replyEcho.count,
                  days: replyEcho.windowDays,
                })
              : t("elev.capture.reply.kept", { name: firstName })}
          </Receipt>
          {replyCrisisLogId === reply.log.id && (
            <UrgentSupport testId="quicklog-reply-urgent-support" requestLang={getAiLanguage()} lead={t("elev.safety.paused")} onSafety={() => { closeSheet(); setActiveTab("safety"); }}
              className="min-w-0 rounded-xl border border-[var(--arbor-rule-strong)] bg-[var(--arbor-paper-deep)] px-3 py-2 text-sm leading-relaxed text-[var(--arbor-ink)]" />
          )}
          {msProposal && msProposal.logId === reply.log.id && (
            <MilestoneProposalRow
              proposal={msProposal}
              milestoneTitle={msTitle}
              done={msDone}
              busy={saving}
              onAccept={() => void acceptMilestoneProposal()}
              onDecline={declineMilestoneProposalRow}
              onOpenShelf={closeSheet}
            />
          )}
          {replyCard ? (
            <div data-testid="quicklog-reply-saythis" className="space-y-1.5" lang={replyLocale} dir={replyLocale === "he" ? "rtl" : "ltr"}>
              <SayThis
                presentation="quote"
                text={locText(renderSayThis(replyCard, firstName), replyLocale)}
                title={t("hm.section.sayThis")}
                lang={replyLocale}
                copyLabel={t("coach.action.copy")}
                copiedLabel={t("coach.cards.copied")}
                copied={sayCopied}
                onCopy={() => {
                  try { void navigator.clipboard?.writeText(locText(renderSayThis(replyCard, firstName), replyLocale)); } catch { /* best-effort */ }
                  setSayCopied(true);
                }}
              />
              <p className="px-1 text-xs" style={{ color: "var(--arbor-muted)" }}>{hardMomentPilotText(replyLocale).status}</p>
            </div>
          ) : (
            <button
              type="button"
              data-testid="quicklog-reply-ask"
              onClick={() => { seedCoach({ prompt: reply.seed, source: "post-capture" }); onClose(); }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-extrabold"
              style={{ border: "1px solid var(--arbor-green-ink)", color: "var(--arbor-green-ink)", background: "transparent" }}
            >
              {t("companion.capture.talk")}
              <Icon name="arrow_forward" size={16} className="rtl:-scale-x-100" />
            </button>
          )}
          {/* F-CHILD-2: the two onward doors of a plain moment, both outlined
              (the mock's saved state); a hard moment's reply keeps only its
              own Undo · Done row. */}
          {!reply.hard && (
            <div data-testid="quicklog-reply-onward" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="quicklog-reply-another"
                onClick={anotherMoment}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
                style={{ background: "transparent", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
              >
                <Icon name="add" size={16} />{t("companion.capture.another")}
              </button>
              <a
                href={`#${routeHash("timeline", { view: "time" })}`}
                onClick={closeSheet}
                data-testid="quicklog-reply-moments"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                style={{ background: "transparent", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
              >
                <Icon name="photo_album" size={16} />{t("companion.moments.open")}
              </a>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              data-testid="quicklog-reply-undo"
              onClick={() => void undoReply()}
              disabled={saving}
              className="inline-flex min-h-11 items-center px-3 text-xs font-bold"
              style={{ color: "var(--arbor-muted)" }}
            >
              {t("elev.capture.reply.undo")}
            </button>
            <button
              type="button"
              data-testid="quicklog-reply-done"
              onClick={closeSheet}
              className="inline-flex min-h-11 items-center rounded-xl px-5 text-xs font-extrabold"
              style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
            >
              {t("elev.capture.reply.done")}
            </button>
          </div>
        </section>
      ) : (<>
      {/* REC-01 (Guy, 8 Oct: "no indication of recording"): the ONE recording
          indicator, ABOVE every branch — moment form, hard moment, review and
          escalation — so a live microphone is never silent. It used to render
          only inside the moment form, so a hard-moment recording showed nothing. */}
      {listening && (
        <div className="mb-4">
          <RecordingIndicator
            phase={capturePhase} language={uiLang}
            interim={voiceInterim}
            hint={t("beh.capture.listening")}
            label={t("elev.rec.on")}
            stopLabel={t("elev.ql.voice.stop")}
            stopAria={t("elev.rec.stopAria")}
            onStop={() => stopRef.current?.()}
            testId="quicklog-listening"
            captionTestId="quicklog-listening-caption"
          />
        </div>
      )}
      {hardGuide && !reviewing && !escalationMarkdown && (
        <section data-testid="quicklog-hard-guide" className="mb-4 space-y-3">
          <p className="text-[13px] leading-snug" style={{ color: "var(--arbor-muted)" }}>{t("elev.capture.hard.lead")}</p>
          <HardMomentGuideContent
            card={hardGuide.card}
            context={hardGuide.context}
            childName={(childProfile.name || "").split(" ")[0]}
            t={t}
          />
          <p className="pt-1 text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t("elev.capture.hard.logLead")}</p>
        </section>
      )}
      {!reply && !reviewing && !escalationMarkdown && <div role="group" aria-label={t("companion.capture.modes")} data-testid="quicklog-modes" className="mb-3 flex gap-0.5 rounded-xl p-[3px]" style={{ background: "var(--arbor-paper-deep)" }}>
        <button type="button" data-capture-mode="write" aria-pressed={!listening && captureMode === "text"} onClick={() => { stopCaptureWork(); setCaptureMode("text"); focusMomentField(); }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-bold" style={segment(!listening && captureMode === "text")}><Icon name="edit_note" size={18} />{t("companion.capture.mode.write")}</button>
        <button type="button" data-capture-mode="dictate" onClick={startVoice} disabled={saving || drafting} aria-pressed={listening} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-bold" style={segment(listening)}><Icon name={listening ? "stop" : "mic"} size={18} />{listening ? inputText(uiLang, "companion.input.finish-dictating") : t("companion.capture.mode.dictate")}</button>
        <button type="button" data-capture-mode="photo" aria-pressed={!listening && captureMode === "photo"} disabled={photoPreparing} onClick={() => { stopCaptureWork(); setCaptureMode("photo"); if (!photo) photoInputRef.current?.click(); }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-bold" style={segment(!listening && captureMode === "photo")}><Icon name="photo_camera" size={18} />{t("companion.capture.mode.photo")}</button>
      </div>}
      {voiceNotice && <MicrophoneNotice message={voiceNotice} lang={uiLang} onRetry={startVoice} onDismiss={() => setVoiceNotice(null)} />}
      {!reviewing && !escalationMarkdown && (
          <div className="mb-4 space-y-1.5" data-testid="quicklog-photo">
            {photoPreparing && <p role="status" className="text-xs" style={{ color: "var(--arbor-muted)" }}>{t("companion.capture.photoPreparing")}</p>}
            {photo ? (
              <div className="flex items-center gap-3">
                <img src={photo} alt={t("elev.capture.photo.alt")} className="h-24 w-24 flex-none rounded-xl object-cover" style={{ border: "1px solid var(--arbor-rule)" }} />
                <button
                  type="button"
                  onClick={() => { sessionRef.current.retire("photo"); setPhotoPreparing(false); attachPhoto(""); }}
                  data-testid="quicklog-photo-remove"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                  style={{ border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-muted)" }}
                >
                  <Icon name="close" size={16} /> {t("elev.capture.photo.remove")}
                </button>
              </div>
            ) : (
              <div>
                {captureMode === "photo" && <button type="button" onClick={() => photoInputRef.current?.click()} disabled={photoPreparing} className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-xs font-bold" style={{ color: "var(--arbor-ink)", background: "var(--arbor-paper-deep)", border: "1px dashed var(--arbor-rule-strong)" }}>
                  <Icon name="add_a_photo" size={18} style={{ color: "var(--arbor-clay)" }} /> {t("beh.addPhoto")}
                </button>}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept={["image", "*"].join("/")}
                  className="hidden"
                  data-testid="quicklog-photo-input"
                  aria-label={t("beh.addPhoto")}
                  onChange={(e) => { void onPhotoPicked(e.target.files?.[0]); e.target.value = ""; }}
                />
              </div>
            )}
            {(captureMode === "photo" || !!photo) && <p data-testid="quicklog-photo-note" className="text-xs leading-snug" style={{ color: "var(--arbor-muted)" }}>{t("companion.capture.photoNote")}</p>}
          </div>
        )}
      {escalationMarkdown ? (
        <div role="alert" dir="auto" data-testid="quicklog-escalation" className="space-y-3 text-sm">
          {/* B-ASKJB-49: the shared crisis card leads in the page language
              (the lead, the danger line, the helplines in the request's
              language, the door to Safety); the full English guidance and
              every helpline stay one tap away in the fold. */}
          <p data-testid="quicklog-escalation-lead" style={{ color: "var(--arbor-ink)" }}>{t("elev.safety.paused")}</p>
          <p style={{ color: "var(--arbor-ink)" }}>{t("elev.safety.crisis.danger")}</p>
          <UrgentSupport testId="quicklog-urgent-support" requestLang={getAiLanguage()} showInstructions={false} onSafety={() => { closeSheet(); setActiveTab("safety"); }}
            className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-[var(--arbor-ink)]" />
          <details data-testid="quicklog-escalation-more" className="rounded-xl px-3" style={{ border: "1px solid var(--arbor-rule)" }}>
            <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold" style={{ color: "var(--arbor-ink)" }}>{t("elev.safety.paused.more")}</summary>
            <MarkdownBlock text={escalationMarkdown} className="space-y-2 pb-3 text-xs leading-relaxed" />
          </details>
          <button
            type="button"
            onClick={() => setEscalationMarkdown(null)}
            className="min-h-11 w-full rounded-xl px-3 text-xs font-bold"
            style={{ border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-muted)" }}
          >
            {t("beh.escalation.dismiss")}
          </button>
        </div>
      ) : reviewing ? <ConfirmCaptureReview
        // AI-CAP-5: same 7-field honest review as BehaviorsTab — intensity,
        // context, and duration (the fields extraction guesses hardest) are
        // shown and inline-correctable in place; setters write straight into
        // the one draft state the confirmed write reads.
        source={source}
        rows={[
          { label: t("ql.type"), value: behaviorTypeLabel(newLogType, t) },
          { label: t("ql.review.trigger"), value: newLogTrigger, onChange: setNewLogTrigger },
          { label: t("ql.review.response"), value: newLogResponse, onChange: setNewLogResponse },
          { label: t("beh.notes"), value: newLogNotes, onChange: setNewLogNotes },
          // B-DATA-16: the stored script is reviewed like every other field.
          ...(isIncidentType(newLogType) && usedScriptQuote ? [{
            label: t("elev.closeloop.hm.usedLabel"), value: usedScriptQuote, detail: usedScriptFrom,
            onRemove: () => setNewLogScript(""), removeLabel: t("elev.closeloop.hm.usedRemove"),
          }] : []),
        ]}
        intensity={isIncidentType(newLogType) ? newLogIntensity : undefined}
        onIntensityChange={setNewLogIntensity}
        context={newLogContext}
        contextOptions={["", ...EXTRACT_CONTEXTS]}
        onContextChange={(c) => setNewLogContext(c as BehaviorContext | "")}
        durationMinutes={isIncidentType(newLogType) ? newLogDuration : undefined}
        onDurationChange={setNewLogDuration}
        photoSrc={photo}
        busy={saving}
        onEdit={() => setReviewing(false)}
        onDiscard={discard}
        onConfirm={confirm}
      /> : !hardMoment ? <form onSubmit={saveMoment} aria-busy={saving} className="space-y-4 text-sm" data-testid="quicklog-moment-form">
        {promptKey && (
          <p dir="auto" data-testid="quicklog-prompt-cue" className="rounded-xl px-3 py-2 text-[13px] font-semibold leading-snug" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)" }}>
            {t(promptKey)}
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor="quick-log-moment" className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{mode === "photo" || photo ? t("elev.capture.photo.label") : t("ql.moment.label")}</label>
          <input
            id="quick-log-moment"
            dir="auto"
            value={newLogTrigger}
            onChange={(e) => changeTrigger(e.target.value)}
            placeholder={t("ql.moment.ph")}
            autoFocus={mode !== "photo"}
            className="min-h-11 w-full rounded-xl p-2.5 text-sm focus:outline-none"
            style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
          />
          {/* B-GA-11: typed or dictated words in this field can go to Arbor's
              AI to fill the form, so the Art. 50 line sits directly under it
              (visible when the sheet opens), as Talk's composer foot does. */}
          <AiDisclosureLine language={uiLang === "he" ? "he" : "en"} />
        </div>
        {!editLogId && <fieldset data-testid="quicklog-keep-as" className="min-w-0 space-y-2 border-0 p-0" lang={uiLang} dir={uiLang === "he" ? "rtl" : "ltr"}>
          <legend className="text-xs" style={{ color: "var(--arbor-muted)" }}>{t("kept.capture.label")}</legend>
          <div className="flex flex-wrap gap-2">
            {(["said", "by_herself", "first"] as const).map(kind => <button
              key={kind} type="button" data-kept-kind={kind} aria-pressed={kept === kind} disabled={!keepAllowed}
              onClick={() => { if (keepAllowed && !busyRef.current) setKeepDraft(draft => ({ ...draft, selected: draft.selected === kind ? undefined : kind, manual: true })); }}
              className="min-h-11 rounded-xl px-3 text-xs disabled:opacity-60"
              style={{ border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)", background: kept === kind ? "var(--arbor-paper-deep)" : "transparent" }}
            >{t(kind === "first" ? "kept.capture.first" : keepLabels[kind])}</button>)}
          </div>
          {!!newLogTrigger.trim() && !keepAllowed && <p className="text-xs" style={{ color: "var(--arbor-muted)" }}>{t(source === "ai-draft" ? "kept.capture.freshMoment" : "kept.capture.ownNote")}</p>}
        </fieldset>}
        <CaptureWhereArea place={newLogContext} onPlace={(c) => setNewLogContext(c)} area={area} onArea={setArea} showArea={!editLogId} />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
          <input type="checkbox" checked={hardMoment} onChange={(e) => toggleHardMoment(e.target.checked)} className="h-5 w-5" style={{ accentColor: "var(--arbor-clay)" }} />
          <span className="min-w-0">
            <span className="block text-xs font-bold" style={{ color: "var(--arbor-ink)" }}>{t("ql.moment.hard")}</span>
            <span className="block text-xs" style={{ color: "var(--arbor-muted)" }}>{t("ql.moment.hardHint")}</span>
          </span>
        </label>
        {editDayField}
        {optionalDetails}
        {/* B-STATUS-01: while Arbor drafts from the parent's words, ONE quiet
            line after 400 ms (never a spinner, never a flash). */}
        <PendingLine active={drafting} testId="quicklog-drafting">{t("beh.parsing")}</PendingLine>
        <p data-testid="quicklog-privacy" className="text-xs leading-snug" style={{ color: "var(--arbor-muted)" }}>{t("companion.capture.privacy")}</p>
        <button type="submit" disabled={saving || drafting || photoPreparing} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 py-3 font-extrabold text-xs rounded-xl transition active:scale-[0.98]" style={{ background: "var(--arbor-clay)", color: "var(--arbor-on-accent)" }}>
          {!saving && !editLogId && <Icon name="bookmark_add" size={18} />}
          {saving ? t("companion.family-topic-sheet.saving") : editLogId ? t("companion.capture.saveChanges") : t("companion.capture.keep")}
        </button>
      </form> : <form onSubmit={submit} className="space-y-4 text-sm">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
          <input type="checkbox" checked={hardMoment} onChange={(e) => toggleHardMoment(e.target.checked)} className="h-5 w-5" style={{ accentColor: "var(--arbor-clay)" }} />
          <span className="block text-xs font-bold" style={{ color: "var(--arbor-ink)" }}>{t("ql.moment.hard")}</span>
        </label>
        <div className="space-y-1.5">
          <label htmlFor="quick-log-type" className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t("ql.type")}</label>
          {/* AI-CAP-8: options render from the ONE shared taxonomy module — no
              duplicated option literals across capture forms. TJB-01: the
              incident form lists incident types only; the neutral Moment is
              the other branch of this modal. */}
          <select id="quick-log-type" required aria-invalid={!isIncidentType(newLogType)} value={newLogType} onChange={(e) => setNewLogType(e.target.value)} className="min-h-11 w-full rounded-xl p-2.5 text-xs focus:outline-none" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}>
            {!isIncidentType(newLogType) && <option value="" disabled>{t("ql.type.choose")}</option>}
            {BEHAVIOR_TYPES.map((b) => (
              isIncidentType(b.value) ? <option key={b.value} value={b.value}>{t(b.shortLabelKey)}</option> : null
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="quick-log-intensity" className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t("ql.intensity")}</label>
          <input id="quick-log-intensity" type="range" min={1} max={5} value={newLogIntensity} aria-valuetext={t(intensityWordKey(newLogIntensity))} onChange={(e) => setNewLogIntensity(parseInt(e.target.value))} className="min-h-11 w-full" style={{ accentColor: "var(--arbor-clay)" }} />
          <div className="flex justify-between text-xs" style={{ color: "var(--arbor-muted)" }} aria-hidden="true"><span>{t(INTENSITY_WORDS[0])}</span><span>{t(INTENSITY_WORDS[4])}</span></div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="quick-log-trigger" className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t("ql.trigger")}</label>
          <input
            id="quick-log-trigger"
            value={newLogTrigger}
            onChange={(e) => changeTrigger(e.target.value)}
            // AI-CAP-3: Enter on a long fresh description drafts the FULL log
            // through the extraction seam (review opens directly); short
            // inputs keep today's plain-form behavior.
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              const typed = newLogTrigger.trim();
              if (!newLogResponse.trim() && typed.length > TYPED_EXTRACT_MIN_CHARS) {
                e.preventDefault();
                void extractFromTyped(typed);
              }
            }}
            placeholder={t("ql.triggerPh")}
            className="min-h-11 w-full rounded-xl p-2.5 text-xs focus:outline-none"
            style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
          />
          {/* B-GA-11: the hard-moment field drafts the log through Arbor's AI too. */}
          <AiDisclosureLine language={uiLang === "he" ? "he" : "en"} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="quick-log-response" className="text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>{t("ql.response")}</label>
          <input id="quick-log-response" value={newLogResponse} onChange={(e) => setNewLogResponse(e.target.value)} placeholder={t("ql.responsePh")} className="min-h-11 w-full rounded-xl p-2.5 text-xs focus:outline-none" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }} />
        </div>

        {/* B-DATA-16: the words the parent said they used (from the guide's
            "I used these words"), stored on this row; one tap removes them. */}
        {usedScriptQuote && (
          <div data-testid="quicklog-script" className="flex min-w-0 items-start justify-between gap-2" lang={uiLang} dir={uiLang === "he" ? "rtl" : "ltr"}>
            <div className="min-w-0">
              <p data-testid="quicklog-script-words" className="text-sm leading-snug" style={{ color: "var(--arbor-ink)" }}><bdi>{usedScriptQuote}</bdi></p>
              <p className="mt-0.5 text-xs" style={{ color: "var(--arbor-muted)" }}><bdi>{usedScriptFrom}</bdi></p>
            </div>
            <button type="button" data-testid="quicklog-script-remove" onClick={() => setNewLogScript("")}
              className="inline-flex min-h-11 flex-none items-center gap-1 rounded-xl px-3 text-xs font-bold" style={{ color: "var(--arbor-muted)" }}>
              <Icon name="close" size={16} /> {t("elev.closeloop.hm.usedRemove")}
            </button>
          </div>
        )}

        {editDayField}
        {optionalDetails}
        {/* B-STATUS-01: the drafting spinner in the button became the ONE
            pending line — quiet, after 400 ms; the button keeps its label. */}
        <PendingLine active={drafting} testId="quicklog-drafting">{t("beh.parsing")}</PendingLine>
        <button type="submit" disabled={drafting || saving || photoPreparing} className="min-h-11 w-full py-3 font-extrabold text-xs rounded-xl transition active:scale-[0.98] disabled:opacity-60" style={{ background: "var(--arbor-clay)", color: "var(--arbor-on-accent)" }}>
          {t("ql.save")}
        </button>
      </form>}
      </>)}
      </fieldset>
    </Surface>
  );
}
