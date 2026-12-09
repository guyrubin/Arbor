/* Arbor service worker: public shell/art only. API and cross-origin requests
   stay outside this cache. A new worker waits for old clients to close: never
   take over or reload a child's active game, recording, or unsaved draft. */
const CACHE = "arbor-shell-__BUILD_ID__";
const ART_VERSION = "v1";
const ART_CACHE = `arbor-kid-art-${ART_VERSION}`;
const ART_MAX = 40;
const ART_CACHE_MAX = 256;
const isKidArt = (path) => typeof path === "string" && /^\/visuals\/[\w\/.-]+\.webp$/.test(path) && !path.includes("..");
const PRECACHE = ["/index.html", "/fonts/material-symbols-rounded-subset.woff2"];
/* H31 (works offline): scripts/stamp-sw.mjs inlines the build's lists here
   (scripts/offline-precache.mjs). SHELL is the app itself: precached on
   install. PLACES are the route chunks an adult reads offline (Now, the week,
   Family week, For you, the Care visit sheet, the portrait, routines, Safety)
   and the kid studio's home, worlds and reader: warmed while Settings › On
   your phone › offline is on (the page says so, "offline-places"). */
const SHELL = /*__OFFLINE_SHELL__*/[];
const PLACES = /*__OFFLINE_PLACES__*/[];
/* Kids T15: narration and its cue sidecars live in a stable cache (like the
   art) so a release does not empty a book the child already opened. Audio is
   played through <audio> with Range requests, which the Cache API cannot
   store: the worker keeps the whole file and answers each range from it. */
const AUDIO_CACHE = `arbor-kid-audio-${ART_VERSION}`;
const AUDIO_MAX = 120;
const AUDIO_CACHE_MAX = 400;
const isKidAudio = (path) => typeof path === "string" && /^\/audio\/[\w\/.-]+\.(?:mp3|m4a|wav|json)$/.test(path) && !path.includes("..");
async function trimAudio(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - AUDIO_CACHE_MAX)).map(key => cache.delete(key)));
}
/** One byte range of a whole cached file (RFC 9110 single range). */
async function rangeOf(res, range) {
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  const type = res.headers.get("content-type") || "audio/mpeg";
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
  // A multi-range or malformed header: a server may ignore Range (RFC 9110
  // 14.2), so answer the whole file rather than refuse playback.
  if (!m || (m[1] === "" && m[2] === "")) return new Response(buf, { status: 200, headers: { "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes" } });
  let start = NaN, end = NaN;
  if (m && m[1] !== "") { start = Number(m[1]); end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1); }
  else if (m && m[2] !== "") { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return new Response(null, { status: 416, statusText: "Range Not Satisfiable", headers: { "Content-Range": `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: "Partial Content", headers: {
    "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes",
  } });
}
/** The whole file: cached, else fetched once without a Range and kept. An
 *  <audio> element fires several range requests at once: they share one
 *  download instead of each fetching (and storing) the whole file. */
const audioInFlight = new Map();
async function wholeAudio(cache, url) {
  const cached = await cache.match(url, { ignoreVary: true });
  if (cached) return cached;
  if (!audioInFlight.has(url)) {
    audioInFlight.set(url, fetch(url, { credentials: "same-origin" }).then(async res => {
      if (res.status === 200) {
        try { await cache.put(url, res.clone()); await trimAudio(cache); } catch { /* Quota: still play online. */ }
      }
      return res;
    }).finally(() => audioInFlight.delete(url)));
  }
  return (await audioInFlight.get(url)).clone();
}
async function audioResponse(req) {
  const cache = await caches.open(AUDIO_CACHE);
  const res = await wholeAudio(cache, req.url);
  const range = req.headers.get("range");
  return range && res.status === 200 ? rangeOf(res, range) : res;
}
/** Warm a list into a cache one file at a time (never a burst). A file that
 *  is missing, or that Hosting answers with the SPA page (an /assets/ name a
 *  newer release removed), is skipped, never kept: a failed file must not fail
 *  the install, or the update would wait forever behind the old worker. */
async function warm(cache, urls) {
  for (const url of urls) {
    try {
      if (await cache.match(url, { ignoreVary: true })) continue;
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok || res.status !== 200) continue;
      if (url.startsWith("/assets/") && /^text\/html\b/i.test(res.headers.get("content-type") || "")) continue;
      await cache.put(url, res);
    } catch { /* Offline, or gone in a newer release. */ }
  }
  return cache;
}

/* Public, stable art URLs are revalidated once per worker lifetime, with one
   in-flight refresh per URL. Cached art paints immediately and stays offline.
   A stamped deployment starts a fresh validation set, not a stale v1 forever. */
const validatedArt = new Set();
const refreshingArt = new Map();
async function trimArt(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - ART_CACHE_MAX)).map(key => cache.delete(key)));
}
function refreshArt(cache, req) {
  const key = req.url;
  if (refreshingArt.has(key)) return refreshingArt.get(key);
  const update = fetch(req, { cache: "no-cache" }).then(async res => {
    if (res.ok) {
      try {
        await cache.put(req, res.clone()); await trimArt(cache);
        validatedArt.add(key);
        if (validatedArt.size > ART_CACHE_MAX) validatedArt.delete(validatedArt.values().next().value);
      } catch { /* Quota must not prevent online play or mark stale bytes fresh. */ }
    }
    return res;
  }).catch(() => undefined).finally(() => refreshingArt.delete(key));
  refreshingArt.set(key, update);
  return update;
}

self.addEventListener("install", event => {
  // H31: the page, then the app shell file by file (one missing font must not
  // leave the whole app unkept).
  // Every step is tolerant (warm skips a failed file), so install never fails
  // and never blocks the update; the page is fetched first, on its own.
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE).catch(() => warm(cache, PRECACHE)).then(() => warm(cache, SHELL))).catch(() => undefined));
  // Deliberately no forced activation: let the browser preserve existing clients.
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    (key.startsWith("arbor-shell-") || key.startsWith("arbor-kid-art-") || key.startsWith("arbor-kid-audio-")) && key !== CACHE && key !== ART_CACHE && key !== AUDIO_CACHE
  ).map(key => caches.delete(key)))).then(() => caches.open(ART_CACHE)).then(trimArt).catch(() => undefined)
    // H31: adopt only pages no worker controls (a first visit). Activation
    // already waits for every page of the previous worker to close, so no
    // running game, recording or draft ever changes worker mid-session; without
    // this, nothing from a first visit would be kept for the first offline night.
    .then(() => self.clients && self.clients.claim && self.clients.claim()).catch(() => undefined));
});

self.addEventListener("message", event => {
  const data = event.data;
  // H31: Settings › On your phone › offline. On: keep the offline places.
  // Off: let go of the places and of the kid art and narration kept for
  // offline (the app shell stays: it is the app itself).
  if (data && data.type === "offline-places") {
    if (data.on === true) {
      event.waitUntil(caches.open(CACHE).then(cache => warm(cache, PLACES)).catch(() => undefined));
    } else if (data.on === false) {
      event.waitUntil(caches.open(CACHE).then(cache => Promise.all(PLACES.map(url => cache.delete(url))))
        .then(() => Promise.all([caches.delete(ART_CACHE), caches.delete(AUDIO_CACHE)])).catch(() => undefined));
    }
    return;
  }
  // Kids T15 (B-BOOK-27/35): a book's shared narration and cue sidecars.
  if (data && data.type === "kid-audio-precache" && Array.isArray(data.urls)) {
    const urls = [...new Set(data.urls.filter(isKidAudio))].slice(0, AUDIO_MAX);
    event.waitUntil(caches.open(AUDIO_CACHE).then(cache => warm(cache, urls)).then(trimAudio).catch(() => undefined));
    return;
  }
  if (!data || data.type !== "kid-art-precache" || !Array.isArray(data.urls)) return;
  const urls = [...new Set(data.urls.filter(isKidArt))].slice(0, ART_MAX);
  event.waitUntil(caches.open(ART_CACHE).then(async cache => {
    // Sequential warming is intentionally bounded, unlike a 40-request burst.
    for (const url of urls) {
      try { if (!await cache.match(url, { ignoreVary: true })) await cache.add(url); } catch { /* Offline. */ }
    }
    await trimArt(cache);
  }).catch(() => undefined));
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api")) return;

  /* H26: the share target opens /keep?text=… with a message from a family chat.
     Never send those words to the network (Hosting request logs, and the Referer
     of every asset request the page then makes): move them into the fragment,
     which stays on the device; lib/keepInbound.ts reads `/#/keep?…`. */
  if (req.mode === "navigate" && /^\/keep(\/|$)/i.test(url.pathname)) {
    event.respondWith(Response.redirect(`${self.location.origin}/#${url.pathname}${url.search}`, 303));
    return;
  }

  if (req.mode === "navigate") {
    const response = fetch(req);
    event.respondWith(response.catch(async () => await caches.match("/index.html", { ignoreVary: true }) || Response.error()));
    event.waitUntil(response.then(async res => {
      if (res.ok) { const copy = res.clone(); await (await caches.open(CACHE)).put("/index.html", copy); }
    }).catch(() => undefined));
    return;
  }

  // Kids T15: narration plays offline once kept (whole file, ranges answered).
  if (isKidAudio(url.pathname)) {
    event.respondWith(audioResponse(req).catch(() => Response.error()));
    return;
  }

  if (url.pathname.startsWith("/visuals/")) {
    const lookup = caches.open(ART_CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreVary: true });
      const update = !cached || !validatedArt.has(req.url) ? refreshArt(cache, req) : Promise.resolve(undefined);
      return { cached, update };
    });
    event.respondWith(lookup.then(({ cached, update }) => cached || update.then(res => res ? res.clone() : Response.error())).catch(() => fetch(req)));
    // Keep revalidation alive after a cached response has already painted.
    event.waitUntil(lookup.then(({ update }) => update).then(() => undefined).catch(() => undefined));
    return;
  }

  /* A hashed /assets/ file that a newer release removed comes back from Hosting
     as the SPA shell (200 text/html). Never keep or serve that page as a script
     or stylesheet: answer 404 so the import fails fast and the page reloads
     into the current release (src/lib/staleBuild.ts). */
  const isShellForAsset = res => url.pathname.startsWith("/assets/")
    && /^text\/html\b/i.test(res.headers.get("content-type") || "");
  /* H05 (ADR 0008): the on-device note reader's files (worker, WASM core,
     language data; about 15 MB, content-addressed under /assets/ocr/<version>/)
     go straight to the network and the browser's HTTP cache. They are never
     put in arbor-shell-* (a phone that never reads a note photo never keeps
     them) and never served from it; an SPA page in their place is a 404. */
  if (url.pathname.startsWith("/assets/ocr/")) {
    event.respondWith(fetch(req).then(res => (isShellForAsset(res) ? new Response("", { status: 404, statusText: "Not Found" }) : res)).catch(() => Response.error()));
    return;
  }
  /* Preserve ignoreVary: font preloads carry Origin, install addAll does not.
     Respecting Vary here previously made the cached icon font miss offline. */
  let write = Promise.resolve();
  const response = caches.match(req, { ignoreVary: true }).then(cached => cached && !isShellForAsset(cached) ? cached : fetch(req).then(res => {
    if (isShellForAsset(res)) return new Response("", { status: 404, statusText: "Not Found" });
    if (res.ok) {
      const copy = res.clone();
      write = caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => undefined);
    }
    return res;
  }));
  event.respondWith(response.catch(() => Response.error()));
  event.waitUntil(response.then(() => write).catch(() => undefined));
});
