/**
 * B-PLAY-20 — the parent's Learn reads are a registered child record.
 *
 * The REAL `useLearnReads` hook, with React replaced by a tiny hook runtime
 * and `useChildCollection` by a shared in-memory "server" (one Firestore
 * collection two signed-in devices read). Each device has its own
 * localStorage. Synthetic ids only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const h = vi.hoisted(() => {
  type Slot = { v?: unknown; deps?: unknown[]; cleanup?: unknown };
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  let current: { slots: Slot[]; i: number; effects: (() => void)[]; dirty: boolean } | null = null;
  const react = {
    useState(init: unknown) {
      const c = current!; const k = c.i++;
      if (!(k in c.slots)) c.slots[k] = { v: typeof init === "function" ? (init as () => unknown)() : init };
      const slot = c.slots[k];
      const set = (next: unknown) => { slot.v = typeof next === "function" ? (next as (p: unknown) => unknown)(slot.v) : next; c.dirty = true; };
      return [slot.v, set];
    },
    useMemo(fn: () => unknown, deps: unknown[]) {
      const c = current!; const k = c.i++; const slot = c.slots[k];
      if (slot && same(slot.deps, deps)) return slot.v;
      c.slots[k] = { v: fn(), deps };
      return c.slots[k].v;
    },
    useCallback(fn: unknown, deps: unknown[]) { return react.useMemo(() => fn, deps); },
    useEffect(fn: () => unknown, deps: unknown[]) {
      const c = current!; const k = c.i++; const slot = c.slots[k];
      if (slot && same(slot.deps, deps)) return;
      const prev = slot?.cleanup;
      c.slots[k] = { deps };
      c.effects.push(() => { if (typeof prev === "function") prev(); c.slots[k].cleanup = fn(); });
    },
  };
  type Row = { id: string; cardId: string; readAt: string };
  const server = new Map<string, Row>();
  const state = { confirmed: true, failWrites: false, writes: 0 };
  let serverItems: Row[] = [];
  const publish = () => { serverItems = [...server.values()]; };
  const upsert = async (row: Row) => {
    if (state.failWrites) throw new Error("permission-denied");
    state.writes += 1;
    server.set(row.id, row);
    publish();
  };
  const useChildCollection = () => ({ items: serverItems, loaded: true, error: false, confirmed: state.confirmed, remote: true, upsert, remove: async (id: string) => { if (state.failWrites) throw new Error("permission-denied"); state.writes += 1; server.delete(id); publish(); }, replaceAll: async () => {}, isCurrent: () => true });
  const runtime = () => {
    const ctx = { slots: [] as Slot[], i: 0, effects: [] as (() => void)[], dirty: false };
    return <T,>(hook: () => T): T => {
      let out!: T;
      for (let n = 0; n < 20; n++) {
        current = ctx; ctx.i = 0; ctx.effects = []; ctx.dirty = false;
        out = hook();
        current = null;
        for (const e of ctx.effects) e();
        if (!ctx.dirty) break;
      }
      return out;
    };
  };
  return { react, server, state, publish, useChildCollection, runtime };
});

vi.mock("react", () => h.react);
vi.mock("../hooks/useChildCollection", () => ({ useChildCollection: h.useChildCollection }));

import { useLearnReads } from "./useLearnReads";
import { learnReadKey } from "./learnReadState";
import { LEARN_READS, learnReadIdsFromRows, learnReadMigrationRows, learnReadRow, mergeLearnReadIds } from "./learnReads";
import { CHILD_SUBCOLLECTIONS, eraseEverything, exportChildData } from "../lib/childData";
import { childDataRowFor } from "../lib/childDataGroups";
import type { ChildProfile } from "../types";

const KID = "kid-synthetic-1";

function memStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  const store = {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  } as Storage;
  return { map, store };
}

/** One signed-in device: its own storage, its own render loop, the shared server. */
function device(seed: Record<string, string> = {}) {
  const { map, store } = memStorage(seed);
  const render = h.runtime();
  const run = () => { vi.stubGlobal("localStorage", store); return render(() => useLearnReads(KID)); };
  return { map, run };
}

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

beforeEach(() => { h.server.clear(); h.publish(); h.state.confirmed = true; h.state.failWrites = false; h.state.writes = 0; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("B-PLAY-20 — the row is card id + read time, nothing else", () => {
  it("learnReadRow holds exactly { id, cardId, readAt } and refuses a non-card id", () => {
    const row = learnReadRow("serve-and-return", new Date("2026-11-28T09:30:00.000Z"));
    expect(row).toEqual({ id: "serve-and-return", cardId: "serve-and-return", readAt: "2026-11-28T09:30:00.000Z" });
    expect(Object.keys(row!).sort()).toEqual(["cardId", "id", "readAt"]);
    for (const bad of ["", "Not A Card", "a".repeat(65), "x/../y"]) expect(learnReadRow(bad, new Date())).toBeNull();
  });

  it("reads stored rows most-recent first and skips rows it cannot trust", () => {
    const now = Date.parse("2026-11-28T12:00:00.000Z");
    const ids = learnReadIdsFromRows([
      { id: "older-card", cardId: "older-card", readAt: "2026-11-01T08:00:00.000Z" },
      { id: "newer-card", cardId: "newer-card", readAt: "2026-11-27T08:00:00.000Z" },
      { id: "future-card", cardId: "future-card", readAt: "2027-01-01T08:00:00.000Z" },
      { id: "mismatch", cardId: "other", readAt: "2026-11-27T08:00:00.000Z" },
      { id: "no-time", cardId: "no-time" },
      null,
    ], now);
    expect(ids).toEqual(["newer-card", "older-card"]);
  });

  it("migration rows keep the device order, skip held ids and drop junk", () => {
    const rows = learnReadMigrationRows(["b-card", "held-card", "Bad Id", "a-card"], ["held-card"], new Date("2026-11-28T09:00:00.000Z"));
    expect(rows.map((r) => r.cardId)).toEqual(["b-card", "a-card"]);
    expect(learnReadIdsFromRows(rows, Date.parse("2026-11-29T00:00:00.000Z"))).toEqual(["b-card", "a-card"]);
    expect(mergeLearnReadIds(["x-card"], ["x-card", "y-card"])).toEqual(["x-card", "y-card"]);
  });
});

describe("B-PLAY-20 — a read on one device shows on the second signed-in device", () => {
  it("device A opens a card; device B, signed in to the same account, shows it read", () => {
    const a = device();
    a.run().markRead("serve-and-return");
    expect(h.server.get("serve-and-return")).toMatchObject({ cardId: "serve-and-return" });
    const b = device();
    expect(b.run().readIds).toEqual(["serve-and-return"]);
    // B never had a device ledger: the read came only through the collection.
    expect(b.map.has(learnReadKey(KID))).toBe(false);
  });

  it("a re-open moves the card to the front on both devices", async () => {
    const a = device();
    const b = device();
    a.run().markRead("first-card");
    await new Promise((r) => setTimeout(r, 2));
    a.run().markRead("second-card");
    await new Promise((r) => setTimeout(r, 2));
    b.run().markRead("first-card");
    expect(a.run().readIds).toEqual(["first-card", "second-card"]);
    expect(b.run().readIds).toEqual(["first-card", "second-card"]);
  });
});

describe("A2-03 — the reads are the parent's: old per-child rows fall back, then carry forward", () => {
  const OLD = JSON.stringify([{ id: "old-card", cardId: "old-card", readAt: "2026-11-10T08:00:00.000Z" }]);

  it("reads the old per-child row at once, copies it into the parent's home, records the child, and keeps the old row", async () => {
    const d = device({ [`arbor.learnReads.${KID}`]: OLD });
    d.run();
    await flush();
    expect(d.run().readIds).toEqual(["old-card"]);
    await flush();
    d.run();
    await flush();
    expect(h.server.get("old-card")).toEqual({ id: "old-card", cardId: "old-card", readAt: "2026-11-10T08:00:00.000Z" });
    expect(JSON.parse(d.map.get("arbor.scopeMigrations.parentLearnReads") ?? "[]")).toEqual([KID]);
    expect(d.map.get(`arbor.learnReads.${KID}`)).toBe(OLD); // never deleted in this change
    // Another device reads the parent's home; the card shows once.
    expect(device().run().readIds).toEqual(["old-card"]);
  });

  it("a child already carried is not read again: an old row the home no longer holds does not come back", async () => {
    const d = device({ [`arbor.learnReads.${KID}`]: OLD, "arbor.scopeMigrations.parentLearnReads": JSON.stringify([KID]) });
    d.run();
    await flush();
    expect(d.run().readIds).toEqual([]);
    expect(h.server.size).toBe(0);
  });
});

describe("B-PLAY-20 — the device ledger is lifted once, never lost", () => {
  const legacy = () => ({ [learnReadKey(KID)]: JSON.stringify(["newest-card", "older-card"]) });

  it("shows the device reads from the first render, writes them, then drops the device key", async () => {
    const d = device(legacy());
    expect(d.run().readIds).toEqual(["newest-card", "older-card"]);
    await flush();
    expect([...h.server.keys()].sort()).toEqual(["newest-card", "older-card"]);
    expect(d.map.has(learnReadKey(KID))).toBe(false);
    expect(d.run().readIds).toEqual(["newest-card", "older-card"]);
    // The second device sees the lifted reads.
    expect(device().run().readIds).toEqual(["newest-card", "older-card"]);
  });

  it("waits for a confirmed read: a cache snapshot lifts nothing and keeps the key", async () => {
    h.state.confirmed = false;
    const d = device(legacy());
    expect(d.run().readIds).toEqual(["newest-card", "older-card"]);
    await flush();
    expect(h.state.writes).toBe(0);
    expect(d.map.has(learnReadKey(KID))).toBe(true);
  });

  it("a refused write keeps the device ledger (and its reads) for the next try", async () => {
    h.state.failWrites = true;
    const d = device(legacy());
    d.run();
    await flush();
    expect(d.map.has(learnReadKey(KID))).toBe(true);
    expect(d.run().readIds).toEqual(["newest-card", "older-card"]);
    // A tap the collection refuses stays on this device.
    d.run().markRead("tapped-card");
    await flush();
    expect(d.run().readIds[0]).toBe("tapped-card");
  });

  it("does not rewrite a read the collection already holds", async () => {
    h.server.set("older-card", { id: "older-card", cardId: "older-card", readAt: "2026-11-20T08:00:00.000Z" }); h.publish();
    const d = device(legacy());
    d.run();
    await flush();
    expect(h.state.writes).toBe(1);
    expect(h.server.get("older-card")!.readAt).toBe("2026-11-20T08:00:00.000Z");
  });
});

describe("B-PLAY-20 — registered: export carries learnReads, erase removes it", () => {
  const row = { id: "serve-and-return", cardId: "serve-and-return", readAt: "2026-11-28T09:30:00.000Z" };

  it("is in CHILD_SUBCOLLECTIONS and placed in a Your-data row", () => {
    expect(LEARN_READS).toBe("learnReads");
    expect(CHILD_SUBCOLLECTIONS).toContain("learnReads");
    expect(childDataRowFor("learnReads")).toBe("plans");
  });

  it("the export JSON carries collections.learnReads", async () => {
    const { store } = memStorage({ "arbor.learnReads.c1": JSON.stringify([row]) });
    vi.stubGlobal("localStorage", store);
    vi.stubGlobal("sessionStorage", memStorage().store);
    const out = await exportChildData(undefined, { id: "c1", name: "Synthetic" } as ChildProfile);
    expect(out.collections.learnReads).toEqual([row]);
    expect(out.exportReceipt.collections.learnReads).toBe("included");
  });

  it("erase removes this child's learnReads (and the old device ledger); a sibling's stay", async () => {
    const { map, store } = memStorage({
      "arbor.learnReads.c1": JSON.stringify([row]),
      "arbor.learnReads.c2": JSON.stringify([row]),
      [learnReadKey("c1")]: JSON.stringify(["serve-and-return"]),
    });
    vi.stubGlobal("localStorage", store);
    vi.stubGlobal("sessionStorage", memStorage().store);
    const receipt = await eraseEverything(undefined, "c1");
    expect(map.has("arbor.learnReads.c1")).toBe(false);
    expect(map.has(learnReadKey("c1"))).toBe(false);
    expect(map.has("arbor.learnReads.c2")).toBe(true);
    expect(receipt.sinks["firestore:learnReads"]).toBe(1);
  });
});

describe("B-PLAY-20 — one reader: the Library and Now read the synced reads", () => {
  it("neither surface reads or writes the device ledger directly", () => {
    for (const f of ["../components/sections/LearnLibrary.tsx", "../components/companion/NowView.tsx"]) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(src).not.toMatch(/readLearnReadIds|markLearnCardRead/);
      expect(src).toContain("learnReadIds");
    }
    const ctx = readFileSync(new URL("../context/ArborContext.tsx", import.meta.url), "utf8");
    // A2-03: the reads are the parent's; the children only order the old rows' carry-forward.
    expect(ctx).toMatch(/useLearnReads\(childProfile\.id[,)]/);
  });
});

describe("B-PLAY-20 — private reflections stay on the device", () => {
  it("the synced path never names a reflection, a pulse or course progress", () => {
    for (const f of ["./learnReads.ts", "./useLearnReads.ts"]) {
      const code = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(code).not.toMatch(/reflection|learnFeedback|masterclasses/i);
    }
  });

  it("course reflections remain a device key only (Masterclasses), never a child collection", () => {
    const src = readFileSync(new URL("../components/sections/Masterclasses.tsx", import.meta.url), "utf8");
    expect(src).toContain('const REFLECT_KEY = "arbor.masterclasses.reflection";');
    expect(src).not.toMatch(/useChildCollection|learnReads/);
  });
});

describe("A2-03 (production) — an old-path write after the carry (an older cached client) is still read, once", () => {
  const OLD = [{ id: "old-card", cardId: "old-card", readAt: "2026-11-10T08:00:00.000Z" }];
  const LATE = { id: "late-card", cardId: "late-card", readAt: "2026-11-12T08:00:00.000Z" };

  it("carries the late row into the parent's home, moves the watermark past it, and never writes it twice", async () => {
    const d = device({ [`arbor.learnReads.${KID}`]: JSON.stringify(OLD) });
    d.run(); await flush(); d.run(); await flush(); d.run(); await flush();
    expect(JSON.parse(d.map.get("arbor.scopeMigrations.parentLearnReads") ?? "[]")).toEqual([KID]);
    expect(JSON.parse(d.map.get("arbor.scopeMigrations.parentLearnReads.carriedAt") ?? "{}")).toEqual({ [KID]: OLD[0].readAt });
    // An older client, which knows only the per-child path, writes there after the carry.
    d.map.set(`arbor.learnReads.${KID}`, JSON.stringify([...OLD, LATE]));
    const writesBefore = h.state.writes;
    const again = device(Object.fromEntries(d.map));
    again.run(); await flush();
    expect(again.run().readIds).toEqual(["late-card", "old-card"]);
    await flush(); again.run(); await flush(); again.run(); await flush();
    expect(h.server.get("late-card")).toEqual(LATE);
    expect(h.state.writes - writesBefore).toBe(1);
    expect(JSON.parse(again.map.get("arbor.scopeMigrations.parentLearnReads.carriedAt") ?? "{}")).toEqual({ [KID]: LATE.readAt });
    // A third mount reads the same rows: no duplicate, no second write.
    const third = device(Object.fromEntries(again.map));
    third.run(); await flush(); third.run(); await flush();
    expect(third.run().readIds).toEqual(["late-card", "old-card"]);
    expect(h.state.writes - writesBefore).toBe(1);
  });

  it("an old row at or below the watermark stays gone once the home no longer holds it", async () => {
    const d = device({
      [`arbor.learnReads.${KID}`]: JSON.stringify([...OLD, LATE]),
      "arbor.scopeMigrations.parentLearnReads": JSON.stringify([KID]),
      "arbor.scopeMigrations.parentLearnReads.carriedAt": JSON.stringify({ [KID]: LATE.readAt }),
    });
    d.run(); await flush(); d.run(); await flush();
    expect(d.run().readIds).toEqual([]);
    expect(h.server.size).toBe(0);
  });
});

describe("A2-03 review (C) — an older client's delete on the old path is carried, an edit made after the carry is not undone", () => {
  const OLD = [
    { id: "old-card", cardId: "old-card", readAt: "2026-11-10T08:00:00.000Z" },
    { id: "kept-card", cardId: "kept-card", readAt: "2026-11-09T08:00:00.000Z" },
  ];

  it("a carried read mark its old client removed at the source disappears; one re-read since the carry survives", async () => {
    const d = device({ [`arbor.learnReads.${KID}`]: JSON.stringify(OLD) });
    d.run(); await flush(); d.run(); await flush(); d.run(); await flush();
    expect(JSON.parse(d.map.get("arbor.scopeMigrations.parentLearnReads.sources") ?? "{}")).toEqual({ [KID]: { "old-card": OLD[0].readAt, "kept-card": OLD[1].readAt } });
    // Since the carry, the parent re-opened kept-card in the new home (a newer read).
    h.server.set("kept-card", { id: "kept-card", cardId: "kept-card", readAt: "2026-11-20T08:00:00.000Z" }); h.publish();
    // Then an older client, which knows only the per-child path, removed both there.
    d.map.set(`arbor.learnReads.${KID}`, JSON.stringify([]));
    const again = device(Object.fromEntries(d.map));
    again.run(); await flush(); again.run(); await flush(); again.run(); await flush();
    expect(h.server.has("old-card")).toBe(false);
    expect(h.server.get("kept-card")?.readAt).toBe("2026-11-20T08:00:00.000Z");
    expect(again.run().readIds).toEqual(["kept-card"]);
  });
});
