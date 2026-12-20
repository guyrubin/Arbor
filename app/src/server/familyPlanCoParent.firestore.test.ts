/**
 * Family plan v1 — the Firestore source behind the co-parent routes, against
 * an in-memory firebase-admin fake: the live grant is re-read inside the same
 * transaction as the row write, the row is the OWNER's household plan (A2-03:
 * an old per-child row is read until carried forward, and the write lands in the
 * household), and a refused change writes nothing. Synthetic only.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { createTestConfig } from "../testConfig.js";
import { buildGrant, type ShareGrant } from "../sharing/shares.js";
import { askAdult, createDate } from "../lib/familyPlan/model.js";
import { coParentAnswer, coParentHandBack } from "../lib/familyPlan/coParentView.js";
import { MAX_KEEP_PAGES } from "./householdPlan.js";

const db = vi.hoisted(() => ({ rows: new Map<string, Record<string, unknown>>(), writes: [] as string[] }));
vi.mock("firebase-admin/app", () => ({ getApps: () => [{}], initializeApp: vi.fn(), applicationDefault: vi.fn() }));
vi.mock("firebase-admin/firestore", () => {
  const snap = (path: string) => ({ id: path.split("/").at(-1), exists: db.rows.has(path), data: () => db.rows.get(path) });
  // Ranged reads honour orderBy("date") (then the document id, as Firestore does), limit and startAfter.
  type Q = { from: string; ordered: boolean; lim?: number; after?: { date: string; id: string } };
  const key = (s: { id?: string; data: () => any }) => [String(s.data()?.date ?? ""), String(s.id ?? "")] as const;
  const query = (path: string, q: Q = { from: "", ordered: false }): any => ({
    where: (_f: string, _op: string, v: string) => query(path, { ...q, from: v }),
    orderBy: () => query(path, { ...q, ordered: true }),
    limit: (n: number) => query(path, { ...q, lim: n }),
    startAfter: (s: { id: string; data: () => any }) => query(path, { ...q, after: { date: key(s)[0], id: key(s)[1] } }),
    get: async () => {
      let docs = [...db.rows.keys()].filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes("/")).map(snap).filter((s) => String(s.data()?.date ?? "") >= q.from);
      if (q.ordered) docs = docs.sort((a, b) => key(a)[0].localeCompare(key(b)[0]) || key(a)[1].localeCompare(key(b)[1]));
      if (q.after) { const a = q.after; docs = docs.filter((s) => key(s)[0] > a.date || (key(s)[0] === a.date && key(s)[1] > a.id)); }
      return { docs: q.lim === undefined ? docs : docs.slice(0, q.lim) };
    },
  });
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => snap(path), collection: (name: string) => ({ ...query(`${path}/${name}`), doc: (id: string) => ref(`${path}/${name}/${id}`) }) });
  return { getFirestore: () => ({ doc: ref, runTransaction: async (fn: any) => fn({
    get: async (r: { path: string }) => snap(r.path),
    set: (r: { path: string }, row: Record<string, unknown>) => { db.writes.push(r.path); db.rows.set(r.path, row); },
  }) }) };
});
const { FirestoreFamilyPlanCoParentSource, PlanError } = await import("./familyPlanCoParent.js");

const owner = { uid: "owner-1", email: "parent.one@example.test" };
const co = { uid: "co-1", email: "parent.two@example.test", emailVerified: true };
const NOW = "2026-11-16T08:00:00.000Z";
let grant: ShareGrant;
const HOUSEHOLD = (id: string) => `users/${owner.uid}/householdPlanDates/${id}`;

beforeEach(() => {
  db.rows.clear(); db.writes.length = 0;
  grant = { ...buildGrant({ ownerUid: owner.uid, ownerEmail: owner.email, childId: "child-1", childName: null, recipientEmail: co.email, role: "co_parent", scopes: ["story_timeline"], duration: "until_revoked", accessMode: "family_workspace" }), recipientUid: co.uid, acceptedAt: NOW };
  db.rows.set(`shares/${grant.id}`, grant as unknown as Record<string, unknown>);
  db.rows.set(`users/${owner.uid}/children/child-1`, { name: "Synthetic child" });
  const visit = askAdult(createDate({ id: "visit", kind: "join", title: "Group visit", date: "2099-11-19", time: "10:00", origin: "manual" }, owner.uid, NOW), owner.uid, { uid: co.uid, role: "co_parent", email: co.email, grantId: grant.id }, "", NOW);
  db.rows.set(`users/${owner.uid}/children/child-1/familyPlanDates/visit`, visit as unknown as Record<string, unknown>);
});

describe("FirestoreFamilyPlanCoParentSource", () => {
  it("lists the owner's child's dates from a day on, as the co-parent's projection", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const plan = await source.list(grant, co.uid, "2026-11-14");
    expect(plan?.childName).toBe("Synthetic child");
    expect(plan?.dates.map((d) => [d.id, d.state, d.request?.forYou])).toEqual([["visit", "asked", true]]);
  });

  it("H05 · keeps source evidence out of a partial grant, including the answer response", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const child = "users/" + owner.uid + "/children/";
    db.rows.set(child + "child-2", { name: "Synthetic sibling" });
    const sourceLine = "Trip at 09:00, sibling pickup at 10:00";
    db.rows.set(HOUSEHOLD("visit"), {
      ...db.rows.get(child + "child-1/familyPlanDates/visit"),
      origin: "message", messageId: "voice-fixture", childIds: ["child-1"], sourceLine,
    });
    const partial = await source.list(grant, co.uid, "2026-11-14");
    expect(partial?.dates[0]?.id).toBe("visit");
    expect(partial?.dates[0]).not.toHaveProperty("sourceLine");
    const response = await source.mutate(grant, co, "visit", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW));
    expect(response.holderIsYou).toBe(true);
    expect(response).not.toHaveProperty("sourceLine");
    expect(db.rows.get(HOUSEHOLD("visit"))?.sourceLine).toBe(sourceLine);
    const full = await source.list(grant, co.uid, "2026-11-14", ["child-1", "child-2"]);
    expect(full?.dates[0]?.sourceLine).toBe(sourceLine);
  });

  it("answers inside the transaction; an old per-child row is copied forward into the household (never deleted)", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const view = await source.mutate(grant, co, "visit", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW));
    expect(view.holderIsYou).toBe(true);
    expect(db.writes).toEqual([HOUSEHOLD("visit")]);
    expect(db.rows.get(HOUSEHOLD("visit"))).toMatchObject({ childIds: ["child-1"] });
    expect(db.rows.has(`users/${owner.uid}/children/child-1/familyPlanDates/visit`)).toBe(true);
  });

  it("A2-03: the household row wins over the old one; a carried child's old rows are never read again", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const moved = { ...(db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>), title: "Group visit, moved" };
    db.rows.set(HOUSEHOLD("visit"), moved);
    db.rows.set(`users/${owner.uid}/children/child-1/familyPlanDates/old-only`, { ...moved, id: "old-only", title: "Only in the old plan" });
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => [d.id, d.title])).toEqual([["visit", "Group visit, moved"], ["old-only", "Only in the old plan"]]);
    db.rows.set(`users/${owner.uid}/scopeMigrations/householdPlanDates`, { children: ["child-1"] });
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.id)).toEqual(["visit"]);
    await expect(source.mutate(grant, co, "old-only", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW))).rejects.toBeInstanceOf(PlanError);
    expect(db.writes).toEqual([]);
  });

  it("A2-03 (production): a carried child's old row written after the carry (an older client) is still read and answerable, once", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    db.rows.set(HOUSEHOLD("visit"), base);
    db.rows.set(`users/${owner.uid}/scopeMigrations/householdPlanDates`, { children: ["child-1"], carriedAt: { "child-1": NOW } });
    // Below the watermark: carried long ago and since removed from the household. It stays gone.
    db.rows.set(`users/${owner.uid}/children/child-1/familyPlanDates/stale`, { ...base, id: "stale", title: "Removed in the household", updatedAt: NOW });
    // Past the watermark: an older cached client wrote only the per-child path.
    db.rows.set(`users/${owner.uid}/children/child-1/familyPlanDates/late`, { ...base, id: "late", title: "Written by an older client", date: "2099-11-22", updatedAt: "2026-11-17T08:00:00.000Z" });
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.id)).toEqual(["visit", "late"]);
    await expect(source.mutate(grant, co, "stale", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW))).rejects.toBeInstanceOf(PlanError);
    expect(db.writes).toEqual([]);
    const view = await source.mutate(grant, co, "late", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW));
    expect(view.holderIsYou).toBe(true);
    expect(db.writes).toEqual([HOUSEHOLD("late")]);
    expect(db.rows.get(HOUSEHOLD("late"))).toMatchObject({ childIds: ["child-1"], title: "Written by an older client" });
    // The household copy is now the newer write: the list shows the date once.
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.id)).toEqual(["visit", "late"]);
  });

  it("A2-03: a grant made for one child does not reach a sibling's dates in the household, even one the owner asked them about", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    db.rows.set(`users/${owner.uid}/children/child-2`, { name: "Synthetic sibling" });
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    // A sibling's date (asked of the co-parent too: the claim does not widen a per-child grant).
    db.rows.set(HOUSEHOLD("sibling-fair"), { ...base, id: "sibling-fair", title: "Sibling fair", date: "2099-11-20", childIds: ["child-2"] });
    // A date naming both children is theirs: it names their child.
    db.rows.set(HOUSEHOLD("both"), { ...base, id: "both", title: "Both", date: "2099-11-21", childIds: ["child-2", "child-1"] });
    // The family's dates (naming no child): one the owner asked them about, one not.
    const { request: _r, ...unasked } = base;
    db.rows.set(HOUSEHOLD("family-asked"), { ...base, id: "family-asked", title: "Family, asked", date: "2099-11-22", childIds: [] });
    db.rows.set(HOUSEHOLD("family"), { ...unasked, id: "family", title: "Family", date: "2099-11-23" });
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.id)).toEqual(["visit", "both", "family-asked"]);
    await expect(source.mutate(grant, co, "sibling-fair", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW))).rejects.toMatchObject({ code: "not_found" });
    expect(db.writes).toEqual([]);
    // With a live grant for every child, the family's dates are all theirs too.
    expect((await source.list(grant, co.uid, "2026-11-14", ["child-1", "child-2"]))?.dates.map((d) => d.id)).toEqual(["visit", "sibling-fair", "both", "family-asked", "family"]);
  });

  it("A2-03 review: siblings' dates never crowd a co-parent's own out of the household's page (the page is 60 dates they see)", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    db.rows.set(`users/${owner.uid}/children/child-2`, { name: "Synthetic sibling" });
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    db.rows.delete(`users/${owner.uid}/children/child-1/familyPlanDates/visit`);
    const { request: _r, ...unasked } = base;
    // 70 of the sibling's dates in January (cancelled and done ones count toward a page too).
    for (let i = 0; i < 70; i += 1) {
      const day = `2099-01-${String((i % 28) + 1).padStart(2, "0")}`;
      db.rows.set(HOUSEHOLD(`sib-${String(i).padStart(3, "0")}`), { ...unasked, id: `sib-${i}`, title: "Sibling's date", date: day, childIds: ["child-2"], ...(i % 3 === 0 ? { status: "cancelled" } : {}) });
    }
    // Their child's later date, with a request addressed to them.
    db.rows.set(HOUSEHOLD("ask-later"), { ...base, id: "ask-later", title: "Later visit", date: "2099-02-10", childIds: ["child-1"] });
    const plan = await source.list(grant, co.uid, "2026-11-14", ["child-1"]);
    expect(plan?.dates.map((d) => [d.id, d.request?.forYou])).toEqual([["ask-later", true]]);
    // A co-parent of both children still gets one page of 60 dates (cancelled ones dropped from it after the cut).
    const both = await source.list(grant, co.uid, "2026-11-14", ["child-1", "child-2"]);
    expect(both?.dates.some((d) => d.id === "ask-later")).toBe(false);
    expect(both?.dates.length).toBe(60 - 20);
  });

  it("A2-03 final review: a filtered household read stops after MAX_KEEP_PAGES pages, however many siblings' dates there are", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    db.rows.set(`users/${owner.uid}/children/child-2`, { name: "Synthetic sibling" });
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    db.rows.delete(`users/${owner.uid}/children/child-1/familyPlanDates/visit`);
    const { request: _r, ...unasked } = base;
    const n = MAX_KEEP_PAGES * 60 + 5;
    for (let i = 0; i < n; i += 1) {
      db.rows.set(HOUSEHOLD(`sib-${String(i).padStart(4, "0")}`), { ...unasked, id: `sib-${i}`, title: "Sibling's date", date: "2099-01-15", childIds: ["child-2"] });
    }
    // Their child's date sits behind every sibling row: past the bound, so the read ends first.
    db.rows.set(HOUSEHOLD("ask-later"), { ...base, id: "ask-later", title: "Later visit", date: "2099-02-10", childIds: ["child-1"] });
    const plan = await source.list(grant, co.uid, "2026-11-14", ["child-1"]);
    expect(plan?.dates).toEqual([]);
    // Within the bound the same date is found.
    for (let i = n - 10; i < n; i += 1) db.rows.delete(HOUSEHOLD(`sib-${String(i).padStart(4, "0")}`));
    const near = await source.list(grant, co.uid, "2026-11-14", ["child-1"]);
    expect(near?.dates.map((d) => d.id)).toEqual(["ask-later"]);
  });

  it("A2-03 (critic): a sibling's old rows not yet carried are read for a co-parent of that sibling only", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    db.rows.set(`users/${owner.uid}/children/child-2`, { name: "Synthetic sibling" });
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    db.rows.set(`users/${owner.uid}/children/child-2/familyPlanDates/sib-old`, { ...base, id: "sib-old", title: "Sibling's old date", date: "2099-11-21" });
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.id)).toEqual(["visit"]);
    await expect(source.mutate(grant, co, "sib-old", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW))).rejects.toMatchObject({ code: "not_found" });
    expect(db.writes).toEqual([]);
    // Also a co-parent of the sibling (a second live grant): read and answerable, carried with its child.
    expect((await source.list(grant, co.uid, "2026-11-14", ["child-1", "child-2"]))?.dates.map((d) => d.id)).toEqual(["visit", "sib-old"]);
    const view = await source.mutate(grant, co, "sib-old", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW), ["child-1", "child-2"]);
    expect(view.holderIsYou).toBe(true);
    expect(db.writes).toEqual([HOUSEHOLD("sib-old")]);
    expect(db.rows.get(HOUSEHOLD("sib-old"))).toMatchObject({ childIds: ["child-2"] });
  });

  it("A2-03 review (C, ranged): a merged date the household moved into the range is not read as deleted; a carried date truly deleted at its source is", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    const T3 = "2026-11-18T08:00:00.000Z";
    // The household moved the date to 2099-12-10; an older client then edited its title on the old
    // path (t3). The carry merged both: the household copy keeps the new day with the old write's
    // time, the ledger records t3, and the old row stays on its OLD day, before the range.
    db.rows.set(HOUSEHOLD("visit"), { ...base, date: "2099-12-10", updatedAt: T3, childIds: ["child-1"] });
    db.rows.set(`users/${owner.uid}/children/child-1/familyPlanDates/visit`, { ...base, date: "2099-11-19", updatedAt: T3 });
    // A carried date whose old row the older client deleted, untouched in the household since.
    db.rows.set(HOUSEHOLD("gone"), { ...base, id: "gone", date: "2099-12-11", updatedAt: NOW, childIds: ["child-1"] });
    db.rows.set(`users/${owner.uid}/scopeMigrations/householdPlanDates`, { children: ["child-1"], carriedAt: { "child-1": T3 }, sources: { "child-1": { visit: T3, gone: NOW } } });
    expect((await source.list(grant, co.uid, "2099-12-03"))?.dates.map((d) => [d.id, d.date])).toEqual([["visit", "2099-12-10"]]);
    // A range that holds both days agrees.
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.id)).toEqual(["visit"]);
  });

  it("A2-03: before the first carry, the owner's old-path edit newer than the household's copy is what the co-parent sees", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    const base = db.rows.get(`users/${owner.uid}/children/child-1/familyPlanDates/visit`) as Record<string, unknown>;
    db.rows.set(HOUSEHOLD("visit"), { ...base, title: "Household copy", updatedAt: "2026-11-17T08:00:00.000Z", childIds: ["child-1"] });
    db.rows.set(`users/${owner.uid}/children/child-1/familyPlanDates/visit`, { ...base, title: "Owner's later edit", updatedAt: "2026-11-18T08:00:00.000Z" });
    expect((await source.list(grant, co.uid, "2026-11-14"))?.dates.map((d) => d.title)).toEqual(["Owner's later edit"]);
  });

  it("a revoked grant (re-read in the transaction) writes nothing", async () => {
    db.rows.set(`shares/${grant.id}`, { ...grant, revokedAt: NOW } as unknown as Record<string, unknown>);
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    await expect(source.mutate(grant, co, "visit", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW))).rejects.toBeInstanceOf(PlanError);
    expect(db.writes).toEqual([]);
  });

  it("H36: a hand-back runs inside the transaction on the owner's row; a revoked grant writes nothing", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    await source.mutate(grant, co, "visit", (item, adult) => coParentAnswer(item, adult, "yes", 1, NOW));
    db.writes.length = 0;
    const view = await source.mutate(grant, co, "visit", (item, adult) => coParentHandBack(item, adult.uid, NOW));
    expect(view).toMatchObject({ state: "none", holderIsYou: false });
    expect(db.writes).toEqual([HOUSEHOLD("visit")]);
    db.writes.length = 0;
    db.rows.set(`shares/${grant.id}`, { ...grant, revokedAt: NOW } as unknown as Record<string, unknown>);
    await expect(source.mutate(grant, co, "visit", (item, adult) => coParentHandBack(item, adult.uid, NOW))).rejects.toBeInstanceOf(PlanError);
    expect(db.writes).toEqual([]);
  });

  it("a refused change (wrong version) writes nothing", async () => {
    const source = new FirestoreFamilyPlanCoParentSource(createTestConfig());
    await expect(source.mutate(grant, co, "visit", (item, adult) => coParentAnswer(item, adult, "yes", 3, NOW))).rejects.toMatchObject({ code: "date_changed" });
    expect(db.writes).toEqual([]);
  });
});
