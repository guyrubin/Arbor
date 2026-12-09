/**
 * B-GA-09 round 7 — the ONE per-child server erase (server/childErase) that
 * /privacy/erase and account deletion both run. Pins its order (the erase
 * record first, the child doc that anchors the owner check last), that every
 * place is reached (consult requests included, which account deletion used to
 * skip), and that only account deletion drops the erase record. Synthetic ids.
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const objects = vi.hoisted(() => new Set<string>());
vi.mock("firebase-admin/storage", () => {
  const file = (name: string) => ({ name, delete: async () => { calls.push(`storage:delete ${name.split("/").slice(0, 2).join("/")}`); objects.delete(name); } });
  const bucket = {
    file,
    getFiles: async ({ prefix }: { prefix: string }) => [[...objects].filter((n) => n.startsWith(prefix)).map(file)],
    deleteFiles: async ({ prefix }: { prefix: string }) => { calls.push("storage:photos"); for (const n of [...objects]) if (n.startsWith(prefix)) objects.delete(n); },
  };
  return { getStorage: () => ({ bucket: () => bucket }) };
});
const calls = vi.hoisted(() => [] as string[]);

import { childEraseTotal, eraseChildServerData, type ChildEraseStores } from "./childErase";

const stores = (over: Partial<ChildEraseStores> = {}): ChildEraseStores => ({
  memoryStore: {
    recordErase: async () => { calls.push("record"); },
    eraseChild: async () => { calls.push("ledger+anchor"); return 2; },
    dropEraseRecord: async () => { calls.push("drop-record"); },
  },
  shareStore: { eraseByChild: async () => { calls.push("shares"); return 1; } },
  consentStore: { eraseByChild: async () => { calls.push("consents"); return 1; } },
  consultStore: { eraseByChild: async () => { calls.push("consults"); return 3; } },
  ...over,
});

describe("B-GA-09 · the one per-child server erase", () => {
  it("runs the erase record first and the child doc last, and reaches every place, consult requests included", async () => {
    calls.length = 0;
    objects.clear();
    objects.add("users/u1/children/kid-a/photos/p1.jpg");
    objects.add("children/kid-a/books/b1/manifest.json");
    const r = await eraseChildServerData(stores({ storageBucket: "synthetic-bucket" }), "u1", "kid-a");
    expect(calls).toEqual(["record", "shares", "consents", "consults", "storage:photos", "storage:delete children/kid-a", "ledger+anchor"]);
    expect(r).toMatchObject({ memoryEvents: 2, shares: 1, consents: 1, consultRequests: 3, storageFiles: 2, storage: { photos: 1, books: 1 } });
    expect(childEraseTotal(r)).toBe(9);
    expect(objects.size).toBe(0);
  });

  it("the route keeps the erase record (a retry after a lost response); account deletion drops it", async () => {
    calls.length = 0;
    await eraseChildServerData(stores(), "u1", "kid-a");
    expect(calls).not.toContain("drop-record");
    calls.length = 0;
    await eraseChildServerData(stores(), "u1", "kid-a", { dropRecord: true });
    expect(calls.at(-1)).toBe("drop-record");
  });

  it("with no bucket the Storage step is skipped and claims no count", async () => {
    const r = await eraseChildServerData(stores(), "u1", "kid-a");
    expect(r.storage).toBeUndefined();
    expect(r.storageNote).toMatch(/no storage bucket/);
  });

  it("a failing step stops the erase before the anchor, so the owner can retry", async () => {
    calls.length = 0;
    const failing = stores({ consultStore: { eraseByChild: async () => { throw new Error("synthetic consult store failure"); } } });
    await expect(eraseChildServerData(failing, "u1", "kid-a")).rejects.toThrow(/synthetic/);
    expect(calls).toEqual(["record", "shares", "consents"]);
  });

  it("both callers run it: /privacy/erase, and account deletion for every child it finds", () => {
    const api = readFileSync(new URL("../routes/api.ts", import.meta.url), "utf8");
    const route = api.slice(api.indexOf('router.post("/privacy/erase"'), api.indexOf('router.post("/account/delete"'));
    expect(route).toContain("await eraseChildServerData(childEraseStores, uid, childId);");
    expect(route).not.toMatch(/consultStore\.eraseByChild|deleteFiles\(|memoryStore\.eraseChild\(/);
    expect(api).toMatch(/eraseChild: async \(ownerUid, childId\) => childEraseTotal\(await eraseChildServerData\(childEraseStores, ownerUid, childId, \{ dropRecord: true \}\)\)/);
    const deletion = readFileSync(new URL("./accountDeletion.ts", import.meta.url), "utf8");
    expect(deletion).not.toMatch(/eraseChildBookAssets|consentEraseByChild|memoryEraseChild/);
  });
});

describe("H05 S2/S3 · the household plan in the server erase", () => {
  const plan = (over: Record<string, unknown> = {}) => ({
    recordChildErase: async () => { calls.push("plan:record"); },
    eraseChild: async () => { calls.push("plan:dates"); return { householdPlanDates: 2, legacyPlanDates: 1 }; },
    removeAdult: async () => { calls.push("plan:adult"); return 3; },
    queueAdultSweep: async () => { calls.push("plan:queue"); },
    clearSweep: async () => undefined,
    readmitAdult: async () => undefined,
    queueReadmit: async () => undefined,
    runQueuedSweeps: async () => ({ done: 0, failed: 0 }),
    sweepExpiredGrants: async () => ({ grants: 0, adults: 0, queued: 0, deferred: 0, partial: false }),
    reconcileOwner: async () => ({ adults: 0, rewritten: 0 }),
    ...over,
  });
  const grant = (id: string, childId: string) => ({ id, ownerUid: "u1", childId, role: "co_parent", recipientUid: "co-1", recipientEmail: "co@example.test", revokedAt: null, expiresAt: null }) as never;

  it("order: erase record, household record, household dates and old rows, the leaving adult, then shares and the rest; counts returned", async () => {
    calls.length = 0;
    const r = await eraseChildServerData(stores({
      householdPlan: plan(),
      shareStore: { listByOwner: async () => [grant("g1", "kid-a")], eraseByChild: async () => { calls.push("shares"); return 1; } },
    }), "u1", "kid-a");
    expect(calls).toEqual(["record", "plan:record", "plan:dates", "plan:adult", "shares", "consents", "consults", "ledger+anchor"]);
    expect(r.familyPlan).toEqual({ householdPlanDates: 2, legacyPlanDates: 1, adultsRewritten: 3, adultsQueued: 0 });
  });

  it("review 6: the leaving adult is removed with spareLive, so a sibling grant accepted meanwhile keeps them in", async () => {
    const seen: unknown[] = [];
    await eraseChildServerData(stores({
      householdPlan: plan({ removeAdult: async (_o: string, _a: unknown, opts: unknown) => { seen.push(opts); return 0; } }),
      shareStore: { listByOwner: async () => [grant("g1", "kid-a")], eraseByChild: async () => 1 },
    }), "u1", "kid-a");
    expect(seen).toEqual([{ spareLive: true }]);
  });

  it("an adult who still holds a live grant for a sibling stays", async () => {
    calls.length = 0;
    await eraseChildServerData(stores({
      householdPlan: plan(),
      shareStore: { listByOwner: async () => [grant("g1", "kid-a"), grant("g2", "kid-b")], eraseByChild: async () => 1 },
    }), "u1", "kid-a");
    expect(calls).not.toContain("plan:adult");
  });

  it("a failure in the household step throws before the shares and the anchor (the profile stays; the retry finds the grants)", async () => {
    calls.length = 0;
    const failing = stores({ householdPlan: plan({ eraseChild: async () => { throw new Error("synthetic household failure"); } }) });
    await expect(eraseChildServerData(failing, "u1", "kid-a")).rejects.toThrow(/synthetic household/);
    expect(calls).toEqual(["record", "plan:record"]);
  });

  it("account deletion (dropRecord) skips the household steps: the users/{uid} tree goes whole", async () => {
    calls.length = 0;
    const r = await eraseChildServerData(stores({ householdPlan: plan() }), "u1", "kid-a", { dropRecord: true });
    expect(calls.filter((c) => c.startsWith("plan:"))).toEqual([]);
    expect(r.familyPlan).toBeUndefined();
  });

  it("without a household writer (the sandbox) nothing is claimed", async () => {
    const r = await eraseChildServerData(stores(), "u1", "kid-a");
    expect(r.familyPlan).toBeUndefined();
  });
});
