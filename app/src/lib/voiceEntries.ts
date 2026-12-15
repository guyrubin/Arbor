/**
 * B-VOICE-04 — every place the app opens the microphone, and the review the
 * parent passes before anything said there is kept.
 *
 * Pure registry, read by voiceEntries.guard.test.ts, which scans the source
 * for every microphone opening (dictation, the hands-free loop, Live, a raw
 * audio stream) and fails when one is not listed here, when a listed review
 * no longer shows in its source, or when a voice path writes a record before
 * the parent's Confirm. The contract (P8-VOICE B-VOICE-04): no voice-originated
 * write without an explicit confirm, edit or discard; "Don't keep" leaves
 * nothing behind. It is not a second review surface: each entry names the
 * existing one it folds into.
 *
 * Reviews:
 *  - close-card: Talk's voice session ends in VoiceCloseCard — the drafts in
 *    ConversationProposalTray (Keep · edit · Don't keep) and the session's one
 *    next step, kept as today's step only on the parent's tap.
 *  - capture-confirm: the capture sheet — dictation fills the ONE moment field
 *    the parent reads and edits; Save keeps it, and a drafted entry goes
 *    through ConfirmCaptureReview.
 *  - describe-readback: "Tell Arbor" — nothing is kept before "Keep these"
 *    (DescribeReadback).
 *  - draft-field: dictation lands in the composer's draft; the parent sends
 *    it into the conversation or keeps it with the explicit Keep tile.
 *  - questions-review: the visit rehearsal (B-VOICE-03) — what the parent
 *    said comes back as numbered questions to edit; nothing is kept before Keep.
 *  - kid-practice: kid mode — the child's own practice try, behind the voice
 *    consent gate; it proposes no record about the child to the parent.
 *  - clip-notes: H18 "Your turns, played back" — a play clip read on the
 *    phone into notes about the PARENT's turns; they stay in pencil until
 *    "Keep these notes" ("Don't keep" leaves nothing).
 */

export type VoiceReview = "close-card" | "capture-confirm" | "describe-readback" | "draft-field" | "questions-review" | "kid-practice" | "clip-notes";

export interface VoiceEntry {
  review: VoiceReview;
  /** Source that must still carry the review: file (relative to src/) → strings it contains. */
  evidence: Readonly<Record<string, readonly string[]>>;
  why: string;
}

/** Every source file (relative to src/) that opens the microphone. */
export const VOICE_ENTRIES: Readonly<Record<string, VoiceEntry>> = {
  "components/familyPlan/VoiceNote.tsx": {
    review: "draft-field",
    evidence: {
      "components/familyPlan/VoiceNote.tsx": ["localOnly: true", "onText(words)"],
      "components/familyPlan/ReviewSheet.tsx": ["onClick={() => void read()}", "await plan.addDates(", "c.reviewKeepN", "c.reviewNotNow"],
    },
    why: "Parent-only on-device dictation fills the editable school message. Find dates drafts suggestions. Only the parent's choices join the household plan.",
  },
  "components/care/r2/speech/ClipCoach.tsx": {
    review: "clip-notes",
    evidence: {
      "components/care/r2/speech/ClipCoach.tsx": ["setDraft(doc);", "const keep = async () => {", "await clips.upsert(doc);", "data-testid=\"care-clip-discard\""],
    },
    why: "H18 a 2-minute play clip, read on the phone (D7): notes about the parent's turns wait in pencil until Keep",
  },
  "components/tabs/CoachTab.tsx": {
    review: "close-card",
    evidence: {
      "components/tabs/CoachTab.tsx": ["<VoiceCloseCard", "<ConversationProposalTray", "onConfirm={async (proposal)", "onKeepNextStep={() => void keepVoiceNextStep()}"],
      "components/coach/VoiceCloseCard.tsx": ["copy.discard", "copy.keepNext"],
    },
    why: "Talk by voice (the hands-free loop and Live): drafts and the next step wait in the closing review",
  },
  "components/overview/QuickLogModal.tsx": {
    review: "capture-confirm",
    evidence: {
      "components/overview/QuickLogModal.tsx": ["setNewLogTrigger(said)", "ConfirmCaptureReview"],
    },
    why: "Note something by voice: the words land in the moment field; Save or the capture review keeps them",
  },
  "components/describe/DescribeChild.tsx": {
    review: "describe-readback",
    evidence: {
      "components/describe/TellArborMore.tsx": ["<DescribeReadback"],
      "components/auth/OnboardingFlow.tsx": ["DescribeReadback"],
    },
    why: "Tell Arbor by voice (My child, onboarding): the answer is a draft until \"Keep these\"",
  },
  "components/companion/CompanionComposer.tsx": {
    review: "draft-field",
    evidence: {
      "components/companion/CompanionComposer.tsx": ["onChange([textRef.current.trim(), text.trim()].filter(Boolean).join(\" \"))"],
    },
    why: "Dictate into Talk's composer: the words are the draft the parent sends or keeps",
  },
  "components/sections/Appointments.tsx": {
    review: "questions-review",
    evidence: {
      "components/sections/Appointments.tsx": ["onResult: (text) => { if (turn === scope.current) setDraft(rehearsalQuestions(text)); }", "data-testid=\"appt-rehearse-review\"", "const keep = () => { if (draft)"],
    },
    why: "Talk it through before a visit (B-VOICE-03): the parent's words come back as numbered questions to edit; Keep files them",
  },
  "components/practice/SpeechCoachTab.tsx": {
    review: "kid-practice",
    evidence: {
      "components/practice/SpeechCoachTab.tsx": ["<audio src={audioUrl}", "t(\"prac.speech.recordLocal\")"],
    },
    why: "sound practice: a local recording for listening back only (CARE-03: no recogniser, no score call, nothing leaves the device); no parent record is proposed",
  },
};

/** The library files that implement a microphone opening for the entries above. */
export const VOICE_IMPLEMENTATIONS: readonly string[] = ["lib/speech.ts", "lib/dictationLoop.ts", "lib/geminiLiveClient.ts"];
