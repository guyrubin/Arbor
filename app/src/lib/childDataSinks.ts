/**
 * B-GA-09 / B-BOOK-20 — every place Arbor keeps data about ONE child, beyond
 * the per-child Firestore subcollections, and how export and erase reach it.
 *
 * The subcollections stay where the rule puts them: CHILD_SUBCOLLECTIONS in
 * lib/childData.ts alone drives the export and the erase of
 * users/{uid}/children/{childId}/*. This module names everything else: the
 * profile document, the server ledger and grants, the Storage prefixes, and
 * the stores on the parent's own device. With it,
 *  - the erase receipt lists every sink (DeletionReceipt.sinks),
 *  - the DPIA register (docs/compliance/child-data-register.md) has one line
 *    per sink, and
 *  - childDataSinks.guard.test.ts fails the build when a Firestore collection,
 *    a Storage path, an IndexedDB database, a Cache Storage cache or a device
 *    key appears that nothing here accounts for.
 *
 * A new file because nothing existing fits: childData.ts imports the Firebase
 * client SDK (the server routes and the guard cannot import it cleanly), and
 * childDataGroups.ts is the Science page's display grouping, not storage.
 * Pure: no Firebase, no React.
 */

/** `cloud-storage`, hyphenated on purpose: the bare quoted word is a Material
 *  Symbols ligature to the icon-font subsetter (scripts/build-icon-font.mjs). */
export type ChildSinkKind = "profile" | "server" | "cloud-storage" | "device" | "account-home";

export interface ChildDataSink {
  /** Stable id: the erase receipt's key and the DPIA register's row. */
  id: string;
  kind: ChildSinkKind;
  /** Where it lives: a path template, an IndexedDB database or a key shape. */
  where: string;
  /** How the Art. 15/20 export carries it. */
  exportedAs: string;
  /** What removes it when the parent erases the child (Art. 17). */
  erasedBy: string;
}

/** Receipt key of one registered subcollection: `firestore:<name>`. */
export const subcollectionSinkId = (name: string): string => `firestore:${name}`;

/** The registered sinks outside users/{uid}/children/{childId}/<subcollection>. */
export const OTHER_CHILD_SINKS = [
  {
    id: "profile",
    kind: "profile",
    where: "users/{uid}/children/{childId} (sandbox: localStorage arbor.children)",
    exportedAs: "profile",
    erasedBy: "wipeClientChildData deletes the document; sandbox: ProfileContext.deleteChild drops the row",
  },
  {
    id: "household:planDates",
    kind: "account-home",
    where: "users/{uid}/householdPlanDates/* (A2-03; sandbox: localStorage arbor.householdPlanDates.@household): the dates whose childIds name the child",
    exportedAs: "accountScoped.householdPlanDates (household dates naming this child, plus family dates naming no child and the usual week; other adults by role only)",
    erasedBy: "server /privacy/erase (H05 S2: the erase record merged in a transaction, the child taken off each date, the old familyPlanDates rows deleted; the phone alerts skip an erased child) and wipeClientChildData: first the erase record (scopeMigrations/erased), then the child leaves each date's childIds; a date that named only the child is deleted; a date naming no child is the family's and stays. Carries are transactional against the record; ordinary edits are filtered from the live record; a write from a device that has not yet seen the record (or an older build) can briefly re-add the erased child's id, and the next up-to-date reader removes it (self-heal); nothing a parent edits is refused",
  },
  {
    id: "server:memoryEvents",
    kind: "server",
    where: "children/{childId} and children/{childId}/memoryEvents/*",
    exportedAs: "serverData.memoryEvents",
    erasedBy: "/privacy/erase memoryStore.eraseChild (counts.memoryEvents)",
  },
  {
    id: "server:familyChildRef",
    kind: "server",
    where: "families/{familyId}/childRefs/{childId} (the child and family ids only)",
    exportedAs: "not exported: it holds only the ids the profile already carries",
    erasedBy: "/privacy/erase memoryStore.eraseChild",
  },
  {
    id: "server:shares",
    kind: "server",
    where: "shares/* where ownerUid and childId match",
    exportedAs: "serverData.shares",
    erasedBy: "/privacy/erase shareStore.eraseByChild (counts.shares)",
  },
  {
    id: "server:consents",
    kind: "server",
    where: "consents/* where childId matches",
    exportedAs: "serverData.consents",
    erasedBy: "/privacy/erase consentStore.eraseByChild (counts.consents)",
  },
  {
    id: "server:consultRequests",
    kind: "server",
    where: "consultRequests/* where childId matches (filed by the parent or a co-parent)",
    exportedAs: "serverData.consultRequests (the exporting parent's own)",
    erasedBy: "/privacy/erase consultStore.eraseByChild, every request naming the child (counts.consultRequests)",
  },
  {
    id: "storage:photos",
    kind: "cloud-storage",
    where: "users/{uid}/children/{childId}/ (profile and keepsake photos)",
    exportedAs: "by reference: the download URL in profile.photoUrl and keepsakes[].photoUrl",
    erasedBy: "/privacy/erase deletes the prefix (storage.photos, in counts.storageFiles)",
  },
  {
    id: "storage:books",
    kind: "cloud-storage",
    where: "children/{childId}/books/ (hero sheet, prints, narration in the child's name; sandbox: app/.data/book-assets/, git-ignored)",
    exportedAs: "privateBookAssets (bytes and a per-file receipt)",
    erasedBy: "/privacy/erase eraseChildBookAssets (storage.books, in counts.storageFiles)",
  },
  {
    id: "device:webStorage",
    kind: "device",
    where: "localStorage and sessionStorage keys arbor.<ns>.<childId>[.<variant>]",
    exportedAs: "sandbox: the registered collections; the rest is this device's display state (seen markers, drafts)",
    erasedBy: "clearChildLocalState (counts.clientDocs)",
  },
  {
    id: "device:comicPages",
    kind: "device",
    where: "IndexedDB arbor-comic-pages",
    exportedAs: "not exported: a device copy of generated pages; savedComics holds the shelf",
    erasedBy: "purgeComicPages(childId)",
  },
  {
    id: "device:heroRenders",
    kind: "device",
    where: "IndexedDB arbor-hero-renders",
    exportedAs: "heroRenders (the account copy of the same text)",
    erasedBy: "purgeHeroRenders(childId)",
  },
  {
    id: "device:bookAssets",
    kind: "device",
    where: "IndexedDB arbor-book-assets",
    exportedAs: "privateBookAssets (the Storage originals)",
    erasedBy: "purgeBookAssets(childId)",
  },
  {
    id: "device:keepShare",
    kind: "device",
    where: "H26 iOS only, one protected backup-excluded App Group draft for the signed-in adult, readable for up to 30 minutes",
    exportedAs: "not exported, an unconfirmed share with no assigned child or saved record",
    erasedBy: "clearIOSShare (lib/iosShare.ts) on any child erase, sign-out and sharing disable",
  },
  {
    id: "device:phoneSurfaces",
    kind: "device",
    where: "native shells only (H27/H28): Android SharedPreferences arbor_phone, iOS App Group UserDefaults; the active child's evening snapshot (plan or routine titles, tonight's question, the newest moment's words, never the name unless chosen) and answers tapped on the lock screen or a widget",
    exportedAs: "not exported: a display copy of registered records; a queued answer lands in its collection when Arbor next opens",
    erasedBy: "clearPhoneSurfaces (lib/phoneSurfaces.ts)",
  },
  {
    id: "device:firestoreCache",
    kind: "device",
    where: "IndexedDB firestore/[DEFAULT]/{project}/main (the Firestore SDK's offline cache)",
    exportedAs: "the registered documents themselves",
    erasedBy: "each deleteDoc in wipeClientChildData removes the cached copy",
  },
] as const satisfies readonly ChildDataSink[];

export type OtherChildSinkId = (typeof OTHER_CHILD_SINKS)[number]["id"];

/** What the erase receipt says about one sink: how many records or files it
 *  removed, `cleared` when the store gives no count, `not-reached` when the
 *  erase of that sink failed or could not run (the receipt never claims it). */
export type SinkErasure = number | "cleared" | "not-reached";

/** Every receipt key, in register order: the subcollections, then the rest. */
export function childSinkIds(subcollections: readonly string[]): string[] {
  return [...subcollections.map(subcollectionSinkId), ...OTHER_CHILD_SINKS.map((s) => s.id)];
}

/** What the receipt shows as "Saved records erased": the subcollection
 *  documents and the profile (the server-held categories, consult requests
 *  included, have rows of their own). */
/** Erasure counts must be actual nonnegative integral record counts. A malformed
 * server receipt must never make the parent-facing deletion total look valid. */
export const validEraseCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function erasedRecordCount(sinks: Readonly<Record<string, SinkErasure>> | undefined): number {
  if (!sinks) return 0;
  let n = 0;
  for (const [id, v] of Object.entries(sinks)) {
    if ((id === "profile" || id.startsWith("firestore:") || id.startsWith("household:")) && validEraseCount(v)) n += v;
  }
  return n;
}

/* ── What the guard checks the source against ───────────────────────────── */

/** Every Firestore collection name used outside CHILD_SUBCOLLECTIONS: the
 *  sink that accounts for it, or why it holds no per-child data. */
export const OTHER_FIRESTORE_COLLECTIONS: Readonly<Record<string, OtherChildSinkId | `account: ${string}` | `aggregate: ${string}`>> = {
  children: "server:memoryEvents",
  memoryEvents: "server:memoryEvents",
  childRefs: "server:familyChildRef",
  shares: "server:shares",
  consents: "server:consents",
  consultRequests: "server:consultRequests",
  users: "account: the parent's own tree; children/* below it is the profile and the subcollections",
  families: "account: family membership; recursively deleted with the last member",
  members: "account: family membership",
  entitlements: "account: billing state per uid",
  aiQuota: "account: usage counters per uid",
  events: "account: first-party analytics events per uid (no child content)",
  referralCodes: "account: referral code per uid",
  referralGrants: "account: referral ledger per uid",
  waitlist: "account: email waitlist",
  pushTokens: "account: H29 one phone's FCM token hash → its account (a phone belongs to one account); removed with the device and by account deletion",
  pushTokenIndex: "account: H29 phone alerts per uid (devices with FCM tokens, time zone, language, quiet hours, hashed sent log and daily counts; no child data); exported as serverData.phoneAlerts with tokens masked, removed by alerts Off and account deletion",
  retentionRollups: "account: per-family counts for the cohort report",
  digestOptIn: "account: weekly digest mailing consent",
  familyWay: "account: the family's charter and the parent's 'How should Arbor talk with you?' choice (B-PLAY-21, lib/familyWay.ts) at users/{uid}/familyWay/current: family-level, never per child, so no child erase touches it; carried in every child's data export (familyWay) and removed by account deletion's recursive delete of users/{uid}",
  legacyShared: "aggregate: server-only OWN-1 record of a pre-ownership child id that two accounts could claim and the time that was found (no child data), server only, so the claim stays refused after either account is deleted; removed by a manual legacy migration",
  householdAdultSweeps: "account: H05 S3 server-only retry queue (server/householdPlanLifecycle.ts): an owner's uid with the uid and grant ids of a co-parent or carer who left, kept only until their identity is removed from that owner's household plan, then deleted; or a co-parent's uid to take off the owner's departed record after a failed readmit (readmitUid), deleted once run; no child data",
  erasedChildren: "account: the family's erase record, keyed by the erased child's id (ids and dates only, no child data) so a retried erase and account deletion can finish it; removed by account deletion and a 30-day TTL (firestore.indexes.json)",
  usageRollup: "aggregate: daily token spend, no uid or child",
  familyCostDaily: "account: per-family daily AI cost (ids, tokens, prices; no child content)",
  opsLedger: "aggregate: AI Studio prepay reserved milliseconds since a top-up date (server/prepayBalance.ts), no uid or child",
  studioCostLedger: "aggregate: B-KID-150 production cost per SHARED kid asset (plates, overlays, shared narration, video, music; server/studioCostLedger.ts), no uid, family or child",
  calendarFeed: "account: H32 the family's calendar subscription at users/{uid}/calendarFeed/current (a SHA-256 of the link secret, the chosen kinds, the names choice and language; no child data: the feed reads the live dates at each refresh, so a child's erase drops them); removed by account deletion's recursive delete of users/{uid} and by DELETE /api/calendar/feed",
  householdPlanDates: "account: A2-03 the household's family plan at users/{uid}/householdPlanDates (lib/scopeMigration.ts); a date names the children it concerns (childIds), so a child's erase is the household:planDates sink; exported as accountScoped in every child's export; removed by account deletion's recursive delete of users/{uid}",
  parentSavedLearn: "account: A2-03 the parent's own Learn bookmarks at users/{uid}/parentSavedLearn (card id and time only; no child data); exported as accountScoped; removed by account deletion's recursive delete of users/{uid}",
  parentLearnReads: "account: A2-03 the parent's own Learn read marks at users/{uid}/parentLearnReads (exactly {id, cardId, readAt}; no child data); exported as accountScoped; removed by account deletion's recursive delete of users/{uid}",
  scopeMigrations: "account: A2-03 which children's old per-child rows were carried into an account home, each child's watermark and carry ledger (child ids, old row ids and times only; no content); a child's erase leaves the markers as they are (the child stays carried, so a reader still listing it settles and a surviving old row stays handled) and adds it to the erase record scopeMigrations/erased (child id and erase time only; an entry older than 30 days is dropped when a later erase writes the record), which every carry reads so a carry computed before the erase never puts the child back; removed by account deletion's recursive delete of users/{uid}",
  offerRedemptions: "account: the family's one offer redemption per uid (B-GROWTH-43: offer id, version, link or typed, date; no child data); removed by account deletion",
};

/** The registered Storage prefixes (path templates). */
export const STORAGE_PREFIXES: Readonly<Record<"storage:photos" | "storage:books", string>> = {
  "storage:photos": "users/{uid}/children/{childId}/",
  "storage:books": "children/{childId}/books/",
};

/** Every module that reads or writes Firebase Storage, with what it touches.
 *  `account` = the whole users/{uid}/ prefix on account deletion; `shared` = a
 *  non-child prefix that holds no family data. */
export const STORAGE_MODULES: Readonly<Record<string, readonly ("storage:photos" | "storage:books" | "account" | "init" | "shared")[]>> = {
  "lib/firebase.ts": ["init"],
  "lib/storage.ts": ["storage:photos"],
  "server/accountDeletion.ts": ["account"],
  "server/childErase.ts": ["storage:photos", "storage:books"],
  "server/bookAssets.ts": ["storage:books"],
  "server/bookAssetExport.ts": ["storage:books"],
  "server/bookSheet.ts": ["storage:books"],
  "server/bookNarration.ts": ["storage:books"],
  "server/planNarration.ts": ["storage:books"],
  "server/planPlates.ts": ["shared"], // Everyday Plans plates: a shared, non-child prefix in the child-assets bucket (planPlates.ts PLAN_PLATE_PREFIX)
};

/** Every IndexedDB database the app opens (by name) and the sink for it. The
 *  Firestore SDK's own cache is device:firestoreCache. */
export const INDEXED_DB_DATABASES: Readonly<Record<string, OtherChildSinkId>> = {
  "arbor-comic-pages": "device:comicPages",
  "arbor-hero-renders": "device:heroRenders",
  "arbor-book-assets": "device:bookAssets",
};

/** Cache Storage caches (public/sw.js), by name prefix. None holds child data:
 *  the worker never caches /api, and the private book files are served
 *  `Cache-Control: private, no-store` (server/bookAssets.ts). */
export const CACHE_STORAGE_CACHES: Readonly<Record<string, string>> = {
  "arbor-shell-": "public shell only: /index.html, the icon font and same-origin public GETs",
  "arbor-kid-art-": "public art only: /visuals/*.webp (isKidArt)",
  "arbor-kid-audio-": "H31 (Kids T15): public, name-free narration and cue sidecars only: /audio/** (isKidAudio); a name-bearing file is never on a public path",
};

/**
 * Device keys (localStorage / sessionStorage) that do NOT carry a child id as
 * a dot segment, with what each holds. Account deletion removes every `arbor*`
 * key. A key that holds data about one child must carry the child id as a dot
 * segment instead (lib/childLocalState.childScopedKey), so the child's erase
 * sweeps it; that rule is guarded by childLocalStateSweep.guard.test.ts.
 * The one key that names a child is `arbor.pendingErase`, and only a child
 * whose erase has already run: the id the retry must erase again and the
 * receipt so far, never the child's name or content. It cannot be
 * child-scoped (the erase it finishes would sweep it), so it is scoped to the
 * account instead: only that uid reads it back, across its own sign-outs.
 */
export const ACCOUNT_DEVICE_KEYS: Readonly<Record<string, string>> = {
  "arbor.": "the namespace root the sweep matches on",
  "arbor.scopeMigrations.${name}": "A2-03 sandbox: which children's old per-child rows were carried into an account home (child ids only, no content)",
  "arbor.scopeMigrations.${name}.carriedAt": "A2-03 sandbox: each carried child's watermark, the latest old-row write time handled (child ids and times only, no content)",
  "arbor.scopeMigrations.${name}.sources": "A2-03 sandbox: each carried child's carry ledger, the old row ids handled and their write times (ids and times only, no content)",
  "arbor.scopeMigrations.erased": "A2-03 erase race sandbox: the erase record, each erased child's id and erase time (ids and times only, no content; an entry older than 30 days is dropped when a later erase writes it), read by every carry so a carry computed before an erase never puts the child back",
  "arbor.actionLoop.carryOverSkipped": "a dismissed carry-over id",
  "arbor.activation.reported": "an analytics stamp",
  "arbor.activeChildId": "which child is selected (an id; reset when that child is deleted)",
  "arbor.activeTab": "UI state",
  "arbor.aiLang": "language preference",
  "arbor.analytics.optOut": "analytics preference",
  "arbor.trialEntry": "session-only landing language, timestamp and recorded flag; expires after 30 minutes; no family content",
  "arbor.attribution": "first-touch campaign source",
  "arbor.auth.verifySent": "a one-shot sign-up notice (B-RESID-05; no address)",
  "arbor.bell.read": "notification read marker",
  "arbor.billingReturn": "checkout return marker",
  "arbor.children": "sandbox profile list: the profile sink; ProfileContext.deleteChild drops the child's row",
  "arbor.coachSeed": "legacy onboarding marker (read once, then removed)",
  "arbor.coachVote.": "prefix: a parent's thumbs on one answer id",
  "arbor.consultExportAudience": "the parent's last export audience choice",
  "arbor.demoFamily.seeded": "sandbox demo marker",
  "arbor.elev.celebrate.shown": "UI marker",
  "arbor.familyCharter": "family-level values, deliberately not per child (lib/familyCharter.ts)",
  "arbor.familyPlan.eveningOfferDone": "FAMILY first arrival: a one-shot marker that the evening-line offer was answered on this device; no names or text",
  "arbor.familyPlan.eveningTime": "FAMILY evening line: the time of day (HH:MM) the parent chose on this device; it only sets a time, nothing is sent, not per child",
  "arbor.familyPlan.timeSavedAskedWeek": "H05: the week id (a Monday's date) the weekly time-saved tap was last answered in, so it is asked once a week at most; no answer, names or text",
  "arbor.familyRituals.practised": "family ritual ids and times, not per child",
  "arbor.familyWay.updatedAt": "when this device last changed the family's charter or tone (B-PLAY-21 sync stamp), not per child",
  "arbor.firstAnswerShown": "A2-01: an analytics stamp (when this device first showed an answer; a timestamp only)",
  "arbor.firstEventsSince": "A2-01: an analytics stamp (when this device first booted with the once-per-device events; a timestamp only)",
  "arbor.firstKeep": "A2-01: an analytics stamp (when this device first kept something; a timestamp only)",
  "arbor.firstPlanTracked": "an analytics stamp",
  "arbor.firstSteps": "legacy onboarding marker (read once, then removed)",
  "arbor.flags.guidedTier": "feature flag",
  "arbor.flags.missions": "feature flag (Kids Studio Valley Missions kill switch, device-wide, no child record)",
  "arbor.forYou.checkin": "H22: the parent's own private weekly check-in on this device (a week id, Okay / Stretched / I need help and when); never sent, never per child",
  "arbor.forYou.calAdded": "S9 FORYOU-06: which Next for you rows the parent added to their calendar on this device (a day and a hash of the row, never its words); never sent, no child record",
  "arbor.forYou.scriptKept": "polish 2 Dec: the lines of the drafted script the parent kept on For you › This week, and when; the parent's own words on this device, never sent, no child record",
  "arbor.forYou.readSetAside": "H22: the week id and the kind of the parent's correction of Arbor's read on their week (For you › This week); no child record",
  "arbor.flags.hearingQuestion": "feature flag (B-NEXT-01: the hearing question, dark until clinical review)",
  "arbor.flags.homeProgramLink": "feature flag",
  "arbor.flags.programPilot": "feature flag (B-PROG-15: show the pilot line)",
  "arbor.flags.programSharedObject": "feature flag (B-PROG-16: shared-object handback, dark until a reviewed week map)",
  "arbor.flags.programWeekLesson": "feature flag (B-PROG-14: example, words, reason and fallback on the week door, dark until B-GA-02)",
  "arbor.flags.familyWaySync": "feature flag (B-PLAY-21: the charter and tone follow the account, on by default; 0 = this device only)",
  "arbor.flags.nowByHour": "feature flag (H04: Now by the hour; on everywhere, production included; 1 = on, 0 = the v10.1 Now on this device)",
  "arbor.flags.sneakFreeze": "feature flag",
  "arbor.flags.studio3": "feature flag (Kids Studio 3.0: valley rooms and the Chaos Garage, off by default; ?studio3=1 opts a device in)",
  "arbor.flags.studioNext": "feature flag (next Studio games: four Bop games on existing tiles, Hero Band and the makers, on by default; 0 opts a device out)",
  "arbor.gate.mathExit": "parent gate state",
  "arbor.gate.pinNudgeShown": "parent gate marker",
  "arbor.installed": "an analytics stamp",
  "arbor.jitai.prefs": "nudge preferences",
  "arbor.journey": "onboarding progress per device",
  "arbor.kidsStudio.minutes": "KS-Studio: the sitting length (10, 15 or 20) the parent last chose in the sheet; a UI preference, not per child",
  "arbor.kidmode.active": "kid mode open flag and view id",
  "arbor.kidmode.heroStepOffered": "session marker",
  "arbor.kidmode.session": "session start time and an activity count (no content)",
  "arbor.kidmode.sitting": "this tab's last game sitting (lib/gameSittings.ts, sessionStorage): a catalogue game id, a time and whether a grown-up's door opened it; no child id, no content",
  "arbor.keepInbound": "H26 / H30 (lib/keepInbound.ts, sessionStorage): the one message shared to Arbor or the words said to the voice assistant, held in this tab with the receiving account ID until review (30 minutes at most); removed on admission or account mismatch; never in Kid Mode",
  "arbor.lastBilledPlan": "billing transition marker",
  "arbor.lastSyncedAt": "H31: when this device last had data from the server (lib/offline/freshnessStore.ts), a time only; no child record",
  "arbor.learnFeedback": "feedback on library cards",
  "arbor.lens": "tone preference",
  "arbor.masterclasses.done": "course progress (the parent's)",
  "arbor.masterclasses.reflection": "the parent's own course reflections",
  "arbor.nudge.shown.": "prefix: a nudge shown on a day",
  "arbor.ownershipProvisioned.": "prefix: session marker per account",
  "arbor.parentPin": "the parent gate PIN",
  "arbor.pause": "this device's Pause Arbor flag (a stretch and an end instant; no child record)",
  "arbor.push.token": "H29: this phone's FCM web token (lib/push.ts), so turning alerts off removes only this phone; an account-level device id, no child data",
  "arbor.phone": "H32: Settings › On your phone (lib/phoneSettings.ts), per account uid on this device: voice, translation, calendar kinds, alerts and quiet hours, lock-screen card, widgets, share, voice assistant, offline; preferences only, no child id, name or content",
  "arbor.iosKeepPurge": "H26 device revocation only (pending or bound), no draft, account or child data; never a substitute for the native erase receipt",
  "arbor.pendingErase": "an erase still to finish (lib/pendingErase.ts), per account: the uid that started it, the erased child's id and the receipt so far (counts and per-place ledger); read back only by that uid, kept across its sign-out, cleared when a retry completes",
  "arbor.plan.previewDismissed": "UI marker",
  "arbor.plusMoment": "H12: when this device showed the day-11 Plus card and whether it was dismissed (the trial end instant and a local day key; no child record)",
  "arbor.purchaseIntent.v1": "the plan a parent chose before checkout",
  "arbor.recap.emailOptIn": "mailing preference",
  "arbor.referralActivated": "referral marker",
  "arbor.retentionRollup": "session counter for the cohort report",
  "arbor.sessionClose": "session marker",
  "arbor.sessionDay2": "A2-01: an analytics stamp (when session_day2 fired on this device; a timestamp only)",
  "arbor.sessionOpen": "session marker",
  "arbor.sneakFreeze.art": "which public art set to use",
  "arbor.sneakFreeze.demoSeen": "UI marker",
  "arbor.staleBuildReloadAt": "when this tab last reloaded into a new release (lib/staleBuild.ts, sessionStorage)",
  "arbor.storyOpen": "a catalogue story id to open once (lib/storyOpenRequest.ts)",
  "arbor.tonightMode": "a one-shot UI request",
  "arbor.trialNotice.dismissed": "UI marker",
  "arbor.uiLang": "language preference",
  "arbor.voiceDoor.dataUseSeen": "UI marker",
  "arbor.voiceNotice.acknowledged": "the voice-provider notice ids the parent acknowledged on this device (lib/voiceProviderNotice.ts), no child data",
  "arbor.wowPending": "legacy onboarding marker (read once, then removed)",
  "arbor.agefilter.showAll.${surface}": "per-surface filter preference",
  "arbor.syncBanner.dismissed.${kind}": "per-banner dismissal",
};

/** Key prefixes that are about one child: every key built on them appends the
 *  child id as a dot segment (`<prefix>.<childId>[.<variant>]`), so the
 *  child's erase sweeps them. */
export const CHILD_DEVICE_KEY_PREFIXES: readonly string[] = [
  "arbor.screen.draft", // lib/screeningDraft.ts: `${PREFIX}.${childId}.${bandId}` (sessionStorage)
  "arbor.screen.watch", // lib/screeningWatch.ts: `${PREFIX}.${childId}`
  "arbor.portrait.reading", // H25 components/companion/portrait/readingStore.ts: `${PREFIX}.${childId}`
  "arbor.areaOffer", // lib/areas/momentOffer.ts: `arbor.areaOffer.${childId}` (H17 "Not this" ids)
  "arbor.areaRecord.return", // components/areas/AreaRecord.tsx: `arbor.areaRecord.return.${childId}` (V15 slice A: the record Back returns to; sessionStorage)
  "arbor.routineWhy.return", // components/companion/routineWhy.tsx: `arbor.routineWhy.return.${childId}` (V15 IA-04: the routine, day and step a "why" read returns to; sessionStorage)
  "arbor.${name}.${id}", // lib/demoFamilyHydrate.ts: a registered collection of a demo child
];

/* ── The receipt the parent reads (B-BOOK-20, critic r1) ────────────────── */

/** The rows of the erase receipt, in display order. */
export type ReceiptRowId = "records" | "memoryEvents" | "shares" | "consents" | "consultRequests" | "storageFiles" | "clientDocs";
export const RECEIPT_ROWS: readonly ReceiptRowId[] = ["records", "memoryEvents", "shares", "consents", "consultRequests", "storageFiles", "clientDocs"];

/** Which receipt row a registered sink belongs to. Each row's state comes
 *  only from its own places (critic r2: consult requests are server-held and
 *  have their own row, so a server failure never marks the saved records). */
export function receiptRowOf(sinkId: string): ReceiptRowId {
  // A2-03: the household's dates that named the child are saved records too (not this device's).
  if (sinkId === "profile" || sinkId.startsWith("firestore:") || sinkId.startsWith("household:")) return "records";
  if (sinkId === "server:memoryEvents" || sinkId === "server:familyChildRef") return "memoryEvents";
  if (sinkId === "server:shares") return "shares";
  if (sinkId === "server:consents") return "consents";
  if (sinkId === "server:consultRequests") return "consultRequests";
  if (sinkId.startsWith("storage:")) return "storageFiles";
  return "clientDocs";
}

export interface ReceiptView {
  /** True only when every registered sink was reached. A receipt without a
   *  sink ledger proves nothing, so it is not finished either. */
  finished: boolean;
  /** Each row's count, or "not-reached" when any sink of that row failed. */
  rows: Record<ReceiptRowId, number | "not-reached">;
  /** How many registered places each row stands for, and how many of them
   *  were not reached: the sheet's plain-language summary of the ledger (the
   *  raw per-place ids live only in the saved receipt file). */
  places: Record<ReceiptRowId, { total: number; unreached: number }>;
}

/**
 * The receipt as the parent reads it. The counts are the receipt's own
 * (`counts`, the server's and the device sweep's); the sink ledger decides
 * whether each row was reached and counts the saved records.
 */
export function receiptView(
  sinks: Readonly<Record<string, SinkErasure>> | undefined,
  counts: Readonly<Record<Exclude<ReceiptRowId, "records">, number>>,
  /** Pass the complete registered sink list from the canonical erase flow.
   *  Earlier or interrupted receipts may lack entries altogether; omission
   *  is NOT evidence that those places were cleared. */
  expectedSinkIds: readonly string[] = [],
): ReceiptView {
  const unreached = new Set<ReceiptRowId>();
  const places = Object.fromEntries(RECEIPT_ROWS.map((row) => [row, { total: 0, unreached: 0 }])) as ReceiptView["places"];
  // Include unknown extra entries, too, rather than hiding unexpected sinks.
  // The optional fallback keeps historical pure callers compatible; the
  // parent-facing sheet always supplies childSinkIds(CHILD_SUBCOLLECTIONS).
  const observedIds = Object.keys(sinks ?? {});
  const ids = [...new Set([...(expectedSinkIds.length ? expectedSinkIds : observedIds), ...observedIds])];
  for (const id of ids) {
    const row = receiptRowOf(id);
    const value = sinks?.[id];
    places[row].total++;
    if (value !== "cleared" && !validEraseCount(value)) {
      unreached.add(row);
      places[row].unreached++;
    }
  }
  const rows = { records: erasedRecordCount(sinks), ...counts } as Record<ReceiptRowId, number | "not-reached">;
  // A corrupt or incomplete count is not a successful erase receipt even
  // if its corresponding per-sink status claims success.
  for (const row of RECEIPT_ROWS) {
    if (row !== "records" && !validEraseCount(rows[row])) {
      unreached.add(row);
      if (places[row].unreached === 0) places[row].unreached = 1;
    }
  }
  for (const row of unreached) rows[row] = "not-reached";
  return { finished: !!sinks && ids.length > 0 && unreached.size === 0, rows, places };
}

/** The title key of the receipt sheet. */
export const receiptTitleKey = (finished: boolean): string =>
  finished ? "sec.sharing.receipt.title" : "elev.learnCare.receipt.unfinishedTitle";

const mergeSink = (a: SinkErasure | undefined, b: SinkErasure | undefined): SinkErasure | undefined => {
  if (a === undefined) return b;
  if (b === undefined) return a;
  if (a === "not-reached") return b;
  if (b === "not-reached") return a;
  if (typeof a === "number" && typeof b === "number") return a + b;
  return typeof a === "number" ? a : typeof b === "number" ? b : "cleared";
};

/**
 * A retry's receipt folded into the first one: what either attempt erased is
 * counted once per attempt, and a sink the first attempt could not reach takes
 * the retry's result. The parent keeps ONE receipt for the child.
 */
export function mergeErasureReceipts<R extends { erasedAt: string; counts: Record<string, number | undefined>; sinks?: Record<string, SinkErasure> }>(prev: R, next: R): R {
  const counts: Record<string, number | undefined> = { ...prev.counts };
  for (const [k, v] of Object.entries(next.counts)) counts[k] = typeof v === "number" ? (counts[k] ?? 0) + v : counts[k];
  const ids = [...new Set([...Object.keys(prev.sinks ?? {}), ...Object.keys(next.sinks ?? {})])];
  const sinks = next.sinks || prev.sinks
    ? Object.fromEntries(ids.map((id) => [id, mergeSink(prev.sinks?.[id], next.sinks?.[id]) as SinkErasure]))
    : undefined;
  return { ...next, counts: counts as R["counts"], ...(sinks ? { sinks } : {}) };
}
