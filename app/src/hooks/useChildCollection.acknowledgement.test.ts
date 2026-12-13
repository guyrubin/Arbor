import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const transaction = vi.hoisted(() => vi.fn());
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as any[], effects: [] as (() => void)[], remote: true, disposed: false, listeners: [] as any[], write: vi.fn(), remove: vi.fn(), store: new Map<string, string>(), storageFail: false }));
vi.mock("react", () => ({
  useState: (initial: any) => { const i = h.cursor++; if (!(i in h.slots)) h.slots[i] = typeof initial === "function" ? initial() : initial; return [h.slots[i], (next: any) => { if (h.disposed) throw Error("setState after unmount"); h.slots[i] = typeof next === "function" ? next(h.slots[i]) : next; }]; },
  useRef: (initial: any) => { const i = h.cursor++; return h.slots[i] ??= { current: initial }; },
  useCallback: (callback: unknown) => callback,
  useSyncExternalStore: () => 0,
  useEffect: (effect: () => void | (() => void), deps: unknown[]) => { const i = h.cursor++, prev = h.slots[i]; if (prev && deps.every((d, n) => Object.is(d, prev.deps[n]))) return; const slot = { deps, cleanup: undefined as any }; h.slots[i] = slot; h.effects.push(() => { prev?.cleanup?.(); slot.cleanup = effect(); }); },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "parent" } }) }));
vi.mock("../lib/firebase", () => ({ db: {}, get firebaseEnabled() { return h.remote; } }));
vi.mock("../lib/syncStore", () => ({ clearSyncError: vi.fn(), reportSyncError: vi.fn(), getSyncSnapshot: () => 0, subscribeSyncStatus: vi.fn() }));
vi.mock("firebase/firestore", () => ({
  runTransaction: transaction,
  collection: (_db: unknown, path: string) => ({ path }), doc: (_db: unknown, path: string, id: string) => ({ path, id }),
  orderBy: vi.fn(), limit: vi.fn(), query: (q: unknown) => q, setDoc: (...args: unknown[]) => h.write(...args),
  deleteDoc: (...args: unknown[]) => h.remove(...args), writeBatch: vi.fn(),
  onSnapshot: (q: unknown, ...args: any[]) => { const options = typeof args[0] === "function" ? null : args.shift(); const item = { q, options, next: args[0], fail: args[1], stop: vi.fn() }; h.listeners.push(item); return item.stop; },
}));
import { useChildCollection } from "./useChildCollection";
let child = "a";
const render = (trackConfirmation = true) => { h.cursor = 0; const result = useChildCollection<{ id: string }>(child, "actionLoops", { trackConfirmation }); h.effects.splice(0).forEach(fn => fn()); return result; };
const snapshot = (id: string, fromCache: boolean, hasPendingWrites: boolean) => ({ empty: false, docs: [{ id, data: () => ({}) }], metadata: { fromCache, hasPendingWrites } });
function deferred() { let resolve!: () => void, reject!: (error: unknown) => void; const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
beforeEach(() => { h.cursor = 0; h.slots = []; h.effects = []; h.remote = true; h.listeners = []; h.disposed = false; h.store.clear(); h.storageFail = false; child = "a"; h.write = vi.fn(); h.remove = vi.fn(); vi.stubGlobal("navigator", { onLine: true }); vi.stubGlobal("localStorage", { getItem: (key: string) => h.store.get(key) ?? null, setItem: (key: string, value: string) => { if (h.storageFail) throw Error("quota"); h.store.set(key, value); } }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("confirmed conditional writes", () => {
  const before = { id: "date", time: "16:00", holder: { uid: "parent", name: "A" } };
  const after = { ...before, time: "16:30" };
  const newRow = { id: "date.2", time: "17:00" };
  const sandbox = () => {
    h.remote = false;
    h.store.set("arbor.actionLoops.a", JSON.stringify([before]));
    render();
    return render();
  };
  it("writes the new step and retirement together or leaves the original intact", async () => {
    const col = sandbox();
    const write = () => col.replaceIfCurrent(before, after, { also: [{ before: null, after: newRow }] });
    h.storageFail = true;
    await expect(write()).rejects.toThrow("quota");
    expect(JSON.parse(h.store.get("arbor.actionLoops.a")!)).toEqual([before]);
    h.storageFail = false;
    expect(await write()).toBe(true);
    expect(await write()).toBe(false);
    expect(render().items).toEqual([newRow, after]);
  });
  it("a delayed effect cannot roll back another tab or recreate a deleted collection", async () => {
    const col = sandbox();
    await col.replaceIfCurrent(before, after);
    h.store.set("arbor.actionLoops.a", JSON.stringify([newRow]));
    render();
    expect(JSON.parse(h.store.get("arbor.actionLoops.a")!)).toEqual([newRow]);
    const changed = { ...newRow, time: "16:45" };
    expect(await col.replaceIfCurrent(newRow, changed)).toBe(true);
    h.store.delete("arbor.actionLoops.a");
    render();
    expect(h.store.has("arbor.actionLoops.a")).toBe(false);
  });
  it("refreshes the stale row and refuses Undo after a different adult's edit", async () => {
    const col = sandbox();
    expect(await col.replaceIfCurrent(before, after)).toBe(true);
    const edited = { ...after, holder: { uid: "second", name: "B" } };
    h.store.set("arbor.actionLoops.a", JSON.stringify([edited]));
    expect(await col.replaceIfCurrent(after, before)).toBe(false);
    expect(await col.replaceIfCurrent(after, null)).toBe(false);
    expect(render().items).toEqual([edited]);
    expect(await col.replaceIfCurrent(edited, null)).toBe(true);
    expect(render().items).toEqual([]);
  });
  it("checks all reads before writes, rejects offline work and waits for the server commit", async () => {
    const ack = deferred();
    const get = vi.fn(async ({ id }) => ({ exists: () => id === before.id, data: () => ({ holder: { name: "A", uid: "parent" }, time: "16:00" }) }));
    const set = vi.fn();
    transaction.mockImplementationOnce(async (_db, apply) => {
      const result = await apply({ get, set });
      await ack.promise;
      return result;
    });
    const col = render();
    vi.stubGlobal("navigator", { onLine: false });
    await expect(col.replaceIfCurrent(before, after)).rejects.toThrow("Connection");
    expect(h.write).not.toHaveBeenCalled();
    vi.stubGlobal("navigator", { onLine: true });
    let seen = false;
    const saved = col.replaceIfCurrent(before, after, { also: [{ before: null, after: newRow }] }).then(ok => { seen = ok; });
    await vi.waitFor(() => expect(set).toHaveBeenCalledTimes(2));
    expect(get.mock.invocationCallOrder[1]).toBeLessThan(set.mock.invocationCallOrder[0]);
    expect(seen).toBe(false);
    ack.resolve();
    await saved;
    expect(seen).toBe(true);
  });
  it("never stages a partial replacement when the destination is occupied or the child changes", async () => {
    const set = vi.fn();
    const col = render();
    transaction.mockImplementationOnce((_db, apply) => apply({ get: async () => ({ exists: () => true, data: () => before }), set }));
    expect(await col.replaceIfCurrent(before, after, { also: [{ before: null, after: newRow }] })).toBe(false);
    transaction.mockImplementationOnce((_db, apply) => apply({ get: async () => {
      child = "b"; render();
      return { exists: () => true, data: () => before };
    }, set }));
    await expect(col.replaceIfCurrent(before, after)).rejects.toThrow("child changed");
    expect(set).not.toHaveBeenCalled();
  });
});

describe("opt-in truthful record acknowledgement", () => {
  it("stays pending after the legacy four-second queue timeout and while offline, then resolves only on acknowledgement", async () => {
    vi.useFakeTimers(); vi.stubGlobal("navigator", { onLine: false }); const write = deferred(); h.write.mockReturnValue(write.promise);
    let settled = false; const saved = render().upsert({ id: "record" }, { awaitServer: true }).then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(6000); expect(settled).toBe(false);
    write.resolve(); await saved; expect(settled).toBe(true);
  });
  it("leaves queued-write semantics unchanged for callers that do not opt in", async () => {
    vi.useFakeTimers(); const write = deferred(); h.write.mockReturnValue(write.promise);
    let settled = false; const saved = render(false).upsert({ id: "ordinary" }).then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(4000); await saved; expect(settled).toBe(true);
    expect(h.listeners[0].options).toBeNull(); write.resolve();
  });
  it("propagates server rejection; a late acknowledgement after unmount does not update hook state", async () => {
    const one = deferred(); h.write.mockReturnValueOnce(one.promise); const collection = render();
    const saving = collection.upsert({ id: "record" }, { awaitServer: true }); const rejected = expect(saving).rejects.toThrow("rules"); one.reject(Error("rules")); await rejected;
    const two = deferred(); h.write.mockReturnValueOnce(two.promise); const pending = collection.upsert({ id: "record" }, { awaitServer: true });
    h.slots.forEach(slot => slot?.cleanup?.()); h.disposed = true; two.resolve(); await expect(pending).resolves.toBeUndefined();
  });
  it("confirms only server/current/non-pending snapshots, including metadata-only transitions and stale listener rejection", () => {
    render(); expect(h.listeners[0].options).toEqual({ includeMetadataChanges: true });
    h.listeners[0].next(snapshot("record", true, false)); expect(render().confirmed).toBe(false);
    h.listeners[0].next(snapshot("record", false, true)); expect(render().confirmed).toBe(false);
    h.listeners[0].next(snapshot("record", false, false)); expect(render().confirmed).toBe(true);
    child = "b"; expect(render().confirmed).toBe(false); h.listeners[0].next(snapshot("old", false, false)); expect(render().items).toEqual([]);
    h.listeners[1].next(snapshot("new", false, false)); expect(render().confirmed).toBe(true);
    h.listeners[1].fail(); expect(render().confirmed).toBe(false);
  });
  it("sandbox acknowledgement still requires successful local persistence", async () => {
    h.remote = false; render(); const collection = render(); await collection.upsert({ id: "record" }, { awaitServer: true });
    expect(h.store.get("arbor.actionLoops.a")).toContain('"record"');
    h.storageFail = true; await expect(collection.upsert({ id: "other" }, { awaitServer: true })).rejects.toThrow("quota");
  });
  it("an acknowledged removal rejects queued-only success and a late result for another child", async () => {
    vi.useFakeTimers(); const one = deferred(); h.remove.mockReturnValueOnce(one.promise);
    const deleting = render().remove("record", { requireAcknowledgement: true });
    const unconfirmed = expect(deleting).rejects.toThrow("not confirmed");
    await vi.advanceTimersByTimeAsync(4000); await unconfirmed; one.resolve();
    const two = deferred(); h.remove.mockReturnValueOnce(two.promise);
    const pending = render().remove("record", { requireAcknowledgement: true });
    child = "b"; render();
    const stale = expect(pending).rejects.toThrow("child changed"); two.resolve(); await stale;
    expect(h.remove.mock.calls[0][0]).toMatchObject({ path: "users/parent/children/a/actionLoops", id: "record" });
  });
  it("sandbox removal retains the record when local persistence fails", async () => {
    h.remote = false; render(); await render().upsert({ id: "record" });
    h.storageFail = true;
    await expect(render().remove("record", { requireAcknowledgement: true })).rejects.toThrow("quota");
    expect(render().items).toEqual([{ id: "record" }]);
  });
});
