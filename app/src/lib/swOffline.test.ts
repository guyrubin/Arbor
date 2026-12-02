/**
 * H31 (works offline) — public/sw.js: the shell precached on install, the
 * offline places warmed or let go by Settings › On your phone › offline, first
 * visits adopted, and kid narration kept whole and answered by range (Kids T15).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { inlineOfflineLists } from "../../scripts/offline-precache.mjs";

const template = readFileSync(fileURLToPath(new URL("../../public/sw.js", import.meta.url)), "utf8");
const ORIGIN = "https://arbor.test";
const SHELL = ["/assets/index-a1.js", "/assets/index-a1.css", "/fonts/text/heebo-normal-hebrew.woff2"];
const PLACES = ["/assets/NowView-b2.js", "/assets/CareHome-c3.js", "/assets/SafetyTab-d4.js"];

type Stored = Map<string, Response>;

function worker(network: (url: string, init?: RequestInit) => Response, opts: { lists?: boolean } = {}) {
  const source = opts.lists === false ? template : inlineOfflineLists(template, { shell: SHELL, places: PLACES });
  const caches = new Map<string, Stored>();
  const key = (request: Request | string) => (typeof request === "string" ? new URL(request, ORIGIN).href : request.url);
  const fetcher = vi.fn(async (request: Request | string, init?: RequestInit) => network(key(request), init));
  const cacheOf = (name: string) => {
    if (!caches.has(name)) caches.set(name, new Map());
    const stored = caches.get(name)!;
    return {
      match: async (request: Request | string) => stored.get(key(request))?.clone(),
      put: async (request: Request | string, response: Response) => { stored.set(key(request), response); },
      add: async (request: string) => {
        const res = await fetcher(request);
        if (!res.ok) throw new Error("bad");
        stored.set(key(request), res);
      },
      addAll: async (list: string[]) => { for (const u of list) stored.set(key(u), network(key(u))); },
      keys: async () => [...stored.keys()],
      delete: async (request: Request | string) => stored.delete(key(request)),
    };
  };
  const cachesApi = {
    open: async (name: string) => cacheOf(name),
    match: async (request: Request | string) => {
      for (const stored of caches.values()) { const hit = stored.get(key(request)); if (hit) return hit.clone(); }
      return undefined;
    },
    keys: async () => [...caches.keys()],
    delete: async (name: string) => caches.delete(name),
  };
  const claim = vi.fn(async () => {});
  const events = new Map<string, (event: unknown) => void>();
  const self = { location: { origin: ORIGIN }, clients: { claim }, addEventListener: (type: string, handler: (event: unknown) => void) => events.set(type, handler) };
  vm.runInNewContext(source, { self, caches: cachesApi, fetch: fetcher, URL, Response, Request, Promise, console });
  const run = async (type: string, extra: Record<string, unknown> = {}) => {
    const work: Promise<unknown>[] = [];
    events.get(type)!({ ...extra, waitUntil: (w: Promise<unknown>) => { work.push(w); } });
    await Promise.all(work);
  };
  return {
    caches, fetcher, claim, run,
    cacheNames: () => [...caches.keys()],
    stored: (prefix: string) => [...caches.entries()].filter(([n]) => n.startsWith(prefix)).flatMap(([, m]) => [...m.keys()]),
    async get(path: string, headers: Record<string, string> = {}): Promise<Response> {
      let response!: Promise<Response>;
      const work: Promise<unknown>[] = [];
      events.get("fetch")!({ request: new Request(ORIGIN + path, { headers }), respondWith: (r: Promise<Response>) => { response = r; }, waitUntil: (w: Promise<unknown>) => { work.push(w); } });
      const result = await response;
      await Promise.all(work);
      return result;
    },
  };
}

const ok = (body = "x", type = "text/javascript") => new Response(body, { status: 200, headers: { "content-type": type } });

describe("sw.js — H31 the app opens with no signal", () => {
  it("keeps the build's lists as plain arrays (the template is valid with no build)", () => {
    expect(template).toContain("/*__OFFLINE_SHELL__*/[]");
    expect(template).toContain("/*__OFFLINE_PLACES__*/[]");
    const stamped = inlineOfflineLists(template, { shell: SHELL, places: PLACES });
    expect(stamped).toContain(JSON.stringify(SHELL));
    expect(stamped).toContain(JSON.stringify(PLACES));
    // Anything but a root-relative path is dropped.
    expect(inlineOfflineLists(template, { shell: ["https://evil.test/x.js", "/ok.js"], places: [3] })).toContain('const SHELL = ["/ok.js"]');
  });

  it("precaches the page and the app shell on install, but not the places", async () => {
    const w = worker(() => ok());
    await w.run("install");
    const kept = w.stored("arbor-shell-");
    expect(kept).toContain(`${ORIGIN}/index.html`);
    for (const u of SHELL) expect(kept).toContain(ORIGIN + u);
    for (const u of PLACES) expect(kept).not.toContain(ORIGIN + u);
  });

  it("one missing shell file does not leave the rest unkept", async () => {
    const w = worker((url) => (url.endsWith(".css") ? new Response("", { status: 404 }) : ok()));
    await w.run("install");
    expect(w.stored("arbor-shell-")).toContain(`${ORIGIN}/assets/index-a1.js`);
  });

  it("adopts a first visit on activate, so its files are kept from the start", async () => {
    const w = worker(() => ok());
    await w.run("activate");
    expect(w.claim).toHaveBeenCalledTimes(1);
  });

  it("warms the offline places when the setting is on, and lets go of them when off", async () => {
    const w = worker(() => ok());
    await w.run("message", { data: { type: "offline-places", on: true } });
    for (const u of PLACES) expect(w.stored("arbor-shell-")).toContain(ORIGIN + u);
    w.caches.set("arbor-kid-art-v1", new Map([[`${ORIGIN}/visuals/kid/a.webp`, ok()]]));
    await w.run("message", { data: { type: "offline-places", on: false } });
    for (const u of PLACES) expect(w.stored("arbor-shell-")).not.toContain(ORIGIN + u);
    expect(w.cacheNames()).not.toContain("arbor-kid-art-v1");
  });

  it("serves a kept place with no signal", async () => {
    let offline = false;
    const w = worker(() => { if (offline) throw new TypeError("Failed to fetch"); return ok("export default 1;"); });
    await w.run("message", { data: { type: "offline-places", on: true } });
    offline = true;
    const res = await w.get("/assets/CareHome-c3.js");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("export default 1;");
  });
});

describe("sw.js — Kids T15: narration plays offline", () => {
  const MP3 = "/audio/books/five-smooth-stones/shared-v3/en/p2.mp3";
  const bytes = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));
  const audio = () => new Response(bytes, { status: 200, headers: { "content-type": "audio/mpeg" } });

  it("keeps the whole file and answers a range request from it (206)", async () => {
    const w = worker(() => audio());
    const res = await w.get(MP3, { range: "bytes=10-19" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 10-19/100");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    // The network was asked for the whole file once, with no Range.
    expect(w.fetcher).toHaveBeenCalledTimes(1);
    expect(w.stored("arbor-kid-audio-")).toContain(ORIGIN + MP3);
  });

  it("plays from the kept file with no signal (open-ended and suffix ranges)", async () => {
    let offline = false;
    const w = worker(() => { if (offline) throw new TypeError("offline"); return audio(); });
    await w.run("message", { data: { type: "kid-audio-precache", urls: [MP3] } });
    offline = true;
    const open = await w.get(MP3, { range: "bytes=90-" });
    expect(open.status).toBe(206);
    expect(open.headers.get("content-range")).toBe("bytes 90-99/100");
    const suffix = await w.get(MP3, { range: "bytes=-5" });
    expect(suffix.headers.get("content-range")).toBe("bytes 95-99/100");
    const whole = await w.get(MP3);
    expect(whole.status).toBe(200);
    const bad = await w.get(MP3, { range: "bytes=200-300" });
    expect(bad.status).toBe(416);
  });

  it("warms only kid audio paths (never an API, another host or a traversal)", async () => {
    const w = worker(() => audio());
    await w.run("message", { data: { type: "kid-audio-precache", urls: [MP3, "/api/tts", "https://x.test/audio/a.mp3", "/audio/../api/x.mp3", "/audio/books/b/s/en/p1.cues.json"] } });
    expect(w.stored("arbor-kid-audio-").sort()).toEqual([ORIGIN + MP3, `${ORIGIN}/audio/books/b/s/en/p1.cues.json`].sort());
  });

  it("a release keeps the kid audio cache (stable name) and drops an older one", async () => {
    const w = worker(() => ok());
    w.caches.set("arbor-kid-audio-v1", new Map());
    w.caches.set("arbor-kid-audio-v0", new Map());
    await w.run("activate");
    expect(w.cacheNames()).toContain("arbor-kid-audio-v1");
    expect(w.cacheNames()).not.toContain("arbor-kid-audio-v0");
  });
});

describe("sw.js — H31 update safety (critic pass)", () => {
  it("never keeps the SPA page under an /assets/ name, and a 404 does not fail install", async () => {
    const w = worker((url) => (url.endsWith("index-a1.css") ? new Response("<!doctype html>", { status: 200, headers: { "content-type": "text/html" } }) : url.endsWith(".woff2") ? new Response("", { status: 404 }) : ok()));
    await w.run("install");
    const kept = w.stored("arbor-shell-");
    expect(kept).toContain(`${ORIGIN}/assets/index-a1.js`);
    expect(kept).not.toContain(`${ORIGIN}/assets/index-a1.css`);
    expect(kept).not.toContain(`${ORIGIN}/fonts/text/heebo-normal-hebrew.woff2`);
  });

  it("drops the previous release's shell cache on activate", async () => {
    const w = worker(() => ok());
    w.caches.set("arbor-shell-oldbuild", new Map());
    await w.run("activate");
    expect(w.cacheNames()).not.toContain("arbor-shell-oldbuild");
  });

  it("concurrent range requests share one whole-file download", async () => {
    const bytes = new Uint8Array(50);
    const w = worker(() => new Response(bytes, { status: 200, headers: { "content-type": "audio/mpeg" } }));
    const MP3 = "/audio/books/b/s/en/p1.mp3";
    const [a, b] = await Promise.all([w.get(MP3, { range: "bytes=0-1" }), w.get(MP3, { range: "bytes=2-" })]);
    expect(a.status).toBe(206);
    expect(b.headers.get("content-range")).toBe("bytes 2-49/50");
    expect(w.fetcher).toHaveBeenCalledTimes(1);
  });

  it("a multi-range header is answered with the whole file, not refused", async () => {
    const w = worker(() => new Response(new Uint8Array(10), { status: 200, headers: { "content-type": "audio/mpeg" } }));
    const res = await w.get("/audio/books/b/s/en/p1.mp3", { range: "bytes=0-1,4-5" });
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(10);
  });
});
