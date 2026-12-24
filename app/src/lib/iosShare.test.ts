import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acknowledgeIOSShare, clearIOSShare, iosShareAvailable, reconcileIOSShareAccount, syncIOSShare } from "./iosShare";
import { admitKeepInbound, clearKeepInbound, KEEP_INBOUND_EVENT, KEEP_INBOUND_TTL_MS,
  holdKeepInbound, peekKeepInbound, takeAdmittedPlan } from "./keepInbound";
import { bindPhoneSettingsAccount, setPhoneSetting } from "./phoneSettings";
import { setKidModeActive } from "./kidModeGate";

const uid = "synthetic-parent";
const id = "3344deaa-278f-42f2-b313-ac9c7e8bb5d1";
const draft = () => ({ id, text: "School trip Tuesday at 10:00", at: Date.now() });
const postMessage = vi.fn();
const held = vi.fn();
const sessionWrite = vi.fn();

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, val: string) => storage.set(key, val),
  });
  vi.stubGlobal("sessionStorage", { setItem: sessionWrite, getItem: () => null, removeItem: vi.fn() });
  const win = Object.assign(new EventTarget(), {
    location: { protocol: "capacitor:", hostname: "localhost" },
    webkit: { messageHandlers: { arborKeep: { postMessage } } },
  });
  win.addEventListener(KEEP_INBOUND_EVENT, held);
  vi.stubGlobal("window", win);
  bindPhoneSettingsAccount(uid);
  postMessage.mockReset().mockResolvedValue({ ok: true });
  held.mockClear();
  sessionWrite.mockClear();
});

afterEach(async () => {
  vi.useRealTimers();
  setKidModeActive(false);
  bindPhoneSettingsAccount(null);
  postMessage.mockReset().mockResolvedValue({ ok: true });
  await clearIOSShare();
  clearKeepInbound();
  vi.unstubAllGlobals();
});

describe("H26 • private iOS handoff", () => {
  it.each(["Bring a hat on Thursday", "ביום חמישי להביא כובע"])("admits %s once through the existing parent gate and acknowledges only after review", async text => {
    const share = { ...draft(), text };
    postMessage.mockResolvedValueOnce(share).mockResolvedValueOnce(share);
    expect(await syncIOSShare(uid)).toBe(true);
    expect(await syncIOSShare(uid)).toBe(true);
    expect(held).toHaveBeenCalledTimes(1);
    expect(sessionWrite).not.toHaveBeenCalled();
    expect(takeAdmittedPlan()).toBeNull();
    expect(admitKeepInbound()).toBe(true);
    expect(takeAdmittedPlan()).toMatchObject({ text, to: "plan", via: "share", nativeId: id });
    expect(takeAdmittedPlan()).toBeNull();
    expect(await acknowledgeIOSShare("other", id)).toBe(false);
    expect(await acknowledgeIOSShare(uid, "different")).toBe(false);
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(await acknowledgeIOSShare(uid, id)).toBe(true);
    expect(postMessage).toHaveBeenLastCalledWith({ action: "ack", uid, id });
    expect(JSON.stringify(postMessage.mock.calls)).not.toContain(text);
  });

  it("keeps the channel out of Safari, remote sites and older builds", async () => {
    expect(iosShareAvailable()).toBe(true);
    vi.stubGlobal("window", { ...window, location: { protocol: "https:", hostname: "localhost" } });
    expect(iosShareAvailable()).toBe(false);
    expect(await syncIOSShare(uid)).toBe(true);
    vi.stubGlobal("window", { location: { protocol: "capacitor:", hostname: "localhost" } });
    expect(iosShareAvailable()).toBe(false);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("checks cold-launch ownership before profile load without activating the sheet or requesting content", async () => {
    bindPhoneSettingsAccount(null);
    expect(await reconcileIOSShareAccount(uid)).toBe(true);
    expect(postMessage.mock.calls).toEqual([[{ action: "check", uid }]]);
    expect(held).not.toHaveBeenCalled();
    expect(peekKeepInbound()).toBeNull();
  });

  it("revokes immediately if B stays in onboarding or profile recovery and never mounts the gate", async () => {
    postMessage.mockResolvedValueOnce(draft());
    await syncIOSShare(uid);
    expect(peekKeepInbound()?.nativeId).toBe(id);
    const pending = reconcileIOSShareAccount("synthetic-B");
    expect(peekKeepInbound()).toBeNull();
    bindPhoneSettingsAccount("synthetic-B");
    expect(await pending).toBe(true);
    expect(postMessage).toHaveBeenLastCalledWith({ action: "clear" });
    bindPhoneSettingsAccount(uid);
    expect(peekKeepInbound()).toBeNull();
    expect(await acknowledgeIOSShare(uid, id)).toBe(false);
  });

  it("sign-out, local sandbox, Kid Mode and disabled sharing can only revoke", async () => {
    await syncIOSShare(null);
    await syncIOSShare("local-sandbox");
    setKidModeActive(true);
    await syncIOSShare(uid);
    setKidModeActive(false);
    setPhoneSetting("share", { on: false }, uid);
    await syncIOSShare(uid);
    expect(postMessage.mock.calls).toEqual(Array.from({ length: 4 }, () => [{ action: "clear" }]));
    expect(held).not.toHaveBeenCalled();
  });

  it.each(["account", "kid", "switch", "erase"])("ignores a reply arriving after %s changes", async boundary => {
    let finish!: (v: unknown) => void;
    postMessage.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const pending = syncIOSShare(uid);
    if (boundary === "account") bindPhoneSettingsAccount("synthetic-B");
    if (boundary === "kid") setKidModeActive(true);
    if (boundary === "switch") setPhoneSetting("share", { on: false }, uid);
    if (boundary === "erase") await clearIOSShare();
    finish(draft());
    await pending;
    expect(held).not.toHaveBeenCalled();
    expect(peekKeepInbound()).toBeNull();
  });

  it("a pending web or voice draft is never overwritten by native words", async () => {
    holdKeepInbound({ text: "Existing draft", at: Date.now(), via: "voice", to: "moment" });
    postMessage.mockResolvedValueOnce(draft());
    expect(await syncIOSShare(uid)).toBe(false);
    expect(peekKeepInbound()?.text).toBe("Existing draft");
  });

  it("late or malformed payloads never open review", async () => {
    for (const patch of [
      { text: "" }, { text: "x".repeat(4001) }, { text: "\u202e " }, { id: "bad" },
      { at: Date.now() - KEEP_INBOUND_TTL_MS }, { at: Date.now() + 60_000 }, { at: NaN },
    ]) {
      postMessage.mockResolvedValueOnce({ ...draft(), ...patch });
      expect(await syncIOSShare(uid)).toBe(false);
    }
    expect(held).not.toHaveBeenCalled();
  });

  it("erasure revokes held text and signals an already mounted review", async () => {
    const closed = vi.fn();
    window.addEventListener("arbor:ios-share-cleared", closed);
    postMessage.mockResolvedValueOnce(draft());
    await syncIOSShare(uid);
    expect(peekKeepInbound()?.nativeId).toBe(id);
    await clearIOSShare();
    expect(peekKeepInbound()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("a dropped acknowledgement retries on foreground without another review", async () => {
    const share = draft();
    postMessage.mockResolvedValueOnce(share).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(share);
    await syncIOSShare(uid);
    admitKeepInbound();
    takeAdmittedPlan();
    expect(await acknowledgeIOSShare(uid, id)).toBe(false);
    expect(await syncIOSShare(uid)).toBe(true);
    expect(held).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenLastCalledWith({ action: "ack", uid, id });
  });

  it("a stalled bridge times out and a fresh foreground check can recover", async () => {
    vi.useFakeTimers();
    postMessage.mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce(draft());
    const pending = syncIOSShare(uid);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toBe(false);
    expect(await syncIOSShare(uid)).toBe(true);
    expect(held).toHaveBeenCalledTimes(1);
  });
});

describe("H26 • lost native channel", () => {
  function disconnect() {
    const handlers = (window as unknown as { webkit: { messageHandlers: { arborKeep?: unknown } } }).webkit.messageHandlers;
    const saved = handlers.arborKeep;
    delete handlers.arborKeep;
    return () => { handlers.arborKeep = saved; };
  }

  it("revokes a mounted review immediately but never reports a lost channel as a confirmed purge", async () => {
    const closed = vi.fn();
    window.addEventListener("arbor:ios-share-cleared", closed);
    postMessage.mockResolvedValueOnce(draft());
    await syncIOSShare(uid);
    expect(peekKeepInbound()?.nativeId).toBe(id);
    const restore = disconnect();
    expect(await clearIOSShare()).toBe(false);
    expect(peekKeepInbound()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(await clearIOSShare()).toBe(false);
    restore();
    expect(await clearIOSShare()).toBe(true);
    expect(postMessage).toHaveBeenLastCalledWith({ action: "clear" });
  });

  it("invalidates an in-flight reply even if the handler disappears before the erase", async () => {
    let finish!: (v: unknown) => void;
    postMessage.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const pending = syncIOSShare(uid);
    const restore = disconnect();
    const result = await clearIOSShare();
    finish(draft());
    await pending;
    restore();
    expect(held).not.toHaveBeenCalled();
    expect(peekKeepInbound()).toBeNull();
    expect(result).toBe(false);
  });

  it("keeps an older shell with no share capability a no-op", async () => {
    disconnect();
    expect(await clearIOSShare()).toBe(true);
    expect(postMessage).not.toHaveBeenCalled();
  });
});

it("retries an unconfirmed purge before a foreground sync may read native text", async () => {
  postMessage.mockRejectedValueOnce(new Error("locked"));
  expect(await clearIOSShare()).toBe(false);
  expect(await syncIOSShare(uid)).toBe(true);
  expect(postMessage.mock.calls).toEqual([[{ action: "clear" }], [{ action: "clear" }]]);
  expect(held).not.toHaveBeenCalled();
  expect(await syncIOSShare(uid)).toBe(true);
  expect(postMessage).toHaveBeenLastCalledWith({ action: "sync", uid });
});

describe("H26 • a replacement WebView cannot recover a revoked draft", () => {
  async function restart(withChannel = true) {
    vi.resetModules();
    const next = Object.assign(new EventTarget(), {
      location: { protocol: "capacitor:", hostname: "localhost" },
      webkit: { messageHandlers: withChannel ? { arborKeep: { postMessage } } : {} },
    });
    next.addEventListener(KEEP_INBOUND_EVENT, held);
    vi.stubGlobal("window", next);
    const ios = await import("./iosShare");
    (await import("./phoneSettings")).bindPhoneSettingsAccount(uid);
    return ios;
  }

  it.each(["foreground", "account"])("retries a failed native purge before %s reads, even without a receipt", async path => {
    let locked = true, present = true;
    postMessage.mockImplementation(async ({ action }) => {
      if (action === "clear") {
        if (locked) throw new Error("locked");
        present = false;
      }
      return action === "sync" && present ? draft() : { ok: true };
    });
    expect(await clearIOSShare()).toBe(false);
    expect(localStorage.getItem("arbor.iosKeepPurge")).toBe("pending");
    const missing = await restart(false);
    expect(await missing.clearIOSShare()).toBe(false);
    expect(await missing.syncIOSShare(uid)).toBe(false);
    const ios = await restart();
    const refresh = path === "account" ? ios.reconcileIOSShareAccount : ios.syncIOSShare;
    expect(await refresh(uid)).toBe(false);
    locked = false;
    expect(await refresh(uid)).toBe(true);
    expect(present).toBe(false);
    expect(await ios.syncIOSShare(uid)).toBe(true);
    expect(postMessage.mock.calls.map(([m]) => m.action)).toEqual(["clear", "clear", "clear", "sync"]);
    expect(held).not.toHaveBeenCalled();
    expect((await import("./keepInbound")).peekKeepInbound()).toBeNull();
  });

  it("never treats a missing bridge after a cold restart as an older shell", async () => {
    expect(await syncIOSShare(uid)).toBe(true);
    const ios = await restart(false);
    expect(await ios.clearIOSShare()).toBe(false);
    expect(localStorage.getItem("arbor.iosKeepPurge")).toBe("pending");
  });

  it("honors a pre-upgrade unfinished receipt without erasing retry authority", async () => {
    const receipt = JSON.stringify([{ uid, receipt: { sinks: { "device:keepShare": "not-reached" } } }]);
    localStorage.setItem("arbor.pendingErase", receipt);
    const ios = await restart();
    postMessage.mockRejectedValueOnce(new Error("locked"));
    expect(await ios.reconcileIOSShareAccount(uid)).toBe(false);
    expect(await ios.syncIOSShare(uid)).toBe(true);
    expect(postMessage.mock.calls).toEqual([[{ action: "clear" }], [{ action: "clear" }]]);
    expect(localStorage.getItem("arbor.pendingErase")).toBe(receipt);
    expect(held).not.toHaveBeenCalled();
  });

  it.each([
    ["missing ledger", {}],
    ["empty ledger", { sinks: {} }],
    ["array ledger", { sinks: [] }],
    ["invalid value", { sinks: { "device:keepShare": false } }],
    ["count instead of confirmation", { sinks: { "device:keepShare": 0 } }],
  ] as const)("blocks draft recovery on a structurally incomplete erase receipt (%s)", async (_, receipt) => {
    const rows = JSON.stringify([{ uid, childId: "demo", receipt: {
      childId: "demo", erasedAt: "2026-12-23T12:00:00Z", ...receipt,
    } }]);
    localStorage.setItem("arbor.pendingErase", rows);
    postMessage.mockImplementation(async ({ action }) => action === "sync" ? draft() : { ok: true });
    const ios = await restart();
    const synced = await ios.syncIOSShare(uid);
    expect(held).not.toHaveBeenCalled();
    expect(synced).toBe(false);
    expect(await ios.reconcileIOSShareAccount(uid)).toBe(false);
    expect(postMessage).not.toHaveBeenCalled();
    expect(localStorage.getItem("arbor.pendingErase")).toBe(rows);
  });

  it.each([true, false])("prioritizes explicit purge over uncertainty (incomplete first %s)", async first => {
    const uncertain = { uid, receipt: { sinks: {} } };
    const pending = { uid, receipt: { sinks: { "device:keepShare": "not-reached" } } };
    const rows = JSON.stringify(first ? [uncertain, pending] : [pending, uncertain]);
    localStorage.setItem("arbor.pendingErase", rows);
    const ios = await restart();
    expect(await ios.syncIOSShare(uid)).toBe(true);
    expect(postMessage.mock.calls).toEqual([[{ action: "clear" }]]);
    expect(held).not.toHaveBeenCalled();
    expect(localStorage.getItem("arbor.pendingErase")).toBe(rows);
  });

  it("allows a new share when only an unrelated sink is still pending", async () => {
    const rows = JSON.stringify([{ uid, childId: "demo", receipt: {
      childId: "demo", erasedAt: "2026-12-23T12:00:00Z",
      sinks: { "device:keepShare": "cleared", "server:memoryEvents": "not-reached" },
    } }]);
    localStorage.setItem("arbor.pendingErase", rows);
    postMessage.mockResolvedValueOnce(draft());
    const ios = await restart();
    expect(await ios.syncIOSShare(uid)).toBe(true);
    expect(held).toHaveBeenCalledTimes(1);
    expect(postMessage.mock.calls).toEqual([[{ action: "sync", uid }]]);
    expect(localStorage.getItem("arbor.pendingErase")).toBe(rows);
  });

  it("blocks reads on malformed storage without discarding a legitimate new share", async () => {
    localStorage.setItem("arbor.pendingErase", "{");
    expect(await reconcileIOSShareAccount(uid)).toBe(false);
    expect(await syncIOSShare(uid)).toBe(false);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("does not sync when persistent revocation state cannot be recorded", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
    expect(await syncIOSShare(uid)).toBe(false);
    expect(await clearIOSShare()).toBe(false);
    expect(postMessage.mock.calls).toEqual([[{ action: "clear" }]]);
  });
});
