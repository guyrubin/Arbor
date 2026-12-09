/**
 * STORE-4 — receipt-honesty guards for full account deletion.
 *
 * The regression class this pins: eraseEverything's old receipt "proceeds,
 * reports zeros" — a simulated delete failure must NEVER yield a clean
 * receipt, and the Auth user must survive any partial failure so the parent
 * keeps a sign-in that can retry.
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// B-DATA-01: a fake top-level Firestore (collection/doc map) so the REAL
// createFirestoreDeletionOps executors and the REAL FirestoreDigestOptInStore
// can be driven end to end without a network or emulator.
const fake = vi.hoisted(() => {
  const docs = new Map<string, Record<string, unknown>>();
  const docRef = (path: string) => ({
    path,
    id: path.split("/").pop()!,
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
    set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
      docs.set(path, opts?.merge ? { ...(docs.get(path) ?? {}), ...data } : { ...data });
    },
    delete: async () => { docs.delete(path); },
    // OWN-1: the users-tree executor's selective delete (subcollection names under this doc).
    listCollections: async () => [...new Set([...docs.keys()]
      .filter((p) => p.startsWith(`${path}/`))
      .map((p) => p.slice(path.length + 1).split("/")[0]))].map((name) => colRef(`${path}/${name}`)),
    // B-GROWTH-43: the referral executor's ledger update (FieldValue.arrayRemove).
    update: async (data: Record<string, unknown>) => {
      const cur = { ...(docs.get(path) ?? {}) };
      for (const [k, v] of Object.entries(data)) {
        const rm = (v as { __arrayRemove?: unknown })?.__arrayRemove;
        cur[k] = rm !== undefined && Array.isArray(cur[k]) ? (cur[k] as unknown[]).filter((x) => x !== rm) : v;
      }
      docs.set(path, cur);
    },
  });
  // B-GROWTH-43: equality / array-contains queries and batched deletes, for the referral executor.
  const query = (name: string, field: string, op: string, value: unknown, max = Infinity) => ({
    limit: (n: number) => query(name, field, op, value, n),
    get: async () => {
      const hits = [...docs.entries()]
        .filter(([p, d]) => p.startsWith(`${name}/`) && (op === "array-contains" ? Array.isArray(d[field]) && (d[field] as unknown[]).includes(value) : d[field] === value))
        .slice(0, max)
        .map(([p, d]) => ({ ref: docRef(p), data: () => d }));
      return { empty: hits.length === 0, size: hits.length, docs: hits };
    },
  });
  /** Docs directly under a collection path (no deeper descendants). */
  const childrenOf = (colPath: string) => [...docs.keys()].filter((p) => p.startsWith(`${colPath}/`) && !p.slice(colPath.length + 1).includes("/"));
  function colRef(colPath: string) {
    return {
      id: colPath.split("/").pop(),
      path: colPath,
      doc: (id: string) => docRef(`${colPath}/${id}`),
      where: (f: string, op: string, v: unknown) => query(colPath, f, op, v),
      get: async () => {
        const hits = childrenOf(colPath).map((p) => ({ id: p.split("/").pop()!, ref: docRef(p), data: () => docs.get(p) }));
        return { empty: hits.length === 0, size: hits.length, docs: hits };
      },
      // Like Firestore, also names docs that only hold subcollections.
      listDocuments: async () => [...new Set([...docs.keys()]
        .filter((p) => p.startsWith(`${colPath}/`))
        .map((p) => p.slice(colPath.length + 1).split("/")[0]))].map((id) => docRef(`${colPath}/${id}`)),
    };
  }
  const db = {
    collection: (name: string) => colRef(name),
    doc: (path: string) => docRef(path),
    collectionGroup: (name: string) => ({
      where: (field: string, _op: string, value: unknown) => ({
        get: async () => {
          const hits = [...docs.entries()].filter(([p, d]) => { const s = p.split("/"); return s[s.length - 2] === name && d[field] === value; })
            .map(([p, d]) => ({ ref: { ...docRef(p), parent: { parent: docRef(p.split("/").slice(0, -2).join("/")) } }, data: () => d }));
          return { empty: hits.length === 0, size: hits.length, docs: hits };
        },
      }),
    }),
    recursiveDelete: async (ref: { path: string }) => {
      for (const p of [...docs.keys()]) if (p === ref.path || p.startsWith(`${ref.path}/`)) docs.delete(p);
    },
    batch: () => {
      const pending: string[] = [];
      return { delete: (ref: { path: string }) => { pending.push(ref.path); }, commit: async () => { for (const p of pending) docs.delete(p); } };
    },
  };
  return { docs, db };
});
vi.mock("firebase-admin/app", () => ({ getApps: () => [{}], initializeApp: vi.fn(), applicationDefault: vi.fn() }));
vi.mock("firebase-admin/firestore", () => ({
  getFirestore: () => fake.db,
  FieldPath: { documentId: () => "__id__" },
  FieldValue: { arrayRemove: (v: unknown) => ({ __arrayRemove: v }) },
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => ({}) }));
vi.mock("firebase-admin/storage", () => ({ getStorage: () => ({}) }));

import { OwnershipUndecidedError } from "../families/familyService.js";
import {
  createFirestoreDeletionOps,
  DELETION_CLASS_ORDER,
  runAccountDeletion,
  UID_KEYED_COLLECTIONS,
  type DeletionOps,
} from "./accountDeletion.js";
import { FirestoreDigestOptInStore } from "./digestOptIn.js";
import { createTestConfig } from "../testConfig.js";

const okOps = (): DeletionOps & { order: string[] } => {
  const order: string[] = [];
  const track = <T>(name: string, value: T) => async () => { order.push(name); return value; };
  return {
    order,
    revenuecat: track("revenuecat", { deleted: 1 }),
    entitlements: track("entitlements", 1),
    referral: track("referral", 2),
    pushTokens: track("pushTokens", 1),
    aiQuota: track("aiQuota", { deleted: 3 }),
    consultRequests: track("consultRequests", 0),
    waitlist: track("waitlist", { deleted: 1 }),
    shares: track("shares", 2),
    childData: track("childData", { deleted: 40, note: "2 child profile(s) erased" }),
    families: track("families", { deleted: 1 }),
    digestOptIn: track("digestOptIn", 1),
    retentionRollup: track("retentionRollup", 1),
    userTree: track("userTree", { deleted: 1 }),
    storageFiles: track("storageFiles", { deleted: 1 }),
    authUser: async () => { order.push("authUser"); },
  };
};

describe("full clean sweep", () => {
  it("runs every class, deletes Auth LAST, and reports complete", async () => {
    const ops = okOps();
    const receipt = await runAccountDeletion(ops, "uid-1", "parent@example.com");
    expect(receipt.complete).toBe(true);
    expect(receipt.authDeleted).toBe(true);
    expect(ops.order[0]).toBe("revenuecat"); // before entitlements — no late webhook rewrite
    expect(ops.order[1]).toBe("entitlements");
    expect(ops.order[ops.order.length - 1]).toBe("authUser");
    expect(receipt.classes.every((c) => c.failed === 0)).toBe(true);
    // Counts are the real ones, not fabricated zeros.
    expect(receipt.classes.find((c) => c.class === "childData")?.deleted).toBe(40);
  });
});

describe("honesty: a failure can never yield a clean receipt", () => {
  it("a class that keeps failing marks the receipt incomplete and SKIPS Auth deletion", async () => {
    const ops = okOps();
    ops.storageFiles = vi.fn(async () => { throw new Error("bucket unavailable"); });
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(receipt.complete).toBe(false);
    expect(receipt.authDeleted).toBe(false);
    expect(ops.order).not.toContain("authUser"); // account survives for retry
    const cls = receipt.classes.find((c) => c.class === "storageFiles");
    expect(cls?.failed).toBe(1);
    expect(cls?.error).toMatch(/bucket unavailable/);
  });

  it("child-data failure is reported with a real error, never zeros-as-success", async () => {
    const ops = okOps();
    ops.childData = async () => { throw new Error("firestore unavailable"); };
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(receipt.complete).toBe(false);
    const cls = receipt.classes.find((c) => c.class === "childData");
    expect(cls).toMatchObject({ attempted: true, deleted: 0, failed: 1 });
    expect(cls?.error).toMatch(/firestore unavailable/);
  });

  it("an Auth deletion failure after a clean sweep is itself surfaced, not swallowed", async () => {
    const ops = okOps();
    ops.authUser = async () => { throw new Error("auth backend down"); };
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(receipt.complete).toBe(false);
    expect(receipt.authDeleted).toBe(false);
    expect(receipt.classes.find((c) => c.class === "authUser")?.failed).toBe(1);
  });
});

describe("retry: one transient failure per class self-heals", () => {
  it("retries a class once and reports success when the retry lands", async () => {
    const ops = okOps();
    let calls = 0;
    ops.entitlements = async () => {
      calls += 1;
      if (calls === 1) throw new Error("transient");
      return 1;
    };
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(calls).toBe(2);
    expect(receipt.complete).toBe(true);
    expect(receipt.classes.find((c) => c.class === "entitlements")).toMatchObject({ deleted: 1, failed: 0 });
  });

  it("stops after the second failure — no infinite retry", async () => {
    const ops = okOps();
    const fn = vi.fn(async () => { throw new Error("hard down"); });
    ops.referral = fn;
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(receipt.complete).toBe(false);
  });
});

describe("skip semantics stay honest", () => {
  it("an unconfigured class reports its skip note in the receipt (never a silent zero)", async () => {
    const ops = okOps();
    ops.revenuecat = async () => ({ deleted: 0, note: "skipped: REVENUECAT_SECRET_API_KEY not configured" });
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(receipt.classes.find((c) => c.class === "revenuecat")?.note).toMatch(/skipped/);
    expect(receipt.complete).toBe(true); // configured-later cleanup, not a hidden failure
  });

  it("the account email reaches the email-keyed classes (waitlist + recipient shares)", async () => {
    const ops = okOps();
    const waitlist = vi.fn(async () => ({ deleted: 1 }));
    const shares = vi.fn(async () => 2);
    ops.waitlist = waitlist;
    ops.shares = shares;
    await runAccountDeletion(ops, "uid-1", "Parent@Example.com");
    expect(waitlist).toHaveBeenCalledWith("Parent@Example.com");
    expect(shares).toHaveBeenCalledWith("uid-1", "Parent@Example.com");
  });
});


describe("B-DATA-01 · digestOptIn and retentionRollups die with the account", () => {
  it("the receipt lists both classes, counted, before the users tree and Auth", async () => {
    const ops = okOps();
    const receipt = await runAccountDeletion(ops, "uid-1", "parent@example.com");
    const names = receipt.classes.map((c) => c.class);
    expect(names).toContain("digestOptIn");
    expect(names).toContain("retentionRollup");
    expect(receipt.classes.find((c) => c.class === "digestOptIn")?.deleted).toBe(1);
    expect(receipt.classes.find((c) => c.class === "retentionRollup")?.deleted).toBe(1);
    expect(ops.order.indexOf("digestOptIn")).toBeLessThan(ops.order.indexOf("authUser"));
  });

  it("a failing digest delete keeps the account alive (honest partial receipt)", async () => {
    const ops = okOps();
    ops.digestOptIn = vi.fn(async () => { throw new Error("firestore unavailable"); });
    const receipt = await runAccountDeletion(ops, "uid-1", null);
    expect(receipt.complete).toBe(false);
    expect(receipt.authDeleted).toBe(false);
    expect(receipt.classes.find((c) => c.class === "digestOptIn")?.failed).toBe(1);
  });

  it("fake Firestore: a synthetic opted-in user's digestOptIn and rollup docs are gone after the executors run", async () => {
    const config = createTestConfig({ memoryAdapter: "firestore" });
    const digest = new FirestoreDigestOptInStore(config);
    await digest.put("uid-opted", { email: "parent@example.com", language: "he", optedInAt: "2026-09-01T00:00:00.000Z", lastSentAt: null });
    fake.docs.set("retentionRollups/uid-opted", { firstSeenDay: "2026-09-01", activeDays: ["2026-09-01"] });
    fake.docs.set("digestOptIn/uid-other", { email: "other@example.com" });
    expect(fake.docs.has("digestOptIn/uid-opted")).toBe(true);
    const ops = createFirestoreDeletionOps(config, {
      eraseChild: async () => 0,
      mayEraseChild: async () => false,
      pushTokensRemove: async () => undefined,
      digestOptInRemove: (u) => digest.remove(u),
    });
    expect(await ops.digestOptIn("uid-opted")).toBe(1);
    expect(await ops.retentionRollup("uid-opted")).toBe(1);
    expect(fake.docs.has("digestOptIn/uid-opted")).toBe(false);
    expect(fake.docs.has("retentionRollups/uid-opted")).toBe(false);
    expect(await digest.get("uid-opted")).toBeNull();
    // Only the deleted user's rows go.
    expect(fake.docs.has("digestOptIn/uid-other")).toBe(true);
  });

  it("B-GROWTH-43 fake Firestore: the referral executor removes the family's offer redemption, its code, its ledger and its place in others' ledgers", async () => {
    const config = createTestConfig({ memoryAdapter: "firestore" });
    fake.docs.set("referralCodes/ARBOR-AAAAAAAA", { uid: "uid-gone" });
    fake.docs.set("referralGrants/uid-gone", { uid: "uid-gone", count: 1, activatedBy: ["uid-x"] });
    fake.docs.set("referralGrants/uid-ref", { uid: "uid-ref", count: 2, activatedBy: ["uid-gone", "uid-y"] });
    fake.docs.set("offerRedemptions/uid-gone", { offerId: "referral_month", offerVersion: 1, via: "typed", at: "2026-10-28T09:00:00.000Z" });
    fake.docs.set("offerRedemptions/uid-y", { offerId: "referral_month", offerVersion: 1, via: "link", at: "2026-10-28T09:00:00.000Z" });
    const ops = createFirestoreDeletionOps(config, { eraseChild: async () => 0, mayEraseChild: async () => false, pushTokensRemove: async () => undefined, digestOptInRemove: async () => undefined });
    expect(await ops.referral("uid-gone")).toBeGreaterThanOrEqual(3);
    expect(fake.docs.has("offerRedemptions/uid-gone")).toBe(false);
    expect(fake.docs.has("referralCodes/ARBOR-AAAAAAAA")).toBe(false);
    expect(fake.docs.has("referralGrants/uid-gone")).toBe(false);
    expect(fake.docs.get("referralGrants/uid-ref")?.activatedBy).toEqual(["uid-y"]);
    // Another family's redemption stays.
    expect(fake.docs.has("offerRedemptions/uid-y")).toBe(true);
  });

  it("H05 S3 (ii): before an adult's received grants go, each owner's household plan forgets them; one owner's failure is queued, never aborting", async () => {
    const config = createTestConfig({ memoryAdapter: "firestore" });
    fake.docs.set("shares/g1", { id: "g1", ownerUid: "owner-1", childId: "kid-a", role: "co_parent", recipientEmail: "co@example.test", recipientUid: "co-1" });
    fake.docs.set("shares/g2", { id: "g2", ownerUid: "owner-2", childId: "kid-b", role: "carer", recipientEmail: "co@example.test", recipientUid: "co-1" });
    fake.docs.set("shares/g3", { id: "g3", ownerUid: "owner-3", childId: "kid-c", role: "co_parent", recipientEmail: "other@example.test", recipientUid: "other" });
    const removed: Array<[string, unknown]> = [];
    const queued: string[] = [];
    const ops = createFirestoreDeletionOps(config, {
      eraseChild: async () => 0, mayEraseChild: async () => false, pushTokensRemove: async () => undefined, digestOptInRemove: async () => undefined,
      householdPlan: {
        recordChildErase: async () => undefined,
        eraseChild: async () => ({ householdPlanDates: 0, legacyPlanDates: 0 }),
        removeAdult: async (owner, adult) => { if (owner === "owner-2") throw new Error("synthetic"); removed.push([owner, adult]); return 2; },
        queueAdultSweep: async (owner) => { queued.push(owner); },
        clearSweep: async () => undefined,
        readmitAdult: async () => undefined,
        queueReadmit: async () => undefined,
        runQueuedSweeps: async () => ({ done: 0, failed: 0 }),
        sweepExpiredGrants: async () => ({ grants: 0, adults: 0, queued: 0, deferred: 0, partial: false }),
        reconcileOwner: async () => ({ adults: 0, rewritten: 0 }),
      },
    });
    const result = await ops.shares("co-1", "co@example.test");
    expect(removed).toEqual([["owner-1", { uids: ["co-1"], grantIds: ["g1"] }]]);
    expect(queued).toEqual(["owner-2"]);
    expect(result).toMatchObject({ deleted: 2, note: expect.stringMatching(/2 household plan\(s\) cleared.*1 queued/) });
    expect(fake.docs.has("shares/g1") || fake.docs.has("shares/g2")).toBe(false);
    expect(fake.docs.has("shares/g3")).toBe(true);
  });

  it("H05 S3: queued household removals of the deleted account's plan go; one taking the adult off another plan runs and goes, or stays if it fails again", async () => {
    const config = createTestConfig({ memoryAdapter: "firestore" });
    fake.docs.set("householdAdultSweeps/own", { ownerUid: "owner-gone", uids: ["co-x"], grantIds: ["gx"], queuedAt: "2026-12-01T09:00:00.000Z" });
    fake.docs.set("householdAdultSweeps/names-ok", { ownerUid: "owner-5", uids: ["owner-gone"], grantIds: ["g5"], queuedAt: "2026-12-01T09:00:00.000Z" });
    fake.docs.set("householdAdultSweeps/names-fail", { ownerUid: "owner-6", uids: ["owner-gone"], grantIds: ["g6"], queuedAt: "2026-12-01T09:00:00.000Z" });
    fake.docs.set("householdAdultSweeps/other", { ownerUid: "owner-7", uids: ["someone"], grantIds: ["g7"], queuedAt: "2026-12-01T09:00:00.000Z" });
    const removed: Array<[string, unknown]> = [];
    const ops = createFirestoreDeletionOps(config, {
      eraseChild: async () => 0, mayEraseChild: async () => false, pushTokensRemove: async () => undefined, digestOptInRemove: async () => undefined,
      householdPlan: {
        recordChildErase: async () => undefined,
        eraseChild: async () => ({ householdPlanDates: 0, legacyPlanDates: 0 }),
        removeAdult: async (owner, adult) => { if (owner === "owner-6") throw new Error("synthetic"); removed.push([owner, adult]); return 1; },
        queueAdultSweep: async () => undefined,
        clearSweep: async () => undefined,
        readmitAdult: async () => undefined,
        queueReadmit: async () => undefined,
        runQueuedSweeps: async () => ({ done: 0, failed: 0 }),
        sweepExpiredGrants: async () => ({ grants: 0, adults: 0, queued: 0, deferred: 0, partial: false }),
        reconcileOwner: async () => ({ adults: 0, rewritten: 0 }),
      },
    });
    const result = await ops.shares("owner-gone", null);
    expect(fake.docs.has("householdAdultSweeps/own")).toBe(false);
    expect(removed).toEqual([["owner-5", { uids: ["owner-gone"], grantIds: ["g5"] }]]);
    expect(fake.docs.has("householdAdultSweeps/names-ok")).toBe(false);
    expect(fake.docs.has("householdAdultSweeps/names-fail")).toBe(true); // still the only thing taking them off owner-6's plan
    expect(fake.docs.has("householdAdultSweeps/other")).toBe(true);
    expect(result).toMatchObject({ deleted: 1, note: expect.stringMatching(/1 queued for retry.*1 queued household removal/) });
    for (const id of ["names-fail", "other"]) fake.docs.delete(`householdAdultSweeps/${id}`);
  });

  it("api.ts wires the digest store's remove into the deletion ops", () => {
    const api = readFileSync(resolve(__dirname, "../routes/api.ts"), "utf8");
    expect(api).toContain("digestOptInRemove: (u) => digestOptIns.remove(u),");
  });

  it("every top-level uid-keyed collection in firestore.rules has a deletion class", () => {
    const rules = readFileSync(resolve(__dirname, "../../../firestore.rules"), "utf8");
    // Top-level matches sit at 4-space indent inside `match /databases/.../documents`.
    const topLevel = [...rules.matchAll(/^ {4}match \/([A-Za-z]+)\/\{([A-Za-z]+)\}/gm)].map((m) => ({ name: m[1], wildcard: m[2] }));
    expect(topLevel.length).toBeGreaterThan(5);
    const uidKeyed = topLevel.filter((m) => /^(uid|userId)$/.test(m.wildcard)).map((m) => m.name).sort();
    expect(uidKeyed).toEqual(["digestOptIn", "entitlements", "retentionRollups", "users"]);
    for (const name of uidKeyed) {
      const cls = UID_KEYED_COLLECTIONS[name];
      expect(cls, `no deletion class for uid-keyed collection ${name}`).toBeTruthy();
      expect(DELETION_CLASS_ORDER, `${name} → ${cls} is not run`).toContain(cls);
    }
    // aiRuns / safetyReviews are rules-only (no writer in src) and not uid-keyed.
    expect(topLevel.map((m) => m.name)).toEqual(expect.arrayContaining(["aiRuns", "safetyReviews"]));
  });
});

describe("OWN-1 · a failed ownership lookup is never read as 'not owned'", () => {
  /** A synthetic legacy parent: one owned child, one legacy child whose claim lookup fails
   *  (the children.id index still building, or a transient error), and other client data. */
  const seed = () => {
    for (const p of [...fake.docs.keys()]) if (p.startsWith("users/uid-legacy") || p.startsWith("children/")) fake.docs.delete(p);
    fake.docs.set("users/uid-legacy", { displayName: "Synthetic" });
    fake.docs.set("users/uid-legacy/children/kid-owned", { id: "kid-owned", name: "Synthetic A" });
    fake.docs.set("users/uid-legacy/children/kid-legacy", { id: "kid-legacy", name: "Synthetic B" });
    fake.docs.set("users/uid-legacy/children/kid-legacy/milestones/m1", { note: "Synthetic" });
    fake.docs.set("users/uid-legacy/children/kid-planted", { id: "kid-planted", name: "Planted" });
    fake.docs.set("users/uid-legacy/insights/i1", { note: "Synthetic" });
    fake.docs.set("children/kid-legacy", { childId: "kid-legacy", familyId: "default-family" });
    fake.docs.set("children/kid-legacy/memoryEvents/e1", { childId: "kid-legacy", familyId: "default-family", fact: "Synthetic" });
  };
  const deletionOps = (erased: string[]) => createFirestoreDeletionOps(createTestConfig({ memoryAdapter: "firestore" }), {
    eraseChild: async (_uid, childId) => { erased.push(childId); return 1; },
    mayEraseChild: async () => { throw new Error("eraseStanding is used when present"); },
    eraseStanding: async (_uid, childId) => {
      if (childId === "kid-owned") return "erase";
      if (childId === "kid-legacy") throw new OwnershipUndecidedError(childId); // the index query failed
      return "not-owned";
    },
    pushTokensRemove: async () => undefined,
    digestOptInRemove: async () => undefined,
  });

  it("childData erases the decided children, then fails; userTree keeps the undecided profile", async () => {
    seed();
    const erased: string[] = [];
    const ops = deletionOps(erased);
    await expect(ops.childData("uid-legacy")).rejects.toThrow(/could not be checked/);
    expect(erased).toEqual(["kid-owned"]);
    await expect(ops.userTree("uid-legacy")).rejects.toThrow(/kept 1 child profile/);
    // The proof (and its subtree) stays; everything else of the users tree goes.
    expect(fake.docs.has("users/uid-legacy/children/kid-legacy")).toBe(true);
    expect(fake.docs.has("users/uid-legacy/children/kid-legacy/milestones/m1")).toBe(true);
    expect(fake.docs.has("users/uid-legacy/children/kid-owned")).toBe(false);
    expect(fake.docs.has("users/uid-legacy/children/kid-planted")).toBe(false);
    expect(fake.docs.has("users/uid-legacy/insights/i1")).toBe(false);
    expect(fake.docs.has("users/uid-legacy")).toBe(false);
    // The legacy child's server data is untouched.
    expect(fake.docs.has("children/kid-legacy/memoryEvents/e1")).toBe(true);
  });

  it("the receipt is incomplete and the Auth user is kept, so the parent can retry", async () => {
    seed();
    const real = deletionOps([]);
    const ops = okOps();
    ops.childData = real.childData;
    ops.userTree = real.userTree;
    const receipt = await runAccountDeletion(ops, "uid-legacy", null);
    expect(receipt.complete).toBe(false);
    expect(receipt.authDeleted).toBe(false);
    expect(ops.order).not.toContain("authUser");
    expect(receipt.classes.find((c) => c.class === "childData")?.failed).toBe(1);
    expect(receipt.classes.find((c) => c.class === "userTree")?.failed).toBe(1);
    expect(fake.docs.has("users/uid-legacy/children/kid-legacy")).toBe(true);
  });

  it("once the lookup answers, a retry completes: an unproven legacy child is counted apart", async () => {
    seed();
    const ops = createFirestoreDeletionOps(createTestConfig({ memoryAdapter: "firestore" }), {
      eraseChild: async () => 1,
      mayEraseChild: async () => false,
      eraseStanding: async (_uid, childId) => (childId === "kid-owned" ? "erase" : childId === "kid-legacy" ? "unproven-legacy" : "not-owned"),
      pushTokensRemove: async () => undefined,
      digestOptInRemove: async () => undefined,
    });
    const result = await ops.childData("uid-legacy");
    expect(result.note).toMatch(/1 legacy child\(ren\) without proof/);
    expect(result.note).toMatch(/1 profile copy\(ies\) of a child this account does not own/);
    expect(await ops.userTree("uid-legacy")).toEqual({ deleted: 1, note: "users/{uid} tree removed recursively" });
    expect([...fake.docs.keys()].some((p) => p.startsWith("users/uid-legacy"))).toBe(false);
  });

  it("api.ts passes the throwing ownership check to account deletion", () => {
    const api = readFileSync(resolve(__dirname, "../routes/api.ts"), "utf8");
    expect(api).toContain("eraseStanding: (u: string, childId: string) => memoryStore.childEraseStanding!(u, childId)");
  });
});
