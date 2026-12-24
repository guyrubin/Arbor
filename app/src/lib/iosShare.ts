import {
  KEEP_INBOUND_TTL_MS, KEEP_TEXT_MAX, cleanKeepText, clearNativeKeep, holdNativeKeep, keepSwitchOn,
} from "./keepInbound";
import { isKidModeActive, subscribeKidMode } from "./kidModeGate";
import { phoneSettingsAccount, subscribePhoneSettings } from "./phoneSettings";

type Request = { action: "sync" | "check"; uid: string } | { action: "ack"; uid: string; id: string } | { action: "clear" };
type Bridge = { postMessage(message: Request): Promise<unknown> };
type WebKitWindow = Window & { webkit?: { messageHandlers?: { arborKeep?: Bridge } } };

// Installed only by the host app when its embedded extension and dedicated
// container both exist. Neither Safari nor older iOS builds have this channel.
const capable = new WeakSet<Window>();
const purgePending = new WeakSet<Window>();
// One device slot, never a draft, id, account or timestamp. Keep the
// revocation across Window replacement and module reload. A previously
// observed channel also distinguishes a lost bridge from an older shell.
const KEY = "arbor.iosKeepPurge";
const shell = () => typeof window !== "undefined" && window.location?.protocol === "capacitor:"
  && window.location.hostname === "localhost";
function saveState(value: "pending" | "bound"): boolean {
  try {
    localStorage.setItem(KEY, value);
    return localStorage.getItem(KEY) === value;
  } catch { return false; }
}

function revocation(): "allow" | "pending" | "unknown" {
  if (!shell()) return "allow";
  if (purgePending.has(window)) return "pending";
  try {
    const state = localStorage.getItem(KEY);
    if (state === "pending") return "pending";
    if (state !== null && state !== "bound") return "unknown";
    // Upgrade path: an earlier build could persist the unfinished receipt
    // without persisting the revocation. Never settle a receipt here.
    const rows: unknown = JSON.parse(localStorage.getItem("arbor.pendingErase") ?? "[]");
    if (!Array.isArray(rows)) return "unknown";
    // The device slot is shared across profiles. An explicit retry must
    // win regardless of row order. This sink confirms deletion with
    // "cleared" only, never a count. Missing evidence cannot authorize a
    // read or disposal of a potentially new share. Leave the receipt intact.
    let uncertain = false;
    for (const row of rows) {
      const result = row?.receipt?.sinks?.["device:keepShare"];
      if (result === "not-reached") return "pending";
      if (result !== "cleared") uncertain = true;
    }
    return uncertain ? "unknown" : "allow";
  } catch { return "unknown"; }
}

function knownSink(): boolean {
  if (!shell()) return false;
  if (capable.has(window) || purgePending.has(window)) return true;
  try { return localStorage.getItem(KEY) !== null || revocation() !== "allow"; }
  catch { return true; }
}

function bridge(): Bridge | undefined {
  if (typeof window === "undefined" || window.location?.protocol !== "capacitor:" ||
      window.location.hostname !== "localhost") return;
  const channel = (window as WebKitWindow).webkit?.messageHandlers?.arborKeep;
  if (channel) capable.add(window);
  return channel;
}

export const iosShareAvailable = () => !!bridge();
export const IOS_SHARE_CLEARED = "arbor:ios-share-cleared";

async function send(channel: Bridge, request: Request): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      channel.postMessage(request),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Keep unavailable")), 3000); }),
    ]);
  } finally { clearTimeout(timer); }
}

const success = (r: unknown) => !!r && typeof r === "object" && "ok" in r && r.ok === true;
const eligible = (uid: string) => uid !== "local-sandbox" && !!uid && uid === phoneSettingsAccount()
  && !isKidModeActive() && keepSwitchOn({ via: "share" }, uid);

let generation = 0;
let delivered: { uid: string; id: string; received: boolean } | null = null;

/** Revoke in-flight deliveries before awaiting native IO. A failed purge is
 * visible in the device erase receipt. The web has no such native sink. */
export async function clearIOSShare(): Promise<boolean> {
  const channel = bridge();
  // Never mistake a lost channel for an older shell with no native sink.
  // Revoke in-memory delivery even if the durable delete cannot be sent.
  if (!knownSink()) return true;
  const owner = window;
  purgePending.add(owner);
  saveState("pending"); // best effort even when offline, before crossing the bridge
  const request = ++generation;
  delivered = null;
  clearNativeKeep();
  window.dispatchEvent?.(new CustomEvent(IOS_SHARE_CLEARED));
  if (!channel) return false;
  try {
    if (!success(await send(channel, { action: "clear" })) || request !== generation) return false;
    if (!saveState("bound")) return false;
    purgePending.delete(owner);
    return true;
  }
  catch { return false; }
}

/** Called before H32 changes its bound account. The profile gate may
 * never mount for this parent. On cold launch, check the stored owner
 * without retrieving text or renewing the extension's permission. */
export async function reconcileIOSShareAccount(uid: string | null): Promise<boolean> {
  const channel = bridge();
  const state = revocation();
  if (state === "unknown") return false; // unreadable storage authorizes neither retrieval nor disposal
  if (state === "pending") return clearIOSShare();
  if (!channel) return !knownSink();
  const previous = phoneSettingsAccount();
  if (!uid || uid === "local-sandbox" || (previous && previous !== uid) ||
      isKidModeActive() || !keepSwitchOn({ via: "share" }, uid)) return clearIOSShare();
  try { return success(await send(channel, { action: "check", uid })); }
  catch { return false; }
}

/** Acknowledge only a mounted parent review or an explicit discard. If
 * interrupted earlier, reopening Arbor recovers the same native draft. */
export async function acknowledgeIOSShare(uid: string, id: string): Promise<boolean> {
  const channel = bridge();
  if (!channel || revocation() !== "allow" || !eligible(uid) || delivered?.uid !== uid || delivered.id !== id) return false;
  const current = delivered;
  current.received = true;
  try {
    if (!success(await send(channel, { action: "ack", uid, id }))) return false;
    if (delivered === current) delivered = null;
    return true;
  } catch { return false; }
}

/** Cold launch and foreground use the same check. A late WebKit reply cannot
 * cross a user, Kid Mode, share-switch or erasure boundary. */
export async function syncIOSShare(uid: string | null): Promise<boolean> {
  const channel = bridge();
  if (channel && (!uid || !eligible(uid))) return clearIOSShare();
  const state = revocation();
  if (state === "unknown") return false;
  if (state === "pending") return clearIOSShare();
  if (!channel) return !knownSink();
  if (!uid) return false;
  if (!saveState("bound")) return false;
  const request = ++generation;
  try {
    const result = await send(channel, { action: "sync", uid });
    if (request !== generation || !eligible(uid)) return true;
    if (revocation() !== "allow") return false;
    if (success(result)) return true;
    const { id, text, at } = (result ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ||
        typeof at !== "number" || !Number.isFinite(at) || at > Date.now() || Date.now() - at >= KEEP_INBOUND_TTL_MS ||
        typeof text !== "string" || text.length > KEEP_TEXT_MAX || !cleanKeepText(text)) return false;
    if (delivered?.uid === uid && delivered.id === id) {
      return delivered.received ? acknowledgeIOSShare(uid, id) : true;
    }
    if (!holdNativeKeep(uid, id, cleanKeepText(text), at)) return false;
    delivered = { uid, id, received: false };
    return true;
  } catch { return false; }
}

export function watchIOSShare(uid: string | null, onFailure: () => void) {
  if (!iosShareAvailable()) return;
  let stopped = false;
  let removeAppListener: (() => void) | undefined;
  const refresh = () => {
    if (stopped || (uid && phoneSettingsAccount() !== uid)) return;
    void syncIOSShare(uid).then(ok => { if (!ok && !stopped && uid && eligible(uid)) onFailure(); });
  };
  const visible = () => { if (document.visibilityState === "visible") refresh(); };
  const prefs = subscribePhoneSettings(refresh);
  const kids = subscribeKidMode(refresh);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("pageshow", refresh);
  void import("@capacitor/app").then(({ App }) => App.addListener("appStateChange", state => {
    if (state.isActive) refresh();
  })).then(handle => {
    if (stopped) void handle.remove();
    else removeAppListener = () => { void handle.remove(); };
  }).catch(() => undefined);
  refresh();
  return () => {
    stopped = true;
    generation++;
    prefs();
    kids();
    removeAppListener?.();
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener("pageshow", refresh);
  };
}
