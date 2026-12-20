import { collection, deleteDoc, doc, getDocs } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { api } from "./api";
import { purgeComicPages } from "./comicPageStore";
import { purgeHeroRenders } from "./heroRenderStore";
import { purgeBookAssets } from "./bookAssetStore";
import { clearPhoneSurfaces } from "./phoneSurfaces";
import { clearIOSShare } from "./iosShare";
import { exportPrivateBookAssets } from "./bookAssetExport";
import { withChildExportSession } from "./childExportSession";
import type { PortableBookAssets } from "./library/bookAssetExportContract";
import { sweepChildLocalState } from "./childLocalState";
import { familyWayExport } from "./familyWay";
import { childSinkIds, subcollectionSinkId, validEraseCount, type SinkErasure } from "./childDataSinks";
import { ACCOUNT_SCOPED_COLLECTIONS, HOUSEHOLD_PLAN_COLLECTION, accountHomeKey, eraseChildFromHouseholdDate, ERASED_CHILDREN_DOC, SCOPE_MIGRATIONS_COLLECTION, erasedUnlisted, householdAfterChildErase, oldRowHandled, parseErased, parseMarker, readAccountHome, readErased, readMarker, recordChildErase, withoutErased, type ErasedChildren, type ScopeMarker } from "./scopeMigration";
import { exportPlanRow, householdExportForChild } from "./familyPlan/model";
import { ChildProfile, DeletionReceipt } from "../types";

/** Per-child subcollections that hold parent-generated data. */
export const CHILD_SUBCOLLECTIONS = [
  "behaviorLogs",
  "milestones",
  "actionPlans",
  // Legacy erase coverage (B-DATA-04): no writer or reader since the
  // story-book surface left; kept so stored stories still export + erase.
  "savedStories",
  "contacts",
  "weeklyReports",
  // "briefs": the saved-brief writer (HandoffTab) was removed 2026-07-18, but
  // erase/export coverage is retained DELIBERATELY so legacy saved briefs are
  // still swept by GDPR deletion (Art. 17) and included in export (Art. 15/20).
  "briefs",
  "insights",
  // C4: parent-logged physical measurements (append-only longitudinal record).
  "growthEntries",
  // GDPR/COPPA completeness fix (caps-reconcile): register EVERY per-child
  // useChildCollection sink so it is included in the data export (Art. 15/20)
  // AND hard-erased on deletion (Art. 17) + counted in the deletion receipt.
  // Previously these escaped both. The guard test childData.subcollections.test.ts
  // asserts this list stays a superset of all useChildCollection("…") names so
  // a new sink can never silently bypass export/erasure again.
  "conversations",
  // Parent-confirmed Harbor conversation updates + reversible audit metadata.
  "conversationChanges",
  "familyTopics", // Parent-chosen questions and references; export + erase.
  "playLogs",
  // AR-CAP-02: parent-accepted Today actions and parent-reported outcomes.
  "actionLoops",
  // Learn Library bookmarks (card id + savedAt only) — still per-child data,
  // so it rides the same export/erasure sweep.
  "savedLearn",
  // B-PLAY-20 (Guy §7, 28 Nov): the Learn cards the parent opened — card id
  // and the time of the latest open only (learn/learnReads.ts), so the read
  // shows on the parent's other device. Export + erase.
  "learnReads",
  "screenings",
  "devScoreSnapshots",
  "routines",
  "goalObservations",
  // Legacy erase coverage (B-DATA-04): no live sink; kept so stored goal
  // records still export (Art. 15/20) and erase (Art. 17).
  "goals",
  "practiceEvents",
  "speechAttempts",
  "langObs",
  "mimicSessions",
  "missionRecords",
  "heroRuns",
  // B-KID-127: the child's personalised story text, kept per story + language
  // (never generated twice) - text only, no image data. Export + erase.
  "heroRenders",
  // B-KID-96: the child's souvenir stickers (one per world / book, earned
  // once, lifetime) — per-child data → export + erase sweep.
  "kidSouvenirs",
  "studioQuestProgress",
  "bookBookmarks",
  // B-BOOK-75 (Everyday Plans): the child's composed PLAN books — the parent's
  // choices (pattern, menu steps, minutes, time, box items, duration, the
  // approval), never the text. Per-child data → export + erase sweep.
  "books",
  "journeyObjectives",
  "adventureResults",
  "bandSnapshots",
  "appointments",
  "apptQuestions",
  // LC-12: what the professional actually said, in the parent's own words,
  // captured after the visit. Per-child data → export + erase sweep.
  "apptFollowUps",
  "wellness",
  // W5.4: saved comic-book shelf — METADATA ONLY (id/adventureId/title/lang/
  // createdAt). Page-art data-URLs are never persisted (Firestore 1MB doc cap
  // + the localStorage-quota regression documented in lib/sceneCache.ts).
  "savedComics",
  // B-GROWTH-10 (Guy G9): the parent's keepsake notes on a noticed milestone
  // (doc id = milestone id). They were device-local and missing from the
  // Art. 15/20 export; registered here they export and erase with the child.
  "keepsakes",
  // B-BOOK release: the metadata of the child's private book files (hero
  // sheet, prints, narration in the child's name) — the files themselves sit
  // in Storage under children/{childId}/books/ and are swept by
  // /privacy/erase and the account deletion. Export includes bounded bytes
  // plus a per-file completeness receipt in privateBookAssets.
  "bookAssets",
  // B-PROG-06 (Steady Nights): the sleep diary — one doc per night (bedtime
  // routine tap + the morning's times; lib/sleepDiary.ts). Export + erase.
  "sleepLogs",
  // B-PROG-01 (program engine): the child's program enrolments (programId,
  // startedAt, currentWeek, status active | paused | done, the family's own
  // first-week baseline, optional parent-typed lines; lib/programs/enrolment).
  // Export + erase.
  "programs",
  // B-PROG-07: the family's goals in their own words (text, the family-written
  // −2..+2 scale labels, the family's scores; lib/goals.ts). Export + erase.
  "familyGoals",
  "coachSessions", // B-PROG-10: the guided tier's sessions the parent booked (slot, day, what the family agreed to try) — export + erase
  // B-GAME-13c: the hero's pose sheet — one doc per pose (generated art drawn
  // from the stored generated hero, never a photo) + `_meta`. Export + erase.
  "heroSheet",
  // B-GA-09: the child's saved studio toys (a corner layout, a melody, a dance,
  // a mended bowl, a stitched cloth or a bottle; one doc per kind;
  // kidmode/studioV2/studioCreations.ts). The sink was written with a
  // single-quoted name, which the old guard regex could not see, so it escaped
  // export and erase. Registered here; childDataSinks.guard.test.ts now reads
  // every quote style.
  "studioCreations",
  // B-BOOK-51 (X28): the one finished-book ledger — catalogue book id, language,
  // time per true ending; never the path or choice. Export + erase.
  "bookReads",
  // Family plan v1: the dated things from the child's kindergarten or school
  // (a deadline, an event, a time a parent is asked to join), who has each, the
  // requests between the family's adults and each date's history. The message
  // lines a date came from are kept; never the whole message. Export + erase.
  "familyPlanDates",
  // H04 Phase B (Release 2): the Sunday look-back, one row per week — the
  // parent's one-tap word (easier / same / harder) about what they named
  // (a routine or the week). Never a score. Export + erase.
  "lookBacks",
  // H18 (Arbor 2.0 R2, D7): the notes of a parent's play clip, worked out on
  // the phone — who spoke when (times only), the count of waits, the longest
  // run of the parent's turns and the authored line to try. Never the audio,
  // never words. Revoking voice consent deletes them. Export + erase.
  "talkClips",
];

const remoteActive = (uid?: string) =>
  firebaseEnabled && !!db && !!uid && uid !== "local-sandbox";

/** Gather a full export of one child's data (profile + all subcollections). */
export async function exportChildData(uid: string | undefined, child: ChildProfile, options: { signal?: AbortSignal } = {}) {
  return withChildExportSession(uid, options.signal, async (session) => {
    const out: {
      exportedAt: string;
      profile: ChildProfile;
      collections: Record<string, unknown[]>;
      serverData?: { memoryEvents: unknown[]; shares: unknown[]; consents?: unknown[]; consultRequests?: unknown[] };
      privateBookAssets?: PortableBookAssets;
      /** B-PLAY-21: the family-level charter and tone (lib/familyWay.ts), never per child. */
      familyWay?: { charter: string[] | null; lens: string | null };
      /** A2-03: the homes above the child (lib/scopeMigration.ts): the household's plan
       *  and the parent's own saved reads and read marks, carried in every child's export
       *  like the family's way. */
      accountScoped?: Record<string, unknown[]>;
      exportReceipt: { status: "complete" | "incomplete"; scope: string; serverData: "included" | "unavailable"; collections: Record<string, "included" | "unavailable">; accountScoped?: Record<string, "included" | "unavailable">; householdPlanScope?: string };
    } = {
      exportedAt: new Date().toISOString(),
      profile: child,
      collections: {},
      exportReceipt: { status: "incomplete", scope: "profile-registered-collections-server-ledger-shares-private-book-assets", serverData: "unavailable", collections: {} },
    };
    session.assertCurrent();

    // CMP-2 (GDPR Art. 15/20): include the server-side data (memory ledger +
    // share grants) so the export is complete, not just the client collections.
    try {
      const server = await session.read(() => api.privacyExport(child.id, session.signal, session.assertCurrent));
      if (!Array.isArray(server.serverData?.memoryEvents) || !Array.isArray(server.serverData?.shares)) throw new Error("Invalid server export");
      out.serverData = server.serverData;
      out.exportReceipt.serverData = "included";
    } catch {
      session.assertCurrent();
      /* server export unavailable — client collections still export */
    }

    for (const name of CHILD_SUBCOLLECTIONS) {
      session.assertCurrent();
      out.exportReceipt.collections[name] = "included";
      if (remoteActive(uid) && db) {
        try {
          const snap = await session.read(() => getDocs(collection(db, `users/${uid}/children/${child.id}/${name}`)));
          out.collections[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch {
          session.assertCurrent();
          out.collections[name] = [];
          out.exportReceipt.collections[name] = "unavailable";
        }
      } else {
        try {
          const raw = localStorage.getItem(`arbor.${name}.${child.id}`);
          out.collections[name] = raw ? JSON.parse(raw) : [];
          if (!Array.isArray(out.collections[name])) throw new Error("Invalid collection export");
        } catch {
          session.assertCurrent();
          out.collections[name] = [];
          out.exportReceipt.collections[name] = "unavailable";
        }
      }
    }
    // B-BOOK-20: A stale or corrupt local/server Studio collection can hold
    // another child's/owner's row under this child's key. Export only rows
    // actually scoped to the selected owner and child; preserve malformed
    // in-scope records verbatim for data access, but mark omissions incomplete.
    if (out.exportReceipt.collections.studioCreations === "included") {
      const rows = out.collections.studioCreations ?? [];
      const expectedOwner = uid || "local";
      const scoped = rows.filter((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return false;
        const row = value as { ownerId?: unknown; childId?: unknown };
        return row.ownerId === expectedOwner && row.childId === child.id;
      });
      if (scoped.length !== rows.length) out.exportReceipt.collections.studioCreations = "unavailable";
      out.collections.studioCreations = scoped;
    }
    // A2-03: the household's plan and the parent's own reads (account homes, not under the child).
    out.accountScoped = {};
    out.exportReceipt.accountScoped = {};
    for (const name of Object.keys(ACCOUNT_SCOPED_COLLECTIONS)) {
      session.assertCurrent();
      try {
        out.accountScoped[name] = await session.read(() => readAccountHome(uid, name));
        out.exportReceipt.accountScoped[name] = "included";
      } catch {
        session.assertCurrent();
        out.accountScoped[name] = [];
        out.exportReceipt.accountScoped[name] = "unavailable";
      }
    }
    // H05 S4 (B-GA-09): the household plan in THIS child's export holds only the dates naming
    // this child, the family's dates (naming no child: in every child's export) and the usual
    // week; the child's old rows not yet carried join it (the household copy wins by id); an
    // erased sibling is taken off; every adult but the parent exporting is a role only, never
    // an email or uid (householdExportForChild). The child's own old rows are minimised alike.
    const planOwner = uid || "local-sandbox";
    if (out.collections.familyPlanDates) {
      out.collections.familyPlanDates = (out.collections.familyPlanDates as Array<{ id: string }>).map((r) => (r && typeof r === "object" ? exportPlanRow(r, planOwner) : r));
    }
    if (out.exportReceipt.accountScoped[HOUSEHOLD_PLAN_COLLECTION] === "included") {
      try {
        const records = await session.read(() => readPlanRecords(uid));
        const erased = erasedUnlisted(records.erased, [child.id]);
        type PlanRow = { id: string; childIds?: unknown; updatedAt?: unknown };
        // The child's old rows the carry has not handled yet (a handled one is the household's now).
        const legacy = (out.exportReceipt.collections.familyPlanDates === "included" ? (out.collections.familyPlanDates ?? []) as PlanRow[] : [])
          .filter((r) => r && !oldRowHandled(records.marker, child.id, r.id, typeof r.updatedAt === "string" ? r.updatedAt : undefined));
        out.accountScoped[HOUSEHOLD_PLAN_COLLECTION] = householdExportForChild<PlanRow>(
          (out.accountScoped[HOUSEHOLD_PLAN_COLLECTION] ?? []) as PlanRow[],
          legacy,
          child.id,
          planOwner,
          (r) => withoutErased(r, erased),
        );
        out.exportReceipt.householdPlanScope = HOUSEHOLD_PLAN_EXPORT_SCOPE;
      } catch {
        session.assertCurrent();
        // Without the erase record an erased sibling could show: nothing is exported in its place.
        out.accountScoped[HOUSEHOLD_PLAN_COLLECTION] = [];
        out.exportReceipt.accountScoped[HOUSEHOLD_PLAN_COLLECTION] = "unavailable";
      }
    }
    session.assertCurrent();
    out.familyWay = familyWayExport();
    out.privateBookAssets = await session.read(() => exportPrivateBookAssets(uid, child.id, out.collections.bookAssets, {
      signal: session.signal, metadataComplete: out.exportReceipt.collections.bookAssets === "included",
    }));
    session.assertCurrent();
    out.exportReceipt.status = out.exportReceipt.serverData === "included"
      && Object.values(out.exportReceipt.collections).every((s) => s === "included")
      && Object.values(out.exportReceipt.accountScoped ?? {}).every((s) => s === "included")
      && out.privateBookAssets.status === "complete" ? "complete" : "incomplete";
    session.assertCurrent();
    return out;
  });
}

/** The household's erase record for the export (read with the export's own collection reads). */
async function readPlanRecords(uid: string | undefined): Promise<{ erased: ErasedChildren; marker: ScopeMarker }> {
  if (remoteActive(uid) && db) {
    const snap = await getDocs(collection(db, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`));
    const doc = (id: string) => snap.docs.find((d) => d.id === id)?.data() ?? null;
    return { erased: parseErased(doc(ERASED_CHILDREN_DOC)), marker: parseMarker(doc(HOUSEHOLD_PLAN_COLLECTION)) };
  }
  return { erased: await readErased(uid), marker: await readMarker(uid, HOUSEHOLD_PLAN_COLLECTION) };
}

/** H05 S4: what the household plan in one child's export holds (exportReceipt.householdPlanScope). */
export const HOUSEHOLD_PLAN_EXPORT_SCOPE = "household dates naming this child, plus family dates naming no child (these appear in every child's export) and the usual week; other adults appear by role only (no uid, email or grant id), without their usual-week line or the notes of requests they sent";

/** B-BOOK-20: what one erase did to each registered sink (DeletionReceipt.sinks). */
type SinkLedger = Record<string, SinkErasure>;

/** Sandbox profile list (ProfileContext LS_PROFILES). */
const SANDBOX_PROFILES_KEY = "arbor.children";
/** The child ids in this device's sandbox profile list (null when it cannot be read). */
function sandboxProfileIds(): string[] | null {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SANDBOX_PROFILES_KEY) || "[]");
    return (Array.isArray(list) ? list : []).map((p) => (p && typeof p === "object" ? (p as { id?: unknown }).id : undefined)).filter((id): id is string => typeof id === "string");
  } catch {
    return null;
  }
}

/** A2-10 (review 1): the per-child collections an account home is carried from (savedLearn,
 *  learnReads, familyPlanDates). Signed in, they are deleted only once the erase record names the
 *  child, so no reader takes their absence for the parent's own delete. */
const CARRIED_LEGACY_COLLECTIONS: ReadonlySet<string> = new Set(Object.values(ACCOUNT_SCOPED_COLLECTIONS).map((c) => c.legacy));

/** Client-side wipe only: all subcollections + the child doc (Firestore or
 *  localStorage). Server erasure is handled separately by `api.privacyErase`.
 *  Each sink's outcome is written into `sinks` for the receipt. */
async function wipeClientChildData(uid: string | undefined, childId: string, sinks: SinkLedger = {}): Promise<number> {
  const purge = async (id: string, run: () => Promise<void>) => {
    try {
      await run();
      sinks[id] = "cleared";
    } catch {
      /* best effort: the receipt says so instead of claiming it */
      sinks[id] = "not-reached";
    }
  };
  // AIX-S5 firewall condition: the device-local IndexedDB comic-page store is
  // purged in the SAME erase flow as the registered subcollections — a
  // GDPR-erased child leaves no comic pages on this device. Runs in both the
  // remote and sandbox branches (the store is device-local either way).
  await purge("device:comicPages", () => purgeComicPages(childId));
  // B-KID-127: the device copy of the child's kept story text goes with them.
  await purge("device:heroRenders", () => purgeHeroRenders(childId));
  // B-BOOK release: the device copy of the child's private book files.
  await purge("device:bookAssets", () => purgeBookAssets(childId));
  // H26: the draft has no assigned child yet. Clear it on every child erase.
  await purge("device:keepShare", async () => { if (!(await clearIOSShare())) throw new Error("native draft not cleared"); });
  // H27/H28: the lock-screen card and widgets' device copy of the evening (native shells; a no-op on the web).
  await purge("device:phoneSurfaces", async () => { if (!(await clearPhoneSurfaces())) throw new Error("phone surfaces not cleared"); });
  if (remoteActive(uid) && db) {
    let cacheClean = true;
    // A2-10 (review 1): the erase record goes FIRST, before any of the child's rows is deleted. A
    // reader (another device) that still lists the child reads its old savedLearn / learnReads /
    // familyPlanDates rows whole; once they are gone it would read their absence as the parent
    // deleting their own saved read or read mark (homeFirst rule C) unless the record already
    // names the child (readers skip it; carryWrite re-checks it in its own transaction). So the
    // record is in place before the first delete, and while it is not (its write failed) the
    // child's carried old rows are not deleted: their sinks are "not-reached", the receipt stays
    // unfinished and the pending erase (lib/pendingErase) retries, the record first again.
    // The profiles this device reads (A2-10): an older erase's entry whose child is still listed
    // (its profile delete failed) is never pruned from the record; unreadable, nothing is pruned.
    let listed: string[] | null = null;
    try { listed = (await getDocs(collection(db, `users/${uid}/children`))).docs.map((d) => d.id); } catch { listed = null; }
    let recorded = true;
    try { await recordChildErase(uid, childId, undefined, listed); } catch { recorded = false; }
    for (const name of CHILD_SUBCOLLECTIONS) {
      if (!recorded && CARRIED_LEGACY_COLLECTIONS.has(name)) {
        sinks[subcollectionSinkId(name)] = "not-reached";
        cacheClean = false;
        continue;
      }
      try {
        const snap = await getDocs(collection(db, `users/${uid}/children/${childId}/${name}`));
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
        sinks[subcollectionSinkId(name)] = snap.docs.length;
      } catch {
        /* best effort */
        sinks[subcollectionSinkId(name)] = "not-reached";
        cacheClean = false;
      }
    }
    // A2-03: the household's dates that name this child lose it; a date that named only
    // this child goes with it. A date naming no child is the family's and stays (its title
    // is never read as the child's name: householdAfterChildErase).
    // First the erase record (recordChildErase): a carry computed before this erase that lands
    // after it reads the record in its own transaction and drops the child, so it neither puts the
    // child back on a shared date nor recreates the child's date from the old row deleted above; a
    // carry that landed before the record is in the household read next. Without the record that
    // race is open, so the sink is not claimed (the dates are still rewritten).
    try {
      const snap = await getDocs(collection(db, `users/${uid}/${HOUSEHOLD_PLAN_COLLECTION}`));
      const rows = snap.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as { id: string; childIds?: unknown });
      const { rewrite, remove } = householdAfterChildErase(rows, childId);
      // Each touched date is rewritten against what is stored when the write lands (a transaction
      // that re-reads it), never from this earlier read: a co-parent's answer or an edit made
      // meanwhile survives, and the child still comes off.
      const done = await Promise.all([...remove, ...rewrite.map((r) => r.id)].map((id) => eraseChildFromHouseholdDate(uid!, HOUSEHOLD_PLAN_COLLECTION, id, childId, listed)));
      sinks["household:planDates"] = recorded ? done.filter((d) => d !== "none").length : "not-reached";
    } catch {
      sinks["household:planDates"] = "not-reached";
      cacheClean = false;
    }
    // A2-10 (review 3): without the record the child's carried old rows were kept (above), so the
    // profile is kept too: the erase is visibly unfinished (the child is listed again on the next
    // read, the pending erase offers "Finish deleting"), and no reader is left holding rows of a
    // child it can no longer tell apart from a living one. The phone-alerts job reads
    // familyPlanDates across every child (collectionGroup) with no profile or record check, so a
    // deleted profile over kept rows would go on sending the erased child's dates as alerts.
    try {
      if (!recorded) throw new Error("erase record not written: the profile is kept for the retry");
      await deleteDoc(doc(db, `users/${uid}/children/${childId}`));
      sinks.profile = 1;
    } catch {
      /* ignore */
      sinks.profile = "not-reached";
      cacheClean = false;
    }
    // The SDK's offline cache drops a document when its delete goes through.
    sinks["device:firestoreCache"] = cacheClean ? "cleared" : "not-reached";
  } else {
    // A2-10 (review 1): the device's erase record first, as above, before any of the child's rows goes.
    let recorded = true;
    try { await recordChildErase(undefined, childId, undefined, sandboxProfileIds()); } catch { recorded = false; }
    for (const name of CHILD_SUBCOLLECTIONS) {
      const key = `arbor.${name}.${childId}`;
      try {
        const rows: unknown = JSON.parse(localStorage.getItem(key) || "[]");
        localStorage.removeItem(key);
        // A storage adapter can silently retain a key. Count only a verified removal.
        sinks[subcollectionSinkId(name)] = localStorage.getItem(key) === null
          ? (Array.isArray(rows) ? rows.length : 0) : "not-reached";
      } catch {
        /* Malformed/unreadable rows may still be removable; verify the fallback too. */
        try {
          localStorage.removeItem(key);
          sinks[subcollectionSinkId(name)] = localStorage.getItem(key) === null ? "cleared" : "not-reached";
        } catch { sinks[subcollectionSinkId(name)] = "not-reached"; }
      }
    }
    // A2-03: the household's dates on this device, as above (the erase record written first).
    try {
      if (!recorded) throw new Error("erase record not written");
      const key = accountHomeKey(HOUSEHOLD_PLAN_COLLECTION);
      const stored: unknown = JSON.parse(localStorage.getItem(key) || "[]");
      const rows = (Array.isArray(stored) ? stored : []).filter((r): r is { id: string; childIds?: unknown } => !!r && typeof r === "object" && typeof (r as { id?: unknown }).id === "string");
      const { rewrite, remove } = householdAfterChildErase(rows, childId);
      if (remove.length + rewrite.length > 0) {
        const changed = new Map(rewrite.map((r) => [r.id, r] as const));
        const expected = JSON.stringify(rows.filter((r) => !remove.includes(r.id)).map((r) => changed.get(r.id) ?? r));
        localStorage.setItem(key, expected);
        // A silent storage refusal must not turn into a successful household erase.
        if (localStorage.getItem(key) !== expected) throw new Error("household erase write not verified");
      }
      sinks["household:planDates"] = remove.length + rewrite.length;
    } catch {
      sinks["household:planDates"] = "not-reached";
    }
    // Sandbox: the profile is a row of the device's profile list. Drop it here
    // so the receipt can count it (ProfileContext.deleteChild drops the same
    // row from its state).
    try {
      const list: unknown = JSON.parse(localStorage.getItem(SANDBOX_PROFILES_KEY) || "[]");
      const rows = Array.isArray(list) ? list : [];
      const kept = rows.filter((p) => !(p && typeof p === "object" && (p as { id?: unknown }).id === childId));
      if (kept.length !== rows.length) {
        const expected = JSON.stringify(kept);
        localStorage.setItem(SANDBOX_PROFILES_KEY, expected);
        if (localStorage.getItem(SANDBOX_PROFILES_KEY) !== expected) throw new Error("profile erase write not verified");
      }
      sinks.profile = rows.length - kept.length;
    } catch {
      sinks.profile = "not-reached";
    }
    sinks["device:firestoreCache"] = "cleared"; // no Firestore in the sandbox
  }
  // LC-18: the loop above only reaches the keys named in CHILD_SUBCOLLECTIONS,
  // so every OTHER per-child device key survived a delete — the safety
  // checklist (`arbor.safetyChecklist.<id>`), the consult export history
  // (`arbor.consultExports.<id>`) and anything a future surface writes. The
  // sweep that already knows the whole shape is `clearChildLocalState`
  // (lib/childLocalState.ts, guarded by childLocalStateSweep.guard.test.ts):
  // it walks BOTH localStorage and sessionStorage for `arbor.*.<childId>`.
  // It runs in the remote branch too — those keys are device-local either way.
  const localSweep = sweepChildLocalState(childId);
  sinks["device:webStorage"] = localSweep.complete ? localSweep.removed : "not-reached";
  return localSweep.removed;
}

/** Permanently delete one child's data (all subcollections) and the child doc. */
export async function deleteChildData(uid: string | undefined, childId: string) {
  // CMP-2 (GDPR Art. 17): real server-side erasure — memory-event ledger and
  // share grants are hard-deleted, not just the client's own collections.
  try {
    await api.privacyErase(childId);
  } catch {
    /* best effort: client-side deletion below still proceeds */
  }
  await wipeClientChildData(uid, childId);
}

/** M9: unified provable erasure — server wipe (memory ledger + shares + consent)
 *  captured into a receipt, plus the full client-side wipe. Returns the receipt
 *  the parent can keep as proof of deletion. */
export async function eraseEverything(uid: string | undefined, childId: string): Promise<DeletionReceipt> {
  let counts: DeletionReceipt["counts"] = { memoryEvents: 0, shares: 0 };
  // B-BOOK-20: the receipt lists EVERY registered sink. A server sink the
  // erase could not reach says so ("not-reached"), never a silent zero.
  const sinks: SinkLedger = {};
  let plan: PlanCounts | undefined;
  try {
    const res = await api.privacyErase(childId);
    // Bind the whole server response, including Storage and plan counts,
    // to the child being erased. A missing or mismatched id leaves it pending.
    if (res && "childId" in res && res.childId === childId) {
      if (res.erased) counts = res.erased;
      recordServerSinks(sinks, res);
      plan = res.familyPlan;
    }
  } catch {
    /* best effort: client wipe still proceeds, receipt reports zeros */
  }
  // LC-18: the receipt is the parent's PROOF of deletion, and it counted only
  // what the server erased — the device the parent is holding was absent from
  // it. `clientDocs` is what the local sweep actually removed.
  const clientDocs = await wipeClientChildData(uid, childId, sinks);
  mergeServerPlanSinks(sinks, plan);
  const ordered: SinkLedger = {};
  for (const id of childSinkIds(CHILD_SUBCOLLECTIONS)) ordered[id] = sinks[id] ?? "not-reached";
  return { childId, erasedAt: new Date().toISOString(), counts: { ...counts, clientDocs }, sinks: ordered };
}

/**
 * H05 S2: the server erase already took the child off the household plan and deleted its old
 * familyPlanDates rows, so the client wipe that follows finds less (or nothing) and would read
 * "· 0". The two counts are one erase: each sink shows the server's count plus the client's, and
 * a sink the client did not reach but the server did shows the server's count. Without a
 * server count the client's result stands as it is ("not-reached" stays "not-reached").
 */
type PlanCounts = { householdPlanDates?: unknown; legacyPlanDates?: unknown };
export function mergeServerPlanSinks(sinks: SinkLedger, server: PlanCounts | undefined): void {
  if (!server) return;
  const merge = (id: string, n: unknown) => {
    if (!validEraseCount(n)) return;
    const client = sinks[id];
    sinks[id] = typeof client === "number" ? client + n : n;
  };
  merge("household:planDates", server.householdPlanDates);
  merge(subcollectionSinkId("familyPlanDates"), server.legacyPlanDates);
}

/** The server's erase answer, per registered server and Storage sink. */
function recordServerSinks(sinks: SinkLedger, res: Awaited<ReturnType<typeof api.privacyErase>> | undefined): void {
  const erased = res?.erased;
  if (!erased) return;
  const n = (v: unknown): SinkErasure => validEraseCount(v) ? v : "not-reached";
  sinks["server:memoryEvents"] = n(erased.memoryEvents);
  // Deleted in the same server call as the ledger (memoryStore.eraseChild).
  sinks["server:familyChildRef"] = validEraseCount(erased.memoryEvents) ? "cleared" : "not-reached";
  sinks["server:shares"] = n(erased.shares);
  sinks["server:consents"] = n(erased.consents);
  sinks["server:consultRequests"] = n(erased.consultRequests);
  sinks["storage:photos"] = n(res?.storage?.photos);
  sinks["storage:books"] = n(res?.storage?.books);
}

/** B-BOOK-20: the parent keeps the erase receipt as a file (the counts and
 *  the per-place ledger; the child's id, never the child's data or name). Not
 *  an export: LC-02's downloadJson call-site guard stays about exports. */
export function downloadDeletionReceipt(receipt: DeletionReceipt) {
  downloadJson(`arbor-deletion-receipt-${receipt.erasedAt.slice(0, 10)}.json`, receipt);
}

/** Trigger a browser download of a JSON object. */
export function downloadJson(filename: string, data: unknown, assertCurrent: () => void = () => undefined) {
  assertCurrent();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  assertCurrent();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    // Keep authorization through the final browser side effect, not just the
    // asynchronous reads. Always revoke a prepared URL if the lifetime ends.
    assertCurrent();
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
