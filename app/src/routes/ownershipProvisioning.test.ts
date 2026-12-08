/**
 * OWN-1 / F-05 (E6) — server child-ownership provisioning, end-to-end against
 * the REAL route handlers + the REAL FamilyService (backed by an in-memory
 * Firestore mock that implements exactly the surface FamilyService uses:
 * collectionGroup("members").where("userId")… — the query the
 * firestore.indexes.json members.userId COLLECTION_GROUP fieldOverride serves).
 *
 * Pins:
 *  1. A fresh authenticated uid 403s on GET /api/memory/:childId until
 *     POST /api/onboarding/family-child provisions the ownership docs — then
 *     the same read is 200 (through requireChildOwnership, never around it).
 *  2. Client-supplied familyId/userId on the onboarding route are IGNORED
 *     entirely (the IDOR: a caller could graft a child into an arbitrary
 *     family). Identity comes from req.user only.
 *  3. The 'default-family' backfill: a child doc stamped with the legacy
 *     'default-family' id is re-parented by onboarding ONLY for the account
 *     whose own profile doc for it predates the claim cutoff (ensureChild
 *     merge OVERWRITES familyId) and its existing ledger events survive;
 *     another account posting the same id gets 403 and changes nothing.
 *  4. Memory appends (/memory/:childId/propose) derive familyId from the uid,
 *     never from the request body.
 *  5. PATCH /memory/:memoryId resolves memoryId→childId from the ledger and
 *     enforces ownership (owner 200, non-owner 403, unknown 404).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import type { ArborConfig } from "../config/env.js";
import { loadFramework } from "../services/framework.js";
import { FamilyService } from "../families/familyService.js";
import type { MemoryLedgerEvent, MemoryStore } from "../memory/types.js";
import { LocalShareStore } from "../sharing/shares.js";
import { LocalConsentStore } from "../sharing/consent.js";
import { createCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore } from "../server/entitlements.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import type { ModelProvider } from "../ai/modelRouter.js";

/** A pre-OWN-1 child and its creator's profile; anything written by a test run is weeks later. */
const PRE_CUTOFF = Date.parse("2026-10-15T09:00:00.000Z");

// ── In-memory Firestore mock (exactly the FamilyService surface) ─────────────

class MockDoc {
  constructor(private readonly db: MockDb, readonly pathSegs: string[]) {}
  get id() { return this.pathSegs[this.pathSegs.length - 1]; }
  get path() { return this.pathSegs.join("/"); }
  /** DocumentReference.parent is a CollectionReference (whose .parent is the owning doc). */
  get parent() { return new MockCollection(this.db, this.pathSegs.slice(0, -1)); }
  collection(name: string) { return new MockCollection(this.db, [...this.pathSegs, name]); }
  async get() { return this.db.snap(this.path); }
  set(data: Record<string, unknown>, opts?: { merge?: boolean }) { this.db.write(this.path, data, opts); }
}

class MockCollection {
  constructor(private readonly db: MockDb, readonly pathSegs: string[]) {}
  get id() { return this.pathSegs[this.pathSegs.length - 1]; }
  get parent() { return this.pathSegs.length > 1 ? new MockDoc(this.db, this.pathSegs.slice(0, -1)) : null; }
  doc(id: string) { return new MockDoc(this.db, [...this.pathSegs, id]); }
  /** B-DATA-15: list direct children (FamilyService reads a family's members). */
  async get() {
    const prefix = `${this.pathSegs.join("/")}/`;
    const ids = [...this.db.docs.keys()].filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes("/"));
    return { docs: ids.map((p) => ({ id: p.slice(prefix.length), ref: new MockDoc(this.db, p.split("/")) })) };
  }
}

class MockDb {
  readonly docs = new Map<string, Record<string, unknown>>();
  /** Firestore's server-assigned createTime, stamped on a doc's first write. */
  readonly created = new Map<string, number>();
  write(path: string, data: Record<string, unknown>, opts?: { merge?: boolean }, createdMs = Date.now()) {
    const prev = this.docs.get(path);
    this.docs.set(path, opts?.merge && prev ? { ...prev, ...data } : { ...data });
    if (!this.created.has(path)) this.created.set(path, createdMs);
  }
  snap(path: string) {
    const data = this.docs.get(path);
    const ms = this.created.get(path);
    return { exists: data !== undefined, data: () => data, createTime: data !== undefined && ms !== undefined ? { toMillis: () => ms } : undefined };
  }
  collection(name: string) { return new MockCollection(this, [name]); }
  collectionGroup(name: string) {
    const db = this;
    const makeQuery = (field?: string, value?: unknown, max?: number) => ({
      where: (f: string, _op: string, v: unknown) => makeQuery(f, v, max),
      limit: (n: number) => makeQuery(field, value, n),
      async get() {
        let matches = [...db.docs.entries()].filter(([p]) => {
          const segs = p.split("/");
          return segs.length >= 2 && segs[segs.length - 2] === name;
        });
        if (field !== undefined) matches = matches.filter(([, d]) => d[field] === value);
        if (max !== undefined) matches = matches.slice(0, max);
        return { docs: matches.map(([p]) => ({ ref: new MockDoc(db, p.split("/")), ...db.snap(p) })) };
      },
    });
    return makeQuery();
  }
  async runTransaction<T>(fn: (t: unknown) => Promise<T>): Promise<T> {
    return fn({ get: (ref: MockDoc) => ref.get(), set: (ref: MockDoc, data: Record<string, unknown>, opts?: { merge?: boolean }) => ref.set(data, opts) });
  }
}

/** Test twin of FirestoreMemoryStore: the REAL FamilyService over the mock db,
 *  with an in-memory ledger (appendEvent runs the same ensureChild write). */
class TestOwnershipMemoryStore implements MemoryStore {
  readonly db = new MockDb();
  readonly families = new FamilyService(this.db as unknown as FirebaseFirestore.Firestore);
  private events: MemoryLedgerEvent[] = [];

  async listEvents(childId?: string) {
    return childId ? this.events.filter((e) => e.childId === childId) : [...this.events];
  }
  async appendEvent(event: MemoryLedgerEvent) {
    // B-DATA-15: the same admission FirestoreMemoryStore.appendEvent applies.
    if (!(await this.families.admitsLedgerAppend(event.familyId, event.childId))) {
      throw new Error("This family is not authorized to write this child's memory.");
    }
    this.events.push(event);
  }
  async issueChildId(input: { familyId: string; userId: string }) {
    await this.families.ensureFamilyMembership(input.familyId, input.userId);
    return this.families.issueChild(input.familyId);
  }
  ensureFamilyForUser(uid: string) {
    return this.families.ensureFamilyForUser(uid);
  }
  findFamilyForUser(uid: string) {
    return this.families.findFamilyForUser(uid);
  }
  async ensureFamilyChild(input: { familyId: string; childId: string; userId: string; childProfile?: Record<string, unknown> }) {
    await this.families.ensureFamilyMembership(input.familyId, input.userId);
    await this.families.ensureChild(input.familyId, input.childId, input.childProfile, input.userId);
  }
  ownsChild(uid: string, childId: string) {
    return this.families.ownsChild(uid, childId);
  }
  async eraseChild(childId: string) {
    const before = this.events.length;
    this.events = this.events.filter((e) => e.childId !== childId);
    this.db.docs.delete(`children/${childId}`);
    return before - this.events.length;
  }
  childDoc(childId: string) {
    return this.db.docs.get(`children/${childId}`);
  }
  lastEvent() {
    return this.events[this.events.length - 1];
  }
}

// ── Harness (liveTurn.test.ts pattern) ───────────────────────────────────────

const stubModelProvider = {
  async *streamText() { yield ""; },
  generateJson: async () => ({}),
  async *generateJsonStream() { yield "{}"; },
} as unknown as ModelProvider;

const framework = loadFramework();

function buildApp(config: ArborConfig, memoryStore: MemoryStore, uid: string) {
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as any).user = { uid }; next(); });
  app.use(
    "/api",
    createApiRouter({
      config,
      modelProvider: stubModelProvider,
      memoryStore,
      shareStore: new LocalShareStore(),
      consentStore: new LocalConsentStore(),
      framework,
      entitlementStore,
      referralStore: createReferralStore(config, entitlementStore),
      counters: createCounterStore(config),
      consultStore: createConsultStore(config),
      adminMetrics: createAdminMetricsStore(config),
      waitlistStore: createWaitlistStore(config),
    }),
  );
  return app;
}

async function listen(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

const store = new TestOwnershipMemoryStore();
const servers: Server[] = [];
let owner = ""; // authenticated as uid "parent-1"
let attacker = ""; // authenticated as uid "attacker-1" — SAME store
let ownerFamilyId = "";

beforeAll(async () => {
  const config = createTestConfig();
  const a = await listen(buildApp(config, store, "parent-1"));
  const b = await listen(buildApp(config, store, "attacker-1"));
  servers.push(a.server, b.server);
  owner = a.baseUrl;
  attacker = b.baseUrl;
});

afterAll(async () => {
  await Promise.all(
    servers.map((s) => new Promise<void>((resolve, reject) => s.close((e) => (e ? reject(e) : resolve())))),
  );
});

const getJson = async (base: string, path: string) => {
  const res = await fetch(`${base}${path}`);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
};
const postJson = async (base: string, path: string, body: unknown, method = "POST") => {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
};

describe("OWN-1 — onboarding provisions the docs requireChildOwnership authorizes against", () => {
  it("a fresh authenticated uid 403s on the memory review read BEFORE provisioning (fail closed)", async () => {
    const { status } = await getJson(owner, "/api/memory/kid-1");
    expect(status).toBe(403);
  });

  it("POST /api/onboarding/family-child bootstraps family+membership+child from the uid, then the read is 200", async () => {
    const onboard = await postJson(owner, "/api/onboarding/family-child", {
      childId: "kid-1",
      childProfile: { name: "Kid One", age: 4 },
    });
    expect(onboard.status).toBe(200);
    expect(onboard.body.adapter).toBe("firestore");
    expect(onboard.body.userId).toBe("parent-1");
    ownerFamilyId = onboard.body.familyId;
    expect(ownerFamilyId).toBeTruthy();
    expect(ownerFamilyId).not.toBe("default-family");

    const read = await getJson(owner, "/api/memory/kid-1");
    expect(read.status).toBe(200);
    expect(Array.isArray(read.body.items)).toBe(true);
  });

  it("is idempotent: re-running onboarding resolves the SAME uid-derived family", async () => {
    const again = await postJson(owner, "/api/onboarding/family-child", { childId: "kid-1" });
    expect(again.status).toBe(200);
    expect(again.body.familyId).toBe(ownerFamilyId);
  });

  it("400s without a childId", async () => {
    const { status } = await postJson(owner, "/api/onboarding/family-child", { childProfile: { name: "X" } });
    expect(status).toBe(400);
  });
});

describe("OWN-1 — client-supplied familyId/userId are IGNORED (IDOR closed)", () => {
  it("a caller cannot graft a child into an arbitrary family or enrol another uid", async () => {
    const res = await postJson(owner, "/api/onboarding/family-child", {
      childId: "kid-2",
      familyId: "attacker-family",
      userId: "attacker-1",
      childProfile: { name: "Kid Two" },
    });
    expect(res.status).toBe(200);
    // The server derived the family from req.user, not the body.
    expect(res.body.familyId).toBe(ownerFamilyId);
    expect(res.body.userId).toBe("parent-1");
    // Nothing was written under the attacker-chosen ids.
    expect(store.db.docs.has("families/attacker-family/members/attacker-1")).toBe(false);
    expect(store.db.docs.has("families/attacker-family/members/parent-1")).toBe(false);
    // The child belongs to the owner's family; the attacker still 403s.
    expect((await getJson(owner, "/api/memory/kid-2")).status).toBe(200);
    expect((await getJson(attacker, "/api/memory/kid-2")).status).toBe(403);
  });
});

describe("OWN-1 — a child owned by another family cannot be claimed by posting its id", () => {
  it("the attacker gets 403, the child stays with its family, and nothing of the attacker's is written", async () => {
    const before = { ...store.childDoc("kid-1") };
    const claim = await postJson(attacker, "/api/onboarding/family-child", { childId: "kid-1", childProfile: { name: "Overwritten" } });
    expect(claim.status).toBe(403);
    expect(store.childDoc("kid-1")).toEqual(before);
    expect(store.childDoc("kid-1")?.familyId).toBe(ownerFamilyId);
    expect([...store.db.docs.keys()].some((p) => p.endsWith("/childRefs/kid-1") && !p.startsWith(`families/${ownerFamilyId}/`))).toBe(false);
    // Ownership-gated reads stay closed to the attacker and open to the owner.
    expect((await getJson(attacker, "/api/memory/kid-1")).status).toBe(403);
    expect((await getJson(owner, "/api/memory/kid-1")).status).toBe(200);
  });
  it("a memory append under another family never re-parents the child", async () => {
    await store.families.ensureChild("some-other-family", "kid-1");
    expect(store.childDoc("kid-1")?.familyId).toBe(ownerFamilyId);
  });
  it("a parent with a second family doc (concurrent first-login provisioning) keeps access to the first family's child", async () => {
    await store.families.ensureFamilyMembership("parent-1-second-family", "parent-1");
    expect(await store.families.ensureChild("parent-1-second-family", "kid-1")).toBe(false);
    expect(store.childDoc("kid-1")?.familyId).toBe(ownerFamilyId);
    expect(await store.ownsChild("parent-1", "kid-1")).toBe(true);
    expect((await getJson(owner, "/api/memory/kid-1")).status).toBe(200);
  });
});

describe("OWN-1 — 'default-family' backfill (existing accounts)", () => {
  /** A pre-fix account's child: the placeholder family, one ledger event, and its creator's own profile doc. */
  const seedLegacy = (childId: string, creator: string | null) => {
    store.db.write(`children/${childId}`, { childId, familyId: "default-family" }, undefined, PRE_CUTOFF);
    if (creator) store.db.write(`users/${creator}/children/${childId}`, { id: childId, name: "Kid Three" }, undefined, PRE_CUTOFF);
    (store as unknown as { events: MemoryLedgerEvent[] }).events.push({
      eventId: `evt-${childId}`, memoryId: `mem-${childId}`, familyId: "default-family", childId,
      eventType: "proposed", status: "pending", fact: "Sleeps better after a bath", source: "conversation",
      retention: "3 months", createdAt: new Date().toISOString(), actor: "system",
    });
  };

  it("another account posting a legacy child's id is refused and the child is unchanged", async () => {
    seedLegacy("kid-3", "parent-1");
    const before = { ...store.childDoc("kid-3") };
    // Its own profile doc for that id, written now, proves nothing.
    store.db.write("users/attacker-1/children/kid-3", { id: "kid-3", name: "Taken" });
    const claim = await postJson(attacker, "/api/onboarding/family-child", { childId: "kid-3", childProfile: { name: "Taken" } });
    expect(claim.status).toBe(403);
    expect(store.childDoc("kid-3")).toEqual(before);
    expect(store.childDoc("kid-3")?.familyId).toBe("default-family");
    expect((await getJson(attacker, "/api/memory/kid-3")).status).toBe(403);
    expect((await postJson(attacker, "/api/memory/kid-3/propose", { fact: "Injected" })).status).toBe(403);
  });

  it("its creator's onboarding re-parents it and its ledger events survive", async () => {
    // Its own id, seeded here: independent of whether the attacker test ran first.
    seedLegacy("kid-5", "parent-1");
    // Unowned → the review read fails closed, for the creator too, until the claim.
    expect((await getJson(owner, "/api/memory/kid-5")).status).toBe(403);
    const res = await postJson(owner, "/api/onboarding/family-child", { childId: "kid-5" });
    expect(res.status).toBe(200);
    expect(store.childDoc("kid-5")?.familyId).toBe(ownerFamilyId);

    // ownsChild flipped true; the ledger folds by childId, so events survive.
    const read = await getJson(owner, "/api/memory/kid-5");
    expect(read.status).toBe(200);
    expect(read.body.items.map((i: any) => i.memoryId)).toContain("mem-kid-5");
    expect((await getJson(attacker, "/api/memory/kid-5")).status).toBe(403);
  });

  it("no provenance: the child stays in the placeholder family, nobody owns it, nothing is lost", async () => {
    seedLegacy("kid-4", null);
    const claim = await postJson(owner, "/api/onboarding/family-child", { childId: "kid-4" });
    expect(claim.status).toBe(403);
    expect(store.childDoc("kid-4")?.familyId).toBe("default-family");
    expect((await getJson(owner, "/api/memory/kid-4")).status).toBe(403);
    expect((await store.listEvents("kid-4")).length).toBe(1);
  });
});

describe("OWN-1 — memory appends derive familyId from the uid, never the body", () => {
  it("POST /memory/:childId/propose stamps the uid-derived familyId over a client-supplied one", async () => {
    const res = await postJson(owner, "/api/memory/kid-1/propose", {
      fact: "Loves the red truck",
      familyId: "attacker-family",
    });
    expect(res.status).toBe(200);
    expect(store.lastEvent().familyId).toBe(ownerFamilyId);
    expect(store.lastEvent().familyId).not.toBe("attacker-family");
  });
});

describe("OWN-1 — PATCH /memory/:memoryId enforces ownership via the ledger", () => {
  it("a non-owner 403s, the owner transitions, an unknown memoryId 404s", async () => {
    const items = (await getJson(owner, "/api/memory/kid-1")).body.items as { memoryId: string }[];
    expect(items.length).toBeGreaterThan(0);
    const memoryId = items[0].memoryId;

    const denied = await postJson(attacker, `/api/memory/${memoryId}`, { status: "approved" }, "PATCH");
    expect(denied.status).toBe(403);

    const approved = await postJson(owner, `/api/memory/${memoryId}`, { status: "approved" }, "PATCH");
    expect(approved.status).toBe(200);
    expect(approved.body.item?.status).toBe("approved");

    const missing = await postJson(owner, "/api/memory/no-such-memory", { status: "approved" }, "PATCH");
    expect(missing.status).toBe(404);
  });
});

describe("B-DATA-15 — new child ids are issued by the server, already owned", () => {
  it("POST /api/onboarding/child-id returns a fresh random id the caller's family already owns", async () => {
    const one = await postJson(owner, "/api/onboarding/child-id", {});
    const two = await postJson(owner, "/api/onboarding/child-id", { childId: "client-chosen" });
    expect(one.status).toBe(200);
    expect(one.body.childId).toMatch(/^child-[0-9a-f-]{36}$/);
    expect(two.body.childId).not.toBe(one.body.childId);
    expect(two.body.childId).not.toBe("client-chosen");
    expect(store.childDoc(one.body.childId)?.familyId).toBe(ownerFamilyId);
    // The parent's own provisioning call for that id is a no-op success…
    expect((await postJson(owner, "/api/onboarding/family-child", { childId: one.body.childId })).status).toBe(200);
    expect((await getJson(owner, `/api/memory/${one.body.childId}`)).status).toBe(200);
  });

  it("another account can neither claim an issued id nor write to its ledger", async () => {
    const { body } = await postJson(owner, "/api/onboarding/child-id", {});
    const claim = await postJson(attacker, "/api/onboarding/family-child", { childId: body.childId, childProfile: { name: "Taken" } });
    expect(claim.status).toBe(403);
    expect(store.childDoc(body.childId)?.familyId).toBe(ownerFamilyId);
    expect((await postJson(attacker, `/api/memory/${body.childId}/propose`, { fact: "Injected" })).status).toBe(403);
  });
});

// B-AIOPS-01 regression (4-11 Nov 2026): the cost middleware called this
// class-based store's lookup detached, `this.families` was undefined, and every
// paid route answered 500 before its own handler ran. The paid routes must
// reach their handlers with the production-shaped store.
describe("paid routes reach their handlers with the class-based family store", () => {
  it("POST /api/chat answers its own validation, not a cost-middleware 500", async () => {
    const res = await postJson(owner, "/api/chat", { childId: "kid-1", childProfile: { id: "kid-other" }, message: "Hello" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Child context does not match.");
  });

  it("POST /api/tts reaches the route (unconfigured here: 503, never 500)", async () => {
    const res = await postJson(owner, "/api/tts", { text: "Hello", language: "en" });
    expect(res.status).toBe(503);
  });
});
