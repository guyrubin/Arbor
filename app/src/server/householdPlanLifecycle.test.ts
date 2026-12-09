/**
 * H05 S2/S3 — the household plan's server lifecycle (server/householdPlanLifecycle.ts) on a
 * path-keyed fake of the Admin SDK: the child erase (erase record merged in a transaction,
 * household rewritten, old rows deleted; idempotent), and an adult leaving on revoke, on their
 * own account deletion and on a child's erase. Synthetic ids only.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase-admin/firestore", () => ({ FieldValue: { serverTimestamp: () => ({ __server: true }) }, getFirestore: vi.fn() }));

import { findPlanDate } from "./householdPlan";
import { FirestoreHouseholdPlanLifecycle, adultsLeaving, departingAdultOf, ownerOfPlanPath, removeAdultsOrQueue, runHouseholdSweeps, unbackedAdult, ADULT_SWEEPS_COLLECTION, SWEEP_ALERT_ATTEMPTS, SWEEP_CURSOR_DOC, SWEEP_GRACE_MS } from "./householdPlanLifecycle";
import { logger } from "./logger";
import { createDate, departedKey, parseDeparted, setUsualWeek, withoutDeparted, type FamilyPlanDate } from "../lib/familyPlan/model";
import type { ShareGrant } from "../sharing/shares";

const docs = new Map<string, Record<string, unknown>>();
let failWrites = false;
let autoId = 0;
const parentOf = (p: string) => p.split("/").slice(0, -1).join("/");
const ref = (path: string): any => ({
  path, id: path.split("/").at(-1),
  collection: (sub: string) => col(`${path}/${sub}`),
  get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
  set: async (d: Record<string, unknown>, o?: { merge?: boolean }) => { if (failWrites) throw new Error("synthetic write failure"); docs.set(path, o?.merge ? { ...(docs.get(path) ?? {}), ...d } : d); },
  update: async (d: Record<string, unknown>) => {
    if (failWrites) throw new Error("synthetic write failure");
    if (!docs.has(path)) throw Object.assign(new Error(`5 NOT_FOUND: No document to update: ${path}`), { code: 5 });
    docs.set(path, { ...docs.get(path)!, ...d });
  },
  delete: async () => { docs.delete(path); },
});
type Filter = (d: Record<string, unknown>) => boolean;
const ops: Record<string, (a: any, b: any) => boolean> = { "==": (a, b) => a === b, "<": (a, b) => a != null && a < b, "<=": (a, b) => a != null && a <= b, ">=": (a, b) => a != null && a >= b };
type Q = { lim: number; filters: Filter[]; order?: string; after?: string };
const col = (path: string, q: Q = { lim: Infinity, filters: [] }): any => ({
  doc: (id?: string) => ref(`${path}/${id ?? `auto-${++autoId}`}`),
  limit: (n: number) => col(path, { ...q, lim: n }),
  orderBy: (field: string) => col(path, { ...q, order: field }),
  startAfter: (snap: { ref: { path: string } }) => col(path, { ...q, after: snap.ref.path }),
  where: (field: string, op: string, value: unknown) => col(path, { ...q, filters: [...q.filters, (d) => ops[op](d[field], value)] }),
  get: async () => {
    const key = (p: string) => `${q.order ? String(docs.get(p)![q.order]) : ""}|${p}`;
    let hits = [...docs.keys()].filter((p) => parentOf(p) === path && q.filters.every((f) => f(docs.get(p)!))).sort((a, b) => (key(a) < key(b) ? -1 : 1));
    if (q.after) { const cut = key(q.after); hits = hits.filter((p) => key(p) > cut); }
    return { docs: hits.slice(0, q.lim).map((p) => ({ id: p.split("/").at(-1), ref: ref(p), data: () => docs.get(p) })) };
  },
});
const db: any = {
  collection: (p: string) => col(p),
  doc: ref,
  runTransaction: async (fn: (tx: any) => Promise<unknown>) => fn({
    get: (r: any) => r.get(),
    set: (r: any, d: Record<string, unknown>) => { if (failWrites) throw new Error("synthetic write failure"); docs.set(r.path, d); },
    delete: (r: any) => { docs.delete(r.path); },
  }),
};

const ISO = "2026-12-01T09:00:00.000Z";
const OWNER = "synthetic-owner";
const CO = "synthetic-co";
const date = (id: string, extra: Partial<FamilyPlanDate> = {}) => {
  const { id: _id, ...row } = { ...createDate({ id, kind: "event", title: "Synthetic date", date: "2020-12-10", origin: "manual" }, OWNER, ISO), ...extra };
  return row as unknown as Record<string, unknown>;
};
const home = `users/${OWNER}/householdPlanDates`;
const grant = (id: string, childId: string, extra: Partial<ShareGrant> = {}): ShareGrant => ({
  id, ownerUid: OWNER, ownerEmail: null, childId, childName: null, recipientEmail: "co@example.test", role: "co_parent", scopes: [],
  createdAt: ISO, expiresAt: null, revokedAt: null, accessMode: "family_workspace", recipientUid: CO, acceptedAt: ISO, ...extra,
});

beforeEach(() => { docs.clear(); failWrites = false; });

describe("H05 S2 · the server child erase", () => {
  it("records the erase in a merged transaction: a sibling's pending entry survives, the shape is the client's", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    docs.set(`users/${OWNER}/scopeMigrations/erased`, { children: { "kid-old": ISO }, at: ISO });
    await new FirestoreHouseholdPlanLifecycle(db).recordChildErase(OWNER, "kid-a");
    expect(docs.get(`users/${OWNER}/scopeMigrations/erased`)).toEqual({ children: { "kid-old": ISO, "kid-a": { __server: true } }, at: { __server: true } });
  });

  it("a shared date loses only the child, a child-only date goes, a family date stays, old rows are deleted; twice is a no-op", async () => {
    docs.set(`${home}/shared`, date("shared", { childIds: ["kid-a", "kid-b"] }));
    docs.set(`${home}/only`, date("only", { childIds: ["kid-a"] }));
    docs.set(`${home}/family`, date("family", { childIds: [] }));
    docs.set(`${home}/sib`, date("sib", { childIds: ["kid-b"] }));
    docs.set(`users/${OWNER}/children/kid-a/familyPlanDates/o1`, date("o1"));
    docs.set(`users/${OWNER}/children/kid-b/familyPlanDates/o2`, date("o2"));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    expect(await life.eraseChild(OWNER, "kid-a")).toEqual({ householdPlanDates: 2, legacyPlanDates: 1 });
    expect(docs.get(`${home}/shared`)?.childIds).toEqual(["kid-b"]);
    expect(docs.has(`${home}/only`)).toBe(false);
    expect(docs.has(`${home}/family`) && docs.has(`${home}/sib`)).toBe(true);
    expect(docs.has(`users/${OWNER}/children/kid-a/familyPlanDates/o1`)).toBe(false);
    expect(docs.has(`users/${OWNER}/children/kid-b/familyPlanDates/o2`)).toBe(true);
    expect(await life.eraseChild(OWNER, "kid-a")).toEqual({ householdPlanDates: 0, legacyPlanDates: 0 });
  });

  it("once the child is in the erase record, a server writer's lookup never brings their date back (the race with a co-parent or carer write)", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    // Not yet carried and not yet deleted: the erase is between 1a and the old rows' deletion.
    docs.set(`users/${OWNER}/children/kid-a/familyPlanDates/o1`, date("o1"));
    docs.set(`${home}/shared`, date("shared", { childIds: ["kid-a", "kid-b"] }));
    docs.set(`${home}/only`, date("only", { childIds: ["kid-a"] }));
    expect((await findPlanDate(db, OWNER, ["kid-a"], "o1")).item?.childIds).toEqual(["kid-a"]);
    // Step 1a's record (stored with the server's time; the fake's serverTimestamp is not one).
    docs.set(`users/${OWNER}/scopeMigrations/erased`, { children: { "kid-a": ISO }, at: ISO });
    const inTx = (id: string) => db.runTransaction((tx: any) => findPlanDate(db, OWNER, ["kid-a", "kid-b"], id, tx));
    expect((await inTx("o1")).item).toBeNull();
    expect((await inTx("only")).item).toBeNull();
    expect((await inTx("shared")).item?.childIds).toEqual(["kid-b"]);
  });
});

describe("H05 S3 · an adult leaves the household plan", () => {
  it("the household and the old per-child rows forget the adult; the role stays; the usual week loses their line", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g1" } }));
    docs.set(`${home}/usual-week`, setUsualWeek(setUsualWeek(null, OWNER, "Mornings", OWNER, ISO), CO, "Thursdays", OWNER, ISO) as unknown as Record<string, unknown>);
    docs.set(`users/${OWNER}/children/kid-a/familyPlanDates/d2`, date("d2", { request: { toUid: CO, toEmail: "co@example.test", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "declined" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    expect(await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g1"] })).toBe(3);
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect((docs.get(`${home}/usual-week`) as { usual: Record<string, string> }).usual).toEqual({ [OWNER]: "Mornings" });
    expect(JSON.stringify([...docs.values()])).not.toMatch(/synthetic-co|co@example/);
    expect(await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g1"] })).toBe(0);
    // The departed record holds one-way keys only.
    const record = docs.get(`users/${OWNER}/scopeMigrations/departed`);
    expect(Object.keys(parseDeparted(record)).sort()).toEqual([departedKey("g", "g1"), departedKey("u", CO)].sort());
    expect(JSON.stringify(record)).not.toMatch(/synthetic-co|"g1"/);
  });

  it("an open date ahead that the adult held is open again (nobody yet)", async () => {
    docs.set(`${home}/ahead`, date("ahead", { date: "2099-01-10", holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g1" } }));
    await new FirestoreHouseholdPlanLifecycle(db).removeAdult(OWNER, { uids: [CO], grantIds: ["g1"] });
    expect(docs.get(`${home}/ahead`)?.holder).toBeNull();
    expect((docs.get(`${home}/ahead`)?.history as Array<{ kind: string }>).at(-1)?.kind).toBe("left");
  });

  it("a co-parent who accepts a new grant is taken off the departed record", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g1"] });
    await life.readmitAdult(OWNER, CO);
    expect(Object.keys(parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`)))).toEqual([departedKey("g", "g1")]);
  });

  it("revoke: only the LAST live grant to the adult takes them off (two children: revoking one clears nothing)", () => {
    const a = grant("g1", "kid-a");
    const b = grant("g2", "kid-b");
    expect(adultsLeaving([{ ...a, revokedAt: ISO }], [{ ...a, revokedAt: ISO }, b])).toEqual([]);
    expect(adultsLeaving([{ ...b, revokedAt: ISO }], [{ ...a, revokedAt: ISO }, { ...b, revokedAt: ISO }])).toEqual([{ uids: [CO], grantIds: ["g2", "g1"] }]);
  });

  it("a carer grant is its own adult (carer:<grantId>); viewer and professional grants name nobody in the plan", () => {
    const c = grant("gc", "kid-a", { role: "carer", recipientUid: "carer-account" });
    expect(adultsLeaving([c], [c])).toEqual([{ uids: ["carer:gc"], grantIds: ["gc"] }]);
    expect(adultsLeaving([grant("gv", "kid-a", { role: "viewer" })], [])).toEqual([]);
    expect(departingAdultOf([grant("g1", "kid-a"), c])).toEqual({ uids: [CO, "carer:gc"], grantIds: ["g1", "gc"] });
  });

  it("a failed rewrite is queued (never thrown) and a later run finishes it and drops the record", async () => {
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", email: "co@example.test" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    const failing = { ...life, removeAdult: async () => { throw new Error("synthetic"); }, queueAdultSweep: life.queueAdultSweep.bind(life) } as unknown as FirestoreHouseholdPlanLifecycle;
    expect(await removeAdultsOrQueue(failing, OWNER, [{ uids: [CO] }])).toEqual({ rewritten: 0, queued: 1 });
    expect([...docs.keys()].filter((p) => p.startsWith(`${ADULT_SWEEPS_COLLECTION}/`))).toHaveLength(1);
    // Left alone within the grace (the revoke that queued it may still be running it), then done.
    expect(await life.runQueuedSweeps()).toEqual({ done: 0, failed: 0 });
    expect(await life.runQueuedSweeps(20, Date.now() + SWEEP_GRACE_MS + 1)).toEqual({ done: 1, failed: 0 });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect([...docs.keys()].filter((p) => p.startsWith(`${ADULT_SWEEPS_COLLECTION}/`))).toHaveLength(0);
  });

  it("an owner whose account was deleted with a removal queued: the run drops the record and writes nothing under users/{owner}", async () => {
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g1" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.queueAdultSweep(OWNER, { uids: [CO], grantIds: ["g1"] });
    // Account deletion's userTree: the owner's whole tree goes.
    for (const p of [...docs.keys()]) if (p.startsWith(`users/${OWNER}/`)) docs.delete(p);
    expect(await life.runQueuedSweeps(20, Date.now() + SWEEP_GRACE_MS + 1)).toEqual({ done: 1, failed: 0 });
    expect([...docs.keys()].filter((p) => p === `users/${OWNER}` || p.startsWith(`users/${OWNER}/`))).toEqual([]);
    expect([...docs.keys()].filter((p) => p.startsWith(`${ADULT_SWEEPS_COLLECTION}/`))).toHaveLength(0);
  });

  it("a queued sweep spares an adult invited again and accepted since (their uid), still clearing the old grant's rows", async () => {
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g-old" } }));
    docs.set(`shares/g-new`, grant("g-new", "kid-a") as unknown as Record<string, unknown>);
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.queueAdultSweep(OWNER, { uids: [CO], grantIds: ["g-old"] });
    expect(await life.runQueuedSweeps(20, Date.now() + SWEEP_GRACE_MS + 1)).toEqual({ done: 1, failed: 0 });
    // Matched by the old grant id, so the date still loses them; the uid is not recorded departed.
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(Object.keys(parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`)))).toEqual([departedKey("g", "g-old")]);
  });

  it("expiry: a co-parent grant past its end date and a carer whose task ended take their adult off; a carer whose date moved later stays; each grant is swept once", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g-co" } }));
    docs.set(`${home}/c1`, date("c1", { date: "2026-12-01", holder: { uid: "carer:g-c1", role: "carer", grantId: "g-c1" } }));
    docs.set(`${home}/c2`, date("c2", { date: "2099-01-10", holder: { uid: "carer:g-c2", role: "carer", grantId: "g-c2" } }));
    docs.set(`shares/g-co`, grant("g-co", "kid-a", { expiresAt: "2026-12-07T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    // Ended by the carer ("Picked up": revoked in their own transaction), end date passed.
    docs.set(`shares/g-c1`, grant("g-c1", "kid-a", { role: "carer", recipientUid: "carer-account", taskId: "c1", expiresAt: "2026-12-03T00:00:00.000Z", revokedAt: "2026-12-01T18:00:00.000Z" }) as unknown as Record<string, unknown>);
    // Stored end passed, but the owner moved the date later: the live end is ahead.
    docs.set(`shares/g-c2`, grant("g-c2", "kid-a", { role: "carer", recipientUid: "carer-account-2", taskId: "c2", createdAt: "2026-12-06T00:00:00.000Z", expiresAt: "2026-12-07T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    const life = new FirestoreHouseholdPlanLifecycle(db);
    expect(await life.sweepExpiredGrants(now)).toEqual({ grants: 3, adults: 2, queued: 0, deferred: 1, partial: false });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(docs.get(`${home}/c1`)?.holder).toEqual({ uid: "", role: "carer" });
    expect(docs.get(`${home}/c2`)?.holder).toMatchObject({ uid: "carer:g-c2" });
    expect(docs.get(`shares/g-co`)?.householdSweptAt).toBeTruthy();
    // The moved carer is queued for their live end (two days after the moved date, capped 30 days from the ask).
    const deferred = [...docs.entries()].filter(([k]) => k.startsWith(`${ADULT_SWEEPS_COLLECTION}/`)).map(([, v]) => v);
    expect(deferred).toEqual([expect.objectContaining({ ownerUid: OWNER, uids: ["carer:g-c2"], grantIds: ["g-c2"], nextAt: "2027-01-05T00:00:00.000Z", attempts: 0 })]);
    expect(await life.sweepExpiredGrants(now)).toEqual({ grants: 0, adults: 0, queued: 0, deferred: 0, partial: false });
    // Not due before its live end; at it, the carer comes off.
    expect(await life.runQueuedSweeps(20, now)).toEqual({ done: 0, failed: 0 });
    expect(await life.runQueuedSweeps(20, Date.parse("2027-01-05T00:00:00.001Z"))).toEqual({ done: 1, failed: 0 });
    // Still an open date ahead (in the fixture): open again, nobody yet; the carer named nowhere.
    expect(docs.get(`${home}/c2`)?.holder).toBeNull();
    expect(JSON.stringify(docs.get(`${home}/c2`))).not.toMatch(/g-c2/);
  });

  it("a queued sweep spares a grant that is still live (its revoke failed after queueing): holder kept, no grant key recorded", async () => {
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g1" } }));
    docs.set(`shares/g1`, grant("g1", "kid-a") as unknown as Record<string, unknown>);
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.queueAdultSweep(OWNER, { uids: [CO], grantIds: ["g1"] });
    expect(await life.runQueuedSweeps(20, Date.now() + SWEEP_GRACE_MS + 1)).toEqual({ done: 1, failed: 0 });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: CO, role: "co_parent", email: "co@example.test", grantId: "g1" });
    expect(docs.has(`users/${OWNER}/scopeMigrations/departed`)).toBe(false);
    expect([...docs.keys()].filter((p) => p.startsWith(`${ADULT_SWEEPS_COLLECTION}/`))).toHaveLength(0);
  });

  it("expiry: 200 grants already swept in the window never crowd out a newer expired one (paged)", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    for (let i = 0; i < 200; i += 1) {
      const id = `g-old-${String(i).padStart(3, "0")}`;
      docs.set(`shares/${id}`, { ...grant(id, "kid-a", { recipientUid: `synthetic-other-${i}`, expiresAt: "2026-11-01T00:00:00.000Z" }), householdSweptAt: "2026-11-02T00:00:00.000Z" } as unknown as Record<string, unknown>);
    }
    docs.set(`shares/g-new`, grant("g-new", "kid-a", { expiresAt: "2026-12-07T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g-new" } }));
    expect(await new FirestoreHouseholdPlanLifecycle(db).sweepExpiredGrants(now)).toMatchObject({ grants: 1, adults: 1 });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
  });

  it("revoked grants are swept too: two revokes at once that each saw the other live still take the adult off", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    docs.set(`shares/g-a`, grant("g-a", "kid-a", { revokedAt: "2026-12-08T10:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`shares/g-b`, grant("g-b", "kid-b", { revokedAt: "2026-12-08T10:00:00.001Z" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-b" } }));
    expect(await new FirestoreHouseholdPlanLifecycle(db).sweepExpiredGrants(now)).toEqual({ grants: 2, adults: 1, queued: 0, deferred: 0, partial: false });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(docs.get(`shares/g-a`)?.householdSweptAt && docs.get(`shares/g-b`)?.householdSweptAt).toBeTruthy();
  });

  it("backfill: an adult whose grants all ended long ago comes off; a live co-parent stays; a dry run writes nothing", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    docs.set(`shares/g-gone`, grant("g-gone", "kid-a", { revokedAt: "2025-01-01T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`shares/g-live`, grant("g-live", "kid-a", { recipientUid: "synthetic-live", recipientEmail: "live@example.test" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-gone" } }));
    docs.set(`${home}/d2`, date("d2", { holder: { uid: "synthetic-live", role: "co_parent", email: "live@example.test", grantId: "g-live" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    expect(await life.reconcileOwner(OWNER, now, true)).toEqual({ adults: 1, rewritten: 0 });
    expect(docs.get(`${home}/d1`)?.holder).toMatchObject({ uid: CO });
    expect(await life.reconcileOwner(OWNER, now)).toEqual({ adults: 1, rewritten: 1 });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(docs.get(`${home}/d2`)?.holder).toMatchObject({ uid: "synthetic-live" });
  });

  it("backfill: an adult whose grant records are already deleted (account deleted, child erased before H05) comes off from the rows alone", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    const GONE = "synthetic-gone";
    const BACK = "synthetic-back";
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    // No share doc names GONE any more. BACK was re-invited: their old grant's doc is gone, the new one is live.
    docs.set(`shares/g-back-new`, grant("g-back-new", "kid-a", { recipientUid: BACK, recipientEmail: "back@example.test" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", {
      holder: { uid: GONE, role: "co_parent", email: "gone@example.test", grantId: "g-gone" },
      history: [{ at: ISO, kind: "took", by: GONE }, { at: ISO, kind: "asked", by: OWNER, who: GONE }],
    }));
    docs.set(`${home}/d2`, date("d2", { request: { toUid: GONE, toEmail: "gone@example.test", grantId: "g-gone", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "asked" } }));
    docs.set(`${home}/d3`, date("d3", { holder: { uid: BACK, role: "co_parent", email: "back@example.test", grantId: "g-back-old" } }));
    docs.set(`${home}/usual-week`, setUsualWeek(setUsualWeek(setUsualWeek(null, OWNER, "Mornings", OWNER, ISO), GONE, "Thursdays", OWNER, ISO), BACK, "Fridays", OWNER, ISO) as unknown as Record<string, unknown>);
    docs.set(`users/${OWNER}/children/kid-a/familyPlanDates/o1`, date("o1", { holder: { uid: GONE, role: "co_parent", email: "gone@example.test", grantId: "g-gone" } }));
    docs.set(`users/${OWNER}/children/kid-a/familyPlanDates/usual-week`, setUsualWeek(null, GONE, "Weekends", GONE, ISO) as unknown as Record<string, unknown>);
    const life = new FirestoreHouseholdPlanLifecycle(db);
    expect(await life.reconcileOwner(OWNER, now, true)).toEqual({ adults: 1, rewritten: 0 });
    expect(JSON.stringify([...docs.values()])).toMatch(/synthetic-gone/);
    expect((await life.reconcileOwner(OWNER, now)).adults).toBe(1);
    const rows = JSON.stringify([...docs.entries()].filter(([k]) => !k.startsWith("shares/")));
    expect(rows).not.toMatch(/synthetic-gone|gone@example|g-gone|Thursdays|Weekends/);
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(docs.get(`${home}/d2`)?.request).toMatchObject({ toUid: "", status: "closed" });
    // The re-invited adult keeps their rows, their old grant id included, and their line.
    expect(docs.get(`${home}/d3`)?.holder).toEqual({ uid: BACK, role: "co_parent", email: "back@example.test", grantId: "g-back-old" });
    expect((docs.get(`${home}/usual-week`) as { usual: Record<string, string> }).usual).toEqual({ [OWNER]: "Mornings", [BACK]: "Fridays" });
    // Idempotent.
    expect(await life.reconcileOwner(OWNER, now)).toEqual({ adults: 0, rewritten: 0 });
  });

  it("an owner with no grant left at all is still reconciled from the rows", async () => {
    docs.set(`${home}/d1`, date("d1", { holder: { uid: "synthetic-gone", role: "carer", grantId: "g-c" } }));
    docs.set(`${home}/d2`, date("d2", { holder: { uid: "carer:g-c2", role: "carer", grantId: "g-c2" } }));
    expect(await new FirestoreHouseholdPlanLifecycle(db).reconcileOwner(OWNER, Date.parse("2026-12-08T12:00:00.000Z"))).toEqual({ adults: 2, rewritten: 2 });
    expect(JSON.stringify([...docs.values()])).not.toMatch(/synthetic-gone|g-c/);
  });

  it("unbackedAdult: the owner, the former-adult mark and live adults are never named; a grant id paired with a live uid is spared", () => {
    const rows = [
      date("a", { holder: { uid: "u-live", role: "co_parent", grantId: "g-old" }, request: { toUid: "u-dead", grantId: "g-dead", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "declined" } }),
      date("b", { holder: { uid: "", role: "co_parent" }, history: [{ at: ISO, kind: "took", by: "carer:g-live" }] }),
    ];
    expect(unbackedAdult(rows, OWNER, new Set(["u-live", "carer:g-live"]), new Set(["g-live"]))).toEqual({ uids: ["u-dead"], grantIds: ["g-dead"] });
  });

  it("ownerOfPlanPath: household and old per-child plan rows only", () => {
    expect(ownerOfPlanPath(`users/${OWNER}/householdPlanDates/d1`)).toBe(OWNER);
    expect(ownerOfPlanPath(`users/${OWNER}/children/kid-a/familyPlanDates/d1`)).toBe(OWNER);
    expect(ownerOfPlanPath(`elsewhere/${OWNER}/householdPlanDates/d1`)).toBeNull();
    expect(ownerOfPlanPath(`users/${OWNER}/children/kid-a/other/x/familyPlanDates/d1`)).toBeNull();
  });

  it("adultsLeaving keys a grant whose stored email is missing or not a string by its own id (never throws)", () => {
    const odd = grant("g-odd", "kid-a", { recipientUid: null, recipientEmail: 42 as unknown as string });
    const none = grant("g-none", "kid-a", { recipientUid: null, recipientEmail: null as unknown as string });
    expect(adultsLeaving([{ ...odd, revokedAt: ISO }], [odd, none])).toEqual([{ uids: [], grantIds: ["g-odd"] }]);
  });

  it("a queue that cannot be written throws (the caller keeps the grants for a retry)", async () => {
    const life = new FirestoreHouseholdPlanLifecycle(db);
    failWrites = true;
    const failing = { removeAdult: async () => { throw new Error("synthetic"); }, queueAdultSweep: life.queueAdultSweep.bind(life) } as never;
    await expect(removeAdultsOrQueue(failing, OWNER, [{ uids: [CO] }])).rejects.toThrow(/synthetic write failure/);
  });

});

describe("H05 S3 · review 5: queue, cursor, races", () => {
  const sweeps = () => [...docs.entries()].filter(([k]) => k.startsWith(`${ADULT_SWEEPS_COLLECTION}/`));

  it("the queue runs due records oldest first; failing records are pushed back (attempts, backoff) and never starve a good one; repeated failure logs an error", async () => {
    const errors = vi.spyOn(logger, "error").mockImplementation(() => undefined);
    class Failing extends FirestoreHouseholdPlanLifecycle {
      override async removeAdult(owner: string, adult: { uids: readonly string[]; grantIds?: readonly string[] }, opts?: object) {
        if (owner === "synthetic-bad-owner") throw new Error("synthetic rewrite failure");
        return super.removeAdult(owner, adult, opts);
      }
    }
    const life = new Failing(db);
    for (let i = 0; i < 20; i += 1) docs.set(`${ADULT_SWEEPS_COLLECTION}/bad-${i}`, { ownerUid: "synthetic-bad-owner", uids: [`u-${i}`], grantIds: [], queuedAt: ISO, nextAt: `2026-12-01T00:00:${String(i).padStart(2, "0")}.000Z`, attempts: 0 });
    docs.set(`${ADULT_SWEEPS_COLLECTION}/good`, { ownerUid: OWNER, uids: [CO], grantIds: [], queuedAt: ISO, nextAt: "2026-12-01T00:01:00.000Z", attempts: 0 });
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent" } }));
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    expect(await life.runQueuedSweeps(20, now)).toEqual({ done: 0, failed: 20 });
    expect(docs.get(`${ADULT_SWEEPS_COLLECTION}/bad-0`)).toMatchObject({ attempts: 1, nextAt: new Date(now + 15 * 60_000).toISOString() });
    // The next run (same clock): the failed records wait their backoff, the good one runs.
    expect(await life.runQueuedSweeps(20, now)).toEqual({ done: 1, failed: 0 });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(errors).not.toHaveBeenCalled();
    docs.set(`${ADULT_SWEEPS_COLLECTION}/bad-0`, { ...docs.get(`${ADULT_SWEEPS_COLLECTION}/bad-0`)!, attempts: SWEEP_ALERT_ATTEMPTS - 1, nextAt: ISO });
    await life.runQueuedSweeps(1, now);
    expect(errors).toHaveBeenCalledWith("Household adult sweep keeps failing", undefined, expect.objectContaining({ sweepId: "bad-0", attempts: SWEEP_ALERT_ATTEMPTS }));
    errors.mockRestore();
  });

  it("the expiry sweep keeps a cursor: a later run reads only what ended since; a run out of time stops, keeps the cursor and resumes", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    docs.set(`shares/g1`, grant("g1", "kid-a", { expiresAt: "2026-12-05T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g1" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    // Out of time before the first page: nothing handled, nothing moved.
    expect(await life.sweepExpiredGrants(now, 200, 0)).toMatchObject({ grants: 0, partial: true });
    expect(docs.has(SWEEP_CURSOR_DOC)).toBe(false);
    expect(await life.sweepExpiredGrants(now)).toMatchObject({ grants: 1, partial: false });
    expect(docs.get(SWEEP_CURSOR_DOC)).toMatchObject({ expiresAt: "2026-12-05T00:00:00.000Z" });
    // Cost stays per run, not per window: an end date stored BEFORE the cursor after the cursor passed it
    // (no writer does this today) is not read again; scripts/household-plan-backfill.mts covers any such grant.
    docs.set(`shares/g-old`, grant("g-old", "kid-b", { recipientUid: "synthetic-other", expiresAt: "2026-12-04T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`shares/g2`, grant("g2", "kid-b", { recipientUid: "synthetic-later", expiresAt: "2026-12-07T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    expect(await life.sweepExpiredGrants(now)).toMatchObject({ grants: 1 });
    expect(docs.get(`shares/g2`)?.householdSweptAt).toBeTruthy();
    expect(docs.get(`shares/g-old`)?.householdSweptAt).toBeUndefined();
  });

  it("marking a grant swept never recreates one deleted meanwhile (a child erase or account deletion)", async () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    docs.set(`shares/g1`, grant("g1", "kid-a", { revokedAt: "2026-12-08T10:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g1" } }));
    class Erasing extends FirestoreHouseholdPlanLifecycle {
      override async removeAdult(owner: string, adult: { uids: readonly string[]; grantIds?: readonly string[] }, opts?: object) {
        docs.delete("shares/g1"); // the erase deletes the grant while the removal runs
        return super.removeAdult(owner, adult, opts);
      }
    }
    expect(await new Erasing(db).sweepExpiredGrants(now)).toMatchObject({ grants: 1 });
    expect(docs.has("shares/g1")).toBe(false);
  });

  it("a removal spares a co-parent who holds a live CO-PARENT grant (read in the record's transaction); a live carer grant never keeps their uid (as adultsLeaving)", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g-old" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    // CO also holds a live carer ask: not a co-parent grant, so the uid still goes.
    docs.set(`shares/g-carer`, grant("g-carer", "kid-a", { role: "carer", recipientUid: CO }) as unknown as Record<string, unknown>);
    await life.queueAdultSweep(OWNER, { uids: [CO], grantIds: ["g-old"] });
    expect(await life.runQueuedSweeps(20, Date.now() + SWEEP_GRACE_MS + 1)).toEqual({ done: 1, failed: 0 });
    expect(Object.keys(parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`))).sort()).toEqual([departedKey("g", "g-old"), departedKey("u", CO)].sort());
    // Accepted again on a co-parent grant: a removal decided before the accept keeps the uid.
    docs.delete(`users/${OWNER}/scopeMigrations/departed`);
    docs.set(`shares/g-new`, grant("g-new", "kid-a") as unknown as Record<string, unknown>);
    await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g-old"] }, { spareLive: true });
    expect(Object.keys(parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`)))).toEqual([departedKey("g", "g-old")]);
    // Without spareLive (account deletion, a child's erase) the adult goes even while a grant is live.
    await life.removeAdult(OWNER, { uids: [CO] });
    expect(Object.keys(parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`)))).toContain(departedKey("u", CO));
    expect(sweeps()).toHaveLength(0);
  });

  it("a server writer's lookup applies the departed record (a late answer cannot put a removed adult back), sparing the live adult writing", async () => {
    docs.set(`users/${OWNER}/scopeMigrations/departed`, { adults: { [departedKey("u", CO)]: ISO, [departedKey("u", "synthetic-writer")]: ISO }, at: ISO });
    docs.set(`${home}/d1`, date("d1", {
      holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g1" },
      history: [{ at: ISO, kind: "took", by: CO }, { at: ISO, kind: "took", by: "synthetic-writer" }],
    }));
    const found = await db.runTransaction((tx: any) => findPlanDate(db, OWNER, [], "d1", tx, { uids: ["synthetic-writer"], grantIds: ["g-w"] }));
    expect(found.item?.holder).toEqual({ uid: "", role: "co_parent" });
    expect(found.item?.history).toEqual([{ at: ISO, kind: "took", byRole: "co_parent" }, { at: ISO, kind: "took", by: "synthetic-writer" }]);
  });

  it("runHouseholdSweeps never throws and stops waiting at its budget (the alerts response is never held)", async () => {
    const errors = vi.spyOn(logger, "error").mockImplementation(() => undefined);
    const never = new Promise<never>(() => undefined);
    const stub = { sweepExpiredGrants: () => never, runQueuedSweeps: () => never } as never;
    const t = Date.now();
    await runHouseholdSweeps(stub, "req", 20, 10);
    expect(Date.now() - t).toBeLessThan(1000);
    const throwing = { sweepExpiredGrants: async () => { throw new Error("x"); }, runQueuedSweeps: async () => { throw new Error("y"); } } as never;
    await expect(runHouseholdSweeps(throwing, "req", 20, 10)).resolves.toBeUndefined();
    errors.mockRestore();
  });
});

describe("H05 S3 · review 6: a live co-parent never stays on the departed record", () => {
  const departed = () => Object.keys(parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`))).sort();
  const sweeps = () => [...docs.entries()].filter(([k]) => k.startsWith(`${ADULT_SWEEPS_COLLECTION}/`));

  it("a readmit that failed at accept is queued and the next run takes the live adult off the record (their date is no longer stripped)", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g-old"] });
    docs.set(`shares/g-new`, grant("g-new", "kid-a") as unknown as Record<string, unknown>);
    const today = new Date().toISOString().slice(0, 10);
    const row = { ...date("d1", { date: today, holder: { uid: CO, role: "co_parent", grantId: "g-new" } }), id: "d1" } as unknown as FamilyPlanDate;
    // The accept's readmit failed: the live adult is still recorded and stripped from their own date.
    expect((withoutDeparted(row, parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`)), { today }) as FamilyPlanDate).holder?.uid ?? null).not.toBe(CO);
    await life.queueReadmit(OWNER, CO);
    expect(await life.runQueuedSweeps(20, Date.now())).toEqual({ done: 1, failed: 0 });
    expect(departed()).toEqual([departedKey("g", "g-old")]);
    expect((withoutDeparted(row, parseDeparted(docs.get(`users/${OWNER}/scopeMigrations/departed`)), { today }) as FamilyPlanDate).holder?.uid).toBe(CO);
    expect(sweeps()).toHaveLength(0);
  });

  it("a queued readmit whose adult was revoked again since leaves them departed; a failing one is kept and retried", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g-old"] });
    docs.set(`shares/g-new`, grant("g-new", "kid-a", { revokedAt: ISO }) as unknown as Record<string, unknown>);
    await life.queueReadmit(OWNER, CO);
    expect(await life.runQueuedSweeps(20, Date.now())).toEqual({ done: 1, failed: 0 });
    expect(departed()).toContain(departedKey("u", CO));
    docs.set(`shares/g-new`, grant("g-new", "kid-a") as unknown as Record<string, unknown>);
    await life.queueReadmit(OWNER, CO);
    failWrites = true;
    expect(await life.runQueuedSweeps(20, Date.now())).toEqual({ done: 0, failed: 1 });
    failWrites = false;
    expect(sweeps()).toHaveLength(1);
    expect(departed()).toContain(departedKey("u", CO));
    expect(await life.runQueuedSweeps(20, Date.now() + 86_400_000)).toEqual({ done: 1, failed: 0 });
    expect(departed()).toEqual([departedKey("g", "g-old")]);
  });

  it("a child erase's removal spares an adult who accepted a sibling's grant meanwhile; the erased child's own live grant never spares them", async () => {
    docs.set(`users/${OWNER}/children/kid-a`, { id: "kid-a" });
    docs.set(`shares/g-a`, grant("g-a", "kid-a") as unknown as Record<string, unknown>);
    const life = new FirestoreHouseholdPlanLifecycle(db);
    await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g-a"] }, { spareLive: true });
    expect(departed()).toContain(departedKey("u", CO));
    docs.delete(`users/${OWNER}/scopeMigrations/departed`);
    docs.set(`shares/g-b`, grant("g-b", "kid-b") as unknown as Record<string, unknown>);
    await life.removeAdult(OWNER, { uids: [CO], grantIds: ["g-a"] }, { spareLive: true });
    expect(departed()).toEqual([departedKey("g", "g-a")]);
  });

  it("the backfill removes with spareLive (an accept racing it never leaves the adult recorded)", async () => {
    docs.set(`shares/g-gone`, grant("g-gone", "kid-a", { revokedAt: "2025-01-01T00:00:00.000Z" }) as unknown as Record<string, unknown>);
    docs.set(`${home}/d1`, date("d1", { holder: { uid: CO, role: "co_parent", grantId: "g-gone" } }));
    const life = new FirestoreHouseholdPlanLifecycle(db);
    const spy = vi.spyOn(life, "removeAdult");
    await life.reconcileOwner(OWNER, Date.parse("2026-12-08T12:00:00.000Z"));
    expect(spy).toHaveBeenCalled();
    for (const call of spy.mock.calls) expect(call[2]).toMatchObject({ spareLive: true });
  });
});
