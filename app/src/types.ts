import type { PlayDomain } from "./playbank/content";

export interface ChildProfile {
  id: string;
  name: string;
  /**
   * B-KID-168: the name in English letters, typed by the parent (optional).
   * English stories, their choices and narration use it (lib/storyName);
   * everything else keeps `name`. Not a MODEL_PROFILE_FIELDS key: only an
   * English story request carries it, as the hero's name.
   */
  nameLatin?: string;
  age: number;
  languages: string[];
  schoolContext: string;
  strengths: string[];
  challenges: string[];
  /**
   * P0.4 — explicit onboarding completion. `false` is stamped when the profile is
   * created at the start of OnboardingFlow and flipped to `true` only when the flow
   * truly finishes. ABSENT/undefined means "completed under the legacy implicit
   * model" — existing users must NOT be re-onboarded, so all gating uses a STRICT
   * `=== false` check, never `!onboardingComplete`.
   */
  onboardingComplete?: boolean;
  onboardingCompletedAt?: string;
  /**
   * B-TODAY-38: ISO instant the first run ended on the urgent safety notice
   * (crisis words at setup). Not a step and not a verdict: Now keeps the help
   * lines in view on that calendar day only. Never projected to the model.
   */
  onboardingUrgentNoticeAt?: string;
  /** Optional profile image — a generated stylized avatar, or a raw photo
   *  (Firebase Storage URL, or an inlined data URL fallback). Rendered by `Avatar`. */
  photoUrl?: string;
  /** Legacy generated hero override; superseded when a new avatar is saved. */
  comicAvatarUrl?: string;
  /** Metadata for an AVA-1 generated avatar. The raw reference photo is never stored. */
  avatar?: {
    style: string;
    /** 'descriptor' = built from text cues (no face); 'photo' = stylized from a reference photo. */
    source: 'descriptor' | 'photo';
    createdAt: string;
  };
  /**
   * CI-28: Parent-selected developmental focus goals (1–3).
   * Each entry is a curated goal from GOAL_TILES — never auto-assigned.
   * Written only via explicit parent selection in GoalBuilderModal (gate §D).
   * Feeds Daily Play selector at 1.6× weight on the matching domain.
   * COPPA note: this field stores parent-expressed intent (not child assessment).
   * Gate §E: arbor-safety COPPA review required before shipping to prod.
   */
  activeGoals?: import('./practice/goalBuilder').ActiveGoal[];
  /** B-CAREPRO-33: when each Care-quoted fact was last written or confirmed (ISO). */
  factsAsOf?: import('./lib/factsAsOf').FactsAsOf;
  /** B-NEXT-01: when the parent says hearing was last checked, with the day they said it (lib/hearingCheck; dark behind its pilot flag). */
  hearingCheck?: import('./lib/hearingCheck').HearingCheck;
  /**
   * CI-29: Parent-entered interest tags (e.g. "Trains", "Dinosaurs").
   * Parent-facing only — the child never enters this field.
   * Preference record only; never interpreted as a clinical/behavioral signal.
   * Feeds Daily Play interest-boost scoring (deterministic, LLM-free).
   * COPPA gate: arbor-safety COPPA/GDPR review required before prod.
   * Clinical gate: interest record is displayed, never interpreted (FDI-04/CI-24 veto class).
   */
  interests?: string[];
  /** ISO timestamp of the last time interests[] was written. */
  interestsUpdatedAt?: string;
  /**
   * Prematurity adjustment (AAP): for babies born preterm, developmental
   * milestones are compared against *corrected* (adjusted) age until ~2 years.
   * `gestationalWeeks` is the gestation at birth (e.g. 32). Term is 40 weeks;
   * the correction is `(40 - gestationalWeeks)` weeks subtracted from chronological age.
   */
  preterm?: {
    gestationalWeeks: number;
  };
  /** Parent-entered child marker for optional copy/personalization; never diagnostic. */
  gender?: 'girl' | 'boy' | 'other' | 'unspecified';
  /**
   * B0 — months-precise age spine.
   *
   * Preferred: ISO date string (YYYY-MM-DD) of the child's birth. When present,
   * `lib/childAge.ts` computes exact months from today so a 9-month-old is never
   * stored or shown as age 0.
   *
   * Fallback 1: `ageMonths` — an explicit months value the parent confirmed during
   * onboarding (used when the parent entered an approximate age rather than a DOB).
   *
   * Fallback 2: `age` (whole years, already present) — multiplied by 12 for
   * screens that need months precision but were created before B0. The `age` field
   * MUST stay populated for back-compat with all existing `.age` readers.
   *
   * Append-only: never reorder or remove existing ChildProfile members.
   */
  birthDate?: string;
  /** Parent-entered YYYY-MM. Never fabricated into an exact birthday. */
  birthMonth?: string;
  /** Interrupted first-run draft on the existing exportable/erasable child record. */
  onboardingDraft?: import("./lib/onboardingFirstRun").OnboardingDraft;
  ageMonths?: number;
  /**
   * MOB-11 follow-through — the anchor date `ageMonths` was true on (ISO
   * YYYY-MM-DD). Onboarding stopped inventing a `birthDate` from an entered
   * age, which fixed the fabricated birthday but froze the child: a stored
   * "14 months" stayed 14 months for ever. Readers add the elapsed months
   * since this anchor, so an age entered without a DOB still moves.
   * Written wherever `ageMonths` is written without a parent-entered DOB.
   * Absent on legacy profiles — `lib/childAge.ts` migrates those on read.
   */
  ageMonthsAsOf?: string;
  /**
   * B-DIST-01 — the sanitized demo family (demo/demoFamily.ts). `true` only on
   * the invented demo child: the child switcher shows a quiet "Demo" chip and
   * every egress document carries "Demo family — invented data". Never set by
   * a parent flow.
   */
  demo?: boolean;
  /**
   * W1 1.1 — two-slot per-child visit tracking for the Today "Since your last
   * visit" strip (hooks/useLastVisit). Two slots so the open that stamps the
   * CURRENT visit never overwrites the timestamp the strip needs to read.
   * `lastVisitAt` = the most recent app open (bumped within a session);
   * `lastVisitPreviousAt` = the visit before it (rotated only on a 30+ min gap).
   * Deliberately fields ON the profile document — they ride the existing
   * profile sync/export/erase paths (NOT a new subcollection, so the
   * CHILD_SUBCOLLECTIONS GDPR guard stays sighted). Append-only rule honored.
   */
  lastVisitAt?: string;
  lastVisitPreviousAt?: string;
  /**
   * B-KID-70 — the child's ONE kid-mode look ('film3d' default | 'storybook'),
   * picked by the parent in Settings › Kid Mode. A field ON the profile
   * document, so it rides the existing profile sync/export/erase paths (no
   * subcollection). Read only through `useKidTheme()` / `resolveKidTheme()`,
   * which ignore a value that is not a selectable theme.
   */
  kidTheme?: import('./lib/kidThemeManifest').KidThemeId;
  /**
   * B-BOOK-45 — the parent's bedtime ("HH:MM", Settings › Kid Mode): from this
   * time until 06:00 a library book opens as the bedtime read (night stage,
   * slower narration, a Goodnight ending that opens nothing else). A field ON
   * the profile document like kidTheme (rides profile sync/export/erase).
   * Absent = off. Read only through lib/library/readMode.validBedtime.
   */
  bedtimeFrom?: string;
  /**
   * B-SHELL-39 — what the parent wants to work on now, in their own words,
   * kept from "Tell Arbor about {name}" (≤ 3). A parent wish, never an
   * assessment. Fields ON the child doc: they ride the existing profile
   * export/erase paths (no subcollection).
   */
  focusAreas?: import('./lib/describeChild').FocusArea[];
  /** B-SHELL-39 — how the parent wants Arbor to help (≤ 8), in their words.
   *  Shapes tone and which suggestions are chosen; never overrides safety,
   *  escalation or the clinical firewall (ai/prompts PARENT_WISHES_RULE). */
  parentPreferences?: import('./lib/describeChild').ParentPreference[];
  /** B-SHELL-39 — provenance for strengths / interests / challenges kept from
   *  the describe readback: source "describe", confirmedAt, and the area a
   *  worry belongs to. The words also stay in the plain arrays. */
  describedItems?: import('./lib/describeChild').DescribedItem[];
}

export type BehaviorContext = 'Home' | 'School' | 'Transit' | 'Public';

export type DevelopmentalDomainId =
  | 'attachment_regulation'
  | 'language_communication'
  | 'cognition_executive_function'
  | 'social_development'
  | 'independence_adaptive_skills'
  | 'sensory_motor_patterns'
  | 'ecosystem_stressors'
  // B-GROWTH-26 (Guy D1): the 8th domain — body, sleep & eating (registry `body`).
  | 'health_sleep_feeding';

export interface FrameRouting {
  aim: string;
  twoAxes: string;
  story: string;
  shadow: string;
  marriage: string;
  shepherd: string;
}

export interface MemoryReviewItem {
  memoryId: string;
  childId: string;
  status: 'pending' | 'approved' | 'rejected' | 'deleted';
  fact: string;
  source: string;
  retention: string;
  createdAt: string;
  prompt?: string;
  frameRouting?: FrameRouting;
  /** B-GROWTH-29: registry DomainIds of the answer the fact came from (absent on older facts). */
  domains?: string[];
  latestEventId: string;
}

/** H36 (Release 2): `carer` sees one family-plan ask (taskId) and nothing else. */
export type ShareRole = 'co_parent' | 'viewer' | 'professional' | 'carer';
export interface ShareGrant {
  id: string;
  ownerUid: string;
  ownerEmail: string | null;
  /** E-Invite: the inviter's display name, on invites created since it was stored. */
  ownerName?: string;
  childId: string;
  childName: string | null;
  recipientEmail: string;
  role: ShareRole;
  scopes: string[];
  /** B-CAREPRO-41: the domain ceiling the server stored (sharing/shares.ts). */
  domains?: string[];
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  accessMode?: "family_workspace";
  recipientUid?: string;
  acceptedAt?: string;
  /** H36: a carer grant's one family-plan date. */
  taskId?: string;
}

/** CARE-2: the read-only shared view a share RECIPIENT sees — grant metadata
 *  plus the guard-checked, scope-exact packet sections assembled server-side
 *  (client mirror of server/sharedPacket.ts SharedPacketView). Counts-only
 *  derived lines; never raw subcollection documents. */
export interface SharedPacketView {
  childName: string | null;
  ownerEmail: string | null;
  role: ShareRole;
  expiresAt: string | null;
  scopes: string[];
  generatedAt: string;
  /** B-CAREPRO-15: the server sends the full PacketSection — the keys let the
   *  viewer render headings in the reader's language (sectionTitle). */
  sections: { id: string; title: string; titleKey?: string; titleVars?: Record<string, string | number>; note?: string; noteKey?: string; items: { id: string; text: string }[] }[];
  /** B-DIST-01: the shared record is the invented demo family. */
  demo?: true;
}

/** M9: proof-of-deletion receipt returned by a full child-data erase. */
export interface DeletionReceipt {
  childId: string;
  erasedAt: string;
  /** LC-18: `clientDocs` = device-local keys the sweep removed on THIS device.
   *  `storageFiles` = the child's photos and private book files the server
   *  removed from Storage (B-BOOK-20). */
  counts: { memoryEvents: number; shares: number; consents?: number; consultRequests?: number; storageFiles?: number; clientDocs?: number };
  /** B-BOOK-20: every registered sink (lib/childDataSinks.ts childSinkIds) →
   *  what this erase removed there: a count, "cleared" (no count available)
   *  or "not-reached" (that part of the erase failed; never claimed). */
  sinks?: Record<string, number | "cleared" | "not-reached">;
}

/** COPPA-2026 consent purposes + grant record (client mirror of sharing/consent.ts). */
export type ConsentPurpose = "face_processing" | "voice_processing" | "ai_training" | "companion_attachments";
export interface ConsentGrant {
  id: string;
  childId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  policyVersion: string;
  actorUid: string;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface CouncilTake {
  scholarId: string;
  name: string;
  concept: string;
  takeaway: string;
  suggestion: string;
}

export interface CoachContract {
  /** ASK-1/AIR-1: leading parent-facing prose (empathic opening + heart of the
   *  answer) — streamed as screened sentence deltas before the cards settle. */
  text?: string;
  riskLevel: string;
  ageBand: string;
  domains: DevelopmentalDomainId[];
  nonDiagnosticHypotheses: { label: string; confidence: string; rationale: string }[];
  todayPlan: string[];
  parentScript: string;
  avoid: string[];
  observe: string[];
  escalateIf: string[];
  /** B-AI-14 (reopened 6 Oct): the governed hard-moment card's escalation
   *  sentence, byte-identical, set by the SERVER on a seeded conversation
   *  (never model-emitted; the model's escalateIf is then empty). When
   *  present, the escalation slot renders this and nothing else. */
  governedEscalation?: string;
  frameRouting: FrameRouting;
  memoryProposals: { fact: string; source: string; retention: string }[];
  handoffNotes: { teacher: string; professional: string };
  /** Parity 9 Oct: a file turn the FILE SAFETY GATE declined (text only). */
  fileDeclined?: boolean;
  /** Parity 9 Oct: what a child-related document says (file turns only). */
  document?: { documentType: string; keyPoints: string[]; questionsForProfessional: string[]; handoffNote: string; suggestedMemory: string[] };
  /** ASK-4: anticipated next questions (2-3 short strings, localized via the
   *  languageDirective; zod-capped server-side and screened via
   *  renderCoachResponse). Client falls back to the static trio when absent. */
  followUps?: string[];
  /** B-AI-11: the knowledge-card IDs this answer CITED that were also supplied
   *  in its prompt (server-verified intersection; empty when the model cited
   *  none). Never the whole supplied set. */
  sourceCardsUsed?: string[];
  /** B-AI-11: the model's raw cited ids (may include unknown ids) — eval and
   *  logging only, never rendered. */
  citedCardIds?: string[];
  /** B-AI-11: every card id supplied as prompt context — context, not
   *  support; eval and logging only, never rendered. */
  suppliedCardIds?: string[];
  /** COACH-6: resolved source-card metadata (real title + card type from the
   *  server knowledge registry) for the citation drawer. Parallel to
   *  sourceCardsUsed, which stays for compatibility; ids missing here fall
   *  back to slug rendering. */
  sourceCards?: { id: string; title: string; type: string }[];
  /** ASK-6: server-backfilled integer COUNT of parent-approved memory facts
   *  that grounded this answer — a count only (clinical firewall: never fact
   *  content, never a percentage/confidence figure). */
  approvedMemoryFactsUsed?: number;
  /** B-AI-14 (route, 6 Oct): which todayPlan steps the SERVER wrote from a
   *  parent-approved fact (never model-emitted — not in the zod schema, so a
   *  model-sent value is stripped at the parse). `step` is the todayPlan index,
   *  `memoryId` the approved fact's memory id; the keep seam carries it onto
   *  the proposal so a kept step keeps its provenance. */
  todayPlanProvenance?: { step: number; memoryId: string; kind: "approved_fact" }[];
  /** V77: SERVER-set provenance — the active program (id + week) this answer's
   *  prompt carried (server/companionContext programEcho). Absent on older
   *  answers and when no program was in the context. */
  activeProgramUsed?: { id: string; week: number };
  /** V15 AI-02: SERVER-set typed object refs — the model's picks from this
   *  turn's approved object catalog (ai/approvedSelector selectAnswerObjects).
   *  Bare kind + id; the client resolves title, state and link itself. */
  answerObjects?: { kind: "learn" | "routine" | "program" | "area"; id: string }[];
}

/**
 * B-PROG-06 (Steady Nights) — one night of the sleep diary, the child
 * sub-collection `sleepLogs` (users/{uid}/children/{childId}/sleepLogs/{date};
 * registered in lib/childData CHILD_SUBCOLLECTIONS: export + erase). One
 * document per night, keyed by the EVENING's local date. Written in two moments
 * by the pure builders in lib/sleepDiary.ts: the bedtime tap ("Done in order" /
 * "Not tonight", the parent proxy — last tap wins) and the next morning's diary
 * (fell asleep · wakings noticed · woke up). `longestStretchMinutes` is
 * COMPUTED from the times (never typed by the parent, never a goal).
 */
export interface SleepLogEntry {
  /** YYYY-MM-DD — the evening the night began (also the document id). */
  date: string;
  /** "HH:MM" (24 h, local) — about when the child fell asleep. */
  bedtime?: string;
  /** "HH:MM" — wakings the parent noticed, in the order they happened (optional). */
  wakings?: string[];
  /** "HH:MM" — when the child woke up for the day. */
  wake?: string;
  /** Computed: the longest gap between consecutive diary times, in minutes. */
  longestStretchMinutes?: number;
  /** The parent's bedtime tap (the routine, not the child). */
  routine?: "done_in_order" | "not_tonight";
  /** ISO time of the last routine tap. */
  routineAt?: string;
  /** The program enrolment the night belongs to, when one is active. */
  programId?: string;
  updatedAt: string;
}

export interface BehaviorLog {
  id: string;
  /** Same-child co-parent note provenance, stamped by the authenticated server. */
  authorUid?: string;
  captureSource?: "co_parent";
  shareGrantId?: string;
  timestamp: string;
  behaviorType: string;
  /** 1-5, recorded on the hard-moment sheet only. B-DATA-09: a plain moment
   *  stores none — every consumer treats absence as "not recorded" (no dots,
   *  outside every intensity reducer), never as a neutral 1 or 3. */
  intensity?: number;
  durationMinutes: number;
  trigger: string;
  /** What the parent tried. REQUIRED only for incident-type behaviourTypes
   *  (content/behaviorTaxonomy INCIDENT_TYPES); a plain "Moment" — "she said
   *  'butterfly' for the first time" — has no response to invent (TJB-01). */
  response?: string;
  notes?: string;
  context?: BehaviorContext;
  resolved?: boolean;
  resolutionNotes?: string;
  photoAttachment?: string;
  /** B-TODAY-19: the promptBank question this moment answered (elev.prompt.*
   *  key) — stored so "prompt answered" is a fact, never the question text. */
  promptKey?: string;
  /** Optional parent-selected keepsake kind on a plain Moment; never inferred. */
  kept?: "said" | "by_herself" | "first";
  /** Negative authorship lineage on future capture writes. Editing or parent
   * confirmation must never erase it or certify generated text as a quote. */
  contentSource?: "ai_draft" | "unverified";
  /** Parent-confirmed Harbor conversation provenance; never written by the realtime provider. */
  conversationProposalId?: string;
  sourceExcerpt?: string;
  /** B-LOOP-06 — the parent shelf the parent CONFIRMED for this moment (an AI
   *  proposal they accepted in the capture sheet); absent = filed by type. */
  shelf?: import("./lib/shelves/registry").ShelfId;
  /** B-LOOP-06 — the milestone this moment is evidence for (parent-confirmed). */
  milestoneId?: string;
  /** B-DATA-16 — the authored co-regulation script (a hard-moment guide card
   *  id, content/hardMomentCards) the parent SAID they used, chosen from that
   *  guide and removable before save or on edit. Hard moments only. A fact
   *  about the parent's action, never an outcome: whether it helped stays the
   *  parent's own answer on the action ledger (`held`), never inferred here. */
  coRegulationScript?: string;
}

/** A completed Daily Play activity — a positive, lightweight "win" written to
 *  the moat (synced per child) so it shows in the Story timeline and survives a
 *  device switch. Deliberately NOT a BehaviorLog (incident-shaped) so it never
 *  pollutes concern-domain ranking. id is idempotent per activity per day. */
export interface PlayLog {
  id: string; // = `${activityId}.${YYYY-MM-DD}` — idempotent per day
  activityId: string;
  title: string; // denormalized for timeline display without re-lookup
  domain: PlayDomain;
  // CI-28/29 widened this to match ScoredActivity.reason (select.ts): the
  // Daily Plan Generator persists goal-match / interest-match picks too. Purely
  // additive — existing concern/stage values stay valid (zero regression).
  reason: "concern-match" | "stage-match" | "goal-match" | "interest-match";
  source: "today" | "library" | "course";
  /** B-GROWTH-19 — the course a "course" row was ticked in (recommended or readiness). */
  courseId?: string;
  timestamp: string; // ISO
}

export type { ActionLoopEntry, ActionCapacity, ActionOutcome } from "./actionLoop/model";

/**
 * UND-7 (AR-CAP-08 / AR-CONT-07) — governed media slot for an illustrated or
 * video example of a milestone skill (the CDC Milestone Tracker reference).
 * The seam SHIPS EMPTY: no milestone carries media until licensing/source
 * approval lands (Guy-gated, GD-8). Rendering is fail-closed through
 * `isRenderableMilestoneMedia` (content/governance.ts, mirroring the
 * AR-CONT-01 publication gate): a record missing its named reviewer or its
 * rights reference NEVER renders.
 */
export interface MilestoneExampleMedia {
  kind: "illustration" | "video";
  /** Asset location — bundled path or rights-approved storage URL. */
  src: string;
  /** Accessible description of what the example shows. */
  alt: string;
  /** Attribution line surfaced next to the media. */
  credit: string;
  /** Licensing/rights record reference — REQUIRED or nothing renders. */
  rightsRef: string;
  /** Named clinical/content reviewer — REQUIRED or nothing renders. */
  reviewer: string;
  /** ISO date of the review stamp. */
  reviewedAt: string;
  /** The locale this media was authored/reviewed for. */
  locale: "en" | "he";
}

export interface Milestone {
  id: string;
  domain: DevelopmentalDomainId;
  /** Human-readable checklist label, e.g. "9 months" or "Age 4-5". */
  ageGroup: string;
  /**
   * Numeric anchor for the checklist in months (e.g. 9, 24, 60). Drives
   * corrected-age comparison for preterm infants. Optional for legacy/custom items.
   */
  ageMonths?: number;
  title: string;
  /** Short summary line shown under the title (the CDC-style "most children…" phrasing). */
  description: string;
  /**
   * Plain-language "what the skill looks like" — a concrete, everyday picture of
   * the behavior a parent can actually watch for. Optional; falls back to `description`.
   */
  skillLooksLike?: string;
  /** Parent observation state. `checked` remains the backward-compatible yes flag. */
  observationStatus?: "yes" | "not_sure" | "not_yet";
  observationUpdatedAt?: string;
  /**
   * B-LOOP-04 — the day the parent says they SAW it, set only on "yes"
   * through lib/milestones/observe.ts (the one write seam). It is the upper
   * bound of `observedWhen`: "today" = that day, "this_week" = within the
   * seven days before it, "earlier" = on or before it. Never inferred.
   */
  observedAt?: string;
  observedWhen?: "today" | "this_week" | "earlier";
  /** B-LOOP-04 / B-LOOP-06 — who wrote the answer: the parent, or an AI
   *  proposal the parent confirmed (never an AI write on its own). */
  observationSource?: "parent_typed" | "ai_proposed_parent_confirmed";
  /** B-LOOP-06 — the behaviour-log id whose words proposed this answer. */
  observationProvenance?: string;
  checked: boolean;
  references?: { label: string; url: string }[];
  /**
   * UND-7 — optional governed example media (ships with ZERO entries; renders
   * only through the fail-closed `isRenderableMilestoneMedia` gate).
   */
  exampleMedia?: MilestoneExampleMedia;
  custom?: boolean;
  /**
   * B-LOOP-01 — the public document this row's age claim comes from, with the
   * age semantics stated exactly as that document states them. REQUIRED on
   * every catalogue row (lib/milestoneData.test.ts enforces it); optional by
   * type only because parent-added rows and stored legacy docs carry none.
   * The parent-facing age sentence is built by `milestoneAgeLine`
   * (lib/milestoneAgeLine.ts), never from this field directly.
   */
  source?: MilestoneSource;
  /**
   * B-LOOP-03 — the parent-shelf signal for a row whose domain alone does not
   * say Sleep or Food (both shelves sit over `body`): "feeding" puts the row
   * on Food & growth, "sleep" on Sleep (lib/shelves/registry milestoneShelf).
   */
  /** Shelf signals: `sleep` / `feeding` (B-LOOP-03); `fine_motor` (B-LOOP-01 split, 6 Oct) puts a
   *  sensory_motor_patterns row that is a HAND skill on the Hands shelf, not Moving. */
  tags?: ("sleep" | "feeding" | "fine_motor")[];
}

/** B-LOOP-01 — who published the document a catalogue row cites. */
export type MilestoneSourceOrg = "CDC" | "ASHA" | "AAP" | "WHO" | "NHS" | "JGZ" | "IL-CDI" | "arbor";

/**
 * B-LOOP-01 — how the source states its age:
 *  - "most_children_by": the age by which MOST (about 75 %) children do the
 *    skill (CDC 2022). Not an average, not a cut-off.
 *  - "range": the source prints an age range; `rangeMonths` carries it.
 *  - "average_onset": the source states an average age. Never rendered to a
 *    parent (an average invites comparison).
 *  - "unstated": the row names its source, but the age that source PRINTS for
 *    the item could not be cited — no age line is rendered (`note` says why)
 *    until the clinical reviewer re-sources the row.
 */
export type MilestoneAgeSemantics = "most_children_by" | "average_onset" | "range" | "unstated";

export interface MilestoneSource {
  org: MilestoneSourceOrg;
  title: string;
  url?: string;
  year: number;
  ageSemantics: MilestoneAgeSemantics;
  /** [from, to] in months, both band thresholds — present exactly when ageSemantics is "range". */
  rangeMonths?: [number, number];
  /** The range exactly as the cited page prints it (e.g. "2 to 3 years") —
   *  REQUIRED with "range": a range is rendered only when it was printed by
   *  the source at `url`, never derived from a band. */
  printedRange?: string;
  /** Why an "unstated" row has no age line (for the reviewer). */
  note?: string;
  /** B-LOOP-14 r2 — the verbatim bullet the cited page prints for THIS row (judged against text, not memory). */
  quote?: string;
}

export type StepStatus = 'todo' | 'doing' | 'done';

/** B-DATA-14 (wave 4): one routine step ticked offline, with its words to match it by. */
export type RoutineOfflineTick = { text: string; done: boolean; at: string };

export interface ActionPlan {
  id: string;
  title: string;
  issue: string;
  phases: {
    name: string;
    description: string;
    steps: { text: string; completed: boolean; status?: StepStatus }[];
  }[];
  scripts: { scenario: string; say: string; avoid: string }[];
  successIndicators: string[];
  /** B-ASKJB-26: the weekly "Signs it's working?" answers, oldest first. */
  weeklyChecks?: PlanWeeklyCheck[];
  /**
   * FEAT-07: a routine plan's per-day runs. Key = the local day (YYYY-MM-DD),
   * value = the indices of the steps the family ran that day. Only a plan
   * started from a routine template carries it; its `step.completed` is never
   * written, so a routine runs again every day. Pruned to the last 14 days.
   */
  routineRuns?: Record<string, number[]>;
  /**
   * FEAT-07: the local day (YYYY-MM-DD) whose finished run already had its
   * celebration. Written with the run that finished the day, so a reload or a
   * second device never celebrates the same day twice.
   */
  routineCelebratedOn?: string;
  /**
   * H01: a routine made from Arbor's answer ("Make it a routine",
   * plan-routine-answer-<ms>) carries the days the parent chose (0 = Sunday)
   * and an optional start time ("07:30"). Template routines carry none.
   */
  routineSchedule?: { days: number[]; time?: string };
  /**
   * B-DATA-14 (wave 4): steps ticked on a phone while it was offline, by local
   * day then step index. Written alone (a merge write of one step), so a second
   * phone's run survives; folded into `routineRuns` on the next confirmed read
   * and dropped. null: this phone took its own pending tick back.
   */
  routineOfflineTicks?: Record<string, Record<string, RoutineOfflineTick | null>>;
  /**
   * B-GROWTH-40: the `goalId` of the family's current goal (focusGoal) when
   * this plan was started, so My child's focus line can say what to do next.
   * Written only at start (practice/goalBuilder withFocusGoal); older plans
   * are never backfilled, and a plan carries no area of its own.
   */
  focusGoalId?: string;
}

/** B-ASKJB-26: one weekly check-in on a plan — the parent's own answer, never a score. */
export type PlanCheckAnswer = "yes" | "little" | "not_yet";
export interface PlanWeeklyCheck {
  at: string;
  answer: PlanCheckAnswer;
}

export interface BedtimeStory {
  title: string;
  pages: string[];
  illustrationPrompt: string;
  discussionQuestions: string[];
  summary: string;
}

// ── Hero Journey Engine ──────────────────────────────────────────────────────
// Children aged 4–8 become the hero inside archetypal, developmentally-loaded
// stories. The plot is a fixed, vetted "spine" authored in the catalog
// (lib/heroJourneys.ts); the AI only personalizes the narration to the child.

export type DevelopmentMetricId =
  | 'courage'
  | 'responsibility'
  | 'resilience'
  | 'empathy'
  | 'wisdom'
  | 'truth';

export type DevelopmentMetrics = Record<DevelopmentMetricId, number>;

export type HeroPackId = 'courage' | 'responsibility' | 'growth' | 'wisdom' | 'truth';

/** A choice offered at the Decision beat. Selecting it moves the child's metrics. */
export interface HeroChoice {
  id: string; // 'a' | 'b' | 'c'
  /** Fallback label (English); the AI personalizes the rendered label. */
  label: string;
  labelHe?: string;
  /** B-KID-132: the feminine Hebrew label, read to a child recorded as a girl
   *  (absent = labelHe is already gender-neutral). */
  labelHeF?: string;
  /** Short consequence cue the AI expands into the Consequence beat. */
  outcomeHint: string;
  outcomeHintHe?: string;
  /** B-KID-132: the feminine Hebrew consequence (token הגיבורה). */
  outcomeHintHeF?: string;
  metricDeltas: Partial<DevelopmentMetrics>;
}

export type HeroBeatId =
  | 'call'
  | 'challenge'
  | 'fear'
  | 'decision'
  | 'consequence'
  | 'growth'
  | 'victory'
  | 'reflection';

/** One fixed beat of the 8-beat hero spine. Only `decision` carries choices. */
export interface HeroBeat {
  id: HeroBeatId;
  title: string;
  titleHe?: string;
  /** Canonical one-line beat summary the AI must follow (English). */
  spine: string;
  spineHe?: string;
  /** B-KID-132: the feminine Hebrew page, read to a child recorded as a girl
   *  (token הגיבורה). Absent = the page names no hero, or has no feminine text yet. */
  spineHeF?: string;
  choices?: HeroChoice[];
}

/** A complete, vetted story definition. Authored as data, never by the model. */
export interface HeroStorySpec {
  id: string; // 'david-and-goliath'
  pack: HeroPackId;
  title: string;
  titleHe: string;
  theme: string;
  origin: 'biblical' | 'original';
  ageRange: [number, number];
  primaryMetric: DevelopmentMetricId;
  /** What kind of dilemma the Decision beat poses — so the "hero move" isn't
   *  always the bravest-sounding option (prudence/repair/patience/truth differ). */
  dilemmaType?: 'courage' | 'prudence' | 'repair' | 'patience' | 'truth';
  /** Base metric points awarded for completing the journey (before the choice). */
  baseReward: Partial<DevelopmentMetrics>;
  beats: HeroBeat[];
  learningObjective: string;
  learningObjectiveHe?: string;
  themeHe?: string;
  parentReflection: { practiced: string[]; questions: string[]; practicedHe?: string[]; questionsHe?: string[] };
  /** Parent-facing archetypal ("why this story") reading, shown on the reflection
   *  beat. Calm senior-advisor voice; bilingual. */
  parentInsight?: { en: string; he: string };
}

/** AI-personalized rendering of one beat for a specific child. */
export interface HeroSceneRender {
  beatId: HeroBeatId;
  title: string;
  narration: string;
  imagePrompt: string;
  /** 2-3 punchy comic sound-effect words for THIS beat (e.g. ["BOOM!","WHOOSH!"]). */
  sfx?: string[];
  /** One short hero line for a speech bubble on this beat's comic panel. */
  dialogue?: string;
}

/** The personalized choice text the model returns for the Decision beat. */
export interface HeroChoiceRender {
  id: string; // matches HeroChoice.id
  label: string;
  consequence: string;
}

/** The full personalized payload returned by POST /api/generate-hero-journey. */
export interface HeroJourneyRender {
  storyId: string;
  title: string;
  scenes: HeroSceneRender[];
  choices: HeroChoiceRender[];
  reflection: { practiced: string[]; questions: string[] };
}

/** A completed (or in-progress) journey, persisted per child. */
export interface HeroJourneyRun {
  id: string;
  storyId: string;
  title: string;
  language: 'en' | 'he';
  startedAt: string;
  completedAt?: string;
  choiceId?: string;
  /** Legacy (written before B-BOOK-60, 9 Oct 2026); never written now, never read. */
  metricsEarned?: Partial<DevelopmentMetrics>;
  render: HeroJourneyRender;
}

export interface BehaviorAnalysis {
  frequencyCount: { [key: string]: number };
  // B-AI-02: `intensityTrend` removed — a trend on child data that nothing
  // rendered; the server no longer asks for it and deletes it if emitted.
  // B-AI-13 (law 1): a whole-number count per trigger, computed by the
  // server; no proportional field.
  triggerBreakdown: { trigger: string; count: number }[];
  // W0.4: effectivenessRating ("feedback on parent's responses") removed — the
  // app never scores the parent. Legacy server responses may still carry the
  // key; consumers must ignore it rather than render it.
  expertInsights: {
    heading: string;
    text: string;
    scholarLens?: string;
  }[];
  actionPlanSuggestion: string;
}

/** TJB-04: a persisted row of the per-child `insights` subcollection (already
 *  in CHILD_SUBCOLLECTIONS, so export + erasure cover it). Two kinds:
 *   - "behavior-analysis": the Behaviors "Analyze" synthesis, keyed by day, so
 *     a parent who tapped Analyze at 22:00 finds it again tomorrow;
 *   - "kept-insight": the parent's one-tap "Keep this" of a suggestion line.
 *  `todaysFocus` (useTodaysFocus) shares the collection but carries no `kind`
 *  and is ignored by every reader here. */
export interface InsightRecord {
  id: string;
  kind: "behavior-analysis" | "kept-insight" | "saved-answer";
  /** YYYY-MM-DD local day the row was produced. */
  dateKey: string;
  createdAt: string;
  lang?: string;
  /** behavior-analysis only. */
  analysis?: BehaviorAnalysis;
  /** Counts-only provenance of the analysis (never a score). */
  inputs?: { logCount: number };
  /** kept-insight only. */
  text?: string;
  /** kept-insight only: the analysis row it was kept from. */
  sourceId?: string;
  /** H02 saved-answer only (For you › Your playbook): the parent's title for
   *  it (prefilled from their own question, editable) and the answer lines
   *  they chose to keep — ONLY the keepable contract fields (todayPlan,
   *  parentScript, observe), never risk, domains, hypotheses, escalation or
   *  avoid. Arbor's own words, saved for the parent: never read into a prompt
   *  (the server reads kind == "kept-insight" only) and never a child record. */
  title?: string;
  lines?: { field: "todayPlan" | "parentScript" | "observe"; text: string }[];
  answerKind?: "right_now" | "try" | "understand" | "care";
  promptKey?: string;
  promptVersion?: string;
  /** H33 (Arbor 2.0) — For you › Your playbook: the parent's journey with this
   *  saved answer (understand, choose, try, reflect, adapt). Dated attempts,
   *  what they said no to, what they set aside and their corrections of
   *  Arbor's reading. The parent's own record on the same row (export/erase
   *  already cover `insights`); never read into a prompt. */
  journey?: PlaybookJourney;
}

/** H33 — how one week of trying went, in the parent's word. "did_not_happen" is
 *  kept apart from the three about the approach: it never counts as not working. */
export type PlaybookReflection = "easier" | "same" | "harder" | "did_not_happen";
export interface PlaybookAttempt {
  id: string;
  /** The approach, in Arbor's saved words (one line of the answer). */
  text: string;
  /** ISO time the try started. */
  startedAt: string;
  /** LOCAL day (YYYY-MM-DD) the week ends and Sunday asks. */
  endsOn: string;
  /** A second week after "Adjust it". */
  adjusted?: boolean;
  /** ISO time the parent stopped trying (no decision). */
  stoppedAt?: string;
  reflection?: PlaybookReflection;
  reflectedAt?: string;
  decision?: "keep" | "adjusted" | "aside" | "again";
  decidedAt?: string;
}
export interface PlaybookJourney {
  attempts: PlaybookAttempt[];
  /** "Not for us": never suggested again (restorable only by the parent). */
  declined: { text: string; at: string }[];
  /** Tried, and set aside after a week (with the parent's word). */
  aside: { text: string; at: string; why?: PlaybookReflection }[];
  /** Kept as one of the parent's tools. */
  kept: { text: string; at: string }[];
  /** The parent's corrections of Arbor's reading; the latest not undone wins. */
  corrections: { at: string; kind: "wrong_reason" | "not_about_this" | "something_else"; undone?: boolean }[];
  /** A set-aside or declined approach the parent brought back as a suggestion. */
  restored?: string;
  /** After a keep, the parent asked for the next suggestion. */
  keptSeen?: boolean;
  /** S9 FORYOU-03: the page's short topic name, set by the parent (absent: derived from their question, no model). */
  topic?: string;
  /** S9 FORYOU-03: the page's colour from the fixed palette (absent: by its place in the list). */
  color?: "rose" | "violet" | "indigo" | "amber" | "blue" | "teal";
}

export interface SchoolBrief {
  title: string;
  date: string;
  overview: string;
  keyStrengths: string[];
  classroomChallenges: string[];
  languageSupportPlan: string[];
  suggestedTeacherStrategies: string[];
  crisisEscalationTrigger: string;
}

/* ---------- Practice Studio (Fall release: speech & language suite) ---------- */

/** Where a practice item sits on the articulation ladder. */
export type SpeechLevel = 'sound' | 'word' | 'sentence' | 'story';

/** One scored articulation attempt. Audio never leaves the device — only the score is stored. */
export interface SpeechAttempt {
  id: string;
  sound: string;            // target sound id, e.g. "s", "r", "sh"
  level: SpeechLevel;
  target: string;           // the word/sentence practiced
  /**
   * LEGACY (CARE-03 / A2-06): rows written before the scoring removal carry a
   * rating. New rows are a count of a word practised together and omit it.
   * Never rendered to a parent; read only to keep old data loading safely.
   */
  result?: 'got' | 'almost' | 'missed';
  method: 'auto' | 'parent'; // legacy 'auto' = recogniser; every new row is 'parent'
  heard?: string;            // LEGACY: old recogniser transcript; never written now
  timestamp: string;
}

/** One mimic-mirror imitation round, parent-rated. Camera is local-only and unrecorded. */
export interface MimicSession {
  id: string;
  packId: string;
  promptId: string;
  rating: 1 | 2 | 3;         // 1 = tried it, 2 = close, 3 = nailed it
  timestamp: string;
}

/** A daily development mission's completion record. */
export interface MissionRecord {
  id: string;                // `${date}-${missionId}`
  date: string;              // YYYY-MM-DD
  missionId: string;
  domain: PracticeDomain;
  completed: boolean;
  timestamp: string;
}

/** One answered scene in a cognitive adventure. */
export interface AdventureResult {
  id: string;
  scenarioId: string;
  sceneId: string;
  skill: AdventureSkill;
  correct: boolean;
  timestamp: string;
}

export type PracticeDomain = 'language' | 'speech' | 'cognition' | 'social' | 'emotional';
export type AdventureSkill = 'vocabulary' | 'logic' | 'sequencing' | 'instructions' | 'abstract';

/* ---------- Ten-epics gap closure (assessment depth, play, journey) ---------- */

/** Generic practice/play interaction record powering passive assessment. */
export type PracticeEventKind =
  | 'emotion-id'        // matched a feeling to a face/scenario
  | 'emotion-why'       // explored why a feeling happens
  | 'calm'              // completed a breathing/calm-down exercise
  | 'memory'            // memory-match round
  | 'vocab-naming'      // named an object
  | 'vocab-category'    // sorted/picked within a category
  | 'expressive'        // open question / scene description / story starter
  | 'phonics'           // matched a letter to its sound (early reading)
  | 'sight-word'        // read/recognized a high-frequency sight word
  | 'letter-trace'      // traced a letter path in the tracing mini-game
  | 'rhythm'            // kept the beat in Beat Keeper (regulation/timing)
  | 'pattern'           // continued a sequence in Pattern Power (logic)
  | 'pose'              // copied a hero action pose in Hero Pose (body imitation)
  | 'lang-strategy'     // LANG-15: parent logged a serve-and-return / narrated-play / shared-reading moment
  | 'mood-checkin'      // B-KID-02: the child said how THEY feel — never correct/incorrect, never accuracy or stars
  | 'stop-signal';      // B-GAME-11: one Sneak & Freeze sitting — counts and experiences only, never right/wrong

export interface PracticeEvent {
  id: string;
  kind: PracticeEventKind;
  domain: PracticeDomain;
  /** True/false where the round has a right answer; omitted for open-ended. */
  correct?: boolean;
  /** 0-100 where graded (e.g. memory round completion quality). */
  score?: number;
  meta?: string;
  /** B-KID-02 (`mood-checkin` only): the feeling the child picked for
   *  themselves. Carries no `correct` — a feeling is not an answer. */
  emotion?: string;
  /** B-GAME-11 (`stop-signal` only): one record per kid-game sitting. No
   *  `correct`, no `score`, no level or band (rulings G9/G10). */
  game?: string;
  skill?: string;
  day?: string;
  durationBucket?: string;
  rounds?: number;
  experiences?: string[];
  prizes?: string[];
  timestamp: string;
}

/** Weekly persisted snapshot of the domain bands — the historical progression record. */
export interface BandSnapshot {
  id: string;            // ISO week key, e.g. "2026-W24"
  date: string;          // YYYY-MM-DD when taken
  /**
   * `signal`/`band` are the internal 0–100 strength + verdict label. They are
   * persisted for the route-to-pro escalation basis but, per the Wave-3 clinical
   * firewall, are NEVER surfaced against a child. The count register below
   * (`reached`/`total` parent-noticed milestones) is what the UI renders over time.
   * `reached`/`total` are optional for back-compat with snapshots written before
   * the count register existed.
   */
  bands: { domain: PracticeDomain; signal: number; band: string; reached?: number; total?: number }[];
}

/** A monthly development objective on the Journey. */
export interface JourneyObjective {
  id: string;
  month: string;         // YYYY-MM
  title: string;
  domain: PracticeDomain;
  done: boolean;
  createdAt: string;
}

/**
 * LEGACY — the shape of the `devScoreSnapshots` documents DevScoreCard wrote
 * weekly until B-GROWTH-06 (composite 0–100 grades of a child). Nothing writes
 * or reads them any more; the subcollection stays registered in
 * CHILD_SUBCOLLECTIONS so existing documents still export and erase until
 * Guy's G12 deletion decision (counted by the read-only census first).
 */
export interface StoredDevScoreSnapshot {
  id: string;            // ISO week key, e.g. "2026-W24"
  takenMs: number;
  overall: number;
  byDomain: Record<string, number>;
}

/**
 * C4 — Physical growth entry: a parent-logged measurement at a point in time.
 * Stored in the append-only "growthEntries" child collection (Firestore when
 * signed-in, localStorage in sandbox). All three measurements are optional so
 * parents can log whatever their pediatrician measured that visit. At least one
 * must be present (enforced by `isValidEntry` in growth/growthEntries.ts).
 *
 * NO percentile is computed — Arbor does not embed a WHO/CDC reference table,
 * so we show the raw longitudinal trajectory only and invite discussion with
 * the pediatrician. Parent-controlled data about their own child; no new
 * consent surface required.
 */
export interface GrowthEntry {
  id: string;
  childId: string;
  /** ISO-8601 date the measurement was taken, e.g. "2026-06-21". */
  date: string;
  heightCm?: number;
  weightKg?: number;
  headCircumferenceCm?: number;
  /** Optional free-text note (e.g. "at 18-month check-up"). */
  note?: string;
}
