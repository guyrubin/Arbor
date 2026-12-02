/**
 * CARE-2 — recipient shared view v0: the server side of "Shared with you".
 *
 * Closes the sharing dead end: a recipient who holds a live, scoped grant can
 * open a READ-ONLY view of exactly the granted scopes. Everything here is
 * fail-closed and rides existing seams:
 *
 *  - grant resolution: `shareStore.get` + `isShareActive` (server-enforced
 *    expiry/revocation) + `grantScopes` (CARE-3 fail-closed scope
 *    normalization — an unrecognized legacy scope string grants NOTHING);
 *  - egress: `buildSharedScopePacket` (consult/packet.ts) is the ONLY way
 *    child data reaches a recipient, so `assertWithinCeiling` (forbidden-token
 *    scan for everyone + clinical-term scan for non-clinician recipients) runs
 *    on every payload. Raw subcollection documents are never returned — only
 *    derived, counts-only packet section lines.
 *
 * No new capture paths, no write access: the route is GET-only and this module
 * exposes no writers.
 */
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import type { MemoryStore } from "../memory/types.js";
import { foldMemoryEvents, isMemoryExpired } from "../memory/memoryService.js";
import { grantScopes, isShareActive, type ShareRole, type ShareStore } from "../sharing/shares.js";
import { buildGrantPacket, type RawChildRecord, type ConsultPacket } from "../consult/packet.js";
import { grantDomainCeiling } from "../lib/shareDomains.js";
import { ClinicalLanguageError } from "../lib/clinicalScan.js";
import { HOME_PROGRAM_SCOPE_ID } from "../lib/shareScopes.js";
import type { FamilyGoal } from "../lib/goals.js";

/** The RAW child record the recipient view is built from. LC-17b: it is the
 *  same raw shape the parent's consent preview hands to `buildPacketInput`, so
 *  both sides run one mapping and cannot diverge field by field (they had:
 *  the preview dropped `trigger`, this side never derived `ageMonths`). */
export type SharedChildRecord = RawChildRecord;

/** Read seam for the owner's child record. Injectable so tests (and the local
 *  adapter) never touch Firestore. Returns null when no record exists. */
export interface SharedChildRecordSource {
  /** B-PROG-09: `homeProgram` — the grant carries `home-program-adherence`;
   *  ONLY then are the `programs` and `familyGoals` sub-collections read. */
  load(ownerUid: string, childId: string, opts?: { homeProgram?: boolean }): Promise<SharedChildRecord | null>;
}

/** What the recipient endpoint returns on success: grant metadata for the
 *  header + the guard-checked, scope-capped packet sections. Counts only —
 *  never a raw log/milestone/plan document. */
export type SharedPacketView = {
  childName: string | null;
  ownerEmail: string | null;
  role: ShareRole;
  expiresAt: string | null;
  scopes: string[];
  generatedAt: string;
  sections: ConsultPacket["sections"];
};

export type SharedPacketResult =
  | { status: 200; view: SharedPacketView }
  /** 403 = no access NOW (revoked, expired, wrong/missing recipient, or a
   *  legacy grant whose scopes fail-closed to nothing). The client drops the
   *  card on this status. */
  | { status: 403; error: string }
  | { status: 404; error: string }
  /** 422 = the fail-closed egress guard blocked the assembled payload. The
   *  guarded content is NEVER echoed back. */
  | { status: 422; error: string };

/** Resolve a recipient's shared-view request. Pure orchestration — all
 *  authorization and all egress guarding happens in the seams it calls. */
export async function resolveSharedPacket(opts: {
  grantId: string;
  /** Authenticated recipient email (null when unauthenticated → fail closed). */
  recipientEmail: string | null;
  shareStore: ShareStore;
  source: SharedChildRecordSource;
  now?: number;
  /** B-PROG-09: the one scope the recipient's link asks for (`?scope=`). A
   *  scope the live grant does not resolve answers 403 — the home-program
   *  link opens the home program and nothing else. Absent = the grant's
   *  whole (fail-closed) scope set, as before. */
  requestedScope?: string | null;
}): Promise<SharedPacketResult> {
  const { grantId, recipientEmail, shareStore, source } = opts;
  const now = opts.now ?? Date.now();

  const grant = await shareStore.get(grantId);
  if (!grant) return { status: 404, error: "Share not found" };
  // Collaborative invitations have a stricter UID-bound acceptance contract.
  // They must never fall back to the older email-only packet endpoint.
  if (grant.accessMode === "family_workspace") return { status: 403, error: "Open the shared family workspace to accept this invitation" };
  // H36: a carer sees one ask through /carer, never a packet of the child's record.
  if (grant.role === "carer") return { status: 403, error: "Open the ask you were sent" };

  // Recipient identity check — fails closed without an authenticated email.
  const email = (recipientEmail ?? "").trim().toLowerCase();
  if (!email || email !== grant.recipientEmail) {
    return { status: 403, error: "This share is not addressed to you" };
  }

  // Server-enforced expiry/revocation.
  if (!isShareActive(grant, now)) {
    return { status: 403, error: "This share has been revoked or has expired" };
  }

  // CARE-3 fail-closed scope resolution: unrecognized legacy strings grant
  // nothing; a grant that resolves to zero scopes grants NO view at all.
  const scopes = grantScopes(grant);
  if (scopes.length === 0) {
    return { status: 403, error: "This share does not grant any recognized scopes" };
  }
  // B-PROG-09: the home-program scope is EXCLUSIVE — a grant that carries it
  // grants the home program and nothing else, whatever else it lists (round
  // 2: a mixed grant asked for one of its other scopes answered 200 with the
  // home program; it now answers 403 like any scope the grant does not give).
  const homeProgram = scopes.includes(HOME_PROGRAM_SCOPE_ID);
  const granted: string[] = homeProgram ? [HOME_PROGRAM_SCOPE_ID] : scopes;
  // A link asks for exactly one scope; any scope this grant does not give
  // answers 403 (an unrecognized one too — fail closed).
  const requested = (opts.requestedScope ?? "").trim();
  if (requested && !granted.includes(requested)) {
    return { status: 403, error: "This share does not grant that view" };
  }

  // B-CAREPRO-41: a domain ceiling that resolves to no known domain unlocks
  // nothing (fail closed) — never the whole record.
  const ceiling = grantDomainCeiling(grant);
  if (ceiling && ceiling.length === 0) {
    return { status: 403, error: "This share does not grant any recognized areas" };
  }

  const record = await source.load(grant.ownerUid, grant.childId, homeProgram ? { homeProgram } : undefined);
  if (!record) return { status: 404, error: "The shared child record is not available" };

  try {
    // The SAME builder the parent's preview calls (consult/packet buildGrantPacket):
    // domain ceiling → shared assembler → scope packet + guards.
    const packet = buildGrantPacket({ role: grant.role, scopes: granted, domains: grant.domains }, record, now);
    return {
      status: 200,
      view: {
        childName: grant.childName ?? null,
        ownerEmail: grant.ownerEmail ?? null,
        role: grant.role,
        expiresAt: grant.expiresAt ?? null,
        scopes: granted,
        generatedAt: packet.generatedAt,
        sections: packet.sections,
        // B-DIST-01: the recipient's view of the demo family says so.
        ...(packet.demo ? { demo: true as const } : {}),
      },
    };
  } catch (error) {
    if (error instanceof ClinicalLanguageError) {
      // Fail closed: never emit (or echo) content the egress guard blocked.
      return { status: 422, error: "This share cannot be displayed" };
    }
    throw error;
  }
}

/* ── Child-record sources ──────────────────────────────────────────────────── */

/** Firestore-backed source (Cloud Run via ADC): reads the owner's child doc +
 *  the packet-relevant subcollections the owner's client writes
 *  (users/{uid}/children/{childId}/…) and the approved memory ledger. The raw
 *  documents stay inside this process — only packet-derived lines egress. */
export class FirestoreSharedChildSource implements SharedChildRecordSource {
  private readonly db;
  constructor(config: ArborConfig, private readonly memoryStore: MemoryStore) {
    if (!getApps().length) {
      initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    }
    this.db = getFirestore(config.firestoreDatabaseId);
  }

  async load(ownerUid: string, childId: string, opts?: { homeProgram?: boolean }): Promise<SharedChildRecord | null> {
    const childRef = this.db.doc(`users/${ownerUid}/children/${childId}`);
    const childDoc = await childRef.get();
    if (!childDoc.exists) return null;
    const profile = childDoc.data() as RawChildRecord["profile"];

    const [logsSnap, milestonesSnap, plansSnap, booksSnap, memoryEvents, programsSnap, goalsSnap] = await Promise.all([
      childRef.collection("behaviorLogs").get(),
      childRef.collection("milestones").get(),
      childRef.collection("actionPlans").get(),
      // B-BOOK-79: the Everyday plans (counts only in the packet).
      childRef.collection("books").get(),
      this.memoryStore.listEvents(childId),
      // B-PROG-09: only a home-program grant reads these two sub-collections.
      opts?.homeProgram ? childRef.collection("programs").get() : null,
      opts?.homeProgram ? childRef.collection("familyGoals").get() : null,
    ]);

    // LC-17b: the raw documents are handed to the SHARED assembler
    // (consult/packet.buildPacketInput) exactly as the parent's consent
    // preview hands over its raw context objects — no second field mapping
    // lives here to drift from the one the parent was shown.
    return {
      profile,
      logs: logsSnap.docs.map((d) => d.data() as RawChildRecord["logs"][number]),
      milestones: milestonesSnap.docs.map((d) => d.data() as RawChildRecord["milestones"][number]),
      plans: plansSnap.docs.map((d) => ({ ...(d.data() as Omit<RawChildRecord["plans"][number], "id">), id: d.id })),
      books: booksSnap.docs.map((d) => ({ ...d.data(), id: d.id })),
      ...(programsSnap ? { programs: programsSnap.docs.map((d) => ({ ...d.data(), id: d.id })) } : {}),
      ...(goalsSnap ? { familyGoals: goalsSnap.docs.map((d) => ({ ...(d.data() as FamilyGoal), id: d.id })) } : {}),
      // SPC2: retention-expired approved facts never reach a share recipient.
      // Pure filter (no store handle here); the owning read paths tombstone.
      memory: foldMemoryEvents(memoryEvents, childId)
        .filter((m) => !(m.status === "approved" && isMemoryExpired(m)))
        .map((m) => ({ fact: m.fact, status: m.status })),
    };
  }
}

/** Local/sandbox source: the local adapter has no server-side child record
 *  (child data lives in the owner's browser), so a recipient view resolves to
 *  "not available" — fail closed, never fabricated. */
export class NullSharedChildSource implements SharedChildRecordSource {
  async load(): Promise<SharedChildRecord | null> {
    return null;
  }
}

export const createSharedChildRecordSource = (
  config: ArborConfig,
  memoryStore: MemoryStore
): SharedChildRecordSource =>
  config.memoryAdapter === "firestore"
    ? new FirestoreSharedChildSource(config, memoryStore)
    : new NullSharedChildSource();
