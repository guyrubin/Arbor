/**
 * Co-parent / trusted sharing with SERVER-ENFORCED expiry (v6 TRB-3 + SAFE-4).
 *
 * A share grant gives another adult (co-parent, viewer, or professional) scoped,
 * time-boxed access to a child's information. Expiry is enforced on the server:
 * every read passes grants through `isShareActive`, so an expired or revoked grant
 * never resolves — the client cannot bypass it.
 */
import { randomUUID } from "crypto";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { normalizeScopes, type ShareScopeId } from "../lib/shareScopes.js";
import { defaultGrantDomains, normalizeShareDomains } from "../lib/shareDomains.js";

/** H36 (Release 2): `carer` — an adult who is not a parent (a grandparent, a
 *  sitter) and sees ONE family-plan ask (`taskId`), its instructions and
 *  "Picked up", never the child's record, Care or the plan. Their access ends
 *  when the task is done or handed back, or at `expiresAt` (two days after the
 *  date), whichever comes first. Scopes and domains are always empty. */
export type ShareRole = "co_parent" | "viewer" | "professional" | "carer";

export type ShareGrant = {
  id: string;
  ownerUid: string;
  ownerEmail: string | null;
  /** E-Invite: the inviting adult's signed-in display name, set at creation from
   *  the verified token. Absent on older invites (the invitee sees the email). */
  ownerName?: string;
  childId: string;
  childName: string | null;
  recipientEmail: string;
  role: ShareRole;
  /** Stable ShareScopeIds (CARE-3), e.g. ["story_timeline", "report_teacher"].
   *  Pre-CARE-3 grants may still hold English display labels — always resolve
   *  through `grantScopes`/`grantAllowsScope`, never read this field raw. */
  scopes: string[];
  /** B-CAREPRO-41: the developmental domains (lib/domains/registry ids) the
   *  scopes may draw on. Absent = no ceiling (legacy grants); [] = only
   *  unknown ids were asked for, so the grant unlocks nothing. Resolve
   *  through `grantDomainCeiling` (lib/shareDomains), never read raw. */
  domains?: string[];
  createdAt: string;
  expiresAt: string | null;   // ISO, or null = until revoked
  revokedAt: string | null;
  /** Explicit owner opt-in. Legacy co-parent packets remain read-only. */
  accessMode?: "family_workspace";
  recipientUid?: string;
  acceptedAt?: string;
  /** H36: a carer grant's ONE family-plan date (familyPlanDates/{taskId}). */
  taskId?: string;
};

/** SERVER-ENFORCED expiry: a grant resolves only while live and unrevoked. */
export const isShareActive = (g: Pick<ShareGrant, "expiresAt" | "revokedAt">, now: number = Date.now()): boolean => {
  if (g.revokedAt) return false;
  if (g.expiresAt && new Date(g.expiresAt).getTime() <= now) return false;
  return true;
};

/** SERVER-ENFORCED scope resolution (CARE-3): what a grant's stored scopes —
 *  stable IDs or pre-migration English labels — actually grant. FAILS CLOSED:
 *  an unrecognized legacy string resolves to nothing, never a broader default. */
export const grantScopes = (g: Pick<ShareGrant, "scopes">): ShareScopeId[] => normalizeScopes(g.scopes);

/** True only while the grant is live AND resolves the stable scope ID. This is
 *  the ONE check any recipient-facing read must pass (CARE-2 consumes it). */
export const grantAllowsScope = (
  g: Pick<ShareGrant, "scopes" | "expiresAt" | "revokedAt">,
  scope: ShareScopeId,
  now: number = Date.now(),
): boolean => isShareActive(g, now) && grantScopes(g).includes(scope);

/** Map a friendly duration to a concrete expiry instant (the server's source of truth). */
export const expiryFromDuration = (duration: string | undefined, now: number = Date.now()): string | null => {
  const d = (duration || "").toLowerCase().trim();
  const iso = (ms: number) => new Date(now + ms).toISOString();
  const DAY = 86_400_000;
  if (!d || d.includes("never") || d.includes("revok")) return null;
  if (d.includes("7") || d.includes("week")) return iso(7 * DAY);
  if (d.includes("30") || d.includes("month")) return iso(30 * DAY);
  if (d.includes("90") || d.includes("term")) return iso(90 * DAY);
  if (d.includes("60")) return iso(60 * DAY);
  return iso(30 * DAY);
};

export type NewShare = {
  ownerUid: string;
  ownerEmail: string | null;
  ownerName?: string | null;
  childId: string;
  childName?: string | null;
  recipientEmail: string;
  role?: ShareRole;
  scopes?: string[];
  duration?: string;
  accessMode?: "family_workspace";
  /** B-CAREPRO-41: requested domain ceiling; omitted = the role's default. */
  domains?: unknown[];
  /** H36: the carer's one family-plan date. A carer grant without it is not built (falls back to viewer). */
  taskId?: string;
  /** H36: a carer grant's end, decided by the server from the date (never the client). */
  expiresAt?: string;
};

/** B-CAREPRO-41: the stored ceiling — the request's ids (fail closed: unknown
 *  ids dropped, possibly to none) or, when none were sent, the role's default
 *  (a professional report grant reads its profession's domains + family). */
const grantDomains = (input: NewShare, scopes: string[]): { domains?: string[] } => {
  if (Array.isArray(input.domains)) return { domains: normalizeShareDomains(input.domains) };
  const fallback = defaultGrantDomains(input.role, scopes);
  return fallback ? { domains: fallback } : {};
};

/** A display name, one line, at most 80 characters; nothing when there is none. */
const ownerNameOf = (name: unknown): { ownerName?: string } => {
  const n = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return n ? { ownerName: n } : {};
};

export const buildGrant = (input: NewShare, now: number = Date.now()): ShareGrant => {
  // H36: a carer grant exists only for one task; it reads no scope and no domain.
  const carer = input.role === "carer" && typeof input.taskId === "string" && /^[A-Za-z0-9_.-]{1,160}$/.test(input.taskId);
  if (carer) {
    return {
      id: randomUUID(), ownerUid: input.ownerUid, ownerEmail: input.ownerEmail ?? null, ...ownerNameOf(input.ownerName),
      childId: input.childId, childName: input.childName ?? null, recipientEmail: input.recipientEmail.trim().toLowerCase(),
      role: "carer", scopes: [], domains: [], createdAt: new Date(now).toISOString(),
      expiresAt: input.expiresAt ?? new Date(now + 14 * 86_400_000).toISOString(), revokedAt: null, taskId: input.taskId,
    };
  }
  if (input.role === "carer") input = { ...input, role: "viewer" };
  const scopes = input.scopes?.length ? normalizeScopes(input.scopes) : ["story_timeline" satisfies ShareScopeId];
  return {
  id: randomUUID(),
  ownerUid: input.ownerUid,
  ownerEmail: input.ownerEmail ?? null,
  ...ownerNameOf(input.ownerName),
  childId: input.childId,
  childName: input.childName ?? null,
  recipientEmail: input.recipientEmail.trim().toLowerCase(),
  role: input.role ?? "viewer",
  // CARE-3: store stable scope IDs only. Requested scopes (stable IDs or legacy
  // English labels from an old client) normalize through the fail-closed map —
  // unrecognized strings are DROPPED, never widened. No scopes requested at all
  // keeps the historical narrowest default (timeline → story_timeline).
  scopes,
  ...grantDomains(input, scopes),
  createdAt: new Date(now).toISOString(),
  expiresAt: expiryFromDuration(input.duration, now),
  revokedAt: null,
  ...(input.role === "co_parent" && input.accessMode === "family_workspace" ? { accessMode: "family_workspace" as const } : {}),
  };
};

export const canAcceptCoParent = (g: ShareGrant, uid: string, email: string): boolean =>
  g.role === "co_parent" && g.accessMode === "family_workspace" && isShareActive(g)
  && g.ownerUid !== uid && g.recipientEmail === email.trim().toLowerCase()
  && (!g.recipientUid || g.recipientUid === uid);

/** H36: may this signed-in adult accept this carer ask? (Never a co-parent grant.) */
export const canAcceptCarer = (g: ShareGrant, uid: string, email: string, endsAt?: string | null, now: number = Date.now()): boolean =>
  g.role === "carer" && typeof g.taskId === "string" && !g.revokedAt
  // The end follows the task's LIVE date when the caller passes it (server/carer.ts); else the stored expiry.
  && isShareActive({ revokedAt: null, expiresAt: endsAt === undefined ? g.expiresAt : endsAt }, now)
  && g.ownerUid !== uid && g.recipientEmail === email.trim().toLowerCase()
  && (!g.recipientUid || g.recipientUid === uid);

/** CARE-6: owner-side listing options. `includeInactive` returns revoked and
 *  expired grants too — the owner's own grant records (createdAt/expiresAt/
 *  revokedAt) ARE the sharing audit history; no separate event log needed.
 *  Recipient reads are untouched: an inactive grant never resolves for them. */
export type ListByOwnerOptions = { includeInactive?: boolean };

export interface ShareStore {
  create(grant: ShareGrant): Promise<ShareGrant>;
  listByOwner(ownerUid: string, childId?: string, opts?: ListByOwnerOptions): Promise<ShareGrant[]>;
  /** `includeExpired`: also grants past their STORED expiry (never revoked ones) — H36 carer asks, whose end follows the live date. */
  listByRecipient(email: string, opts?: { includeExpired?: boolean }): Promise<ShareGrant[]>;
  get(id: string): Promise<ShareGrant | null>;
  revoke(id: string, ownerUid: string): Promise<ShareGrant | null>;
  /** Caller supplies only server-verified identity, never values from the body. */
  acceptCoParent(id: string, uid: string, verifiedEmail: string): Promise<ShareGrant | null>;
  /** H36: bind a carer ask to the signed-in adult (server-verified identity only). */
  acceptCarer(id: string, uid: string, verifiedEmail: string, endsAt?: string | null): Promise<ShareGrant | null>;
  /** GDPR erasure: hard-delete every grant (active, expired, or revoked) the owner created for a child. */
  eraseByChild(ownerUid: string, childId: string): Promise<number>;
}

/** In-memory store for sandbox/dev. */
export class LocalShareStore implements ShareStore {
  private grants = new Map<string, ShareGrant>();
  private closedChildren = new Set<string>();

  async create(grant: ShareGrant) {
    if (grant.accessMode === "family_workspace") {
      if (this.closedChildren.has(`${grant.ownerUid}/${grant.childId}`)) throw new Error("child_unavailable");
      const existing = [...this.grants.values()].find((g) => g.ownerUid === grant.ownerUid && g.childId === grant.childId && g.recipientEmail === grant.recipientEmail && g.accessMode === "family_workspace" && isShareActive(g));
      if (existing) return existing;
    }
    this.grants.set(grant.id, grant); return grant;
  }

  async listByOwner(ownerUid: string, childId?: string, opts?: ListByOwnerOptions) {
    return [...this.grants.values()]
      .filter((g) => g.ownerUid === ownerUid && (!childId || g.childId === childId) && (opts?.includeInactive || isShareActive(g)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listByRecipient(email: string, opts?: { includeExpired?: boolean }) {
    const e = email.trim().toLowerCase();
    return [...this.grants.values()]
      .filter((g) => g.recipientEmail === e && (opts?.includeExpired ? !g.revokedAt : isShareActive(g)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string) { return this.grants.get(id) ?? null; }

  async acceptCoParent(id: string, uid: string, verifiedEmail: string) {
    const grant = this.grants.get(id);
    if (!grant || !canAcceptCoParent(grant, uid, verifiedEmail)) return null;
    const accepted = { ...grant, recipientUid: uid, acceptedAt: grant.acceptedAt ?? new Date().toISOString() };
    this.grants.set(id, accepted);
    return accepted;
  }

  async acceptCarer(id: string, uid: string, verifiedEmail: string, endsAt?: string | null) {
    const grant = this.grants.get(id);
    if (!grant || !canAcceptCarer(grant, uid, verifiedEmail, endsAt)) return null;
    const accepted = { ...grant, recipientUid: uid, acceptedAt: grant.acceptedAt ?? new Date().toISOString(), ...(endsAt !== undefined ? { expiresAt: endsAt } : {}) };
    this.grants.set(id, accepted);
    return accepted;
  }

  async revoke(id: string, ownerUid: string) {
    const g = this.grants.get(id);
    if (!g || g.ownerUid !== ownerUid) return null;
    const next = { ...g, revokedAt: new Date().toISOString() };
    this.grants.set(id, next);
    return next;
  }

  async eraseByChild(ownerUid: string, childId: string) {
    this.closedChildren.add(`${ownerUid}/${childId}`);
    let removed = 0;
    for (const [id, g] of this.grants) {
      if (g.ownerUid === ownerUid && g.childId === childId) {
        this.grants.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}

/** Firestore-backed store (Cloud Run via ADC). Expiry is still enforced in code. */
export class FirestoreShareStore implements ShareStore {
  private readonly db;
  constructor(config: ArborConfig) {
    if (!getApps().length) {
      initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    }
    this.db = getFirestore(config.firestoreDatabaseId);
  }
  private col() { return this.db.collection("shares"); }

  async create(grant: ShareGrant) {
    if (grant.accessMode === "family_workspace") {
      return this.db.runTransaction(async (tx) => {
        // The existing child document serializes invitations across instances.
        // A read/query without this shared write could create two active links.
        const child = this.db.doc(`users/${grant.ownerUid}/children/${grant.childId}`);
        const childSnap = await tx.get(child);
        if (!childSnap.exists || childSnap.data()?.coParentSharingClosedAt) throw new Error("child_unavailable");
        const snap = await tx.get(this.col().where("ownerUid", "==", grant.ownerUid));
        const existing = snap.docs.map((d) => d.data() as ShareGrant).find((g) => g.childId === grant.childId && g.recipientEmail === grant.recipientEmail && g.accessMode === "family_workspace" && isShareActive(g));
        if (existing) return existing;
        tx.set(this.col().doc(grant.id), grant);
        tx.set(child, { coParentInviteVersion: grant.id }, { merge: true });
        return grant;
      });
    }
    await this.col().doc(grant.id).set(grant);
    return grant;
  }

  async listByOwner(ownerUid: string, childId?: string, opts?: ListByOwnerOptions) {
    let q = this.col().where("ownerUid", "==", ownerUid) as FirebaseFirestore.Query;
    if (childId) q = q.where("childId", "==", childId);
    const snap = await q.get();
    return snap.docs
      .map((d) => d.data() as ShareGrant)
      .filter((g) => opts?.includeInactive || isShareActive(g))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listByRecipient(email: string, opts?: { includeExpired?: boolean }) {
    const snap = await this.col().where("recipientEmail", "==", email.trim().toLowerCase()).get();
    return snap.docs
      .map((d) => d.data() as ShareGrant)
      .filter((g) => (opts?.includeExpired ? !g.revokedAt : isShareActive(g)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string) {
    const doc = await this.col().doc(id).get();
    return doc.exists ? (doc.data() as ShareGrant) : null;
  }

  async acceptCoParent(id: string, uid: string, verifiedEmail: string) {
    return this.db.runTransaction(async (tx) => {
      const ref = this.col().doc(id);
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const grant = snap.data() as ShareGrant;
      if (!canAcceptCoParent(grant, uid, verifiedEmail)) return null;
      const accepted = { ...grant, recipientUid: uid, acceptedAt: grant.acceptedAt ?? new Date().toISOString() };
      tx.set(ref, accepted);
      return accepted;
    });
  }

  async acceptCarer(id: string, uid: string, verifiedEmail: string, endsAt?: string | null) {
    return this.db.runTransaction(async (tx) => {
      const ref = this.col().doc(id);
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const grant = snap.data() as ShareGrant;
      if (!canAcceptCarer(grant, uid, verifiedEmail, endsAt)) return null;
      const accepted = { ...grant, recipientUid: uid, acceptedAt: grant.acceptedAt ?? new Date().toISOString(), ...(endsAt !== undefined ? { expiresAt: endsAt } : {}) };
      tx.set(ref, accepted);
      return accepted;
    });
  }

  async revoke(id: string, ownerUid: string) {
    const ref = this.col().doc(id);
    const doc = await ref.get();
    if (!doc.exists) return null;
    const g = doc.data() as ShareGrant;
    if (g.ownerUid !== ownerUid) return null;
    const revokedAt = new Date().toISOString();
    await ref.update({ revokedAt });
    return { ...g, revokedAt };
  }

  async eraseByChild(ownerUid: string, childId: string) {
    // Close new family invitations before the sweep, on the same transaction
    // lock as create. The client may delete the child document a moment later.
    const child = this.db.doc(`users/${ownerUid}/children/${childId}`);
    await this.db.runTransaction(async (tx) => {
      if ((await tx.get(child)).exists) tx.update(child, { coParentSharingClosedAt: new Date().toISOString() });
    });
    const snap = await this.col()
      .where("ownerUid", "==", ownerUid)
      .where("childId", "==", childId)
      .get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
    return snap.size;
  }
}
