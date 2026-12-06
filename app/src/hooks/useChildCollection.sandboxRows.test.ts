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
import * as syncStore from "../lib/syncStore";
import * as freshnessStore from "../lib/offline/freshnessStore";

vi.mock("../lib/firebase", () => ({ db: null, firebaseEnabled: false }));
const { accountHomeKey, carryWrite, recordChildErase, sandboxRowsWithoutErased, HOUSEHOLD_PLAN_COLLECTION } = await import("../lib/scopeMigration");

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
    "../lib/syncStore": syncStore, "../lib/offline/freshnessStore": freshnessStore, "../lib/firestoreWrite": { settleOrQueue }, "../lib/historyWindow": { sameLocalHistoryRows },
  };
  const code = ts.transpileModule(readFileSync(new URL("./useChildCollection.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as { useChildCollection: (child: string, name: string, opts?: { sandboxRows?: (rows: Row[]) => Row[] }) => ChildCollection<Row> } };
  new Function("require", "module", "exports", code)((n: string) => { if (!(n in imports)) throw Error("Unmocked boundary: " + n); return imports[n]; }, module, module.exports);
  return module.exports.useChildCollection("@household", name, sandboxRows ? { sandboxRows } : undefined);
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
