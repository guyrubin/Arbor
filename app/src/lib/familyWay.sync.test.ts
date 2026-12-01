/**
 * B-PLAY-21 — the Done clause, end to end through the REAL sync hook.
 *
 * `useFamilyWaySync` runs with React replaced by a tiny hook runtime, the
 * Firestore client by one shared in-memory "server" (the account document two
 * signed-in devices read, held to the same shape firestore.rules
 * validFamilyWay enforces), and each device keeps its own localStorage and
 * its own window. The parent changes the charter and the tone the way the
 * app does (FamilyFormation's commit, ArborContext's chooseLens), and the
 * second device signs in and shows both. Synthetic data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const h = vi.hoisted(() => {
  type Slot = { v?: unknown; deps?: unknown[]; cleanup?: unknown };
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  let current: { slots: Slot[]; i: number; effects: (() => void)[] } | null = null;
  const react = {
    useRef(init: unknown) {
      const c = current!; const k = c.i++;
      if (!(k in c.slots)) c.slots[k] = { v: { current: init } };
      return c.slots[k].v;
    },
    useEffect(fn: () => unknown, deps: unknown[]) {
      const c = current!; const k = c.i++; const slot = c.slots[k];
      if (slot && same(slot.deps, deps)) return;
      const prev = slot?.cleanup;
      c.slots[k] = { deps };
      c.effects.push(() => { if (typeof prev === "function") prev(); c.slots[k].cleanup = fn(); });
    },
  };
  const runtime = () => {
    const ctx = { slots: [] as Slot[], i: 0, effects: [] as (() => void)[] };
    return {
      render(hook: () => void) { current = ctx; ctx.i = 0; ctx.effects = []; hook(); current = null; for (const e of ctx.effects) e(); },
      unmount() { for (const s of ctx.slots) if (s && typeof s.cleanup === "function") (s.cleanup as () => void)(); },
    };
  };
  /** The account documents, by path (one Firestore both devices reach). */
  const server = new Map<string, Record<string, unknown>>();
  const calls = { reads: 0, writes: 0, rejected: 0 };
  const ISO = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$/;
  /** firestore.rules validFamilyWay, mirrored: a write out of shape is refused. */
  const inShape = (path: string, d: Record<string, unknown>) => {
    const keys = Object.keys(d).sort().join(",");
    return /^users\/[^/]+\/familyWay\/current$/.test(path)
      && keys === "charter,lens,updatedAt"
      && (d.charter === null || (Array.isArray(d.charter) && d.charter.length <= 12))
      && (d.lens === null || (typeof d.lens === "string" && d.lens.length >= 1 && d.lens.length <= 64))
      && typeof d.updatedAt === "string" && ISO.test(d.updatedAt);
  };
  const firestore = {
    doc: (_db: unknown, path: string) => ({ path }),
    getDoc: async (ref: { path: string }) => {
      calls.reads += 1;
      const data = server.get(ref.path);
      return { exists: () => data !== undefined, data: () => (data === undefined ? undefined : JSON.parse(JSON.stringify(data))) };
    },
    setDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
      if (!inShape(ref.path, data)) { calls.rejected += 1; throw new Error("permission-denied"); }
      calls.writes += 1;
      server.set(ref.path, JSON.parse(JSON.stringify(data)));
    },
    collection: () => ({}), getDocs: async () => ({ docs: [] }), deleteDoc: async () => undefined,
  };
  const auth = { uid: "u-synthetic-1" as string | null };
  const fb = { enabled: true };
  return { react, runtime, server, calls, firestore, auth, fb };
});

vi.mock("react", () => ({ ...h.react, default: h.react }));
vi.mock("firebase/firestore", () => h.firestore);
vi.mock("./firebase", () => ({ db: {}, auth: null, get firebaseEnabled() { return h.fb.enabled; } }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: h.auth.uid ? { uid: h.auth.uid } : null }) }));

import { useFamilyWaySync } from "../hooks/useFamilyWaySync";
import {
  FAMILY_WAY_APPLIED_EVENT, FAMILY_WAY_STAMP_KEY, FAMILY_WAY_SYNC_FLAG, LENS_KEY,
  chooseFamilyLens, familyWayPath, noteFamilyWayChange, readLocalFamilyWay,
} from "./familyWay";
import { FAMILY_CHARTER_KEY, saveFamilyCharter } from "./familyCharter";
import { CHILD_SUBCOLLECTIONS, eraseEverything, exportChildData } from "./childData";
import type { ChildProfile } from "../types";

const UID = "u-synthetic-1";
const DOC = familyWayPath(UID);
const SRC = path.resolve(__dirname, "..");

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

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

/** One signed-in device: its own storage, its own window, the shared server. */
function device(seed: Record<string, string> = {}) {
  const { map, store } = memStorage(seed);
  const win = new EventTarget();
  const tones: string[] = [];
  let applied = 0;
  win.addEventListener(FAMILY_WAY_APPLIED_EVENT, () => { applied += 1; });
  let rt = h.runtime();
  const use = () => { vi.stubGlobal("localStorage", store); vi.stubGlobal("window", win); };
  return {
    map, store, tones,
    get applied() { return applied; },
    /** Open the app signed in (the hook's effect runs: read, then listen). */
    async signIn() { use(); rt.render(() => useFamilyWaySync((lens) => tones.push(lens))); await flush(); },
    /** FamilyFormation's commit: save the charter, stamp, fire. */
    async saveCharter(values: string[], at: string) { use(); saveFamilyCharter(values); noteFamilyWayChange(undefined, new Date(at)); await flush(); },
    /** ArborContext's chooseLens: store the tone, stamp, fire. */
    async chooseTone(lens: string, at: string) { use(); chooseFamilyLens(lens, undefined, new Date(at)); await flush(); },
    /** Sign out: the hook unmounts; a later sign-in mounts it afresh. */
    signOut() { use(); rt.unmount(); rt = h.runtime(); },
    local() { return readLocalFamilyWay(store); },
  };
}

beforeEach(() => { h.server.clear(); h.calls.reads = 0; h.calls.writes = 0; h.calls.rejected = 0; h.auth.uid = UID; h.fb.enabled = true; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("B-PLAY-21 — set on one device, the charter and the tone appear on a second signed-in device", () => {
  it("phone writes both; the laptop signs in and shows both (tone handed to live state, Family page told to reload)", async () => {
    const phone = device();
    await phone.signIn();
    expect(h.calls.writes).toBe(0); // nothing to migrate, nothing written
    await phone.saveCharter(["Courage", "Honesty"], "2026-12-01T09:00:00.000Z");
    await phone.chooseTone("Gentle Coach", "2026-12-01T09:01:00.000Z");
    expect(h.calls.rejected).toBe(0);
    expect(h.server.get(DOC)).toEqual({ charter: ["Courage", "Honesty"], lens: "Gentle Coach", updatedAt: "2026-12-01T09:01:00.000Z" });

    // The laptop: its own storage still holds the app's default tone from a
    // load (never stamped), which must not win over the parent's choice.
    const laptop = device({ [LENS_KEY]: "Integrated Balanced" });
    await laptop.signIn();
    expect(laptop.local()).toMatchObject({ charter: ["Courage", "Honesty"], lens: "Gentle Coach" });
    expect(laptop.tones).toEqual(["Gentle Coach"]);
    expect(laptop.applied).toBe(1);
    expect(JSON.parse(laptop.map.get(FAMILY_CHARTER_KEY)!)).toEqual(["Courage", "Honesty"]);
  });

  it("the newest change wins back the other way: the laptop edits, the phone signs in again and follows", async () => {
    const phone = device();
    await phone.signIn();
    await phone.saveCharter(["Courage"], "2026-12-01T09:00:00.000Z");
    await phone.chooseTone("Gentle Coach", "2026-12-01T09:00:30.000Z");
    phone.signOut();

    const laptop = device();
    await laptop.signIn();
    await laptop.chooseTone("Calm Explainer", "2026-12-01T10:00:00.000Z");
    await laptop.saveCharter(["Courage", "Patience"], "2026-12-01T10:01:00.000Z");
    expect(h.server.get(DOC)).toMatchObject({ charter: ["Courage", "Patience"], lens: "Calm Explainer" });

    await phone.signIn();
    expect(phone.local()).toEqual({ charter: ["Courage", "Patience"], lens: "Calm Explainer", updatedAt: "2026-12-01T10:01:00.000Z" });
    expect(phone.tones).toEqual(["Calm Explainer"]);
  });

  it("a device that had a charter before sync migrates it once on sign-in", async () => {
    const old = device({ [FAMILY_CHARTER_KEY]: JSON.stringify(["Kindness"]), [LENS_KEY]: "Gentle Coach" });
    await old.signIn();
    expect(h.calls.rejected).toBe(0);
    expect(h.server.get(DOC)).toMatchObject({ charter: ["Kindness"], lens: "Gentle Coach" });
    expect(old.map.get(FAMILY_WAY_STAMP_KEY)).toBe((h.server.get(DOC) as { updatedAt: string }).updatedAt);
    const next = device();
    await next.signIn();
    expect(next.local()).toMatchObject({ charter: ["Kindness"], lens: "Gentle Coach" });
  });

  it("on by default: no flag is needed; a device that opted out (\"0\") neither reads nor writes", async () => {
    const out = device({ [FAMILY_WAY_SYNC_FLAG]: "0" });
    await out.signIn();
    await out.chooseTone("Gentle Coach", "2026-12-01T09:00:00.000Z");
    expect(h.calls.reads + h.calls.writes).toBe(0);
    expect(h.server.has(DOC)).toBe(false);
  });

  it("signed out (or the local sandbox) never reaches the server", async () => {
    h.auth.uid = null;
    const a = device();
    await a.signIn();
    h.auth.uid = "local-sandbox";
    const b = device();
    await b.signIn();
    expect(h.calls.reads + h.calls.writes).toBe(0);
  });

  it("after sign-out a change on this device stays here (the listener is removed)", async () => {
    const phone = device();
    await phone.signIn();
    phone.signOut();
    await phone.chooseTone("Gentle Coach", "2026-12-01T09:00:00.000Z");
    expect(h.calls.writes).toBe(0);
  });

  it("the open Family page reloads its charter when a newer copy lands (FamilyFormation listens)", () => {
    const family = readFileSync(path.join(SRC, "components", "sections", "FamilyFormation.tsx"), "utf8");
    expect(family).toContain("window.addEventListener(FAMILY_WAY_APPLIED_EVENT, reload);");
    expect(family).toContain("setValues(initialCharterValues(undefined, uiLang)); setSaved(hasSavedFamilyCharter());");
  });
});

describe("B-PLAY-21 — export holds both; erase", () => {
  it("the synced device's data export carries the charter and the tone", async () => {
    const phone = device();
    await phone.signIn();
    await phone.saveCharter(["Courage", "Honesty"], "2026-12-01T09:00:00.000Z");
    await phone.chooseTone("Gentle Coach", "2026-12-01T09:01:00.000Z");
    const laptop = device();
    await laptop.signIn();
    // Export through the local path (no Firestore session in this harness);
    // familyWay is read from the device store either way.
    h.fb.enabled = false;
    vi.stubGlobal("localStorage", laptop.store);
    vi.stubGlobal("sessionStorage", memStorage().store);
    const out = await exportChildData(undefined, { id: "c-synthetic-1", name: "Synthetic" } as ChildProfile);
    expect(out.familyWay).toEqual({ charter: ["Courage", "Honesty"], lens: "Gentle Coach" });
  });

  it("a child erase leaves the family's way (it is family-level: a sibling keeps it); account deletion removes it", async () => {
    const { map, store } = memStorage({
      [FAMILY_CHARTER_KEY]: JSON.stringify(["Courage"]), [LENS_KEY]: "Gentle Coach", [FAMILY_WAY_STAMP_KEY]: "2026-12-01T09:00:00.000Z",
    });
    vi.stubGlobal("localStorage", store);
    vi.stubGlobal("sessionStorage", memStorage().store);
    h.fb.enabled = false;
    await eraseEverything(undefined, "c-synthetic-1");
    expect(map.get(LENS_KEY)).toBe("Gentle Coach");
    expect(map.has(FAMILY_CHARTER_KEY)).toBe(true);
    expect(CHILD_SUBCOLLECTIONS).not.toContain("familyWay");
    // Account deletion: the device wipe removes every arbor* key (all three
    // family-way keys qualify) and the server recursively deletes users/{uid}
    // (the document's parent). The emulator test runs that delete for real.
    const modal = readFileSync(path.join(SRC, "components", "layout", "DeleteAccountModal.tsx"), "utf8");
    expect(modal).toContain('if (key.startsWith("arbor")) localStorage.removeItem(key);');
    for (const key of [FAMILY_CHARTER_KEY, LENS_KEY, FAMILY_WAY_STAMP_KEY]) expect(key.startsWith("arbor")).toBe(true);
    expect(DOC.startsWith(`users/${UID}/`)).toBe(true);
  });
});
