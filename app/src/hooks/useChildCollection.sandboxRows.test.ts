/**
 * A2-10 (#1, #6, #2 sandbox) — the ACTUAL useChildCollection sandbox writes, with only React
 * replaced (no renderer in this test stack). The household home passes the erase record's filter
 * (`sandboxRows: sandboxRowsWithoutErased`, hooks/useScopedCollection.ts), which runs in the same
 * synchronous step as the localStorage write: a carry decision made before an erase, a stale list
 * or a visit date naming the erased child never puts that child back. Synthetic data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import type { ChildCollection } from "./useChildCollection";
import { settleOrQueue } from "../lib/firestoreWrite";
import { sameLocalHistoryRows } from "../lib/historyWindow";
import { transactRows } from "../lib/rowTransact";
import * as syncStore from "../lib/syncStore";
import * as freshnessStore from "../lib/offline/freshnessStore";

vi.mock("../lib/firebase", () => ({ db: null, firebaseEnabled: false }));
const { visitPlanWrites } = await import("../lib/care/visitPlanSync");
const { accountHomeKey, carryWrite, recordChildErase, sandboxRowsWithoutErased, HOUSEHOLD_PLAN_COLLECTION } = await import("../lib/scopeMigration");
const { defaultChildProfile } = await import("../initialData");
const { childrenNamedIn } = await import("../lib/familyPlan/model");

type Row = { id: string; title?: string; childIds?: string[] };
const KEY = accountHomeKey(HOUSEHOLD_PLAN_COLLECTION);
const store = new Map<string, string>();

function sandboxCollection(name: string, sandboxRows?: (rows: Row[]) => Row[]): ChildCollection<Row> {
  const react = {
    useCallback: (fn: unknown) => fn, useEffect: () => {}, useRef: (value: unknown) => ({ current: value }),
    useState: (value: unknown) => [value, () => {}], useSyncExternalStore: () => 0,
  };
  const imports: Record<string, unknown> = {
    react,
    "firebase/firestore": {},
    "../lib/firebase": { db: null, firebaseEnabled: false }, "../context/AuthContext": { useAuth: () => ({ user: null }) },
    "../lib/syncStore": syncStore, "../lib/offline/freshnessStore": freshnessStore, "../lib/firestoreWrite": { settleOrQueue }, "../lib/historyWindow": { sameLocalHistoryRows }, "../lib/rowTransact": { transactRows },
  };
  const code = ts.transpileModule(readFileSync(new URL("./useChildCollection.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as { useChildCollection: (child: string, name: string, opts?: { sandboxRows?: (rows: Row[]) => Row[] }) => ChildCollection<Row> } };
  new Function("require", "module", "exports", code)((n: string) => { if (!(n in imports)) throw Error("Unmocked boundary: " + n); return imports[n]; }, module, module.exports);
  return module.exports.useChildCollection("@household", name, sandboxRows ? { sandboxRows } : undefined);
}
/**
 * A2-10 review 1: the same module under a minimal hooks runtime that re-renders only on a changed
 * state value (as React bails out on Object.is) and re-runs an effect only when its deps change,
 * so a write that changes state on every render shows up as a render loop.
 */
function hooksRuntime() {
  type Slot = { v?: unknown; current?: unknown; fn?: unknown; deps?: unknown[]; cleanup?: unknown; memo?: unknown };
  const slots: Slot[] = [];
  const pending: Array<() => void> = [];
  let i = 0;
  let dirty = false;
  const changed = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((v, k) => !Object.is(v, b[k]));
  const react = {
    useState: (init: unknown) => {
      const k = i++;
      if (!slots[k]) slots[k] = { v: typeof init === "function" ? (init as () => unknown)() : init };
      const slot = slots[k];
      return [slot.v, (n: unknown) => { const v = typeof n === "function" ? (n as (p: unknown) => unknown)(slot.v) : n; if (!Object.is(v, slot.v)) { slot.v = v; dirty = true; } }];
    },
    useRef: (init: unknown) => { const k = i++; if (!slots[k]) slots[k] = { current: init }; return slots[k]; },
    useCallback: (fn: unknown, deps?: unknown[]) => { const k = i++; const slot = slots[k]; if (slot && !changed(slot.deps, deps)) return slot.fn; slots[k] = { fn, deps }; return fn; },
    useMemo: (fn: () => unknown, deps?: unknown[]) => { const k = i++; const slot = slots[k]; if (slot && !changed(slot.deps, deps)) return slot.memo; const memo = fn(); slots[k] = { memo, deps }; return memo; },
    useEffect: (fn: () => unknown, deps?: unknown[]) => {
      const k = i++;
      const slot = slots[k];
      if (slot && deps && !changed(slot.deps, deps)) return;
      slots[k] = { deps, cleanup: slot?.cleanup };
      pending.push(() => { const c = slots[k].cleanup; if (typeof c === "function") c(); slots[k].cleanup = fn(); });
    },
    useSyncExternalStore: () => 0,
  };
  /** Render until nothing changes (or the cap): how many renders it took and whether it settled. */
  const run = (render: () => void, cap = 200) => {
    let renders = 0;
    dirty = true;
    while (dirty && renders < cap) {
      dirty = false; i = 0; renders += 1;
      render();
      for (const effect of pending.splice(0)) effect();
    }
    return { renders, settled: !dirty };
  };
  return { react, run };
}
function loadCollectionModule(react: unknown) {
  const imports: Record<string, unknown> = {
    react,
    "firebase/firestore": {},
    "../lib/firebase": { db: null, firebaseEnabled: false }, "../context/AuthContext": { useAuth: () => ({ user: null }) },
    "../lib/syncStore": syncStore, "../lib/offline/freshnessStore": freshnessStore, "../lib/firestoreWrite": { settleOrQueue }, "../lib/historyWindow": { sameLocalHistoryRows }, "../lib/rowTransact": { transactRows },
  };
  const code = ts.transpileModule(readFileSync(new URL("./useChildCollection.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as { useChildCollection: <R extends { id: string }>(child: string, name: string, opts?: { sandboxRows?: (rows: R[]) => R[] }) => ChildCollection<R> } };
  new Function("require", "module", "exports", code)((n: string) => { if (!(n in imports)) throw Error("Unmocked boundary: " + n); return imports[n]; }, module, module.exports);
  return module.exports;
}
const saved = () => JSON.parse(store.get(KEY) ?? "[]") as Row[];

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); }, removeItem: (k: string) => { store.delete(k); } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("A2-10 · the household's sandbox writes re-read the erase record as they persist", () => {
  it("the reviewer's probe: a carry decided before b's erase, written after it, does not recreate b's date", async () => {
    const col = sandboxCollection(HOUSEHOLD_PLAN_COLLECTION, sandboxRowsWithoutErased);
    const pending = carryWrite<Row>(null, HOUSEHOLD_PLAN_COLLECTION, { kind: "put", row: { id: "fp-1", title: "Synthetic class trip", childIds: ["b"] }, expected: null }, undefined, () => null);
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    const { decision } = await pending;
    expect(decision.action).toBe("set");
    if (decision.action === "set") await col.upsert(decision.row, { awaitServer: true });
    expect(saved()).toEqual([]);
  });

  it("a Care visit date or an owner edit naming the erased child: b is dropped, a date left with no child is not stored", async () => {
    const col = sandboxCollection(HOUSEHOLD_PLAN_COLLECTION, sandboxRowsWithoutErased);
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    await col.upsert({ id: "visit-appt-1", title: "Synthetic speech visit", childIds: ["b"] });
    await col.upsert({ id: "fp-2", title: "Synthetic fair", childIds: ["a", "b"] });
    expect(saved()).toEqual([{ id: "fp-2", title: "Synthetic fair", childIds: ["a"] }]);
  });

  it("a stale list written whole (replaceAll, the mirror's path) loses the erased child too; the family's own date stays", async () => {
    const col = sandboxCollection(HOUSEHOLD_PLAN_COLLECTION, sandboxRowsWithoutErased);
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    await col.replaceAll([{ id: "only-b", childIds: ["b"] }, { id: "both", childIds: ["a", "b"] }, { id: "family", title: "Synthetic family date" }]);
    expect(saved()).toEqual([{ id: "both", childIds: ["a"] }, { id: "family", title: "Synthetic family date" }]);
  });

  it("review round 1: the demo child comes back under its fixed id once erased; its new dates are stored (as on main), an unlisted erased child's are not", async () => {
    const col = sandboxCollection(HOUSEHOLD_PLAN_COLLECTION, sandboxRowsWithoutErased);
    // The sandbox erase of the demo child (childData.ts wipeClientChildData): recorded, its profile dropped.
    await recordChildErase(null, defaultChildProfile.id, "2026-12-06T11:00:00.000Z", []);
    store.set("arbor.children", "[]"); // empty list: the app runs on the demo child again (ProfileContext readLocalProfiles)
    const names = childrenNamedIn("Synthetic swim class", [{ id: defaultChildProfile.id }]);
    expect(names).toEqual([defaultChildProfile.id]);
    await col.upsert({ id: "fp-demo", title: "Synthetic swim class", childIds: names });
    expect(saved()).toEqual([{ id: "fp-demo", title: "Synthetic swim class", childIds: [defaultChildProfile.id] }]);
    // Once the parent has added a child, the list names only that child: the demo id is filtered again.
    store.set("arbor.children", JSON.stringify([{ id: "a" }]));
    await col.upsert({ id: "fp-old", childIds: [defaultChildProfile.id, "a"] });
    expect(saved().find((r) => r.id === "fp-old")).toEqual({ id: "fp-old", childIds: ["a"] });
  });

  it("review round 1: a child whose profile is still listed (its delete failed) keeps the dates the parent writes for it", async () => {
    const col = sandboxCollection(HOUSEHOLD_PLAN_COLLECTION, sandboxRowsWithoutErased);
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z", ["a", "b"]);
    store.set("arbor.children", JSON.stringify([{ id: "a" }, { id: "b" }]));
    await col.upsert({ id: "fp-b", childIds: ["b"] });
    expect(saved()).toEqual([{ id: "fp-b", childIds: ["b"] }]);
  });

  it("without the option (every other collection) the write is as before", async () => {
    const col = sandboxCollection(HOUSEHOLD_PLAN_COLLECTION);
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    await col.upsert({ id: "fp-3", childIds: ["b"] });
    expect(saved()).toEqual([{ id: "fp-3", childIds: ["b"] }]);
  });

  it("the mirror effect persists through the same filter", () => {
    const src = readFileSync(new URL("./useChildCollection.ts", import.meta.url), "utf8");
    const mirror = src.slice(src.indexOf("// Mirror to localStorage in sandbox mode."), src.indexOf("const upsert = useCallback("));
    expect(mirror).toContain("persistLocal(items);");
    expect(mirror).not.toContain("localStorage.setItem");
  });
});

describe("A2-10 review 1 · a sandbox write the erase record drops changes no state", () => {
  type Plan = import("../lib/familyPlan/model").FamilyPlanDate;
  /** Care's visit sync (useVisitPlanSync) for a stale tab still holding b's appointment in memory. */
  function mountVisitSync() {
    const { react, run } = hooksRuntime();
    const { useChildCollection } = loadCollectionModule(react);
    const appts = [{ id: "appt-1", who: "Synthetic therapist", role: "speech", when: "Tue 10:00", mode: "in person", whenIso: "2026-12-08T10:00:00" }];
    let writes = 0;
    const render = () => {
      const col = useChildCollection<Plan>("@household", HOUSEHOLD_PLAN_COLLECTION, { sandboxRows: sandboxRowsWithoutErased });
      react.useEffect(() => {
        if (!col.loaded || col.error) return;
        for (const w of visitPlanWrites({ appts, dates: col.items, titleOf: () => "Synthetic speech visit", byUid: "local", nowMs: Date.parse("2026-12-06T09:00:00.000Z"), childId: "b" })) { writes += 1; void col.upsert(w); }
      }, [col.loaded, col.error, col.items, col]);
    };
    return { run: () => run(render), writes: () => writes };
  }

  it("the reviewer's probe: a visit date naming only the erased child is dropped once, and the visit sync settles", async () => {
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    const mounted = mountVisitSync();
    const { renders, settled } = mounted.run();
    expect(settled).toBe(true);
    expect(renders).toBeLessThan(5);
    expect(mounted.writes()).toBe(1);
    expect(saved()).toEqual([]);
  });

  it("control: without the erase the visit date lands and the sync stops", () => {
    const mounted = mountVisitSync();
    const { renders, settled } = mounted.run();
    expect(settled).toBe(true);
    expect(renders).toBeLessThan(5);
    expect(saved()).toEqual([expect.objectContaining({ id: expect.stringContaining("appt-1"), childIds: ["b"] })]);
  });

  it("a stale list holding the erased child's date is cleaned on the first write, then settles", async () => {
    store.set(KEY, JSON.stringify([{ id: "visit-old", title: "Synthetic old visit", childIds: ["b"] }, { id: "family", title: "Synthetic family date" }]));
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    const mounted = mountVisitSync();
    const { settled } = mounted.run();
    expect(settled).toBe(true);
    expect(saved()).toEqual([{ id: "family", title: "Synthetic family date" }]);
  });
});

describe("A2-10 self-heal (sandbox) · the household reader writes an erased child back off in one synchronous step", () => {
  type Plan = { id: string; title?: string; childIds?: string[]; updatedAt?: string };
  async function mountReader(initialIds: readonly string[] = []) {
    const { react, run } = hooksRuntime();
    const childCollection = loadCollectionModule(react);
    const scopeMigration = await import("../lib/scopeMigration");
    const code = ts.transpileModule(readFileSync(new URL("./useScopedCollection.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const imports: Record<string, unknown> = { react, "./useChildCollection": childCollection, "../lib/scopeMigration": scopeMigration };
    const module = { exports: {} as { useScopedCollection: (name: string, ids: readonly string[]) => ChildCollection<Plan> } };
    new Function("require", "module", "exports", code)((n: string) => { if (!(n in imports)) throw Error("Unmocked boundary: " + n); return imports[n]; }, module, module.exports);
    let col: ChildCollection<Plan> | null = null;
    let ids = initialIds;
    const render = () => { col = module.exports.useScopedCollection(HOUSEHOLD_PLAN_COLLECTION, ids); };
    return { run: () => run(render), col: () => col!, list: (next: readonly string[]) => { ids = next; } };
  }
  /** Render, let the fallback read land, render again: the reader as mounted. */
  async function settled(reader: Awaited<ReturnType<typeof mountReader>>) {
    reader.run();
    await flush();
    const out = reader.run();
    await flush();
    return reader.run().settled && out.settled;
  }
  const PROFILES = "arbor.children";
  /** The sandbox erase as wipeClientChildData runs it: the record, the household rewrite, then the profile. */
  async function sandboxErase(childId: string) {
    const { householdAfterChildErase } = await import("../lib/scopeMigration");
    const profiles = (JSON.parse(store.get(PROFILES) ?? "[]") as Array<{ id: string }>);
    await recordChildErase(null, childId, "2026-12-06T11:00:00.000Z", profiles.map((p) => p.id));
    const rows = JSON.parse(store.get(KEY) ?? "[]") as Plan[];
    const { rewrite, remove } = householdAfterChildErase(rows, childId);
    const changed = new Map(rewrite.map((r) => [r.id, r] as const));
    store.set(KEY, JSON.stringify(rows.filter((r) => !remove.includes(r.id)).map((r) => changed.get(r.id) ?? r)));
    store.set(PROFILES, JSON.stringify(profiles.filter((p) => p.id !== childId)));
  }
  const storedIds = () => saved().map((r) => r.id).sort();
  const flush = async () => { for (let k = 0; k < 4; k += 1) await new Promise<void>((r) => setTimeout(r, 0)); };

  it("rows an older build stored naming b: the reader's state and storage lose b, a date naming only b goes, the family date stays; it settles", async () => {
    const family = { id: "family", title: "Synthetic family date" };
    store.set(KEY, JSON.stringify([{ id: "both", childIds: ["a", "b"], updatedAt: "2026-12-05T08:00:00.000Z" }, { id: "only-b", childIds: ["b"] }, family]));
    await recordChildErase(null, "b", "2026-12-06T11:00:00.000Z");
    const reader = await mountReader();
    let out = reader.run();
    await flush();
    out = reader.run();
    expect(out.settled).toBe(true);
    expect(out.renders).toBeLessThan(5);
    expect(reader.col().items).toEqual([{ id: "both", childIds: ["a"], updatedAt: "2026-12-05T08:00:00.000Z" }, family]);
    expect(saved()).toEqual([{ id: "both", childIds: ["a"], updatedAt: "2026-12-05T08:00:00.000Z" }, family]);
  });

  it("review round 3: a reader mounted before the parent's edits never writes its older copy back after an erase (a new date kept, a deleted one not restored)", async () => {
    store.set(PROFILES, JSON.stringify([{ id: "a" }, { id: "x" }]));
    store.set(KEY, JSON.stringify([{ id: "d-x", childIds: ["x"] }, { id: "d-ax", childIds: ["a", "x"] }, { id: "d-a", childIds: ["a"] }]));
    // The always-mounted nav badge (W) and the weekly plan (F): each loads storage once.
    const badge = await mountReader(["a", "x"]);
    const plan = await mountReader(["a", "x"]);
    expect(await settled(badge)).toBe(true);
    expect(await settled(plan)).toBe(true);
    await plan.col().upsert({ id: "d-new", childIds: ["a"] });
    await plan.col().remove("d-a");
    expect(storedIds()).toEqual(["d-ax", "d-new", "d-x"]);
    await sandboxErase("x");
    expect(saved()).toEqual([{ id: "d-new", childIds: ["a"] }, { id: "d-ax", childIds: ["a"] }]);
    badge.list(["a"]);
    plan.list(["a"]);
    expect(await settled(badge)).toBe(true);
    expect(await settled(plan)).toBe(true);
    expect(saved()).toEqual([{ id: "d-new", childIds: ["a"] }, { id: "d-ax", childIds: ["a"] }]);
    // The healed reader now holds what is stored, not its older copy.
    expect(badge.col().items.map((r) => r.id).sort()).toEqual(["d-ax", "d-new"]);
  });

  it("review round 3: a sibling's erase while the badge holds an older copy does not delete the date the parent just added", async () => {
    store.set(PROFILES, JSON.stringify([{ id: "a" }, { id: "b" }]));
    store.set(KEY, JSON.stringify([{ id: "d-b", childIds: ["b"] }, { id: "d-a", childIds: ["a"] }]));
    const badge = await mountReader(["a", "b"]);
    const plan = await mountReader(["a", "b"]);
    expect(await settled(badge)).toBe(true);
    expect(await settled(plan)).toBe(true);
    await plan.col().upsert({ id: "new", childIds: ["a"] });
    await sandboxErase("b");
    expect(storedIds()).toEqual(["d-a", "new"]);
    // The plan re-renders first, then the badge (whose copy predates the new date).
    plan.list(["a"]);
    badge.list(["a"]);
    expect(await settled(plan)).toBe(true);
    expect(await settled(badge)).toBe(true);
    expect(storedIds()).toEqual(["d-a", "new"]);
    expect(badge.col().items.map((r) => r.id).sort()).toEqual(["d-a", "new"]);
  });

  it("control: with nothing erased the rows stay as stored", async () => {
    const rows = [{ id: "both", childIds: ["a", "b"] }];
    store.set(KEY, JSON.stringify(rows));
    const reader = await mountReader();
    reader.run();
    await flush();
    expect(reader.run().settled).toBe(true);
    expect(reader.col().items).toEqual(rows);
  });
});

describe("Guided Moment / Today sandbox readers in the same tab", () => {
  function mountPair() {
    const { react, run } = hooksRuntime();
    const { useChildCollection } = loadCollectionModule(react);
    let guide!: ChildCollection<Row>, today!: ChildCollection<Row>, other!: ChildCollection<Row>, separate!: ChildCollection<Row>;
    let profile = "test";
    const render = () => run(() => {
      guide = useChildCollection<Row>("test", "actionLoops");
      today = useChildCollection<Row>(profile, "actionLoops");
      other = useChildCollection<Row>("test.other", "actionLoops");
      separate = useChildCollection<Row>("test", "books");
    });
    render();
    return { render, get guide(){return guide}, get today(){return today}, get other(){return other}, get separate(){return separate},
      switchTo(id:string) { profile=id; render(); } };
  }
  const row = { id:"today.test.2027-01-02", title:"Synthetic step" };
  it("reflects a confirmed save, completion and removal immediately without a reload or duplicate write", async () => {
    const h = mountPair();
    const writes = vi.spyOn(localStorage, "setItem");
    const completed = { ...row, title:"Synthetic completion" };
    for (const [before, after] of [[null,row], [row,completed], [completed,null]] as const) {
      const prior = h.today;
      expect(await h.guide.replaceIfCurrent(before, after)).toBe(true);
      expect(prior.isCurrent()).toBe(false);
      expect(h.render().settled).toBe(true);
      expect(h.today.items).toEqual(after ? [after] : []);
      expect(h.guide.items).toEqual(h.today.items);
      expect(h.other.items).toEqual([]);
      expect(h.separate.items).toEqual([]);
    }
    expect(writes).toHaveBeenCalledTimes(3);
    writes.mockRestore();
  });
  it("does not notify another profile, a different collection, or readers after an invalid or conflicting save", async () => {
    const h = mountPair();
    const prior = h.today;
    expect(await h.guide.replaceIfCurrent(null,row,{valid:()=>false})).toBe(false);
    expect(prior.isCurrent()).toBe(true);
    h.switchTo("test.other");
    const switched=h.today, books=h.separate;
    expect(await h.guide.replaceIfCurrent(null,row)).toBe(true);
    expect(switched.isCurrent()).toBe(true);
    expect(books.isCurrent()).toBe(true);
    h.render();
    expect(h.today.items).toEqual([]);
    h.switchTo("test");
    expect(h.today.items).toEqual([row]);
    const beforeConflict=h.today;
    expect(await h.guide.replaceIfCurrent(null,{...row,title:"conflict"})).toBe(false);
    expect(beforeConflict.isCurrent()).toBe(true);
    h.render();
    expect(h.today.items).toEqual([row]);
  });
});
