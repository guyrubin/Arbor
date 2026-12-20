/** B-BOOK-20. From app/ run node scripts/kids-erase-cache-browser.mjs.
 * Disposable browser contexts only. No fixture server or Firebase project.
 * A synthetic sibling id shares the target prefix. Never use a saved profile. */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";

const bundle = await build({
  stdin: {
    contents: `
      import { CHILD_SUBCOLLECTIONS, eraseEverything } from "./src/lib/childData";
      import { childSinkIds, INDEXED_DB_DATABASES } from "./src/lib/childDataSinks";
      import { finishPendingErases, readPendingErases, settlePendingErase } from "./src/lib/pendingErase";
      window.fixture = { CHILD_SUBCOLLECTIONS, eraseEverything, childSinkIds, INDEXED_DB_DATABASES, finishPendingErases, readPendingErases, settlePendingErase };
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: "browser", format: "iife", define: { "import.meta.env": "{}" },
  plugins: [{
    name: "synthetic-privacy",
    setup(builder) {
      builder.onLoad({ filter: /[/\\]lib[/\\]firebase\.ts$/ }, () => ({
        contents: "export const firebaseEnabled = false, db = null, auth = null;",
      }));
      builder.onLoad({ filter: /[/\\]lib[/\\]api\.ts$/ }, () => ({
        contents: `export const authHeaders = () => ({});
          export const api = { privacyErase: async childId => ({ childId,
            erased: { memoryEvents: 0, shares: 0, consents: 0, consultRequests: 0, storageFiles: 0 },
            storage: { photos: 0, books: 0 }
          }) };`,
      }));
    },
  }],
});

async function run(browser, fault) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const outside = [];
  try {
    const url = "http://127.0.0.1/erase-fixture";
    await context.route("**/*", route => {
      if (route.request().url() === url) return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Local receipt</title>" });
      outside.push(route.request().resourceType());
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(url);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(async mode => {
      const { CHILD_SUBCOLLECTIONS: collections, eraseEverything, childSinkIds, INDEXED_DB_DATABASES: names,
        finishPendingErases, readPendingErases, settlePendingErase } = window.fixture;
      const selected = "synthetic-a", sibling = "synthetic-ab", owner = "synthetic";
      const both = [selected, sibling];
      localStorage.setItem("arbor.children", JSON.stringify(both.map(id => ({ id }))));
      for (const childId of both) {
        for (const name of collections) localStorage.setItem("arbor." + name + "." + childId, JSON.stringify([{ id: "row", childId }]));
        sessionStorage.setItem("arbor.screen.draft." + childId + ".v1", "{}");
      }

      const databases = [
        ["arbor-comic-pages", "pages", "key"],
        ["arbor-hero-renders", "renders", "id"],
        ["arbor-book-assets", "book_files", "id"],
      ];
      const seeded = [];
      for (const [name, store, keyPath] of databases) {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open(name, 1);
          req.onupgradeneeded = () => req.result.createObjectStore(store, { keyPath });
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction(store, "readwrite");
          for (const childId of both) tx.objectStore(store).put({ [keyPath]: childId, childId });
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
        });
        seeded.push({ db, store, name });
      }
      const retained = async () => Promise.all(seeded.map(({ db, store }) => new Promise((resolve, reject) => {
        const req = db.transaction(store, "readonly").objectStore(store).getAllKeys();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })));

      // Inject the failure after seeding, then undo it before the same-tab retry.
      const original = Object.getOwnPropertyDescriptor(window, "indexedDB");
      const oldOpen = IDBFactory.prototype.open;
      if (mode === "blocked") Object.defineProperty(window, "indexedDB", { configurable: true, get() { throw new DOMException("Blocked", "SecurityError"); } });
      else IDBFactory.prototype.open = function(name, ...args) {
        if (names[name] === mode) throw new DOMException("Synthetic failure", "AbortError");
        return oldOpen.call(this, name, ...args);
      };
      let receipt;
      try { receipt = await eraseEverything(undefined, selected); }
      finally {
        if (mode === "blocked") {
          if (original) Object.defineProperty(window, "indexedDB", original);
          else delete window.indexedDB;
        }
        IDBFactory.prototype.open = oldOpen;
      }

      const finished = settlePendingErase(owner, receipt);
      const beforeRetry = await retained();
      const hidden = readPendingErases("other").length === 0;
      await finishPendingErases(owner, child => eraseEverything(undefined, child));
      const afterRetry = await retained();
      for (const { db } of seeded) db.close();
      return {
        expected: childSinkIds(collections), received: Object.keys(receipt.sinks),
        expectedMisses: seeded.filter(s => mode === "blocked" || mode === names[s.name]).map(s => names[s.name]),
        misses: Object.keys(receipt.sinks).filter(k => receipt.sinks[k] === "not-reached"),
        counts: collections.every(k => receipt.sinks["firestore:" + k] === 1),
        before: beforeRetry.every((keys, i) => keys.join() === (mode === "blocked" || mode === names[seeded[i].name] ? both : [sibling]).join()),
        after: afterRetry.every(keys => keys.join() === sibling),
        kept: collections.every(k => localStorage.getItem("arbor." + k + "." + sibling) && !localStorage.getItem("arbor." + k + "." + selected)),
        hidden, finished, pending: readPendingErases(owner).length,
      };
    }, fault);
    assert.deepEqual(outside, []);
    assert.deepEqual(result.received, result.expected);
    assert.deepEqual(result.misses.sort(), result.expectedMisses.sort());
    assert.equal(result.finished, false);
    assert.equal(result.pending, 0);
    for (const check of ["before", "after", "counts", "kept", "hidden"]) assert.equal(result[check], true, fault + " " + check);
    console.log(fault, result.received.length, "sinks, isolated failure and successful retry");
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
try {
  for (const fault of ["device:comicPages", "device:heroRenders", "device:bookAssets", "blocked"]) await run(browser, fault);
} finally {
  await browser.close();
}
