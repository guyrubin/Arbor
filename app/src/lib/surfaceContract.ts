import type { ActiveTab } from "./routes";
import type { SignalSource } from "./signalTimeline";

/**
 * Heartwood Law 1 — One Job, One Move (ARBOR-HEARTWOOD-MASTERPLAN-2026-08-16 §1).
 *
 * Every surface declares ONE job (one sentence, parent language), offers exactly
 * ONE primary move, and holds a hard module budget; everything else earns a slot
 * or is demoted somewhere it still lives. This file is the second half of the
 * one manifest, beside routes.ts: routes.ts says which surfaces EXIST, this file
 * says what each one is FOR.
 *
 * Law 3 hook: `threadWrite` names the buildTimeline ingest source the primary
 * move feeds (a real `SignalSource` key), or declares `"consented"` (thread
 * write only via an explicit parent action, e.g. the coach's "Keep this") or
 * `"none"` — always with a one-line justification in the contract literal
 * (SC-4: no silent dead-ends).
 *
 * THE READ MANIFEST (B-SHELL-20 (e)) — not a declaration on paper. Its readers:
 *  · components/layout/Shell.tsx — `contractFor(route)` stamps every leaf's
 *    SurfaceFrame (job, hub, depth) at runtime;
 *  · lib/navigation.ts — `HubId` types the section ids and TAB_SECTION_FALLBACK;
 *  · lib/pulse.ts — `HubId` keys the hub pulse;
 *  · scripts/framework-check.mjs (`npm run check:framework`) — parses
 *    `moduleBudget` (R25: top-level stamps ≤ budget) and `primaryMove` (the
 *    leaf's data-primary-move literal set must contain it), so a stamp that
 *    drifts from its contract fails the build;
 *  · surfaceContract.test.ts (SC-1 completeness · SC-3 demotion · SC-4 thread
 *    integrity) and surfaceContract.render.test.ts (rendered budgets).
 * Change a route's primary move or budget HERE and in its stamp together.
 */

/**
 * The ten Heartwood hubs, in sidebar order — must mirror navigation.ts
 * SECTIONS ids exactly (asserted by SC-1). Kept as a literal here so contracts
 * are type-checked without importing React-adjacent nav code.
 */
export const HUB_IDS = [
  "today", "journal", "ask", "behaviors", "growth",
  "practice", "stories", "learn", "care", "profile",
] as const;

export type HubId = (typeof HUB_IDS)[number];

export type SurfaceContract = {
  route: ActiveTab;
  hub: HubId;
  /** 0 = the hub's leaf surface, 1 = a tool inside it. There is no depth 2. */
  depth: 0 | 1;
  /** One sentence, parent language, no jargon. */
  job: string;
  /** The single action id this surface exists to produce. */
  primaryMove: string;
  /** Top-level sibling modules, hard cap (SC-2 will count real renders). */
  moduleBudget: number;
  /** Where demoted modules land: another live route, or in-surface disclosure. */
  demotionTarget: ActiveTab | "disclosure";
  /** Law 3: the buildTimeline source the primary move feeds, or an exception. */
  threadWrite: SignalSource | "consented" | "none";
};

/**
 * One contract per ROUTE_IDS entry — grouped by hub for readability only.
 * Hub homes follow the post-B1 navigation.ts (10-hub Heartwood IA: items /
 * primaryTabs / tools / TAB_SECTION_FALLBACK), which is the truth for
 * assignments. Every `threadWrite` naming a source was verified against
 * buildTimeline's actual ingest loops in signalTimeline.ts.
 */
export const SURFACE_CONTRACTS: readonly SurfaceContract[] = [
  // ── TODAY ──────────────────────────────────────────────────────────────────
  {
    route: "overview", hub: "today", depth: 0,
    // B-LOOP-07: Today = three blocks (practice · notice · tonight); the door
    // "More for today" is chrome, never counted (todayModules.ts v3, budget 3).
    job: "Choose what matters now: a question, a next step or support.",
    primaryMove: "choose-next-step", moduleBudget: 3, demotionTarget: "disclosure",
    // Budget 3 = todayModules.ts TODAY_MODULE_BUDGET (v3, B-LOOP-07); every
    // demoted object (what changed, the watch signal, the week, play, the
    // first steps, a lifecycle moment) lives behind the one disclosure.
    // Wave L TJB-05: the "action-outcome" source the plan wanted NOW EXISTS —
    // signalTimeline.ts ingests `actionOutcomes` (the actionLoops ledger) as
    // kind "action", so accepting the day's step writes a real thread row and
    // recording the outcome updates that same row. This declaration was
    // "none" while nothing read the ledger; it is a SignalSource now because
    // buildTimeline genuinely folds it, not because the plan says so.
    threadWrite: "actionOutcomes",
  },
  {
    route: "day-windows", hub: "today", depth: 1,
    job: "See when today is likely calm and when it is likely tricky.",
    primaryMove: "accept-recap-recommendation", moduleBudget: 5, demotionTarget: "disclosure",
    // H14: shares Now › Week's leaf and so its budget (4 → 5, the family glance).
    // AP-051: read-only over lib/jitai.ts predictRhythm — deliberately no write.
    // v10: the route folds into Weekly report and renders its leaf
    // (WeeklyTab), scrolled to "Your day at a glance"; it shares that leaf's
    // move and budget, and demotes in page (the invite disclosure).
    threadWrite: "none",
  },
  {
    route: "smart-reminders", hub: "today", depth: 1,
    job: "Choose when and how Arbor is allowed to nudge you.",
    primaryMove: "set-reminder-prefs", moduleBudget: 3, demotionTarget: "disclosure",
    // AP-058: a parent PREFERENCE surface (quiet hours) — settings, no write.
    threadWrite: "none",
  },
  {
    route: "family-plan", hub: "today", depth: 1,
    job: "See who has each date from the kindergarten this week, and ask an adult to take the ones nobody has.",
    primaryMove: "family-plan-add-message", moduleBudget: 4, demotionTarget: "overview",
    // v10.1 Family plan: its own child collection (familyPlanDates), not a
    // buildTimeline source; nothing it writes reaches the timeline.
    // Arbor 2.0 R1: two more views on this route, each its own h1, ≤4 modules
    // and one primary: `?view=weeks` (H06 desk lanes / H08 phone list, primary
    // "family-plan-who-takes", or this contract's add-message when nothing
    // needs someone) and `?view=inbox` (H05, primary "family-plan-add-message").
    // `#/family-plan` stays the v10.1 week; H07's Family place maps to the params.
    // V15 B4: `?view=board` (FamilyBoard: by status or `&by=person`, `&date=` selects)
    // keeps the same budget and one primary ("who" for a date needing someone, else add-message).
    threadWrite: "none",
  },
  {
    route: "weekly", hub: "today", depth: 1,
    job: "See what needs you and what is coming across the family, then read this week's story and take one thing from it into today.",
    primaryMove: "accept-recap-recommendation", moduleBudget: 5, demotionTarget: "overview",
    // H14 (Arbor 2.0, board AB-Week-D): Now › Week opens on the family —
    // `week-family` (needs you, coming up, one line per child, every place) —
    // so the budget is 4 → 5 by design; the child's four stops follow.
    // Re-homed Profile → Today (Heartwood D3: the recap is a ritual, not a
    // settings page). Accepting the last card feeds Today, not the timeline —
    // no such source id exists in buildTimeline; "none" is honest.
    // B-TODAY-22 (FU-N1-L1, framer default) — STATE-CONDITIONAL SECONDARY:
    // with no report stored for the current week there is nothing to accept,
    // so the stamped `weekly-empty` module offers ONE explicit secondary move,
    // `data-secondary-move="capture-moment"` (open the capture sheet in place).
    // The primary move stays the declaration; it renders once a week exists.
    // v3 F-NOW-3 — the Weekly report as the v3 mock: the move lives in the
    // `weekly-carry` band at the end of the page. "Make it today's step"
    // carries the stamp while an AI digest's suggestion is not yet today's
    // step; in every other state "Back to Now" carries it, so each state
    // renders exactly one. Top level: the dashboard (`weekly-glance`, stamped
    // by WeeklyTab) or `weekly-empty`, then the band;
    // the invite is demoted into the page's one collapsed disclosure.
    // v10 (boards N-Week-D/M): budget 3 → 4, the four numbered stops, each
    // stamped by WeeklyTab: the week (`weekly-glance`) or `weekly-empty`,
    // `weekly-helped` (only beside records), `weekly-carry`, `weekly-day`.
    threadWrite: "none",
  },

  // ── ASK ────────────────────────────────────────────────────────────────────
  {
    route: "coach", hub: "ask", depth: 0,
    job: "Help me right now.",
    primaryMove: "ask", moduleBudget: 3, demotionTarget: "disclosure",
    // Budget 3 per plan §4: composer · answer · history-as-record-rows.
    // SHIPPED behavior, honestly: coach turns are private by default. AI-04
    // closed both halves of the gate — buildTimeline no longer has an ingest
    // source for Ask threads at all (the `conversations` key is gone from
    // TimelineSources, not merely unread), and the ONE way an answer reaches
    // the child's thread is the parent tapping "Keep this", which commits a
    // behaviorLogs row through commitConversationProposal with its origin
    // recorded. So this surface's primary move writes nothing on its own:
    // "consented" is now the true statement, and the threads themselves stay
    // in Ask, in the account, and on the GDPR export exactly as before.
    threadWrite: "consented",
  },
  {
    route: "scholar", hub: "ask", depth: 1,
    job: "Browse the research lenses behind Arbor's answers.",
    primaryMove: "ask", moduleBudget: 3, demotionTarget: "disclosure",
    // B-ASKJB-12: retired to coach (RETIRED_ROUTES) — the lens library is Ask's
    // ToneSheet ("How should Arbor talk with you?"). The id and this entry keep
    // their seat like find-pro, and Shell renders the Ask leaf for it, so the
    // move and budget are the Ask leaf's own (ScholarTab's open-lens / 2 left
    // with ScholarTab). Read-only for the lens choice — no write.
    threadWrite: "none",
  },

  // ── JOURNAL ────────────────────────────────────────────────────────────────
  // B-LOOP-11: the journal is nine shelves — the grid (≤ 3 modules), a shelf
  // page (3: header · suggested now · entries) and the professional view
  // (`?view=pro`) are the same route; "Everything by date" (`?view=all`) is
  // the day-grouped thread behind its door.
  {
    route: "journal", hub: "journal", depth: 0,
    job: "See {name} shelf by shelf, and what to try next.",
    // v10.1: 5 = the leaf TimelineTab is shared with #/timeline, whose five
    // Moments blocks it stamps; the journal's own page renders three.
    primaryMove: "open-shelf", moduleBudget: 5, demotionTarget: "timeline",
    // A moment added from a shelf enters the stream from behaviorLogs,
    // filed on that shelf, before any AI runs (plan §4).
    threadWrite: "behaviorLogs",
  },
  {
    route: "timeline", hub: "journal", depth: 1,
    job: "See {name}'s moments over time, in different places and across areas.",
    primaryMove: "choose-moments-view", moduleBudget: 5, demotionTarget: "journal",
    // v10.1: Moments (toolbar · view on the stage, then By kind · The newest
    // moment · Shelf by shelf). Capture moved to the shell's dock (Keep, A hard
    // moment?, Ask Arbor), which writes a parent moment to behaviorLogs; the
    // page's own move is choosing how to read the record.
    threadWrite: "behaviorLogs",
  },

  // ── BEHAVIORS ──────────────────────────────────────────────────────────────
  {
    route: "behaviors", hub: "behaviors", depth: 0,
    job: "Log what happened; see the pattern form.",
    primaryMove: "log-behavior", moduleBudget: 3, demotionTarget: "plans",
    // Pattern echo is a COUNT observation, never a verdict; after 3 similar
    // logs one contextual CTA routes to plans (the demotion target's job).
    // B-ASKJB-23: QuickLogModal owns capture; Journal Hard moments owns the
    // list, filters, edit/resolve/delete/PDF and per-log scripts. The live
    // owners are guarded by hardMomentCapabilities.json in both source gates.
    threadWrite: "behaviorLogs",
  },
  {
    route: "plans", hub: "behaviors", depth: 1,
    job: "Turn a repeating challenge into a step-by-step plan you can run.",
    primaryMove: "advance-plan-step", moduleBudget: 3, demotionTarget: "behaviors",
    // plans source → kind "plan" with steps done/total.
    threadWrite: "plans",
  },

  // ── GROWTH ─────────────────────────────────────────────────────────────────
  {
    route: "development", hub: "growth", depth: 0,
    job: "Watch her record grow.",
    // v3 F-CHILD-1: the Milestones pill. Header and portrait cards, then the
    // eight area rows (one opens inline to answer its skills); the 5-minute
    // check in the areas card is the one move. The moments views moved to the
    // Moments pill.
    primaryMove: "start-development-check", moduleBudget: 3, demotionTarget: "disclosure",
    // Timeline marks indicate saved evidence, never developmental attainment.
    // B-PROG-05: `?view=program` is the program page (components/program/
    // ProgramPage, its own ONE stamp do-this-week, three modules) — a mode of
    // this leaf until lib/routes.ts gains the `program` id; the `program` row
    // (hub growth, depth 1, job "See where you are in {program} and what
    // moved.", primaryMove do-this-week, moduleBudget 3) is the residue hunk
    // in REJECTIONS P6-PRACTICE (7 Oct, session A).
    // B-ASKJB-36 / v10.1: `?view=kept` (and `#/development/kept`) resolve to
    // Moments' kept reader (`#/timeline?kind=kept&reader=book`, lib/routes
    // movedMode); `&year=YYYY` there opens the year book of the same words.
    threadWrite: "milestones",
  },
  {
    route: "milestones", hub: "growth", depth: 1,
    // B-LOOP-05: the shelf map — nine parent shelves, one Notice card each,
    // earlier and later bands behind each shelf's door, word search.
    job: "See what to notice next, shelf by shelf.",
    primaryMove: "notice-milestone", moduleBudget: 3, demotionTarget: "disclosure",
    // Celebration fires only on a fresh "yes", once per milestone id ever;
    // caps per Law 2 (≤800ms, ≤12 particles).
    threadWrite: "milestones",
  },
  {
    route: "language", hub: "growth", depth: 1,
    job: "Support the languages your family actually speaks.",
    primaryMove: "log-language-moment", moduleBudget: 3, demotionTarget: "disclosure",
    // B-GROWTH-15: the words logged here (`langObs`) fold into the timeline
    // as one "{count} new words in {language}" moment per day per language.
    // B-GROWTH-36: from age 3 the same move keeps a `quote` keepsake ("Things
    // {name} said", Tonight's kind) — the under-3 words stay `langObs`.
    // B-GROWTH-37: `?view=said` is the month page (a mode of this route, two
    // modules: the sheet + Print / Send to…); it carries no stamp because it
    // is a read-and-send view of what the move kept. A `language/said` route
    // id needs lib/routes.ts (REJECTIONS P2-WORDS B-GROWTH-37).
    threadWrite: "langObs",
  },
  {
    route: "screening", hub: "growth", depth: 1,
    job: "A calm check-in on how she's developing — counts, never verdicts.",
    primaryMove: "complete-check", moduleBudget: 2, demotionTarget: "development",
    // Deliberate "none": "screenings" is a CHILD_SUBCOLLECTIONS ledger but NOT
    // a buildTimeline source — results stay out of the thread by design.
    threadWrite: "none",
  },
  {
    route: "daily-play", hub: "growth", depth: 1,
    job: "Pick one good activity for today and play it together.",
    // H19 (Arbor 2.0 R2): +1 for the Together frame (Tonight, the cards, the seven days).
    primaryMove: "log-play", moduleBudget: 6, demotionTarget: "overview",
    // play source → kind "play" with playDomain; hero pick also shows on Today.
    // v10.1: Together › Play also holds the games, the hand-over and the away
    // ideas that left #/practice's in-page filter (daily plan, together ideas,
    // games, readiness, picks).
    threadWrite: "play",
  },
  {
    route: "copilot", hub: "growth", depth: 1,
    // B-GROWTH-22: retired to development; the seat renders My child, so
    // job, move and budget are that leaf's own (strengths / find-pro pattern).
    job: "Watch her record grow.",
    primaryMove: "start-development-check", moduleBudget: 3, demotionTarget: "disclosure",
    threadWrite: "milestones",
  },
  {
    route: "strengths", hub: "growth", depth: 1,
    job: "See what she's already good at — and build on it.",
    primaryMove: "approve-memory", moduleBudget: 3, demotionTarget: "development",
    // GP-26: retired to profile (RETIRED_ROUTES). B-GROWTH-23 deleted the
    // Strengths leaf; the id and this entry keep their seat like scholar /
    // find-pro, and Shell renders the Profile leaf for it, so the move and
    // budget are the Profile leaf's own (review-strengths / 2 left with
    // Strengths.tsx). Resolves to Growth via TAB_SECTION_FALLBACK. No write.
    threadWrite: "none",
  },
  {
    route: "routines", hub: "behaviors", depth: 1,
    job: "Run a ready-made daily routine with her, step by step.",
    primaryMove: "complete-routine-step", moduleBudget: 2, demotionTarget: "disclosure",
    // B-GROWTH-25: retired to plans (RETIRED_ROUTES) — the boards are Plans
    // templates; the id keeps its seat and RoutinesTab stays registered
    // (journey pattern), so its move and budget are unchanged. Homed with
    // the hub that owns plans (TAB_SECTION_FALLBACK routines → behaviors).
    // No routine ledger feeds buildTimeline — "none", said plainly.
    threadWrite: "none",
  },

  // ── PRACTICE (Heartwood D3: promoted to a depth-0 hub) ─────────────────────
  {
    route: "practice", hub: "practice", depth: 0,
    job: "Start a ready-made routine as a plan, by time of day.",
    // H19 (Arbor 2.0 R2, AB-Together-D): two modules — the Together frame (Tonight,
    // the cards, the seven days, who runs what, Kids Studio) and ONE disclosure,
    // "Start a ready-made routine" (the day map). The v10.1 hero and the doors left.
    primaryMove: "start-routine", moduleBudget: 2, demotionTarget: "disclosure",
    // Games, the hand-over and the away ideas live on Together › Play
    // (#/daily-play); stories on Together › Stories.
    // Existing game routes retain their parent gates and practice event writes.
    threadWrite: "practiceEvents",
  },
  {
    // H19 (Arbor 2.0 R2): Together › Programs — Tonight, one card per program the
    // family runs (practice days, the parent's taps) and the programs to start.
    // Enrolling, pausing and finishing stay on the program page; no write here.
    route: "programs", hub: "practice", depth: 1,
    job: "Practise this week's program skill, five minutes a day.",
    primaryMove: "open-program-week", moduleBudget: 2, demotionTarget: "development",
    threadWrite: "none",
  },
  {
    route: "speech", hub: "practice", depth: 1,
    job: "Practice sounds and words as a game she wants to play.",
    primaryMove: "complete-speech-round", moduleBudget: 2, demotionTarget: "practice",
    // Folded one warm aggregated row per day, provenance "child", counts only
    // (the firewall drops correctness).
    // HEBREW EXEMPTION (W2-SHELLPLAY critic r2, recorded until a clinician-
    // reviewed Hebrew sound set exists): SOUND_LIBRARY is English content, so
    // a Hebrew UI session renders the honest door to #/language — its CTA is
    // the screen's one --gradient-cta — and complete-speech-round is EN-only.
    // The framer decides between authoring the HE set and resolving HE #/speech
    // to #/language (REJECTIONS.md, W2-SHELLPLAY r2).
    threadWrite: "speechAttempts",
  },
  {
    route: "mimic", hub: "practice", depth: 1,
    job: "Copy-me play that builds imitation — camera is a mirror, never recorded.",
    primaryMove: "complete-mimic-round", moduleBudget: 2, demotionTarget: "practice",
    threadWrite: "mimicSessions",
  },
  {
    route: "feelings", hub: "practice", depth: 1,
    job: "Name feelings and practice calming, together.",
    primaryMove: "open-world-door", moduleBudget: 2, demotionTarget: "practice",
    // W2-SHELLPLAY critic r2 (B-PLAY-08): the parent page is the co-play door
    // into Mood Mountain (B-KID-11 seam); the scenario quiz runs only in Kid Mode.
    // FeelingsLab record() writes PracticeEvent rows (emotion-id/-why/calm).
    threadWrite: "practiceEvents",
  },
  {
    route: "journey", hub: "practice", depth: 1,
    job: "One small daily quest that keeps practice a habit, never a streak.",
    primaryMove: "complete-mission", moduleBudget: 2, demotionTarget: "practice",
    // Only completed MissionRecords fold; monotonic day counts, never streaks.
    threadWrite: "missionRecords",
  },
  {
    route: "adventures", hub: "practice", depth: 1,
    job: "Story adventures where her choices quietly practice thinking skills.",
    // W2-SHELLPLAY critic r2 (B-PLAY-09): the parent page is ONE door into Kid
    // Mode Story Quest (B-KID-11 seam); scenes and the generator run in Kid Mode.
    primaryMove: "open-story-quest", moduleBudget: 1, demotionTarget: "practice",
    threadWrite: "adventureResults",
  },

  // ── STORIES (Heartwood D2: the child-starring half of the Academy split) ───
  {
    route: "stories", hub: "stories", depth: 0,
    job: "Tonight's story — starring her.",
    // H19 (Arbor 2.0 R2): +1 for the Together frame (Tonight, the cards, the seven days).
    primaryMove: "read-tonights-story", moduleBudget: 4, demotionTarget: "disclosure",
    // ONE dominant personalized cover; evening = one pick, not a library —
    // filter rows/shelves demote behind disclosure. heroRuns fold on
    // completedAt || startedAt.
    threadWrite: "heroRuns",
  },
  {
    route: "bedtime-stories", hub: "stories", depth: 1,
    job: "A tonight-only story grown from her real day, read aloud together.",
    primaryMove: "generate-bedtime-story", moduleBudget: 2, demotionTarget: "stories",
    // W2-SHELLPLAY r2: demoted — no longer a Stories pill (one evening door: the
    // Tonight cover's "From today" mode embeds this same body). The route keeps
    // its own doors (Overview Tonight card, search) and this contract.
    // KID-10: "Good night" now writes ONE parent-provenance moment through
    // ArborContext's addMoment seam, so the ritual lands in `behaviorLogs` and
    // buildTimeline ingests it. Generate-and-discard is unchanged — the STORY
    // is still never persisted; only the parent's own line that they read one.
    threadWrite: "behaviorLogs",
  },
  {
    route: "comics", hub: "stories", depth: 1,
    job: "Her adventures as comic books she can open again and again.",
    primaryMove: "open-comic", moduleBudget: 2, demotionTarget: "stories",
    // Re-reading a shelf comic is a revisit, not a new thread event; comics
    // are minted by hero runs (that write belongs to the stories surface).
    threadWrite: "none",
  },

  // ── LEARN (Heartwood D2: the parent-learning half of the Academy split) ────
  {
    route: "masterclasses", hub: "learn", depth: 0,
    job: "Something useful in three minutes.",
    primaryMove: "open-todays-pick", moduleBudget: 3, demotionTarget: "disclosure",
    // The plan wants a "learn-done" thread line — no such source exists in
    // buildTimeline; "none" until one is added.
    threadWrite: "none",
  },
  {
    route: "learn", hub: "learn", depth: 1,
    job: "Browse the library of three-minute parent reads.",
    // v10.1 (N-Library): controls, Picked for {name} (with its Linked rail), Choose an area, the shelf.
    primaryMove: "open-learn-card", moduleBudget: 4, demotionTarget: "masterclasses",
    // Age-band filter defaults ON; provenance chip on every card. No
    // learn-done source in buildTimeline — "none".
    threadWrite: "none",
  },
  {
    route: "family", hub: "learn", depth: 1,
    job: "Keep the whole family pulling in the same direction.",
    primaryMove: "start-family-ritual", moduleBudget: 2, demotionTarget: "masterclasses",
    // Family Formation (parent register). No family-ritual source feeds
    // buildTimeline — "none".
    threadWrite: "none",
  },

  // ── CARE ───────────────────────────────────────────────────────────────────
  {
    route: "consult", hub: "care", depth: 0,
    // H21 (Arbor 2.0 R2): the circle and ONE visit screen (show, PDF, send once).
    job: "Prepare and show a visit — you choose what is shown or sent.",
    primaryMove: "show-visit-screen", moduleBudget: 3, demotionTarget: "disclosure",
    // One flow: find → share → track; redaction preview visibly applied before
    // anything leaves. The plan's "share-event" thread line has no source in
    // buildTimeline — "none" until one is added.
    threadWrite: "none",
  },
  {
    route: "safety", hub: "care", depth: 1,
    job: "Get help now — one tap reaches a human.",
    primaryMove: "call-helpline", moduleBudget: 2, demotionTarget: "disclosure",
    // Canon: Safety keeps a persistent reachable entry. tel: dials; the thread
    // deliberately records nothing (plan §4: none).
    threadWrite: "none",
  },
  {
    route: "school-brief", hub: "care", depth: 1,
    job: "Give her teacher a one-page brief that actually helps.",
    primaryMove: "build-school-brief", moduleBudget: 2, demotionTarget: "consult",
    // B-CAREPRO-36: the route stays live and renders the Consult leaf with the
    // teacher preselected; ConsultTab's stamp carries this move on this route.
    // Export is fail-closed scanned; no share-event source in buildTimeline —
    // "none".
    threadWrite: "none",
  },
  {
    route: "sharing", hub: "care", depth: 1,
    job: "Choose exactly who sees what — and revoke it any time.",
    primaryMove: "grant-share", moduleBudget: 2, demotionTarget: "consult",
    // W4.4: My Care Team merged in — one roster over the same share grants.
    // No share-event source in buildTimeline — "none".
    threadWrite: "none",
  },
  {
    route: "appointments", hub: "care", depth: 1,
    job: "Keep every appointment and its follow-ups in one place.",
    primaryMove: "add-appointment", moduleBudget: 2, demotionTarget: "consult",
    // B-CAREPRO-37: the after-visit note is a buildTimeline source — one dated
    // "visit" row per note on the Journal, naming the profession. The booking
    // chips (requested/confirmed/done) stay the booking's own.
    threadWrite: "apptFollowUps",
  },
  {
    route: "reports", hub: "care", depth: 1,
    // B-CAREPRO-23: "Your full record" — parent-record documents only; a
    // professional summary goes through Consult (one door on the page).
    job: "Export your own full record; a professional summary goes through Consult.",
    primaryMove: "export-report", moduleBudget: 2, demotionTarget: "consult",
    // The deep-export door folded into the Consult flow; read/export — no write.
    threadWrite: "none",
  },
  {
    route: "find-pro", hub: "care", depth: 1,
    job: "Find the right professional for what you're seeing.",
    primaryMove: "contact-pro", moduleBudget: 2, demotionTarget: "consult",
    // Directory door folded into Consult; no write.
    threadWrite: "none",
  },
  {
    route: "care-team", hub: "care", depth: 1,
    job: "See everyone helping her, in one roster.",
    primaryMove: "open-care-roster", moduleBudget: 2, demotionTarget: "sharing",
    // W4.4: merged into Trusted Sharing — the deep link stays valid and hosts
    // the same roster surface. Read surface — no write.
    threadWrite: "none",
  },
  {
    route: "handoff", hub: "care", depth: 1,
    job: "Hand a professional the story so far — redacted, on your terms.",
    primaryMove: "copy-handoff-brief", moduleBudget: 2, demotionTarget: "consult",
    // The former hidden handoff door, folded into the Consult flow; no
    // share-event source in buildTimeline — "none".
    threadWrite: "none",
  },
  {
    route: "attribution", hub: "care", depth: 1,
    job: "Admin-only: see which channels bring families in.",
    primaryMove: "view-attribution", moduleBudget: 2, demotionTarget: "disclosure",
    // Internal/admin, deep-link + admin-gated Settings only (resolves to Care
    // via TAB_SECTION_FALLBACK). Never a parent surface; no write.
    threadWrite: "none",
  },

  // ── PROFILE ────────────────────────────────────────────────────────────────
  {
    route: "profile", hub: "profile", depth: 0,
    job: "Who she is — and what Arbor remembers.",
    primaryMove: "capture-moment", moduleBudget: 3, demotionTarget: "disclosure",
    // B-SHELL-26 (framer default, REJECTIONS P1-NEXTLEVEL): the review queue is
    // gone — the parent's own facts are kept on creation, inferences are asked
    // inline (B-AI-07) and on #/memory. v3 F-CHILD-3 (About): the one move is
    // telling Arbor one thing — the stamp sits on "Tell Arbor by voice" in the
    // describe card, rendered once in every state. A proposal is confirmed in
    // its own area (the same write #/memory uses); the Details row opens the
    // profile drawer in one tap; the measurements log is the demoted module,
    // folded in the one disclosure. Goals live on the development map, not here.
    threadWrite: "memory",
  },
  {
    route: "memory", hub: "profile", depth: 1,
    // B-CAREPRO-38: retired to About; the seat renders it (ledger open in place).
    job: "Who she is — and what Arbor remembers.",
    primaryMove: "capture-moment", moduleBudget: 3, demotionTarget: "disclosure",
    // Job, move and budget are the About leaf's own (copilot / strengths
    // pattern). Approving still writes the memory ledger; only approved facts
    // enter the stream.
    threadWrite: "memory",
  },
  {
    route: "science", hub: "profile", depth: 1,
    job: "Why Arbor says what it says — the science, in plain language.",
    primaryMove: "open-evidence", moduleBudget: 2, demotionTarget: "profile",
    // Trust/editorial page (trust-center home per M3.3), re-homed to Profile.
    // Read surface — no write.
    threadWrite: "none",
  },
];

/* ════════════════════════════════════════════════════════════════════════════
   Item 11 (IA-02, re-evidenced) — the contract becomes measurable.

   `SURFACE_CONTRACTS` declared budgets for 43 routes and exactly ONE of them
   was enforced. The declaration was not the problem; the missing half was a
   lookup the render tree could reach, so the numbers below can be compared
   against what a route actually paints. `contractFor` is that lookup, and
   Shell's <SurfaceFrame> stamps its two enforceable fields onto the DOM
   (`data-route`, `data-module-budget`) so a measurement — rendered or scripted
   — never has to re-derive which contract governs the surface it is looking at.

   Nothing here interprets the budget: counting is the job of the leaf stamps
   (`data-module` on top-level sibling sections, `data-primary-move` on the one
   declared control) and of scripts/framework-check.mjs, which walks the leaves.
   ════════════════════════════════════════════════════════════════════════════ */

const CONTRACT_BY_ROUTE: ReadonlyMap<ActiveTab, SurfaceContract> = new Map(
  SURFACE_CONTRACTS.map((c) => [c.route, c] as const),
);

/**
 * The contract governing `route`, or `undefined` when the route has none.
 *
 * Undefined is a real answer, not an error: SC-1 pins completeness against
 * ROUTE_IDS, so a caller that reads `undefined` here is looking at a route
 * that was added without a contract — the frame degrades to an unbudgeted
 * surface rather than inventing a number.
 */
export function contractFor(route: ActiveTab): SurfaceContract | undefined {
  return CONTRACT_BY_ROUTE.get(route);
}

/**
 * Wave 4: a surface that stays mounted while hidden (a closed conversation
 * keeps its thread, its draft, the photos in its composer and its voice
 * proposals) spreads `hiddenStamps(hidden)` AFTER each of its own stamps, so
 * while it is hidden it carries no `data-module` or `data-primary-move` for the
 * one-primary-move law or the sweep to count. The attribute names live here,
 * so the route's own source keeps exactly its one literal stamp of each kind.
 */
export const SURFACE_STAMP_ATTRIBUTES = ["data-primary-move", "data-module"] as const;
export function hiddenStamps(hidden: boolean): Partial<Record<(typeof SURFACE_STAMP_ATTRIBUTES)[number], undefined>> {
  return hidden ? Object.fromEntries(SURFACE_STAMP_ATTRIBUTES.map((name) => [name, undefined])) : {};
}
