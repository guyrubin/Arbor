/**
 * H31 (works offline) — freshness labels, the sync store's last-sync time and
 * waiting count, the offline setting (Settings › On your phone), the worker
 * message, kid narration for offline books, and no reload with no signal.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asOfLabel, pendingLabel } from "./freshness";
import { offlineKeepingOn, saveDataOn, setOfflineKeepingAccount, syncOfflineKeeping, tellWorkerOfflinePlaces } from "./offlineKeeping";
import { getPhoneSetting, PHONE_SETTINGS_KEY } from "../phoneSettings";
import { __resetFreshnessForTests as __resetSyncStoreForTests, getFreshnessSnapshot as getSyncSnapshot, markSynced, subscribeFreshness as subscribeSyncStatus, trackPendingWrite } from "./freshnessStore";
import { reloadIntoCurrentBuild } from "../staleBuild";
import { libraryBookNarrationUrls, precacheKidArt } from "../kidOfflineArt";
import { en, he } from "../i18nElevation/syncstatus";

const at = (h: number, m: number, day = 2) => new Date(2026, 11, day, h, m).getTime();
const NOW = new Date(2026, 11, 2, 19, 40);

describe("freshness labels", () => {
  it("says the time of the last sync today, yesterday, or with the date", () => {
    expect(asOfLabel(at(14, 2), "en", NOW)).toBe("As of 14:02");
    expect(asOfLabel(at(21, 40, 1), "en", NOW)).toBe("As of yesterday 21:40");
    expect(asOfLabel(at(9, 5, 28), "en", new Date(2026, 11, 30, 10))).toMatch(/^As of 28 Dec, 09:05$/);
    expect(asOfLabel(at(14, 2), "he", NOW)).toBe("נכון ל־14:02");
    expect(asOfLabel(null, "en", NOW)).toBeNull();
  });
  it("never claims a time in the future", () => {
    expect(asOfLabel(at(23, 59), "en", NOW)).toBe("As of 19:40");
  });
  it("counts what will sync, offline and after reconnecting", () => {
    expect(pendingLabel(0, "en", false)).toBeNull();
    expect(pendingLabel(1, "en", false)).toBe("1 change saved on this phone · will sync");
    expect(pendingLabel(3, "en", false)).toBe("3 changes saved on this phone · will sync");
    expect(pendingLabel(3, "en", true)).toBe("Back online. Sending 3 changes…");
    expect(pendingLabel(1, "he", false)).toBe("שינוי אחד שמור בטלפון · יסונכרן");
    expect(pendingLabel(2, "he", true)).toBe("החיבור חזר. שולחים 2 שינויים…");
  });
  it("every new string has its Hebrew twin and no technical words", () => {
    const keys = Object.keys(en).filter((k) => /offline|asOf|pending|sending|answersOffline|notKept/.test(k));
    expect(keys.length).toBeGreaterThanOrEqual(10);
    for (const k of keys) expect(he[k]).toMatch(/[֐-׿]/);
  });
});

describe("syncStore — last sync and waiting writes", () => {
  beforeEach(() => __resetSyncStoreForTests());
  it("records the last server answer and only moves forward", () => {
    markSynced(at(14, 2));
    markSynced(at(13, 0));
    expect(getSyncSnapshot().lastSyncedAt).toBe(at(14, 2));
  });
  it("emits once per shown minute, not per snapshot", () => {
    const l = vi.fn();
    subscribeSyncStatus(l);
    markSynced(at(14, 2));
    markSynced(at(14, 2) + 10_000);
    markSynced(at(14, 3));
    expect(l).toHaveBeenCalledTimes(2);
  });
  it("counts a write until the server confirms or refuses it; a confirmation is a sync", async () => {
    let ok!: () => void;
    let no!: (e: Error) => void;
    const a = new Promise<void>((r) => { ok = r; });
    const b = new Promise<void>((_, j) => { no = j; });
    trackPendingWrite(a);
    trackPendingWrite(b);
    expect(getSyncSnapshot().pending).toBe(2);
    ok();
    await a;
    await Promise.resolve();
    expect(getSyncSnapshot().pending).toBe(1);
    expect(getSyncSnapshot().lastSyncedAt).not.toBeNull();
    no(new Error("rules"));
    await b.catch(() => {});
    await Promise.resolve();
    expect(getSyncSnapshot().pending).toBe(0);
  });
});

describe("Settings › On your phone › offline (H32 store, read here)", () => {
  const storage = (value: unknown) => ({ getItem: (k: string) => (k === PHONE_SETTINGS_KEY ? JSON.stringify(value) : null), setItem: () => {} });
  it("is on by default and per account", () => {
    expect(getPhoneSetting("offline", "u1", { getItem: () => null, setItem: () => {} }).on).toBe(true);
    const s = storage({ u1: { offline: { on: false } }, _: { offline: { on: true } } });
    expect(getPhoneSetting("offline", "u1", s).on).toBe(false);
    expect(getPhoneSetting("offline", "u2", s).on).toBe(true);
    expect(getPhoneSetting("offline", null, s).on).toBe(true);
    expect(getPhoneSetting("offline", "u1", { getItem: () => "{not json", setItem: () => {} }).on).toBe(true);
  });
  it("tells the worker with a boolean only", () => {
    const worker = { postMessage: vi.fn() };
    expect(tellWorkerOfflinePlaces(true, worker)).toBe(true);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "offline-places", on: true });
    expect(tellWorkerOfflinePlaces(false, null)).toBe(false);
  });
});

describe("Kids T15 — books opened before still read offline", () => {
  const post = vi.fn();
  beforeEach(() => {
    post.mockReset();
    vi.stubGlobal("navigator", { serviceWorker: { controller: { postMessage: post } } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setOfflineKeepingAccount(null);
  });
  it("a library book's shared narration (name-free files only) is listed for the reading language", async () => {
    const { fiveSmoothStones } = await import("../library/books/fiveSmoothStones");
    const enUrls = libraryBookNarrationUrls(fiveSmoothStones, "en");
    expect(enUrls.length).toBeGreaterThan(0);
    expect(enUrls.every((u) => u.startsWith("/audio/books/five-smooth-stones/") && /\/en\//.test(u))).toBe(true);
    const heUrls = libraryBookNarrationUrls(fiveSmoothStones, "he");
    expect(heUrls.every((u) => /\/he-[mf]\//.test(u))).toBe(true);
  });
  it("art and narration go to their own worker caches", () => {
    precacheKidArt(["/visuals/a.webp", "/audio/books/b/s/en/p1.mp3", "/api/x"]);
    expect(post).toHaveBeenCalledWith({ type: "kid-art-precache", urls: ["/visuals/a.webp"] });
    expect(post).toHaveBeenCalledWith({ type: "kid-audio-precache", urls: ["/audio/books/b/s/en/p1.mp3"] });
  });
  it("nothing is warmed while the offline setting is off", () => {
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ u1: { offline: { on: false } } }) });
    setOfflineKeepingAccount("u1");
    expect(offlineKeepingOn()).toBe(false);
    precacheKidArt(["/visuals/a.webp"]);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("chunk recovery with no signal", () => {
  it("never reloads offline (the page is not kept yet; a reload would fail too)", () => {
    const reload = vi.fn();
    const store = new Map<string, string>();
    const env = { now: () => 1_000_000, reload, storage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } };
    expect(reloadIntoCurrentBuild({ ...env, online: () => false })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(store.size).toBe(0); // the one-reload window is still there for when the signal returns
    expect(reloadIntoCurrentBuild({ ...env, online: () => true })).toBe(true);
  });
});

describe("H31 — the offline places download waits for an idle page and respects Data Saver", () => {
  const nav = globalThis.navigator as unknown as Record<string, unknown>;
  const setNavigator = (value: unknown) => Object.defineProperty(globalThis, "navigator", { value, configurable: true, writable: true });
  let original: unknown;
  const local = new Map<string, string>();
  const localStorage = { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => { local.set(k, v); }, removeItem: (k: string) => { local.delete(k); } };
  beforeEach(() => { original = globalThis.navigator; local.clear(); vi.stubGlobal("localStorage", localStorage); });
  afterEach(() => { setNavigator(original); vi.unstubAllGlobals(); });

  it("tells 'on' only once the scheduler runs, and not under Data Saver; 'off' at once", () => {
    const post = vi.fn();
    const listeners: Record<string, () => void> = {};
    const sw = { controller: { postMessage: post }, addEventListener: (t: string, f: () => void) => { listeners[t] = f; }, removeEventListener: vi.fn() };
    setNavigator({ ...(nav ?? {}), serviceWorker: sw, connection: { saveData: false } });
    let pending: (() => void) | null = null;
    const cancel = vi.fn();
    const stop = syncOfflineKeeping("u1", (run) => { pending = run; return cancel; });
    expect(post).not.toHaveBeenCalled(); // nothing competes with the first paint
    pending!();
    expect(post).toHaveBeenCalledWith({ type: "offline-places", on: true });
    post.mockReset();
    // Data Saver: the idle run sends nothing.
    setNavigator({ ...(nav ?? {}), serviceWorker: sw, connection: { saveData: true } });
    listeners.controllerchange();
    pending!();
    expect(post).not.toHaveBeenCalled();
    // Off is told at once, cancelling a pending 'on'.
    localStorage.setItem(PHONE_SETTINGS_KEY, JSON.stringify({ u1: { offline: { on: false } } }));
    listeners.controllerchange();
    expect(post).toHaveBeenCalledWith({ type: "offline-places", on: false });
    stop();
  });

  it("reads Data Saver defensively", () => {
    expect(saveDataOn({ connection: { saveData: true } })).toBe(true);
    expect(saveDataOn({})).toBe(false);
    expect(saveDataOn(undefined)).toBe(false);
  });
});
