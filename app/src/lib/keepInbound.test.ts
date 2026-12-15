import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  KEEP_TEXT_MAX,
  KEEP_INBOUND_TTL_MS,
  admitKeepInbound,
  appLinkTarget,
  cleanKeepText,
  clearKeepInbound,
  getPhoneSetting,
  handleInboundUrl,
  holdKeepInbound,
  installKeepInbound,
  joinShared,
  keepDecision,
  keepSwitchOn,
  parseKeepUrl,
  peekKeepInbound,
  takeAdmittedPlan,
  takeKeepInbound,
} from "./keepInbound";
import { ACCOUNT_DEVICE_KEYS } from "./childDataSinks";

const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

const NOW = 1_800_000_000_000;
// Synthetic class-chat message (no real family).
const MSG = "Good morning parents! On Thursday 19 Nov at 10:00 the groups visit the science garden.";

describe("H26 parseKeepUrl — one route for every way in", () => {
  it("a share (custom scheme) becomes family-plan drafts", () => {
    expect(parseKeepUrl(`arbor://keep?text=${encodeURIComponent(MSG)}`, NOW)).toEqual({ to: "plan", via: "share", text: MSG, at: NOW });
  });
  it("the web share target and the product-domain link carry title, text and url", () => {
    const r = parseKeepUrl(`https://arborparentingapp.com/keep?title=Kindergarten&text=${encodeURIComponent(MSG)}&url=https%3A%2F%2Fexample.org%2Fx`, NOW);
    expect(r?.to).toBe("plan");
    expect(r?.text).toBe(`${MSG}\nKindergarten\nhttps://example.org/x`);
  });
  it("H30: /voice is a moment in pencil, /plan a family-plan item, both via voice", () => {
    expect(parseKeepUrl("arbor://keep/voice?text=he%20jumped%20off%20the%20bench", NOW)).toMatchObject({ to: "moment", via: "voice", text: "he jumped off the bench" });
    expect(parseKeepUrl("arbor://keep/plan?text=trip%20form%20by%20Wednesday", NOW)).toMatchObject({ to: "plan", via: "voice" });
    expect(parseKeepUrl("https://arborparentingapp.com/keep/voice/?text=hi", NOW)).toMatchObject({ to: "moment", via: "voice" });
  });
  it("ignores other schemes, hosts, paths and empty words", () => {
    expect(parseKeepUrl("arbor://other?text=x")).toBeNull();
    expect(parseKeepUrl("arbor://keep/delete?text=x")).toBeNull();
    expect(parseKeepUrl("https://arborparentingapp.com/keeper?text=x")).toBeNull();
    expect(parseKeepUrl("javascript:alert(1)")).toBeNull();
    expect(parseKeepUrl("arbor://keep?text=%20%20")).toBeNull();
    expect(parseKeepUrl("not a url")).toBeNull();
  });
  it("cleans control and bidi-override characters and caps the length", () => {
    expect(cleanKeepText("a\u0000b‮c\r\nd")).toBe("abc\nd");
    expect(cleanKeepText("x".repeat(KEEP_TEXT_MAX + 50))).toHaveLength(KEEP_TEXT_MAX);
    expect(joinShared({ text: "see https://e.org", url: "https://e.org" })).toBe("see https://e.org");
  });
});

describe("B-RESID-02 appLinkTarget — product-domain links open the app at the same address", () => {
  it("keeps the query and hash of / and /app", () => {
    expect(appLinkTarget("https://arborparentingapp.com/#/family-plan?view=inbox")).toBe("/#/family-plan?view=inbox");
    expect(appLinkTarget("https://www.arborparentingapp.com/app?billing=success#/overview")).toBe("/?billing=success#/overview");
  });
  it("leaves other hosts and the public pages alone", () => {
    expect(appLinkTarget("https://example.org/#/x")).toBeNull();
    expect(appLinkTarget("https://arborparentingapp.com/privacy")).toBeNull();
    expect(appLinkTarget("http://arborparentingapp.com/")).toBeNull();
    expect(appLinkTarget("https://arborparentingapp.com:4000/app")).toBeNull();
    expect(appLinkTarget("https://name@arborparentingapp.com/")).toBeNull();
  });
});

describe("the held item (this tab only)", () => {
  afterEach(() => clearKeepInbound(memStore()));
  it("holds one item, takes it for its own route only, and forgets it after", () => {
    const s = memStore();
    holdKeepInbound({ to: "moment", via: "voice", text: "x", at: NOW }, s);
    expect(takeKeepInbound("plan", NOW, s)).toBeNull();
    expect(takeKeepInbound("moment", NOW, s)?.text).toBe("x");
    expect(peekKeepInbound(NOW, s)).toBeNull();
  });
  it("a family-plan item reaches FamilyPlanView only once the gate admits it", () => {
    const s = memStore();
    holdKeepInbound({ to: "plan", via: "share", text: MSG, at: NOW }, s);
    expect(takeAdmittedPlan(NOW, s)).toBeNull();
    expect(admitKeepInbound(NOW, s)).toBe(true);
    expect(takeAdmittedPlan(NOW, s)).toMatchObject({ text: MSG, admitted: true });
    expect(peekKeepInbound(NOW, s)).toBeNull();
  });
  it("a stale item is dropped unread", () => {
    const s = memStore();
    holdKeepInbound({ to: "plan", via: "share", text: MSG, at: NOW }, s);
    expect(peekKeepInbound(NOW + KEEP_INBOUND_TTL_MS + 1, s)).toBeNull();
  });
  it("its device key is registered (account deletion sweeps it)", () => {
    expect(ACCOUNT_DEVICE_KEYS["arbor.keepInbound"]).toMatch(/H26/);
  });
});

describe("H32 switches (Settings › On your phone)", () => {
  beforeEach(() => { vi.stubGlobal("localStorage", memStore()); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it("default on; off per account slot; share and voice are separate switches", () => {
    expect(getPhoneSetting("share", "u1").on).toBe(true);
    localStorage.setItem("arbor.phone", JSON.stringify({ u1: { share: { on: false } }, _: { voiceAssistant: { on: false } } }));
    expect(keepSwitchOn({ via: "share" }, "u1")).toBe(false);
    expect(keepSwitchOn({ via: "voice" }, "u1")).toBe(true);
    expect(keepSwitchOn({ via: "voice" }, null)).toBe(false);
  });
});

describe("H30 keepDecision — adults only, the switch decides", () => {
  const item = { to: "moment" as const, via: "voice" as const, text: "x", at: NOW };
  it("never opens anything while Kid Mode is open (the item waits)", () => {
    expect(keepDecision(item, { kidMode: true, switchOn: true })).toBe("wait");
    expect(keepDecision({ ...item, to: "plan" }, { kidMode: true, switchOn: false })).toBe("wait");
  });
  it("off keeps nothing; on opens the item's route", () => {
    expect(keepDecision(item, { kidMode: false, switchOn: false })).toBe("off");
    expect(keepDecision(item, { kidMode: false, switchOn: true })).toBe("moment");
    expect(keepDecision({ ...item, to: "plan" }, { kidMode: false, switchOn: true })).toBe("plan");
    expect(keepDecision({ ...item, to: "plan", admitted: true }, { kidMode: false, switchOn: true })).toBe("wait");
    expect(keepDecision(null, { kidMode: false, switchOn: true })).toBe("wait");
  });
});

describe("handleInboundUrl — the native way in", () => {
  afterEach(() => clearKeepInbound());
  it("holds a keep link once (the launch URL echo is ignored), and again when shared later", () => {
    const url = "arbor://keep?text=trip%20forms%20by%20Wednesday";
    expect(handleInboundUrl(url, { now: NOW })).toBe("keep");
    expect(handleInboundUrl(url, { now: NOW + 500 })).toBe("ignored");
    expect(peekKeepInbound(NOW + 500)?.text).toBe("trip forms by Wednesday");
    expect(handleInboundUrl(url, { now: NOW + 60_000 })).toBe("keep");
  });
  it("other product-domain links open the same address in the app", () => {
    const went: string[] = [];
    vi.stubGlobal("window", { location: { pathname: "/", search: "", hash: "#/overview" }, dispatchEvent: () => true });
    expect(handleInboundUrl("https://arborparentingapp.com/#/family-plan?view=inbox", { now: NOW, navigate: (p) => went.push(p) })).toBe("link");
    expect(went).toEqual(["/#/family-plan?view=inbox"]);
    expect(handleInboundUrl("https://example.org/", { now: NOW })).toBe("ignored");
    vi.unstubAllGlobals();
  });
});

describe("H26 the PWA share target keeps the words off the network", () => {
  afterEach(() => { clearKeepInbound(); vi.unstubAllGlobals(); });
  it("reads the fragment form public/sw.js redirects to, and clears the address", () => {
    const replaced: string[] = [];
    vi.stubGlobal("window", {
      location: { origin: "https://arborparentingapp.com", pathname: "/", search: "", hash: "#/keep?text=trip%20forms%20by%20Wednesday&title=Class%20chat", href: "https://arborparentingapp.com/#/keep?text=trip%20forms%20by%20Wednesday&title=Class%20chat" },
      history: { replaceState: (_s: unknown, _t: string, u: string) => void replaced.push(u) },
      dispatchEvent: () => true,
    });
    installKeepInbound();
    const item = peekKeepInbound();
    expect(item?.to).toBe("plan");
    expect(item?.text).toBe("trip forms by Wednesday\nClass chat");
    expect(replaced).toEqual(["/#/family-plan?view=inbox"]);
  });
  it("sw.js answers a /keep navigation with a redirect into the fragment, never a fetch", async () => {
    const { readFileSync } = await import("node:fs");
    const sw = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    expect(sw).toMatch(/req\.mode === "navigate" && \/\^\\\/keep/);
    expect(sw).toContain("Response.redirect(`${self.location.origin}/#${url.pathname}${url.search}`, 303)");
  });
});

describe("H26 · owner and switch checks on both sides of the inbox handoff", () => {
  afterEach(() => { clearKeepInbound(null); vi.unstubAllGlobals(); });
  it("only the registered route selects the source", () => {
    expect(parseKeepUrl("arbor://keep?via=voice&text=test")?.via).toBe("share");
    expect(parseKeepUrl("arbor://keep/plan?via=share&text=test")?.via).toBe("voice");
    for (const origin of ["https://example.org", "https://arborparentingapp.com:456", "http://arborparentingapp.com"]) {
      expect(parseKeepUrl(origin + "/keep?text=test")).toBeNull();
    }
  });
  it("a stored admission cannot authorize a read, including on reload", () => {
    const s = memStore();
    s.setItem("arbor.keepInbound", JSON.stringify({ to:"plan", via:"share", text:MSG, at:NOW, admitted:true }));
    expect(takeAdmittedPlan(NOW, s, "a")).toBeNull();
    expect(admitKeepInbound(NOW, s, "a")).toBe(true);
    expect(s.getItem("arbor.keepInbound")).toBeNull();
    expect(takeAdmittedPlan(NOW, s, "b")).toBeNull();
    expect(takeAdmittedPlan(NOW, s, "a")).toBeNull();
  });
  it("the pending message belongs to the first parent who saw it, including when waiting", () => {
    const s = memStore();
    holdKeepInbound({to:"plan", via:"share", text:MSG, at:NOW}, s);
    expect(peekKeepInbound(NOW, s, "a")?.text).toBe(MSG);
    expect(peekKeepInbound(NOW, s, "b")).toBeNull();
    expect(s.getItem("arbor.keepInbound")).toBeNull();
  });
  it("turning off the switch while navigating discards a previously admitted item", () => {
    vi.stubGlobal("localStorage",memStore());
    const s = memStore();
    holdKeepInbound({to:"plan", via:"share", text:MSG, at:NOW}, s);
    expect(admitKeepInbound(NOW,s,"a")).toBe(true);
    localStorage.setItem("arbor.phone",JSON.stringify({a:{share:{on:false}}}));
    expect(takeAdmittedPlan(NOW,s,"a")).toBeNull();
    expect(peekKeepInbound(NOW,s,"a")).toBeNull();
  });
  it("rejects stale, future or invalid source metadata", () => {
    const s = memStore();
    for (const fields of [{at:NOW+1}, {at:NOW-KEEP_INBOUND_TTL_MS}, {via:"unknown"}]) {
      s.setItem("arbor.keepInbound",JSON.stringify({to:"plan", via:"share", text:MSG, at:NOW, ...fields}));
      expect(peekKeepInbound(NOW,s,"a")).toBeNull();
    }
  });
});
