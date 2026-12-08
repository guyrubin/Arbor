/**
 * OWN-1 legacy claim — the REAL FamilyService over an in-memory Firestore that
 * keeps each doc's server-assigned createTime (synthetic ids only).
 *
 * A legacy child (familyId 'default-family' or none) moves to a caller's
 * family only when the caller's own profile doc users/{uid}/children/{id} was
 * created no later than a window after the child's own doc (or its oldest
 * ledger event) and no other account holds such a doc too.
 * Otherwise it stays where it is, unchanged, and nobody owns it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const logged = vi.hoisted(() => ({ lines: [] as Array<{ message: string; fields?: Record<string, unknown> }> }));
vi.mock("../server/logger.js", () => ({
  logger: { warn: (message: string, fields?: Record<string, unknown>) => logged.lines.push({ message, fields }), info: () => {}, error: () => {} },
}));

import { FamilyService, LEGACY_FAMILY_ID, OwnershipUndecidedError, SHARED_LEGACY_CHILD_IDS } from "./familyService";
import { defaultChildProfile } from "../initialData";

type Data = Record<string, unknown>;
const stamp = (ms: number) => ({ toMillis: () => ms });

class Doc {
  constructor(readonly db: Db, readonly segs: string[]) {}
  get id() { return this.segs[this.segs.length - 1]; }
  get path() { return this.segs.join("/"); }
  collection(name: string) { return new Col(this.db, [...this.segs, name]); }
  async get() { return this.db.snap(this.path); }
  async set(data: Data, opts?: { merge?: boolean }) { this.db.write(this.path, data, opts); }
}
class Col {
  constructor(readonly db: Db, readonly segs: string[], readonly filter?: { field: string; value: unknown }) {}
  doc(id: string) { return new Doc(this.db, [...this.segs, id]); }
  where(field: string, _op: string, value: unknown) { return new Col(this.db, this.segs, { field, value }); }
  limit() { return this; }
  async get() {
    const prefix = `${this.segs.join("/")}/`;
    const paths = [...this.db.docs.keys()].filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes("/")
      && (!this.filter || this.db.docs.get(p)?.[this.filter.field] === this.filter.value));
    return { docs: paths.map((p) => ({ id: p.slice(prefix.length), ref: new Doc(this.db, p.split("/")), ...this.db.snap(p) })) };
  }
}
class Db {
  readonly docs = new Map<string, Data>();
  readonly created = new Map<string, number>();
  queryFails = false;
  /** A write: the server stamps createTime on the doc's first write only. */
  write(path: string, data: Data, opts?: { merge?: boolean }, createdMs = Date.now()) {
    const prev = this.docs.get(path);
    this.docs.set(path, opts?.merge && prev ? { ...prev, ...data } : { ...data });
    if (!this.created.has(path)) this.created.set(path, createdMs);
  }
  snap(path: string) {
    const data = this.docs.get(path);
    const createdMs = this.created.get(path);
    return { exists: data !== undefined, data: () => data, createTime: data !== undefined && createdMs !== undefined ? stamp(createdMs) : undefined };
  }
  collection(name: string) { return new Col(this, [name]); }
  collectionGroup(name: string) {
    const db = this;
    const query = (field?: string, value?: unknown) => ({
      where: (f: string, _op: string, v: unknown) => query(f, v),
      limit: () => query(field, value),
      async get() {
        if (db.queryFails) throw new Error("FAILED_PRECONDITION: index not ready");
        const hits = [...db.docs.entries()].filter(([p, d]) => {
          const s = p.split("/");
          return s.length >= 2 && s[s.length - 2] === name && (field === undefined || d[field] === value);
        });
        return { docs: hits.map(([p]) => ({ ref: new Doc(db, p.split("/")), ...db.snap(p) })) };
      },
    });
    return query();
  }
  async runTransaction<T>(fn: (tx: unknown) => Promise<T>) {
    return fn({ get: (ref: Doc) => ref.get(), set: (ref: Doc, data: Data, opts?: { merge?: boolean }) => this.write(ref.path, data, opts) });
  }
}

const DAY = 86_400_000;
const BEFORE = Date.parse("2026-10-15T09:00:00.000Z");
/** Well outside the claim window after a child created at BEFORE. */
const AFTER = BEFORE + 30 * DAY;

let db: Db;
let families: FamilyService;
let ownerFamily = "";
let otherFamily = "";

/** A pre-OWN-1 account's child: the shared placeholder family, a ledger event, and the parent's own profile doc. */
const seedLegacyChild = (childId: string, profileOwner: string | null, profileCreated = BEFORE, familyId: string | null = LEGACY_FAMILY_ID) => {
  db.write(`children/${childId}`, { childId, ...(familyId ? { familyId } : {}), createdAt: "2026-09-01T00:00:00.000Z" }, undefined, BEFORE);
  db.write(`children/${childId}/memoryEvents/evt-1`, { childId, familyId: LEGACY_FAMILY_ID, fact: "Likes the blue cup" }, undefined, BEFORE);
  db.write(`families/${LEGACY_FAMILY_ID}/members/parent-1`, { userId: "parent-1" }, undefined, BEFORE);
  db.write(`families/${LEGACY_FAMILY_ID}/members/stranger-1`, { userId: "stranger-1" }, undefined, BEFORE);
  if (profileOwner) db.write(`users/${profileOwner}/children/${childId}`, { id: childId, name: "Kid" }, undefined, profileCreated);
};

beforeEach(async () => {
  db = new Db();
  logged.lines.length = 0;
  families = new FamilyService(db as unknown as FirebaseFirestore.Firestore);
  ownerFamily = (await families.ensureFamilyForUser("parent-1")).familyId;
  otherFamily = (await families.ensureFamilyForUser("stranger-1")).familyId;
});

describe("legacy child claim — only the account that provably created it", () => {
  it("the creator (profile doc from before the cutoff) claims it; its ledger stays", async () => {
    seedLegacyChild("kid-legacy", "parent-1");
    expect(await families.ownsChild("parent-1", "kid-legacy")).toBe(false);
    expect(await families.ensureChild(ownerFamily, "kid-legacy", { name: "Kid" }, "parent-1")).toBe(true);
    expect(db.docs.get("children/kid-legacy")?.familyId).toBe(ownerFamily);
    expect(db.docs.has(`families/${ownerFamily}/childRefs/kid-legacy`)).toBe(true);
    expect(db.docs.has("children/kid-legacy/memoryEvents/evt-1")).toBe(true);
    expect(await families.ownsChild("parent-1", "kid-legacy")).toBe(true);
    expect(await families.ownsChild("stranger-1", "kid-legacy")).toBe(false);
  });

  it("a child doc with no familyId at all is a legacy child too", async () => {
    seedLegacyChild("kid-nofamily", "parent-1", BEFORE, null);
    expect(await families.ensureChild(otherFamily, "kid-nofamily", {}, "stranger-1")).toBe(false);
    expect(db.docs.get("children/kid-nofamily")?.familyId).toBeUndefined();
    expect(await families.ensureChild(ownerFamily, "kid-nofamily", {}, "parent-1")).toBe(true);
    expect(db.docs.get("children/kid-nofamily")?.familyId).toBe(ownerFamily);
  });

  it("another account posting the same id is refused and the child is unchanged, even with a profile doc it wrote now", async () => {
    seedLegacyChild("kid-legacy", "parent-1");
    const before = JSON.stringify(db.docs.get("children/kid-legacy"));
    // Any account may write users/{self}/children/{anyId}; one written after the cutoff proves nothing.
    db.write("users/stranger-1/children/kid-legacy", { id: "kid-legacy", name: "Taken" }, undefined, AFTER);
    expect(await families.ensureChild(otherFamily, "kid-legacy", { name: "Taken" }, "stranger-1")).toBe(false);
    expect(JSON.stringify(db.docs.get("children/kid-legacy"))).toBe(before);
    expect(db.docs.has(`families/${otherFamily}/childRefs/kid-legacy`)).toBe(false);
    expect(await families.ownsChild("stranger-1", "kid-legacy")).toBe(false);
    // The planted doc does not block the real creator either.
    expect(await families.ensureChild(ownerFamily, "kid-legacy", {}, "parent-1")).toBe(true);
    expect(await families.ownsChild("stranger-1", "kid-legacy")).toBe(false);
  });

  it("membership of the placeholder family owns nothing", async () => {
    seedLegacyChild("kid-legacy", "parent-1");
    expect(await families.ownsChild("stranger-1", "kid-legacy")).toBe(false);
    expect(await families.mayEraseChild("stranger-1", "kid-legacy")).toBe(false);
    expect(await families.ownsChild("parent-1", "kid-legacy")).toBe(false);
  });

  it("missing provenance: no profile doc, or one created long after the child → not re-parented, counted in the log once", async () => {
    seedLegacyChild("kid-noproof", null);
    seedLegacyChild("kid-late", "parent-1", AFTER);
    expect(await families.ensureChild(ownerFamily, "kid-noproof", {}, "parent-1")).toBe(false);
    expect(await families.ensureChild(ownerFamily, "kid-late", {}, "parent-1")).toBe(false);
    // Every app load asks again; the same child is logged once.
    expect(await families.ensureChild(ownerFamily, "kid-late", {}, "parent-1")).toBe(false);
    expect(db.docs.get("children/kid-noproof")?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(db.docs.get("children/kid-late")?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(db.docs.has("children/kid-noproof/memoryEvents/evt-1")).toBe(true);
    expect(logged.lines.map((l) => l.fields)).toEqual([
      { reason: "no-proof", unclaimedLegacyChildren: 1 },
      { reason: "no-proof", unclaimedLegacyChildren: 2 },
    ]);
    // Counts only: the log line names no child.
    expect(JSON.stringify(logged.lines)).not.toMatch(/kid-/);
  });

  it("no claimant (a ledger append) never claims a legacy child", async () => {
    seedLegacyChild("kid-legacy", "parent-1");
    expect(await families.ensureChild(ownerFamily, "kid-legacy")).toBe(false);
    expect(await families.admitsLedgerAppend(ownerFamily, "kid-legacy")).toBe(false);
    expect(db.docs.get("children/kid-legacy")?.familyId).toBe(LEGACY_FAMILY_ID);
  });

  it("two accounts with a proving profile for the same id: neither gets it (one ledger, two households)", async () => {
    seedLegacyChild("kid-shared", "parent-1");
    db.write("users/stranger-1/children/kid-shared", { id: "kid-shared", name: "Other kid" }, undefined, BEFORE);
    expect(await families.ensureChild(ownerFamily, "kid-shared", {}, "parent-1")).toBe(false);
    expect(await families.ensureChild(otherFamily, "kid-shared", {}, "stranger-1")).toBe(false);
    expect(db.docs.get("children/kid-shared")?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(logged.lines[0].fields).toMatchObject({ reason: "shared" });
  });

  it("the sample-profile id every old install could use is never claimed, even by its earliest holder", async () => {
    expect(SHARED_LEGACY_CHILD_IDS.has(defaultChildProfile.id)).toBe(true);
    seedLegacyChild(defaultChildProfile.id, "parent-1");
    const before = JSON.stringify(db.docs.get(`children/${defaultChildProfile.id}`));
    expect(await families.ensureChild(ownerFamily, defaultChildProfile.id, {}, "parent-1")).toBe(false);
    expect(JSON.stringify(db.docs.get(`children/${defaultChildProfile.id}`))).toBe(before);
    expect(await families.legacyClaim("parent-1", defaultChildProfile.id, undefined)).toBe("shared");
  });

  it("a 'shared' claim is final: the other account's profile going later (account deletion) never makes the id 'proven'", async () => {
    seedLegacyChild("kid-dup", "parent-1");
    db.write("users/stranger-1/children/kid-dup", { id: "kid-dup", name: "Other kid" }, undefined, BEFORE);
    // Account deletion of parent-1 reads the child as unproven (shared) and leaves its server data...
    expect(await families.eraseStanding("parent-1", "kid-dup")).toBe("unproven-legacy");
    expect(db.docs.has("legacyShared/kid-dup")).toBe(true);
    // ...then userTree removes parent-1's profile copy.
    db.docs.delete("users/parent-1/children/kid-dup");
    db.created.delete("users/parent-1/children/kid-dup");
    expect(await families.ensureChild(otherFamily, "kid-dup", {}, "stranger-1")).toBe(false);
    expect(db.docs.get("children/kid-dup")?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(await families.eraseStanding("stranger-1", "kid-dup")).toBe("unproven-legacy");
  });

  it("a failed write of the 'shared' record fails the claim closed", async () => {
    seedLegacyChild("kid-dup2", "parent-1");
    db.write("users/stranger-1/children/kid-dup2", { id: "kid-dup2", name: "Other kid" }, undefined, BEFORE);
    const write = db.write.bind(db);
    db.write = (path, data, opts, createdMs) => {
      if (path.startsWith("legacyShared/")) throw new Error("UNAVAILABLE");
      write(path, data, opts, createdMs);
    };
    await expect(families.eraseStanding("parent-1", "kid-dup2")).rejects.toBeInstanceOf(OwnershipUndecidedError);
    expect(await families.ensureChild(ownerFamily, "kid-dup2", {}, "parent-1")).toBe(false);
  });

  it("the profile lookup failing (index not ready) fails closed", async () => {
    seedLegacyChild("kid-legacy", "parent-1");
    db.queryFails = true;
    expect(await families.ensureChild(ownerFamily, "kid-legacy", {}, "parent-1")).toBe(false);
    expect(db.docs.get("children/kid-legacy")?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(logged.lines[0].fields).toMatchObject({ reason: "lookup-failed" });
  });

  it("a failed lookup is undecided, never 'not owned': mayEraseChild refuses, eraseStanding throws", async () => {
    seedLegacyChild("kid-legacy", "parent-1");
    db.queryFails = true;
    expect(await families.mayEraseChild("parent-1", "kid-legacy")).toBe(false);
    await expect(families.eraseStanding("parent-1", "kid-legacy")).rejects.toBeInstanceOf(OwnershipUndecidedError);
    db.queryFails = false;
    expect(await families.eraseStanding("parent-1", "kid-legacy")).toBe("erase");
    expect(await families.eraseStanding("stranger-1", "kid-legacy")).toBe("unproven-legacy");
    expect(await families.eraseStanding("parent-1", "kid-unknown")).toBe("not-owned");
  });

  it("a child refused while the lookup failed is logged again when the reason changes", async () => {
    seedLegacyChild("kid-late", "parent-1", AFTER);
    db.queryFails = true;
    // The own profile is read first; a late one is no-proof before the query runs, so fail that read too.
    const realCollection = db.collection.bind(db);
    db.collection = ((name: string) => { if (db.queryFails && name === "users") throw new Error("UNAVAILABLE"); return realCollection(name); }) as typeof db.collection;
    expect(await families.ensureChild(ownerFamily, "kid-late", {}, "parent-1")).toBe(false);
    expect(await families.ensureChild(ownerFamily, "kid-late", {}, "parent-1")).toBe(false);
    db.queryFails = false;
    expect(await families.ensureChild(ownerFamily, "kid-late", {}, "parent-1")).toBe(false);
    expect(logged.lines.map((l) => l.fields)).toEqual([
      { reason: "lookup-failed", unclaimedLegacyChildren: 1 },
      { reason: "no-proof", unclaimedLegacyChildren: 1 },
    ]);
  });

  it("an erased child is refused, even to its creator, and is not re-created", async () => {
    seedLegacyChild("kid-erased", "parent-1");
    db.write("erasedChildren/kid-erased", { childId: "kid-erased", familyId: LEGACY_FAMILY_ID, expireAt: new Date(Date.now() + 86_400_000) });
    expect(await families.ensureChild(ownerFamily, "kid-erased", {}, "parent-1")).toBe(false);
    expect(db.docs.get("children/kid-erased")?.familyId).toBe(LEGACY_FAMILY_ID);
    db.docs.delete("children/kid-erased");
    expect(await families.ensureChild(ownerFamily, "kid-erased", {}, "parent-1")).toBe(false);
    expect(db.docs.has("children/kid-erased")).toBe(false);
    expect(await families.mayEraseChild("parent-1", "kid-erased")).toBe(false);
  });

  it("nothing is ever parented to the placeholder family, and a legacy-stamped append needs an existing child with a legacy fact", async () => {
    expect(await families.ensureChild(LEGACY_FAMILY_ID, "kid-new", {}, "parent-1")).toBe(false);
    expect(db.docs.has("children/kid-new")).toBe(false);
    expect(await families.admitsLedgerAppend(LEGACY_FAMILY_ID, "kid-new")).toBe(false);
    seedLegacyChild("kid-legacy", "parent-1");
    await families.ensureChild(ownerFamily, "kid-legacy", {}, "parent-1");
    // A pre-OWN-1 fact's own later transition still appends to its re-parented child.
    expect(await families.admitsLedgerAppend(LEGACY_FAMILY_ID, "kid-legacy")).toBe(true);
    // A real family's child with no legacy fact in its ledger takes no legacy-stamped append.
    await families.ensureChild(ownerFamily, "kid-real", {}, "parent-1");
    expect(await families.admitsLedgerAppend(LEGACY_FAMILY_ID, "kid-real")).toBe(false);
  });

  it("a child the still-live release issued into the placeholder family (after any fixed date, before this deploy) is claimed by its issuer only", async () => {
    // The old release resolved a placeholder-family member's family as 'default-family',
    // so /onboarding/child-id stamped the new child with it; the profile write follows within seconds.
    const issued = Date.parse("2026-12-10T08:00:00.000Z");
    db.write("children/child-issued", { childId: "child-issued", familyId: LEGACY_FAMILY_ID, issuedAt: "2026-12-10T08:00:00.000Z" }, undefined, issued);
    db.write("users/parent-1/children/child-issued", { id: "child-issued", name: "Kid" }, undefined, issued + 5_000);
    // A profile planted for the id weeks later proves nothing.
    db.write("users/stranger-1/children/child-issued", { id: "child-issued", name: "Taken" }, undefined, issued + 30 * DAY);
    expect(await families.ensureChild(otherFamily, "child-issued", {}, "stranger-1")).toBe(false);
    expect(db.docs.get("children/child-issued")?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(await families.mayEraseChild("stranger-1", "child-issued")).toBe(false);
    expect(await families.mayEraseChild("parent-1", "child-issued")).toBe(true);
    expect(await families.ensureChild(ownerFamily, "child-issued", {}, "parent-1")).toBe(true);
    expect(await families.ownsChild("parent-1", "child-issued")).toBe(true);
    expect(await families.ownsChild("stranger-1", "child-issued")).toBe(false);
  });

  it("a ledger left under a missing child doc is a legacy child: never handed to whoever names it first", async () => {
    db.write("children/kid-orphan/memoryEvents/evt-1", { childId: "kid-orphan", familyId: LEGACY_FAMILY_ID, fact: "Naps at noon" }, undefined, BEFORE);
    db.write("users/stranger-1/children/kid-orphan", { id: "kid-orphan" }, undefined, AFTER);
    expect(await families.ensureChild(otherFamily, "kid-orphan", {}, "stranger-1")).toBe(false);
    expect(db.docs.has("children/kid-orphan")).toBe(false);
    // A ledger append names no claimant: nothing is created either.
    expect(await families.ensureChild(otherFamily, "kid-orphan")).toBe(false);
    expect(db.docs.has("children/kid-orphan")).toBe(false);
    db.write("users/parent-1/children/kid-orphan", { id: "kid-orphan" }, undefined, BEFORE - DAY);
    expect(await families.ensureChild(ownerFamily, "kid-orphan", {}, "parent-1")).toBe(true);
    expect(db.docs.get("children/kid-orphan")?.familyId).toBe(ownerFamily);
  });

  it("a real family's child is still never moved, whatever the caller's profile docs say", async () => {
    await families.ensureChild(ownerFamily, "kid-real", {}, "parent-1");
    db.write("users/stranger-1/children/kid-real", { id: "kid-real" }, undefined, BEFORE);
    expect(await families.ensureChild(otherFamily, "kid-real", {}, "stranger-1")).toBe(false);
    expect(db.docs.get("children/kid-real")?.familyId).toBe(ownerFamily);
    expect(logged.lines).toEqual([]);
  });
});
