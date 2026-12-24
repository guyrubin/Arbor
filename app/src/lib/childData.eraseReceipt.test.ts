/**
 * B-BOOK-20 — one synthetic child, walked through export and then erase,
 * across every registered sink: documents, device caches and owned Storage.
 *
 * Done when (Kids lineage B-BOOK-20): a guard lists each store
 * (childDataSinks.guard.test.ts); on a fixture child, export contains each one
 * and erase removes each one, with the erase receipt counting the Storage
 * files. Here:
 *  - the export carries every registered subcollection, the profile, every
 *    server category and the private book files, with a complete receipt;
 *  - the erase receipt lists EVERY registered sink (childSinkIds) with what
 *    it removed, and counts the Storage files per prefix;
 *  - afterwards nothing registered for the child remains — in Firestore, the
 *    device keys or any IndexedDB store — and the sibling is untouched;
 *  - a sink the erase could not reach is "not-reached" on the receipt, never
 *    a silent zero.
 * Synthetic data only. Firebase, the server and the byte export are fakes at
 * their boundary; the device stores are the real modules on in-memory backends.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProfile } from "../types";

const fx = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  failCollection: "",
  serverErase: "ok" as "ok" | "offline" | "other-child" | "unbound",
  erased: { memoryEvents: 0, shares: 0, consents: 0, consultRequests: 0 },
  /** H05 S2: what the server erase reports it did to the household plan (absent: not reached). */
  familyPlan: null as null | { householdPlanDates: number; legacyPlanDates: number },
  /** Owned Storage objects actually written for the fixture child (and sibling). */
  objects: new Set<string>(),
  firebaseEnabled: true,
  /** Runs once, right after the household's dates are read (a write landing while the erase runs). */
  afterHouseholdRead: null as null | (() => void),
  /** A2-03 erase race: the erase record's transaction fails. */
  failErasedRecord: false,
  /** A2-10 review 1: runs before each document delete (what the erase record held at that moment). */
  beforeDelete: null as null | ((path: string) => void),
}));

vi.mock("./firebase", () => ({
  db: {},
  get firebaseEnabled() { return fx.firebaseEnabled; },
  auth: { currentUser: { uid: "synthetic-owner" } },
}));
vi.mock("firebase/auth", () => ({ onAuthStateChanged: () => () => undefined }));
vi.mock("firebase/firestore", () => {
  const children = (path: string) => [...fx.docs.keys()].filter((p) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes("/"));
  // A2-10 (#8): serverTimestamp() is a placeholder until the write commits, as in Firestore; only
  // the commit turns it into the server's time (a Timestamp-like), so nothing can read the time
  // before the write lands.
  const SERVER_TS = Symbol("serverTimestamp");
  const SERVER_MS = Date.parse("2026-12-06T11:00:00.000Z");
  const committed = (v: unknown): unknown => {
    if (v === SERVER_TS) return { toMillis: () => SERVER_MS };
    if (v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, committed(x)]));
    return v;
  };
  return {
    collection: (_db: unknown, path: string) => path,
    doc: (_db: unknown, path: string, id?: string) => ({ path: id ? `${path}/${id}` : path }),
    getDocs: async (path: string) => {
      if (path.endsWith(`/${fx.failCollection}`) && fx.failCollection) throw new Error("synthetic source unavailable");
      const docs = children(path).map((p) => ({ id: p.split("/").at(-1), ref: { path: p }, data: (() => { const v = fx.docs.get(p); return () => v; })() }));
      if (path.endsWith("/householdPlanDates") && fx.afterHouseholdRead) { const hook = fx.afterHouseholdRead; fx.afterHouseholdRead = null; hook(); }
      return { docs };
    },
    deleteDoc: async (ref: { path: string }) => { fx.beforeDelete?.(ref.path); fx.docs.delete(ref.path); },
    // A2-03: the household's dates are rewritten without the erased child (doc(db, col, id)).
    setDoc: async (ref: { path: string }, row: Record<string, unknown>) => { fx.docs.set(ref.path, committed(row) as Record<string, unknown>); },
    // The erase record is stamped with the server's time (a placeholder, resolved when the write commits).
    serverTimestamp: () => SERVER_TS,
    // ...against the date as stored when the write lands (one transaction that re-reads it).
    runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      const writes: Array<() => void> = [];
      const tx = {
        get: async (ref: { path: string }) => {
          if (fx.failErasedRecord && ref.path.endsWith("/scopeMigrations/erased")) throw new Error("synthetic record unavailable");
          const v = fx.docs.get(ref.path); return { exists: () => !!v, data: () => v };
        },
        set: (ref: { path: string }, row: Record<string, unknown>) => { writes.push(() => fx.docs.set(ref.path, committed(row) as Record<string, unknown>)); },
        delete: (ref: { path: string }) => { writes.push(() => fx.docs.delete(ref.path)); },
      };
      const out = await fn(tx);
      for (const w of writes) w();
      return out;
    },
  };
});
vi.mock("./api", () => ({
  api: {
    privacyExport: async (childId: string) => ({
      exportedAt: "t",
      childId,
      serverData: {
        memoryEvents: [{ eventId: "m1", childId }],
        shares: [{ id: "s1", childId }],
        consents: [{ id: "c1", childId, purpose: "voice_processing" }],
        consultRequests: [{ id: "r1", childId, note: "synthetic note" }],
      },
    }),
    privacyErase: async (childId: string) => {
      if (fx.serverErase === "offline") throw new Error("synthetic offline");
      if (fx.serverErase === "other-child" || fx.serverErase === "unbound") {
        return {
          ...(fx.serverErase === "other-child" ? { childId: SIBLING } : {}),
          erased: { ...fx.erased, storageFiles: 3 }, storage: { photos: 1, books: 2 },
          familyPlan: { householdPlanDates: 77, legacyPlanDates: 77 },
        };
      }
      const photoPrefix = `users/synthetic-owner/children/${childId}/`;
      const bookPrefix = `children/${childId}/books/`;
      let photos = 0;
      let books = 0;
      for (const name of [...fx.objects]) {
        if (name.startsWith(photoPrefix)) { fx.objects.delete(name); photos += 1; }
        else if (name.startsWith(bookPrefix)) { fx.objects.delete(name); books += 1; }
      }
      return {
        erased: { ...fx.erased, storageFiles: photos + books },
        storage: { photos, books },
        ...(fx.familyPlan ? { familyPlan: fx.familyPlan } : {}),
        childId,
        erasedAt: "t",
      };
    },
  },
}));
vi.mock("./bookAssetExport", () => ({
  exportPrivateBookAssets: vi.fn(async (_uid: string, childId: string, metadata: Array<{ bookId: string; files?: string[] }>) => {
    const prefix = `children/${childId}/books/`;
    const written = new Set([...fx.objects].filter((name) => name.startsWith(prefix)).map((name) => name.slice(prefix.length)));
    const files: Array<{ bookId: string; path: string; bytes: number; status: "included" }> = [];
    const push = (bookId: string, path: string) => {
      if (!written.has(`${bookId}/${path}`)) return;
      if (files.some((f) => f.bookId === bookId && f.path === path)) return;
      files.push({ bookId, path, bytes: 4, status: "included" });
    };
    for (const row of metadata ?? []) for (const rel of row.files ?? []) push(row.bookId, rel);
    for (const key of written) {
      const slash = key.indexOf("/");
      if (slash > 0) push(key.slice(0, slash), key.slice(slash + 1));
    }
    return { format: "arbor-private-book-assets-v1", status: "complete", inventory: "complete", issues: [], includedFiles: files.length, includedBytes: files.length * 4, files };
  }),
}));

import { CHILD_SUBCOLLECTIONS, HOUSEHOLD_PLAN_EXPORT_SCOPE, eraseEverything, exportChildData, mergeServerPlanSinks } from "./childData";
import { childSinkIds, erasedRecordCount, OTHER_CHILD_SINKS, subcollectionSinkId } from "./childDataSinks";
import { receiptFinished, readPendingErases, settlePendingErase, finishPendingErases } from "./pendingErase";
import { parseErased } from "./scopeHomes";
import { _setComicPageBackend, _resetComicPageStore, getComicPage, type ComicPageBackend, type ComicPageRecord } from "./comicPageStore";
import { _setHeroRenderBackend, _resetHeroRenderFront, type HeroRenderBackend, type SavedHeroRender } from "./heroRenderStore";
import { setBookAssetBackend, type BookAssetBackend } from "./bookAssetStore";

const UID = "synthetic-owner";
const CHILD = "synthetic-child";
const SIBLING = "synthetic-sibling";
const PRINT_REL = "hero-sheets/s/prints/cover.webp";
const NARRATION_REL = "narration/s/en/p1.mp3";
const base = (child: string) => `users/${UID}/children/${child}`;
const photoObject = (child: string) => `${base(child)}/photos/synthetic.jpg`;
const bookObject = (child: string, rel: string) => `children/${child}/books/synthetic-book/${rel}`;

class MemStore {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

function memBackends() {
  const comics = new Map<string, ComicPageRecord>();
  const renders = new Map<string, SavedHeroRender>();
  const books = new Map<string, { id: string; childId: string; ownerKey?: string; blob: Blob }>();
  const comic: ComicPageBackend = {
    get: async (k) => comics.get(k), has: async (k) => comics.has(k), put: async (r) => { comics.set(r.key, r); },
    delete: async (k) => { comics.delete(k); }, getAll: async () => [...comics.values()], clear: async () => { comics.clear(); },
  };
  const render: HeroRenderBackend = {
    get: async (id) => renders.get(id), put: async (r) => { renders.set(r.id, r); }, delete: async (id) => { renders.delete(id); },
    getAll: async () => [...renders.values()], clear: async () => { renders.clear(); },
  };
  const book: BookAssetBackend = {
    get: async (id) => books.get(id), put: async (r) => { books.set(r.id, r); },
    deleteWhere: async (pred) => { for (const [id, r] of books) if (pred(r)) books.delete(id); },
  };
  return { comics, renders, books, comic, render, book };
}

let local: MemStore;
let session: MemStore;
let idb: ReturnType<typeof memBackends>;

function seed(child: string) {
  fx.docs.set(base(child), { id: child, name: "Synthetic", photoUrl: photoObject(child) });
  fx.objects.add(photoObject(child));
  fx.objects.add(bookObject(child, PRINT_REL));
  fx.objects.add(bookObject(child, NARRATION_REL));
  for (const name of CHILD_SUBCOLLECTIONS) {
    fx.docs.set(`${base(child)}/${name}/d1`, name === "bookAssets"
      ? { bookId: "synthetic-book", files: [PRINT_REL, NARRATION_REL] }
      : name === "keepsakes" ? { synthetic: name, photoUrl: photoObject(child) }
      : name === "studioCreations" ? { synthetic: name, ownerId: UID, childId: child } : { synthetic: name });
  }
  local.setItem(`arbor.safetyChecklist.${child}`, "1");
  local.setItem(`arbor.growth.month.seen.${child}.2026-10`, "1");
  session.setItem(`arbor.screen.draft.${child}.band-3`, "{}");
  idb.comics.set(`${child}|scene`, { key: `${child}|scene`, childId: child, dataUrl: "data:image/webp;base64,AAAA", lastUsed: 1 });
  idb.renders.set(`${child}|story|en`, { id: `${child}|story|en`, childId: child, storyId: "story", lang: "en", sig: "s", savedAt: "t" } as SavedHeroRender);
  idb.books.set(`${child}-file`, { id: `${child}-file`, childId: child, ownerKey: UID, blob: new Blob(["WEBP"]) });
}

const childRemains = (child: string) => [
  ...[...fx.docs.keys()].filter((p) => p.startsWith(base(child))),
  ...[...local.map.keys(), ...session.map.keys()].filter((k) => k.includes(`.${child}`)),
  ...[...idb.comics.values()].filter((r) => r.childId === child).map((r) => `comic:${r.key}`),
  ...[...idb.renders.values()].filter((r) => r.childId === child).map((r) => `render:${r.id}`),
  ...[...idb.books.values()].filter((r) => r.childId === child).map((r) => `book:${r.id}`),
  ...[...fx.objects].filter((name) => name.startsWith(`${base(child)}/`) || name.startsWith(`children/${child}/books/`)),
];

beforeEach(() => {
  fx.docs.clear();
  fx.objects.clear();
  fx.failCollection = "";
  fx.serverErase = "ok";
  fx.firebaseEnabled = true;
  fx.afterHouseholdRead = null;
  fx.failErasedRecord = false;
  fx.beforeDelete = null;
  fx.erased = { memoryEvents: 3, shares: 1, consents: 2, consultRequests: 1 };
  local = new MemStore();
  session = new MemStore();
  vi.stubGlobal("localStorage", local as unknown as Storage);
  vi.stubGlobal("sessionStorage", session as unknown as Storage);
  idb = memBackends();
  _resetComicPageStore();
  _setComicPageBackend(idb.comic);
  _resetHeroRenderFront();
  _setHeroRenderBackend(idb.render);
  setBookAssetBackend(idb.book);
  seed(CHILD);
  seed(SIBLING);
});
afterEach(() => vi.unstubAllGlobals());

describe("B-BOOK-20 · a synthetic child through export, then erase", () => {
  it("export carries every registered sink with a complete receipt", async () => {
    const out = await exportChildData(UID, { id: CHILD, name: "Synthetic", photoUrl: photoObject(CHILD) } as ChildProfile);
    expect(out.exportReceipt.status).toBe("complete");
    expect(Object.keys(out.collections)).toEqual(CHILD_SUBCOLLECTIONS);
    for (const name of CHILD_SUBCOLLECTIONS) {
      expect(out.collections[name], name).toHaveLength(1);
      expect(out.exportReceipt.collections[name], name).toBe("included");
    }
    expect(out.profile.photoUrl).toBe(photoObject(CHILD));
    expect(out.collections.keepsakes).toEqual([expect.objectContaining({ photoUrl: photoObject(CHILD) })]);
    expect(fx.objects.has(photoObject(CHILD))).toBe(true);
    expect(Object.keys(out.serverData ?? {}).sort()).toEqual(["consents", "consultRequests", "memoryEvents", "shares"]);
    // One file per owned prefix: the photo by reference, the print and the narration as bytes.
    expect(out.privateBookAssets).toMatchObject({ status: "complete", includedFiles: 2 });
    expect(out.privateBookAssets!.files.map((f) => f.path).sort()).toEqual([NARRATION_REL, PRINT_REL].sort());
  });

  it("H26 keeps a failed native purge pending across reload until a real retry clears the sink", async () => {
    const postMessage = vi.fn().mockRejectedValueOnce(new Error("locked")).mockResolvedValue({ ok: true });
    const restart = () => vi.stubGlobal("window", {
      location: { protocol: "capacitor:", hostname: "localhost" },
      webkit: { messageHandlers: { arborKeep: { postMessage } } },
      localStorage: local, sessionStorage: session,
    });
    restart();
    const incomplete = await eraseEverything(UID, CHILD);
    expect(incomplete.sinks!["device:keepShare"]).toBe("not-reached");
    expect(settlePendingErase(UID, incomplete, local as unknown as Storage)).toBe(false);
    restart();
    const ios = await import("./iosShare");
    expect(await ios.reconcileIOSShareAccount(UID)).toBe(true);
    expect(readPendingErases(UID, local as unknown as Storage)).toHaveLength(1);
    expect(postMessage.mock.calls).toEqual([[{ action: "clear" }], [{ action: "clear" }]]);
    await finishPendingErases(UID, childId => eraseEverything(UID, childId), local as unknown as Storage);
    expect(readPendingErases(UID, local as unknown as Storage)).toHaveLength(0);
    expect(postMessage.mock.calls).toHaveLength(3);
    expect([...fx.docs.keys()].filter(p => p.startsWith(base(SIBLING)))).toHaveLength(CHILD_SUBCOLLECTIONS.length + 1);
  });

  it("H26 reports a failed native draft purge and clears the sink on retry", async () => {
    const postMessage = vi.fn().mockRejectedValueOnce(new Error("locked")).mockResolvedValue({ ok: true });
    vi.stubGlobal("window", {
      location: { protocol: "capacitor:", hostname: "localhost" },
      webkit: { messageHandlers: { arborKeep: { postMessage } } },
      localStorage: local, sessionStorage: session,
    });
    const incomplete = await eraseEverything(UID, CHILD);
    expect(incomplete.sinks!["device:keepShare"]).toBe("not-reached");
    expect(postMessage).toHaveBeenCalledWith({ action: "clear" });
    const retry = await eraseEverything(UID, CHILD);
    expect(retry.sinks!["device:keepShare"]).toBe("cleared");
  });

  it("erase: the receipt lists every registered sink, counts the Storage files, and nothing of the child remains", async () => {
    expect(childRemains(CHILD).length).toBeGreaterThan(CHILD_SUBCOLLECTIONS.length);
    const receipt = await eraseEverything(UID, CHILD);

    // Every registered sink, in register order, and nothing else.
    expect(Object.keys(receipt.sinks!)).toEqual(childSinkIds(CHILD_SUBCOLLECTIONS));
    expect(Object.values(receipt.sinks!).filter((v) => v === "not-reached")).toEqual([]);
    for (const name of CHILD_SUBCOLLECTIONS) expect(receipt.sinks![subcollectionSinkId(name)], name).toBe(1);
    expect(receipt.sinks).toMatchObject({
      profile: 1,
      "server:memoryEvents": 3,
      "server:familyChildRef": "cleared",
      "server:shares": 1,
      "server:consents": 2,
      "server:consultRequests": 1,
      "storage:photos": 1,
      "storage:books": 2,
      "device:webStorage": 3,
      "device:comicPages": "cleared",
      "device:heroRenders": "cleared",
      "device:bookAssets": "cleared",
      "device:firestoreCache": "cleared",
    });
    // What the parent reads on the receipt.
    expect(receipt.counts.storageFiles).toBe(3);
    expect(receipt.counts.clientDocs).toBe(3);
    expect(erasedRecordCount(receipt.sinks)).toBe(CHILD_SUBCOLLECTIONS.length + 1); // + the profile

    expect(childRemains(CHILD)).toEqual([]);
    expect(await getComicPage(CHILD, "scene")).toBeUndefined();
    // The sibling is untouched in every store.
    expect([...fx.docs.keys()].filter((p) => p.startsWith(base(SIBLING)))).toHaveLength(CHILD_SUBCOLLECTIONS.length + 1);
    expect([...fx.objects].filter((name) => name.includes(`/${SIBLING}/`))).toHaveLength(3);
    expect(idb.comics.has(`${SIBLING}|scene`) && idb.renders.has(`${SIBLING}|story|en`) && idb.books.has(`${SIBLING}-file`)).toBe(true);
    expect(local.getItem(`arbor.safetyChecklist.${SIBLING}`)).toBe("1");
    expect(session.getItem(`arbor.screen.draft.${SIBLING}.band-3`)).toBe("{}");
  });

  it("A2-03: the household's dates naming the child lose it, a date naming only the child goes; the family's dates and the parent's reads stay; the export carries them", async () => {
    const home = `users/${UID}/householdPlanDates`;
    // (The fixture children are both named "Synthetic", so the family's date does not say it.)
    fx.docs.set(`${home}/only`, { id: "only", title: "School pickup", childIds: [CHILD] });
    fx.docs.set(`${home}/both`, { id: "both", title: "School fair", childIds: [CHILD, SIBLING] });
    fx.docs.set(`${home}/family`, { id: "family", title: "Family day" });
    fx.docs.set(`users/${UID}/parentSavedLearn/serve-and-return`, { savedAt: "2026-11-28T10:00:00.000Z" });
    const out = await exportChildData(UID, { id: CHILD, name: "Synthetic" } as ChildProfile);
    // H05 S4: plus d1, the child's own old familyPlanDates row the carry has not handled yet.
    expect((out.accountScoped?.householdPlanDates ?? []).map((r) => (r as { id: string }).id).sort()).toEqual(["both", "d1", "family", "only"]);
    expect(out.accountScoped?.parentSavedLearn).toHaveLength(1);
    expect(out.exportReceipt.status).toBe("complete");

    const receipt = await eraseEverything(UID, CHILD);
    expect(receipt.sinks!["household:planDates"]).toBe(2);
    expect(fx.docs.has(`${home}/only`)).toBe(false);
    expect(fx.docs.get(`${home}/both`)).toMatchObject({ childIds: [SIBLING] });
    expect(fx.docs.get(`${home}/family`)).toEqual({ id: "family", title: "Family day" });
    expect(fx.docs.has(`users/${UID}/parentSavedLearn/serve-and-return`)).toBe(true);
  });

  it("H05 S2: the server already erased the household plan: the receipt shows the server's counts merged with the client's, never '· 0'", async () => {
    fx.familyPlan = { householdPlanDates: 2, legacyPlanDates: 3 };
    try {
      const receipt = await eraseEverything(UID, CHILD);
      // The client found no household date left (the server took them); its old-row delete
      // found the fixture's one row, so the legacy sink is the server's 3 plus the client's 1.
      expect(receipt.sinks!["household:planDates"]).toBe(2);
      expect(receipt.sinks![subcollectionSinkId("familyPlanDates")]).toBe(4);
    } finally {
      fx.familyPlan = null;
    }
  });

  it("H05 S2: mergeServerPlanSinks adds counts, fills a sink the client did not reach, and never invents one", () => {
    const sinks: Record<string, number | "cleared" | "not-reached"> = { "household:planDates": 1, [subcollectionSinkId("familyPlanDates")]: "not-reached" };
    mergeServerPlanSinks(sinks, { householdPlanDates: 2, legacyPlanDates: 5 });
    expect(sinks).toEqual({ "household:planDates": 3, [subcollectionSinkId("familyPlanDates")]: 5 });
    const untouched: Record<string, number | "cleared" | "not-reached"> = { "household:planDates": "not-reached" };
    mergeServerPlanSinks(untouched, undefined);
    mergeServerPlanSinks(untouched, { householdPlanDates: "x" as unknown as number });
    expect(untouched).toEqual({ "household:planDates": "not-reached" });
  });

  it("H05 S4: one child's export holds its dates, the family's and the usual week; no sibling-only date, no erased child, no other adult's email or uid", async () => {
    const home = `users/${UID}/householdPlanDates`;
    const CO = "synthetic-co-parent-uid";
    const ERASED = "synthetic-erased-child";
    const ISO = "2026-12-01T09:00:00.000Z";
    const date = (id: string, extra: Record<string, unknown>) => ({ id, kind: "event", title: "Synthetic date", date: "2026-12-10", origin: "manual", version: 1, status: "open", history: [{ at: ISO, kind: "added", by: UID }], createdBy: UID, createdAt: ISO, updatedAt: ISO, ...extra });
    fx.docs.set(`${home}/mine`, date("mine", { childIds: [CHILD], holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-co" }, history: [{ at: ISO, kind: "took", by: CO }] }));
    fx.docs.set(`${home}/sibling`, date("sibling", { childIds: [SIBLING] }));
    fx.docs.set(`${home}/with-erased`, date("with-erased", { childIds: [CHILD, ERASED], request: { toUid: CO, toEmail: "co@example.test", grantId: "g-co", fromUid: UID, note: "Can you?", askedAt: ISO, forVersion: 1, status: "asked" } }));
    fx.docs.set(`${home}/erased-only`, date("erased-only", { childIds: [ERASED] }));
    fx.docs.set(`${home}/family`, date("family", { childIds: [], holder: { uid: UID, role: "owner", email: "owner@example.test" } }));
    fx.docs.set(`${home}/usual-week`, { id: "usual-week", kind: "usual", usual: { [UID]: "Mornings", [CO]: "Thursdays" }, updatedAt: ISO, updatedBy: UID });
    fx.docs.set(`users/${UID}/scopeMigrations/erased`, { children: { [ERASED]: ISO }, at: ISO });
    const out = await exportChildData(UID, { id: CHILD, name: "Synthetic" } as ChildProfile);
    const rows = (out.accountScoped?.householdPlanDates ?? []) as Array<Record<string, any>>;
    expect(rows.map((r) => r.id).sort()).toEqual(["d1", "family", "mine", "usual-week", "with-erased"]);
    const text = JSON.stringify(rows);
    expect(text).not.toContain(CO);
    expect(text).not.toContain("co@example.test");
    expect(text).not.toContain("g-co");
    expect(text).not.toContain(ERASED);
    expect(rows.find((r) => r.id === "mine")!.holder).toEqual({ uid: "", role: "co_parent" });
    // A request keeps its status as it was (an export describes, it never changes the date).
    expect(rows.find((r) => r.id === "with-erased")!.request).toMatchObject({ toUid: "", fromUid: UID, status: "asked", note: "Can you?" });
    expect(rows.find((r) => r.id === "with-erased")!.childIds).toEqual([CHILD]);
    // The parent's own entries stay as stored; another adult's usual-week line (their own words) is left out.
    expect(rows.find((r) => r.id === "family")!.holder).toEqual({ uid: UID, role: "owner", email: "owner@example.test" });
    expect(rows.find((r) => r.id === "usual-week")!.usual).toEqual({ [UID]: "Mornings" });
    expect(out.exportReceipt.householdPlanScope).toBe(HOUSEHOLD_PLAN_EXPORT_SCOPE);
    expect(out.exportReceipt.status).toBe("complete");
  });

  it("A2-03 review 6: a write that lands on a household date while the erase runs survives; the child still comes off", async () => {
    const home = `users/${UID}/householdPlanDates`;
    fx.docs.set(`${home}/both`, { id: "both", title: "School fair", childIds: [CHILD, SIBLING], request: { status: "asked" }, updatedAt: "2026-12-06T09:00:00.000Z" });
    fx.docs.set(`${home}/only`, { id: "only", title: "School pickup", childIds: [CHILD], updatedAt: "2026-12-06T09:00:00.000Z" });
    // After the erase read the household, the co-parent answers yes on the shared date, and the
    // owner adds the sibling to the date that named only this child.
    fx.afterHouseholdRead = () => {
      fx.docs.set(`${home}/both`, { id: "both", title: "School fair", childIds: [CHILD, SIBLING], request: { status: "accepted" }, updatedAt: "2026-12-06T10:00:00.000Z" });
      fx.docs.set(`${home}/only`, { id: "only", title: "School pickup", childIds: [CHILD, SIBLING], updatedAt: "2026-12-06T10:00:00.000Z" });
    };
    const receipt = await eraseEverything(UID, CHILD);
    expect(receipt.sinks!["household:planDates"]).toBe(2);
    expect(fx.docs.get(`${home}/both`)).toEqual({ id: "both", title: "School fair", childIds: [SIBLING], request: { status: "accepted" }, updatedAt: "2026-12-06T10:00:00.000Z" });
    // The date now names the sibling too, so it stays (without the erased child).
    expect(fx.docs.get(`${home}/only`)).toEqual({ id: "only", title: "School pickup", childIds: [SIBLING], updatedAt: "2026-12-06T10:00:00.000Z" });
  });

  it("A2-03 erase race: the erase record is written before the household is read; the carry marker keeps the child carried (a reader still listing it settles)", async () => {
    const home = `users/${UID}/householdPlanDates`;
    const mig = `users/${UID}/scopeMigrations`;
    fx.docs.set(`${home}/both`, { id: "both", title: "School fair", childIds: [CHILD, SIBLING], updatedAt: "2026-12-06T09:00:00.000Z" });
    const marker = { children: [CHILD, SIBLING], carriedAt: { [CHILD]: "2026-12-01T08:00:00.000Z", [SIBLING]: "2026-12-01T08:00:00.000Z" }, sources: { [CHILD]: { both: "2026-12-06T09:00:00.000Z" } }, at: "2026-12-01T08:00:00.000Z" };
    fx.docs.set(`${mig}/householdPlanDates`, marker);
    let recordAtRead: unknown = null;
    fx.afterHouseholdRead = () => { recordAtRead = fx.docs.get(`${mig}/erased`); };
    const receipt = await eraseEverything(UID, CHILD);
    expect(parseErased(recordAtRead)).toEqual({ [CHILD]: "2026-12-06T11:00:00.000Z" });
    expect(receipt.sinks!["household:planDates"]).toBe(1);
    expect(fx.docs.get(`${home}/both`)).toMatchObject({ childIds: [SIBLING] });
    expect(fx.docs.get(`${mig}/householdPlanDates`)).toEqual(marker);
  });

  it("A2-10 (#4): the erase never prunes an older entry whose child is still in the profile list; an unlisted one past 30 days goes", async () => {
    const mig = `users/${UID}/scopeMigrations`;
    const ts = (iso: string) => ({ toMillis: () => Date.parse(iso) });
    // The sibling's own erase ran 6 Oct but its profile delete failed: it is still listed.
    fx.docs.set(base(SIBLING), { id: SIBLING, name: "Synthetic sibling" });
    fx.docs.set(`${mig}/erased`, { children: { [SIBLING]: ts("2026-10-06T08:00:00.000Z"), gone: ts("2026-10-06T08:00:00.000Z") }, at: ts("2026-11-20T08:00:00.000Z") });
    await eraseEverything(UID, CHILD);
    expect(Object.keys(parseErased(fx.docs.get(`${mig}/erased`))).sort()).toEqual([CHILD, SIBLING].sort());
  });

  it("A2-03 erase race: without the erase record the household sink is not claimed (the dates are still rewritten)", async () => {
    const home = `users/${UID}/householdPlanDates`;
    fx.docs.set(`${home}/both`, { id: "both", title: "School fair", childIds: [CHILD, SIBLING] });
    fx.failErasedRecord = true;
    const receipt = await eraseEverything(UID, CHILD);
    expect(receipt.sinks!["household:planDates"]).toBe("not-reached");
    expect(fx.docs.get(`${home}/both`)).toMatchObject({ childIds: [SIBLING] });
  });

  it("A2-10 review 1: the erase record names the child before ANY of its rows is deleted (no reader takes a deleted old row for the parent's own delete)", async () => {
    const mig = `users/${UID}/scopeMigrations`;
    const atDelete: Record<string, string[]> = {};
    fx.beforeDelete = (path) => {
      if (path.startsWith(`${base(CHILD)}/`) || path === base(CHILD)) atDelete[path] = Object.keys(parseErased(fx.docs.get(`${mig}/erased`)));
    };
    await eraseEverything(UID, CHILD);
    for (const name of ["savedLearn", "learnReads", "familyPlanDates"]) expect(atDelete[`${base(CHILD)}/${name}/d1`], name).toEqual([CHILD]);
    expect(Object.keys(atDelete)).toHaveLength(CHILD_SUBCOLLECTIONS.length + 1); // every row and the profile
    for (const [path, named] of Object.entries(atDelete)) expect(named, path).toEqual([CHILD]);
  });

  it("A2-10 review 1: without the erase record the carried old rows stay (not-reached), everything else goes, and the erase stays unfinished for the retry", async () => {
    fx.failErasedRecord = true;
    const receipt = await eraseEverything(UID, CHILD);
    for (const name of ["savedLearn", "learnReads", "familyPlanDates"]) {
      expect(receipt.sinks![subcollectionSinkId(name)], name).toBe("not-reached");
      expect(fx.docs.has(`${base(CHILD)}/${name}/d1`), name).toBe(true);
    }
    expect(receipt.sinks![subcollectionSinkId("behaviorLogs")]).toBe(1);
    expect(fx.docs.has(`${base(CHILD)}/behaviorLogs/d1`)).toBe(false);
    expect(receipt.sinks!["device:firestoreCache"]).toBe("not-reached");
    expect(receiptFinished(receipt)).toBe(false);
    // The retry (lib/pendingErase): the record goes first, then the rows.
    fx.failErasedRecord = false;
    const retry = await eraseEverything(UID, CHILD);
    for (const name of ["savedLearn", "learnReads", "familyPlanDates"]) expect(fx.docs.has(`${base(CHILD)}/${name}/d1`), name).toBe(false);
    expect(retry.sinks![subcollectionSinkId("savedLearn")]).toBe(1);
  });

  it("A2-10 review 3: without the erase record the profile is kept too (no deleted profile over kept old rows the phone-alerts job still reads); the retry deletes it", async () => {
    fx.failErasedRecord = true;
    const receipt = await eraseEverything(UID, CHILD);
    expect(fx.docs.has(`${base(CHILD)}/familyPlanDates/d1`)).toBe(true);
    expect(fx.docs.has(base(CHILD))).toBe(true);
    expect(receipt.sinks!.profile).toBe("not-reached");
    expect(receiptFinished(receipt)).toBe(false);
    fx.failErasedRecord = false;
    const retry = await eraseEverything(UID, CHILD);
    expect(fx.docs.has(base(CHILD))).toBe(false);
    expect(retry.sinks!.profile).toBe(1);
  });

  it("A2-10 review 3: a date naming two erased children (a sibling's erase already recorded, its household write never ran) is written naming neither", async () => {
    const home = `users/${UID}/householdPlanDates`;
    const mig = `users/${UID}/scopeMigrations`;
    const ts = (iso: string) => ({ toMillis: () => Date.parse(iso) });
    // The sibling's erase recorded it and deleted its profile; its household rewrite failed, so both still name it.
    fx.docs.delete(base(SIBLING));
    fx.docs.set(`${mig}/erased`, { children: { [SIBLING]: ts("2026-12-06T10:00:00.000Z") }, at: ts("2026-12-06T10:00:00.000Z") });
    fx.docs.set(`${home}/three`, { id: "three", title: "Synthetic fair", childIds: [CHILD, SIBLING, "synthetic-third"] });
    fx.docs.set(`${home}/two`, { id: "two", title: "Synthetic pickup", childIds: [CHILD, SIBLING] });
    const receipt = await eraseEverything(UID, CHILD);
    const recorded = Object.keys(parseErased(fx.docs.get(`${mig}/erased`)));
    expect(recorded.sort()).toEqual([CHILD, SIBLING].sort());
    expect(fx.docs.get(`${home}/three`)).toMatchObject({ childIds: ["synthetic-third"] });
    expect(fx.docs.has(`${home}/two`)).toBe(false);
    for (const [path, row] of fx.docs) {
      if (!path.startsWith(`${home}/`)) continue;
      const ids = (row as { childIds?: string[] }).childIds ?? [];
      expect(ids.some((c) => recorded.includes(c)), path).toBe(false);
    }
    expect(receipt.sinks!["household:planDates"]).toBe(2);
  });

  it("A2-10 review round 2: a recorded sibling still listed (its profile delete failed) is living: the erase keeps it on the dates", async () => {
    const home = `users/${UID}/householdPlanDates`;
    const mig = `users/${UID}/scopeMigrations`;
    const ts = (iso: string) => ({ toMillis: () => Date.parse(iso) });
    fx.docs.set(`${mig}/erased`, { children: { [SIBLING]: ts("2026-12-06T10:00:00.000Z") }, at: ts("2026-12-06T10:00:00.000Z") });
    fx.docs.set(`${home}/two`, { id: "two", title: "Synthetic pickup", childIds: [CHILD, SIBLING] });
    await eraseEverything(UID, CHILD);
    expect(fx.docs.has(base(SIBLING))).toBe(true);
    expect(fx.docs.get(`${home}/two`)).toMatchObject({ childIds: [SIBLING] });
  });

  it("A2-10 review 1 (sandbox): the device's erase record is written before the child's rows are removed", async () => {
    fx.firebaseEnabled = false;
    fx.docs.clear();
    local.setItem("arbor.children", JSON.stringify([{ id: CHILD, name: "Synthetic" }, { id: SIBLING, name: "Synthetic sibling" }]));
    local.setItem(`arbor.savedLearn.${CHILD}`, JSON.stringify([{ id: "card-1", savedAt: "2026-12-05T08:00:00.000Z" }]));
    let recordAtRemove: string | null | undefined;
    const removeItem = local.removeItem.bind(local);
    local.removeItem = (k: string) => { if (k === `arbor.savedLearn.${CHILD}` && recordAtRemove === undefined) recordAtRemove = local.getItem("arbor.scopeMigrations.erased"); removeItem(k); };
    await eraseEverything(undefined, CHILD);
    expect(Object.keys(JSON.parse(recordAtRemove ?? "{}"))).toEqual([CHILD]);
  });

  it("A2-03 review 5: a family date (no childIds) stays whatever its title says; only dates naming the child by id change", async () => {
    const home = `users/${UID}/householdPlanDates`;
    fx.docs.set(base(CHILD), { id: CHILD, name: "לי" });
    fx.docs.set(base(SIBLING), { id: SIBLING, name: "דילן" });
    fx.docs.set(`${home}/bag`, { id: "bag", title: "להביא את התיק שלי" });
    fx.docs.set(`${home}/pickup`, { id: "pickup", title: "איסוף ללי מהגן" });
    fx.docs.set(`${home}/family`, { id: "family", title: "אסיפת הורים" });
    fx.docs.set(`${home}/hers`, { id: "hers", title: "חוג", childIds: [CHILD] });
    const receipt = await eraseEverything(UID, CHILD);
    expect(receipt.sinks!["household:planDates"]).toBe(1);
    expect(fx.docs.has(`${home}/hers`)).toBe(false);
    expect(fx.docs.get(`${home}/bag`)).toEqual({ id: "bag", title: "להביא את התיק שלי" });
    expect(fx.docs.get(`${home}/pickup`)).toEqual({ id: "pickup", title: "איסוף ללי מהגן" });
    expect(fx.docs.get(`${home}/family`)).toEqual({ id: "family", title: "אסיפת הורים" });
  });

  it("A2-03 review 5 (sandbox): the device's household dates are read the same way", async () => {
    fx.firebaseEnabled = false;
    fx.docs.clear();
    local.setItem("arbor.children", JSON.stringify([{ id: CHILD, name: "אביב" }, { id: SIBLING, name: "לני" }]));
    const key = "arbor.householdPlanDates.@household";
    local.setItem(key, JSON.stringify([{ id: "spring", title: "טיול באביב" }, { id: "hers", title: "חוג", childIds: [CHILD] }, { id: "party", title: "יום הולדת ללני", childIds: [SIBLING] }]));
    const receipt = await eraseEverything(undefined, CHILD);
    expect(receipt.sinks!["household:planDates"]).toBe(1);
    expect(JSON.parse(local.getItem(key)!)).toEqual([{ id: "spring", title: "טיול באביב" }, { id: "party", title: "יום הולדת ללני", childIds: [SIBLING] }]);
    // A2-03 erase race: the device's erase record names the child (an in-flight carry drops it).
    expect(Object.keys(JSON.parse(local.getItem("arbor.scopeMigrations.erased")!))).toEqual([CHILD]);
  });

  it("every registered non-subcollection sink is on the receipt (the registry and the receipt cannot drift)", async () => {
    const receipt = await eraseEverything(UID, CHILD);
    for (const sink of OTHER_CHILD_SINKS) expect(receipt.sinks, sink.id).toHaveProperty([sink.id]);
  });

  it("a part the erase could not reach says so instead of claiming zero", async () => {
    fx.serverErase = "offline";
    fx.failCollection = "keepsakes";
    const receipt = await eraseEverything(UID, CHILD);
    for (const id of ["server:memoryEvents", "server:familyChildRef", "server:shares", "server:consents", "server:consultRequests", "storage:photos", "storage:books"]) {
      expect(receipt.sinks![id], id).toBe("not-reached");
    }
    expect(receipt.sinks![subcollectionSinkId("keepsakes")]).toBe("not-reached");
    expect(receipt.sinks!["device:firestoreCache"]).toBe("not-reached");
    // Everything else still went.
    expect(receipt.sinks![subcollectionSinkId("behaviorLogs")]).toBe(1);
    expect(childRemains(CHILD)).toEqual([
      `${base(CHILD)}/keepsakes/d1`,
      photoObject(CHILD),
      bookObject(CHILD, PRINT_REL),
      bookObject(CHILD, NARRATION_REL),
    ]);
  });

  it.each([
    { label: "valid rows", payload: JSON.stringify([{ id: "fixture" }]), recovered: 1 },
    { label: "malformed rows", payload: "{", recovered: "cleared" },
  ])("sandbox: a silently retained registered key ($label) is not a successful erasure", async ({ payload, recovered }) => {
    fx.firebaseEnabled = false;
    fx.docs.clear();
    fx.serverErase = "offline";
    const target = `arbor.bookReads.${CHILD}`;
    const sibling = `arbor.bookReads.${SIBLING}`;
    local.setItem(target, payload);
    local.setItem(sibling, JSON.stringify([{ id: "sibling-fixture" }]));
    const removeItem = local.removeItem.bind(local);
    local.removeItem = (key: string) => { if (key !== target) removeItem(key); };

    const blocked = await eraseEverything(undefined, CHILD);
    expect(blocked.sinks![subcollectionSinkId("bookReads")]).toBe("not-reached");
    expect(blocked.sinks!["device:webStorage"]).toBe("not-reached");
    expect(local.getItem(target)).toBe(payload);
    expect(local.getItem(sibling)).toBe(JSON.stringify([{ id: "sibling-fixture" }]));
    expect(receiptFinished(blocked)).toBe(false);

    local.removeItem = removeItem;
    const retried = await eraseEverything(undefined, CHILD);
    expect(retried.sinks![subcollectionSinkId("bookReads")]).toBe(recovered);
    expect(local.getItem(target)).toBeNull();
    expect(local.getItem(sibling)).toBe(JSON.stringify([{ id: "sibling-fixture" }]));
  });

  it.each(["", "{", "null", "[]", '{"sibling":null}', '{"sibling":"invalid"}',
    '{"children":{"sibling":"2026-12-01T08:00:00.000Z"}}',
    '{"sibling":"2026-12-01T08:00:00.000Z","another":false}'])(
    "sandbox: an unreadable erase history stays intact and the household receipt remains pending (%#)", async raw => {
      fx.firebaseEnabled = false;
      fx.docs.clear();
      fx.serverErase = "offline";
      const historyKey = "arbor.scopeMigrations.erased";
      const planKey = "arbor.householdPlanDates.@household";
      const shared = JSON.stringify([{ id: "both", childIds: [CHILD, SIBLING] }]);
      local.setItem(historyKey, raw);
      local.setItem(planKey, shared);

      const first = await eraseEverything(undefined, CHILD);
      expect(local.getItem(historyKey)).toBe(raw);
      expect(local.getItem(planKey)).toBe(shared);
      expect(first.sinks!["household:planDates"]).toBe("not-reached");
      expect(receiptFinished(first)).toBe(false);

      const stamp = new Date().toISOString();
      local.setItem(historyKey, JSON.stringify({ [SIBLING]: stamp }));
      const retry = await eraseEverything(undefined, CHILD);
      expect(retry.sinks!["household:planDates"]).toBe(1);
      expect(JSON.parse(local.getItem(historyKey)!)).toEqual({ [SIBLING]: stamp, [CHILD]: expect.any(String) });
      expect(JSON.parse(local.getItem(planKey)!)).toEqual([{ id: "both", childIds: [SIBLING] }]);
    },
  );

  it.each(["profile", "household:planDates"] as const)("sandbox: a refused %s rewrite stays pending until verified", async (sink) => {
    fx.firebaseEnabled = false;
    fx.docs.clear();
    fx.serverErase = "offline";
    const profileKey = "arbor.children";
    const planKey = "arbor.householdPlanDates.@household";
    const profiles = [{ id: CHILD, name: "Synthetic" }, { id: SIBLING, name: "Synthetic sibling" }];
    const plans = [
      { id: "own", childIds: [CHILD] },
      { id: "shared", childIds: [CHILD, SIBLING] },
      { id: "sibling", childIds: [SIBLING] },
      { id: "family" },
    ];
    local.setItem(profileKey, JSON.stringify(profiles));
    local.setItem(planKey, JSON.stringify(plans));
    const refusedKey = sink === "profile" ? profileKey : planKey;
    const before = local.getItem(refusedKey);
    const setItem = local.setItem.bind(local);
    local.setItem = (key: string, value: string) => { if (key !== refusedKey) setItem(key, value); };

    const blocked = await eraseEverything(undefined, CHILD);
    expect(blocked.sinks![sink]).toBe("not-reached");
    expect(local.getItem(refusedKey)).toBe(before);
    expect(receiptFinished(blocked)).toBe(false);

    local.setItem = setItem;
    const retry = await eraseEverything(undefined, CHILD);
    expect(retry.sinks![sink]).toBe(sink === "profile" ? 1 : 2);
    expect(JSON.parse(local.getItem(profileKey)!)).toEqual([profiles[1]]);
    expect(JSON.parse(local.getItem(planKey)!)).toEqual([
      { id: "shared", childIds: [SIBLING] }, plans[2], plans[3],
    ]);
  });

  it.each(["profile", "household:planDates"] as const)("sandbox: an unreadable shared %s list cannot claim zero or discard unrelated rows", async (sink) => {
    fx.firebaseEnabled = false;
    fx.docs.clear();
    fx.serverErase = "offline";
    const profileKey = "arbor.children";
    const planKey = "arbor.householdPlanDates.@household";
    const profiles = [{ id: CHILD }, { id: SIBLING }];
    const plans = [{ id: "own", childIds: [CHILD] }, { id: "shared", childIds: [CHILD, SIBLING] }, { id: "family" }];
    const key = sink === "profile" ? profileKey : planKey;
    const valid = sink === "profile" ? profiles : plans;
    local.setItem(profileKey, JSON.stringify(profiles));
    local.setItem(planKey, JSON.stringify(plans));
    for (const malformed of ["", JSON.stringify({ rows: valid }), JSON.stringify([...valid, { unknown: "unrelated record" }])]) {
      local.setItem(key, malformed);
      const receipt = await eraseEverything(undefined, CHILD);
      expect(receipt.sinks![sink]).toBe("not-reached");
      expect(local.getItem(key)).toBe(malformed);
      expect(receiptFinished(receipt)).toBe(false);
    }

    // Only a separately restored readable list allows a successful scoped retry.
    local.setItem(key, JSON.stringify(valid));
    const retry = await eraseEverything(undefined, CHILD);
    expect(retry.sinks![sink]).toBe(sink === "profile" ? 1 : 2);
    expect(JSON.parse(local.getItem(profileKey)!)).toEqual([profiles[1]]);
    expect(JSON.parse(local.getItem(planKey)!)).toEqual([{ id: "shared", childIds: [SIBLING] }, plans[2]]);
  });

  it("sandbox: the same walk on the device, the profile row included", async () => {
    fx.firebaseEnabled = false;
    fx.docs.clear();
    for (const name of CHILD_SUBCOLLECTIONS) {
      const ownedRows = [{ id: "d1" }, { id: "d2" }].map(row => name === "studioCreations" ? { ...row, ownerId: "local", childId: CHILD } : row);
      const siblingRows = [{ id: "d1" }].map(row => name === "studioCreations" ? { ...row, ownerId: "local", childId: SIBLING } : row);
      local.setItem(`arbor.${name}.${CHILD}`, JSON.stringify(ownedRows));
      local.setItem(`arbor.${name}.${SIBLING}`, JSON.stringify(siblingRows));
    }
    local.setItem("arbor.children", JSON.stringify([{ id: CHILD, name: "Synthetic" }, { id: SIBLING, name: "Sibling" }]));
    const exported = await exportChildData(undefined, { id: CHILD, name: "Synthetic" } as ChildProfile);
    for (const name of CHILD_SUBCOLLECTIONS) expect(exported.collections[name], name).toHaveLength(2);

    const receipt = await eraseEverything(undefined, CHILD);
    expect(Object.keys(receipt.sinks!)).toEqual(childSinkIds(CHILD_SUBCOLLECTIONS));
    for (const name of CHILD_SUBCOLLECTIONS) expect(receipt.sinks![subcollectionSinkId(name)], name).toBe(2);
    expect(receipt.sinks!.profile).toBe(1);
    expect(JSON.parse(local.getItem("arbor.children")!)).toEqual([{ id: SIBLING, name: "Sibling" }]);
    expect(childRemains(CHILD)).toEqual([]);
    for (const name of CHILD_SUBCOLLECTIONS) expect(local.getItem(`arbor.${name}.${SIBLING}`), name).not.toBeNull();
  });
});

/* Critic r1: the parent's receipt must reconcile. A forced server failure or a
   partial result is "not finished" (and says which rows were not reached); a
   clean run keeps today's complete state; a retry folds into one receipt. */
describe("B-BOOK-20 · the receipt the parent reads reconciles with the ledger", async () => {
  const { receiptView, mergeErasureReceipts, receiptTitleKey } = await import("./childDataSinks");
  const view = (r: Awaited<ReturnType<typeof eraseEverything>>) => receiptView(r.sinks, {
    memoryEvents: r.counts.memoryEvents, shares: r.counts.shares, consents: r.counts.consents ?? 0,
    consultRequests: r.counts.consultRequests ?? 0, storageFiles: r.counts.storageFiles ?? 0, clientDocs: r.counts.clientDocs ?? 0,
  });

  it.each(["comicPages", "heroRenders", "bookAssets"] as const)("keeps a failed %s device purge pending until only this child's files are gone", async (name) => {
    const sibling = childRemains(SIBLING);
    const failure = new Error("synthetic IndexedDB transaction aborted");
    if (name === "comicPages") vi.spyOn(idb.comic, "delete").mockRejectedValueOnce(failure);
    if (name === "heroRenders") vi.spyOn(idb.render, "delete").mockRejectedValueOnce(failure);
    if (name === "bookAssets") vi.spyOn(idb.book, "deleteWhere").mockRejectedValueOnce(failure);

    const first = await eraseEverything(UID, CHILD);
    expect(childRemains(CHILD)).toHaveLength(1);
    expect(Object.keys(first.sinks!)).toEqual(childSinkIds(CHILD_SUBCOLLECTIONS));
    expect(Object.entries(first.sinks!).filter(([, v]) => v === "not-reached")).toEqual([[`device:${name}`, "not-reached"]]);
    expect(view(first).rows.clientDocs).toBe("not-reached");
    expect(view(first).finished).toBe(false);
    expect(settlePendingErase(UID, first)).toBe(false);
    expect(readPendingErases("other")).toEqual([]);
    expect(JSON.stringify(readPendingErases(UID))).not.toContain(failure.message);

    await finishPendingErases(UID, id => eraseEverything(UID, id));
    expect(childRemains(CHILD)).toEqual([]);
    expect(childRemains(SIBLING)).toEqual(sibling);
    expect(readPendingErases(UID)).toEqual([]);
  });

  it.each(["other-child", "unbound"] as const)("leaves server sinks pending for a response marked %s", async response => {
    const sibling = childRemains(SIBLING);
    fx.serverErase = response;
    const first = await eraseEverything(UID, CHILD);
    expect(receiptFinished(first)).toBe(false);
    expect(first.childId).toBe(CHILD);
    for (const sink of OTHER_CHILD_SINKS.filter(s => s.kind === "server" || s.kind === "cloud-storage")) {
      expect(first.sinks![sink.id], sink.id).toBe("not-reached");
    }
    expect(first.sinks!["household:planDates"]).toBe(0);
    expect(first.sinks!["firestore:familyPlanDates"]).toBe(1);
    expect(first.counts.memoryEvents).toBe(0);
    expect(view(first).rows.storageFiles).toBe("not-reached");
    fx.serverErase = "ok";
    const finished = mergeErasureReceipts(first, await eraseEverything(UID, CHILD));
    expect(receiptFinished(finished)).toBe(true);
    expect(finished.counts.storageFiles).toBe(3);
    expect(childRemains(CHILD)).toEqual([]);
    expect(childRemains(SIBLING)).toEqual(sibling);
  });

  it("a clean run is finished: every row counts, the title is today's", async () => {
    const v = view(await eraseEverything(UID, CHILD));
    expect(v.finished).toBe(true);
    expect(v.rows).toMatchObject({ memoryEvents: 3, shares: 1, consents: 2, consultRequests: 1, storageFiles: 3, clientDocs: 3 });
    expect(v.places.records).toEqual({ total: CHILD_SUBCOLLECTIONS.length + 2, unreached: 0 }); // + the profile + A2-03 household:planDates
    expect(receiptTitleKey(v.finished)).toBe("sec.sharing.receipt.title");
  });

  it("a forced server failure (500) is not finished, and every server row says not reached", async () => {
    fx.serverErase = "offline";
    const v = view(await eraseEverything(UID, CHILD));
    expect(v.finished).toBe(false);
    expect(v.rows).toMatchObject({ memoryEvents: "not-reached", shares: "not-reached", consents: "not-reached", consultRequests: "not-reached", storageFiles: "not-reached" });
    // Critic r2: each row's state comes from its own places, so the saved
    // records the device erased are counted, not marked by the server failure.
    expect(v.rows.records).toBe(CHILD_SUBCOLLECTIONS.length + 1);
    expect(v.places.records.unreached).toBe(0);
    expect(typeof v.rows.clientDocs).toBe("number"); // the device half did run
    expect(receiptTitleKey(v.finished)).toBe("elev.learnCare.receipt.unfinishedTitle");
  });

  it("a partial result (one collection unreachable) is not finished; only its row says so", async () => {
    fx.failCollection = "keepsakes";
    const v = view(await eraseEverything(UID, CHILD));
    expect(v.finished).toBe(false);
    expect(v.rows.records).toBe("not-reached");
    expect(v.places.records).toEqual({ total: CHILD_SUBCOLLECTIONS.length + 2, unreached: 1 }); // + the profile + A2-03 household:planDates
    expect(v.rows).toMatchObject({ memoryEvents: 3, storageFiles: 3, consultRequests: 1 });
  });

  it("a receipt without a ledger proves nothing and is not finished", () => {
    expect(receiptView(undefined, { memoryEvents: 0, shares: 0, consents: 0, consultRequests: 0, storageFiles: 0, clientDocs: 0 }).finished).toBe(false);
  });

  it("a retry after the failure folds into one finished receipt", async () => {
    fx.serverErase = "offline";
    const first = await eraseEverything(UID, CHILD);
    fx.serverErase = "ok";
    const retry = await eraseEverything(UID, CHILD);
    const merged = mergeErasureReceipts(first, retry);
    const v = view(merged);
    expect(v.finished).toBe(true);
    expect(merged.sinks![subcollectionSinkId("behaviorLogs")]).toBe(1); // erased once, on the first attempt
    expect(merged.sinks!["server:memoryEvents"]).toBe(3);
    expect(Object.keys(merged.sinks!)).toEqual(childSinkIds(CHILD_SUBCOLLECTIONS));
  });
});

describe("B-BOOK-20 · the saved receipt", () => {
  it("downloads the receipt itself (counts + ledger), named by date, never the child's data", async () => {
    const { downloadDeletionReceipt } = await import("./childData");
    const blobs: Blob[] = [];
    const clicks: string[] = [];
    vi.stubGlobal("URL", { createObjectURL: (b: Blob) => { blobs.push(b); return "blob:x"; }, revokeObjectURL: () => {} });
    vi.stubGlobal("document", { createElement: () => ({ set href(_v: string) {}, set download(v: string) { clicks.push(v); }, click: () => {} }) });
    const receipt = await eraseEverything(UID, CHILD);
    downloadDeletionReceipt(receipt);
    expect(clicks).toEqual([`arbor-deletion-receipt-${receipt.erasedAt.slice(0, 10)}.json`]);
    const saved = JSON.parse(await blobs[0].text());
    expect(saved).toEqual(JSON.parse(JSON.stringify(receipt)));
    expect(Object.keys(saved.sinks)).toEqual(childSinkIds(CHILD_SUBCOLLECTIONS));
    expect(JSON.stringify(saved)).not.toContain("Synthetic");
  });
});
