/**
 * H05 S5 (ADR 0008): the CSP lets the on-device note reader compile its
 * self-hosted WebAssembly and nothing more. 'wasm-unsafe-eval' is present,
 * 'unsafe-eval' is not, the worker may start from Arbor's own origin, and no
 * new origin is reachable (the OCR files are served from /assets/ocr/).
 */
import { describe, expect, it } from "vitest";
import express from "express";
import helmet from "helmet";
import type { AddressInfo } from "node:net";
import { cspDirectives } from "./createApp.js";

const CONNECT_BEFORE_H05 = [
  "'self'",
  "https://identitytoolkit.googleapis.com",
  "https://securetoken.googleapis.com",
  "https://www.googleapis.com",
  "https://firestore.googleapis.com",
  "https://generativelanguage.googleapis.com",
  "wss://generativelanguage.googleapis.com",
  "https://fcmregistrations.googleapis.com",
  "https://firebaseinstallations.googleapis.com",
];

describe("CSP for the on-device note reader (H05 S5)", () => {
  it("allows WebAssembly compilation, never JavaScript eval", () => {
    const d = cspDirectives();
    expect(d.scriptSrc).toContain("'wasm-unsafe-eval'");
    expect(d.scriptSrc).not.toContain("'unsafe-eval'");
    expect(d.scriptSrc).toContain("'self'");
  });

  it("starts workers only from Arbor's own origin (or a blob the app made)", () => {
    expect(cspDirectives().workerSrc).toEqual(["'self'", "blob:"]);
  });

  it("adds no network origin: the OCR files come from /assets/ocr/ on this origin", () => {
    const d = cspDirectives();
    expect(d.connectSrc).toEqual(CONNECT_BEFORE_H05);
    for (const list of Object.values(d)) for (const source of list) expect(source).not.toMatch(/jsdelivr|unpkg|tessdata|githubusercontent/i);
  });

  it("is what helmet sends on a script response (a worker takes its CSP from its own script)", async () => {
    const app = express();
    app.use(helmet({ contentSecurityPolicy: { directives: cspDirectives() } }));
    app.get("/assets/ocr/v/worker.min.js", (_req, res) => { res.type("text/javascript").send("self.onmessage=()=>{};"); });
    const server = await new Promise<import("node:http").Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/assets/ocr/v/worker.min.js`);
      const csp = res.headers.get("content-security-policy") ?? "";
      expect(csp).toMatch(/script-src 'self' 'wasm-unsafe-eval' https:\/\/apis\.google\.com/);
      expect(csp).not.toMatch(/'unsafe-eval'/);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
