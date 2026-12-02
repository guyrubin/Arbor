/**
 * H26 Keep to Arbor (share) · H30 Keep by voice assistant · B-RESID-02 app links.
 *
 * ONE route for every way in from outside the app:
 *
 *   arbor://keep[/plan|/voice]?text=…
 *   https://arborparentingapp.com/keep[/plan|/voice]?text=…&title=…&url=…
 *
 * - bare `/keep` is a share (the PWA share target, the Android share sheet, a
 *   future iOS Share Extension): the text becomes family-plan drafts;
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
 * is not a keep link (or carries no words). `via=` in the query may only say
 * "share" or "voice"; anything else is ignored.
 */
export function parseKeepUrl(raw: string, now: number = Date.now()): KeepInbound | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  let route: { to: KeepRoute; via: KeepVia } | null = null;
  if (u.protocol === "arbor:") {
    // arbor://keep/voice → host "keep", path "/voice" (WHATWG parses non-special schemes this way).
    if (u.hostname.toLowerCase() !== "keep") return null;
    route = routeOf(u.pathname.replace(/^\/+|\/+$/g, "").toLowerCase());
  } else if (u.protocol === "https:" || u.protocol === "http:") {
    route = keepPathRoute(u.pathname);
  }
  if (!route) return null;
  const q = u.searchParams;
  const text = joinShared({ title: q.get("title"), text: q.get("text"), url: q.get("url") });
  if (!text) return null;
  const via = q.get("via") === "voice" ? "voice" : q.get("via") === "share" ? "share" : route.via;
  return { to: route.to, via, text, at: now };
}

/** A product-domain link (not a keep link) that the native app should open at the same address. */
export function appLinkTarget(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || !APP_LINK_HOSTS.includes(u.hostname.toLowerCase())) return null;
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

/** Hold one item (a newer share replaces an older one) and tell the gate. */
export function holdKeepInbound(item: KeepInbound, storage?: SessionLike | null): void {
  const s = session(storage);
  try { s?.setItem(KEEP_INBOUND_KEY, JSON.stringify(item)); } catch { /* private mode: the event still carries it */ }
  memo = item;
  try { window.dispatchEvent(new CustomEvent(KEEP_INBOUND_EVENT)); } catch { /* SSR / tests */ }
}

let memo: KeepInbound | null = null;

/** The held item, if any and still fresh (it stays held until taken). */
export function peekKeepInbound(now: number = Date.now(), storage?: SessionLike | null): KeepInbound | null {
  const s = session(storage);
  let item: KeepInbound | null = memo;
  try {
    const raw = s?.getItem(KEEP_INBOUND_KEY);
    if (raw) item = JSON.parse(raw) as KeepInbound;
  } catch { /* unreadable → the memo */ }
  if (!item || typeof item.text !== "string" || (item.to !== "plan" && item.to !== "moment")) return null;
  if (!(now - item.at < KEEP_INBOUND_TTL_MS)) { clearKeepInbound(storage); return null; }
  const text = cleanKeepText(item.text);
  return text ? { to: item.to, via: item.via === "voice" ? "voice" : "share", text, at: item.at, ...(item.admitted === true ? { admitted: true } : {}) } : null;
}

/** The gate admits the held family-plan item: FamilyPlanView may now take it. */
export function admitKeepInbound(now: number = Date.now(), storage?: SessionLike | null): boolean {
  const item = peekKeepInbound(now, storage);
  if (!item || item.to !== "plan") return false;
  const next = { ...item, admitted: true };
  memo = next;
  try { session(storage)?.setItem(KEEP_INBOUND_KEY, JSON.stringify(next)); } catch { /* memo carries it */ }
  try { window.dispatchEvent(new CustomEvent(KEEP_PLAN_EVENT)); } catch { /* SSR / tests */ }
  return true;
}

/** FamilyPlanView: take the admitted family-plan item, or null. */
export function takeAdmittedPlan(now: number = Date.now(), storage?: SessionLike | null): KeepInbound | null {
  const item = peekKeepInbound(now, storage);
  if (!item || item.to !== "plan" || !item.admitted) return null;
  clearKeepInbound(storage);
  return item;
}

/** Take the held item for one route (it is removed), or null. */
export function takeKeepInbound(to: KeepRoute, now: number = Date.now(), storage?: SessionLike | null): KeepInbound | null {
  const item = peekKeepInbound(now, storage);
  if (!item || item.to !== to) return null;
  clearKeepInbound(storage);
  return item;
}

export function clearKeepInbound(storage?: SessionLike | null): void {
  memo = null;
  try { session(storage)?.removeItem(KEEP_INBOUND_KEY); } catch { /* ignore */ }
}

/* ── The H32 switches this module reads ──────────────────────────────────── */

/**
 * H32 shim: `getPhoneSetting` with the same name and shape as
 * lib/phoneSettings.ts (the settings stream owns the store and the switches in
 * Settings › On your phone). It reads `arbor.phone` → uid slot (`_` before
 * sign-in) → { share: { on }, voiceAssistant: { on } }; both default ON.
 * INTEGRATOR: replace this with `import { getPhoneSetting } from "./phoneSettings"`.
 */
export function getPhoneSetting(key: "share" | "voiceAssistant", uid?: string | null): { on: boolean } {
  try {
    const all = JSON.parse(localStorage.getItem("arbor.phone") ?? "{}") as Record<string, Record<string, { on?: unknown }> | undefined>;
    const v = all?.[uid || "_"]?.[key]?.on;
    return { on: typeof v === "boolean" ? v : true };
  } catch {
    return { on: true };
  }
}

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
const seen = new Map<string, number>();

/** Handle one inbound URL (native appUrlOpen / launch URL). Returns what it did. */
export function handleInboundUrl(raw: string, deps: { now?: number; navigate?: (path: string) => void } = {}): "keep" | "link" | "ignored" {
  const now = deps.now ?? Date.now();
  if (!raw) return "ignored";
  // Critic (2 Dec): no product-domain link navigates while Kid Mode is open; a keep waits in the gate.
  const kidMode = isKidModeActive();
  const last = seen.get(raw);
  if (last !== undefined && now - last < ECHO_MS) return "ignored";
  seen.set(raw, now);
  const item = parseKeepUrl(raw, now);
  if (item) { holdKeepInbound(item); return "keep"; }
  const target = appLinkTarget(raw);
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
    const item = parseKeepUrl(inHash ? `${here.origin}${here.hash.slice(1)}` : here.href);
    if (item) holdKeepInbound(item);
    try { window.history.replaceState({}, "", `/${item ? (item.to === "plan" ? "#/family-plan?view=inbox" : "") : ""}`); } catch { /* ignore */ }
  }
  if (!isNativePlatform) return;
  void import("@capacitor/app").then(({ App }) => {
    void App.addListener("appUrlOpen", ({ url }) => { handleInboundUrl(url); });
    void App.getLaunchUrl().then((r) => { if (r?.url) handleInboundUrl(r.url); }).catch(() => undefined);
  }).catch(() => undefined);
}
