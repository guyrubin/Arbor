/**
 * H26 Keep to Arbor (share) · H30 Keep by voice assistant · B-RESID-02 app links.
 *
 * ONE route for every way in from outside the app:
 *
 *   arbor://keep[/plan|/voice]?text=…
 *   https://arborparentingapp.com/keep[/plan|/voice]?text=…&title=…&url=…
 *
 * - bare `/keep` is a share (the PWA share target, the Android share sheet, or a
 *   product link). The native iOS sheet uses a private channel into the same gate;
 * - `/voice` is the system assistant's words ("Keep in Arbor: …", Siri App
 *   Shortcut / Google Assistant App Action): a moment in pencil (CAP-Device 1);
 * - `/plan` is the assistant's words for the family plan.
 *
 * Nothing joins the child's record here. The text waits in this tab only
 * (sessionStorage `arbor.keepInbound`, registered in lib/childDataSinks) until
 * KeepInboundGate shows it to a parent, who keeps, edits or drops it. Kid Mode
 * never sees it (the gate holds it while Kid Mode is open).
 *
 * Other product-domain links opened inside the native app (`/`, `/app`, with
 * their query and hash) load the same address in the app's webview.
 */
import { getPhoneSetting, phoneSettingsAccount } from "./phoneSettings";
export { getPhoneSetting } from "./phoneSettings";
import { isNativePlatform } from "./runtime";
import { isKidModeActive } from "./kidModeGate";

export type KeepRoute = "plan" | "moment";
export type KeepVia = "share" | "voice";

export interface KeepInbound {
  /** Where the words go: family-plan drafts or a moment in pencil. */
  to: KeepRoute;
  /** How they came in (the share sheet or a voice assistant). */
  via: KeepVia;
  /** The words exactly as shared or heard (trimmed, control characters out). */
  text: string;
  /** When they arrived (ms). */
  at: number;
  /** Set by KeepInboundGate once a parent (not Kid Mode) may see it and its switch is on. */
  admitted?: boolean;
  /** Present only on a native iOS handoff, never accepted from storage or a URL. */
  nativeId?: string;
}

/** The same cap as the paste box (ReviewSheet maxLength). */
export const KEEP_TEXT_MAX = 4000;
export const KEEP_INBOUND_KEY = "arbor.keepInbound";
export const KEEP_INBOUND_EVENT = "arbor:keep-inbound";
/** Fired when the gate admits a family-plan item (FamilyPlanView opens its review sheet). */
export const KEEP_PLAN_EVENT = "arbor:keep-plan";
/** A held item older than this is dropped unread (a stale share is not shown days later). */
export const KEEP_INBOUND_TTL_MS = 30 * 60 * 1000;
/** The product domain whose links open the app (B-RESID-02). */
export const APP_LINK_HOSTS: readonly string[] = ["arborparentingapp.com", "www.arborparentingapp.com"];

/** Trim, drop control characters (keep line breaks and tabs), cap at KEEP_TEXT_MAX. */
export function cleanKeepText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‎‏‪-‮⁦-⁩]/g, "").trim();
  return s.length > KEEP_TEXT_MAX ? s.slice(0, KEEP_TEXT_MAX).trim() : s;
}

/**
 * A share sends up to three fields (Web Share Target: title, text, url). The
 * message is the text; a title or link the app adds rides along on its own
 * line, unless the text already holds it.
 */
export function joinShared(fields: { title?: string | null; text?: string | null; url?: string | null }): string {
  const text = cleanKeepText(fields.text ?? "");
  const extra = [fields.title, fields.url].map((v) => cleanKeepText(v ?? "")).filter((v) => v && !text.includes(v));
  return cleanKeepText([text, ...extra].filter(Boolean).join("\n"));
}

const routeOf = (segment: string): { to: KeepRoute; via: KeepVia } | null => {
  if (segment === "") return { to: "plan", via: "share" };
  if (segment === "plan") return { to: "plan", via: "voice" };
  if (segment === "voice") return { to: "moment", via: "voice" };
  return null;
};

/** The keep path's tail (`/keep`, `/keep/voice`) → its route, or null when not a keep path. */
function keepPathRoute(path: string): { to: KeepRoute; via: KeepVia } | null {
  const p = path.replace(/\/+$/, "");
  const m = /^\/keep(?:\/([a-z]+))?$/i.exec(p);
  if (!m) return null;
  return routeOf((m[1] ?? "").toLowerCase());
}

/**
 * Parse one inbound address. Returns the keep item, or null for anything that
 * is not a keep link (or carries no words). Only the path selects the
 * source. A query parameter must never select a different device switch.
 */
export function parseKeepUrl(raw: string, now: number = Date.now()): KeepInbound | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  let route: { to: KeepRoute; via: KeepVia } | null = null;
  if (u.protocol === "arbor:") {
    // arbor://keep/voice → host "keep", path "/voice" (WHATWG parses non-special schemes this way).
    if (u.username || u.password || u.port || u.hostname.toLowerCase() !== "keep") return null;
    route = routeOf(u.pathname.replace(/^\/+|\/+$/g, "").toLowerCase());
  } else if (u.protocol === "https:" && !u.username && !u.password && !u.port && APP_LINK_HOSTS.includes(u.hostname)) {
    route = keepPathRoute(u.pathname);
  }
  if (!route) return null;
  const q = u.searchParams;
  const text = joinShared({ title: q.get("title"), text: q.get("text"), url: q.get("url") });
  if (!text) return null;
  return { ...route, text, at: now };
}

/** A product-domain link (not a keep link) that the native app should open at the same address. */
export function appLinkTarget(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || !APP_LINK_HOSTS.includes(u.hostname.toLowerCase())) return null;
  const path = u.pathname.replace(/\/+$/, "") || "/";
  if (path !== "/" && path !== "/app") return null;
  return `/${u.search}${u.hash}`;
}

/* ── The one held item (this tab only) ───────────────────────────────────── */

type SessionLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const session = (s?: SessionLike | null): SessionLike | null => {
  if (s !== undefined) return s;
  try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; }
};

// Only the pending words can survive a reload. Admission is a one-use,
// in-memory decision for the current parent. Never trust a stored admission.
type Held = Omit<KeepInbound, "admitted"> & { owner?: string };
let memo: Held | null = null;
let admitted: Held | null = null;

function putHeld(item: Held, storage?: SessionLike | null) {
  memo = item;
  const s = session(storage);
  try {
    s?.removeItem(KEEP_INBOUND_KEY);
    s?.setItem(KEEP_INBOUND_KEY, JSON.stringify(item));
  } catch { /* private mode: keep only in memory */ }
}

/** Hold one item (a newer share replaces an older one) and tell the gate. */
export function holdKeepInbound(item: KeepInbound, storage?: SessionLike | null): void {
  const { to, via, text, at } = item;
  admitted = null;
  putHeld({ to, via, text, at, owner: phoneSettingsAccount() ?? undefined }, storage);
  try { window.dispatchEvent(new CustomEvent(KEEP_INBOUND_EVENT)); } catch { /* SSR / tests */ }
}

/** The native extension already owns a protected recovery copy. Never
 * duplicate its words into Web Storage or replace an existing held item. */
export function holdNativeKeep(uid: string, nativeId: string, text: string, at: number): boolean {
  if (!uid || phoneSettingsAccount() !== uid || isKidModeActive() || !keepSwitchOn({ via: "share" }, uid)) return false;
  if (peekKeepInbound(Date.now(), undefined, uid)) return false;
  admitted = null;
  memo = { to: "plan", via: "share", text, at, nativeId, owner: uid };
  window.dispatchEvent(new CustomEvent(KEEP_INBOUND_EVENT));
  return true;
}

export function clearNativeKeep(): void {
  if (memo?.nativeId) clearKeepInbound(null);
}

/** Pin a cold launch to the first signed-in parent, even while Kid Mode is open. */
export function peekKeepInbound(now: number = Date.now(), storage?: SessionLike | null, uid = phoneSettingsAccount()): KeepInbound | null {
  let item = memo;
  if (!item) {
    try {
      const raw = session(storage)?.getItem(KEEP_INBOUND_KEY);
      if (raw) item = JSON.parse(raw) as Held;
    } catch { /* no readable item */ }
  }
  if (!item) return null;
  if ((item.owner != null && uid !== item.owner) || !Number.isFinite(item.at) || item.at > now ||
      now - item.at >= KEEP_INBOUND_TTL_MS || (item.to !== "plan" && item.to !== "moment") ||
      (item.via !== "share" && item.via !== "voice") || (item.to === "moment" && item.via !== "voice") ||
      !cleanKeepText(item.text)) {
    clearKeepInbound(storage);
    return null;
  }
  const { to, via, at } = item;
  const text = cleanKeepText(item.text);
  if (uid && !item.owner) putHeld({ to, via, at, text, owner: uid }, storage);
  return { to, via, text, at, ...(item === memo && item.nativeId ? { nativeId: item.nativeId } : {}), ...(item === admitted ? { admitted: true } : {}) };
}

/** Admission never survives a user switch, a reload, or a disabled sharing switch. */
export function admitKeepInbound(now: number = Date.now(), storage?: SessionLike | null, uid = phoneSettingsAccount()): boolean {
  const item = peekKeepInbound(now, storage, uid);
  if (!item || item.to !== "plan" || isKidModeActive() || !keepSwitchOn(item, uid)) return false;
  admitted = memo = { to: item.to, via: item.via, at: item.at, text: item.text, nativeId: item.nativeId, owner: uid ?? undefined };
  try { session(storage)?.removeItem(KEEP_INBOUND_KEY); } catch { /* memo carries it */ }
  try { window.dispatchEvent(new CustomEvent(KEEP_PLAN_EVENT)); } catch { /* SSR / tests */ }
  return true;
}

export function takeAdmittedPlan(now: number = Date.now(), storage?: SessionLike | null, uid = phoneSettingsAccount()): KeepInbound | null {
  const item = peekKeepInbound(now, storage, uid);
  if (!item || item.to !== "plan" || !item.admitted || isKidModeActive()) return null;
  clearKeepInbound(storage);
  return keepSwitchOn(item, uid) ? item : null;
}

/** Take the held item for one route (it is removed), or null. */
export function takeKeepInbound(to: KeepRoute, now: number = Date.now(), storage?: SessionLike | null): KeepInbound | null {
  const item = peekKeepInbound(now, storage);
  if (!item || item.to !== to) return null;
  clearKeepInbound(storage);
  return item;
}

export function clearKeepInbound(storage?: SessionLike | null): void {
  memo = admitted = null;
  try { session(storage)?.removeItem(KEEP_INBOUND_KEY); } catch { /* ignore */ }
}

/* ── The H32 switches this module reads ──────────────────────────────────── */

/** Is this way in switched on for this account on this device? */
export const keepSwitchOn = (item: Pick<KeepInbound, "via">, uid?: string | null): boolean =>
  getPhoneSetting(item.via === "voice" ? "voiceAssistant" : "share", uid).on;

/**
 * What KeepInboundGate does with the held item: wait (nothing held, already
 * admitted, or Kid Mode open: adults only, the item stays held), refuse (its
 * switch is off: nothing kept), or open it on its route.
 */
export function keepDecision(item: KeepInbound | null, ctx: { kidMode: boolean; switchOn: boolean }): "wait" | "off" | "plan" | "moment" {
  if (!item || item.admitted || ctx.kidMode) return "wait";
  if (!ctx.switchOn) return "off";
  return item.to;
}

/* ── Install (main.tsx) ──────────────────────────────────────────────────── */

/** The launch URL and the retained appUrlOpen event report the same open; a repeat
 *  within this window is that echo. The same words shared again later still count. */
const ECHO_MS = 10_000;
// Do not retain a list of prior shared URLs (which include the words).
let echo: { raw: string; at: number } | undefined;

/** Handle one inbound URL (native appUrlOpen / launch URL). Returns what it did. */
export function handleInboundUrl(raw: string, deps: { now?: number; navigate?: (path: string) => void } = {}): "keep" | "link" | "ignored" {
  const now = deps.now ?? Date.now();
  if (!raw) return "ignored";
  // Critic (2 Dec): no product-domain link navigates while Kid Mode is open; a keep waits in the gate.
  const kidMode = isKidModeActive();
  if (echo?.raw === raw && now - echo.at < ECHO_MS) return "ignored";
  const item = parseKeepUrl(raw, now);
  const target = appLinkTarget(raw);
  if (!item && !target) return "ignored";
  const current = echo = { raw, at: now };
  setTimeout(() => { if (echo === current) echo = undefined; }, ECHO_MS);
  if (item) { holdKeepInbound(item); return "keep"; }
  if (target) {
    if (kidMode) return "ignored";
    const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (target !== here) (deps.navigate ?? ((p: string) => window.location.assign(p)))(target);
    return "link";
  }
  return "ignored";
}

/**
 * Web: the PWA share target (and an app link opened in the browser) lands on
 * `/keep?…`; hold the words and move the address to the app's root so a
 * reload never re-shares. Native: listen for Capacitor's appUrlOpen (custom
 * scheme, App Links / universal links, the Android share intent rewritten by
 * MainActivity, the Siri / Assistant shortcuts) and read the launch URL once.
 */
export function installKeepInbound(): void {
  if (typeof window === "undefined") return;
  const here = window.location;
  // public/sw.js moves a share-target launch (`/keep?text=…`) into the fragment
  // (`/#/keep?text=…`) so the shared words never reach the network: read both forms.
  const inHash = /^#\/keep(\/|\?|$)/i.test(here.hash);
  if (inHash || /^\/keep(\/|$)/i.test(here.pathname)) {
    // A web launch is already on this installation's origin (including localhost).
    const path = inHash ? here.hash.slice(1) : here.pathname + here.search;
    const item = parseKeepUrl("https://" + APP_LINK_HOSTS[0] + path);
    if (item) holdKeepInbound(item);
    try { window.history.replaceState({}, "", `/${item ? (item.to === "plan" ? "#/family-plan?view=inbox" : "") : ""}`); } catch { /* ignore */ }
  }
  if (!isNativePlatform) return;
  void import("@capacitor/app").then(({ App }) => {
    void App.addListener("appUrlOpen", ({ url }) => { handleInboundUrl(url); });
    void App.getLaunchUrl().then((r) => { if (r?.url) handleInboundUrl(r.url); }).catch(() => undefined);
  }).catch(() => undefined);
}
