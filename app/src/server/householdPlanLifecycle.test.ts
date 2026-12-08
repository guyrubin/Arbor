/**
 * H05 S2/S3 — the household plan's server lifecycle (server/householdPlanLifecycle.ts) on a
 * path-keyed fake of the Admin SDK: the child erase (erase record merged in a transaction,
 * household rewritten, old rows deleted; idempotent), and an adult leaving on revoke, on their
 * own account deletion and on a child's erase. Synthetic ids only.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase-admin/firestore", () => ({ FieldValue: { serverTimestamp: () => ({ __server: true }) }, getFirestore: vi.fn() }));

import { FirestoreHouseholdPlanLifecycle, adultsLeaving, departingAdultOf, removeAdultsOrQueue, ADULT_SWEEPS_COLLECTION } from "./householdPlanLifecycle";
import { createDate, setUsualWeek, type FamilyPlanDate } from "../lib/familyPlan/model";
import type { ShareGrant } from "../sharing/shares";

const docs = new Map<string, Record<string, unknown>>();
let failWrites = false;
let autoId = 0;
const parentOf = (p: string) => p.split("/").slice(0, -1).join("/");
const ref = (path: string): any => ({
  path, id: path.split("/").at(-1),
  get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
  set: async (d: Record<string, unknown>) => { if (failWrites) throw new Error("synthetic write failure"); docs.set(path, d); },
  delete: async () => { docs.delete(path); },
});
const col = (path: string, lim = Infinity): any => ({
  doc: (id?: string) => ref(`${path}/${id ?? `auto-${++autoId}`}`),
  limit: (n: number) => col(path, n),
  get: async () => {
    const hits = [...docs.keys()].filter((p) => parentOf(p) === path).sort().slice(0, lim);
    return { docs: hits.map((p) => ({ id: p.split("/").at(-1), ref: ref(p), data: () => docs.get(p) })) };
  },
});
const db: any = {
  collection: col,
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
  const { id: _id, ...row } = { ...createDate({ id, kind: "event", title: "Synthetic date", date: "2026-12-10", origin: "manual" }, OWNER, ISO), ...extra };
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
    expect(await life.runQueuedSweeps()).toEqual({ done: 1, failed: 0 });
    expect(docs.get(`${home}/d1`)?.holder).toEqual({ uid: "", role: "co_parent" });
    expect([...docs.keys()].filter((p) => p.startsWith(`${ADULT_SWEEPS_COLLECTION}/`))).toHaveLength(0);
  });

  it("a queue that cannot be written throws (the caller keeps the grants for a retry)", async () => {
    const life = new FirestoreHouseholdPlanLifecycle(db);
    failWrites = true;
    const failing = { removeAdult: async () => { throw new Error("synthetic"); }, queueAdultSweep: life.queueAdultSweep.bind(life) } as never;
    await expect(removeAdultsOrQueue(failing, OWNER, [{ uids: [CO] }])).rejects.toThrow(/synthetic write failure/);
  });
});
