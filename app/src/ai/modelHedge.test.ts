import { afterEach, describe, expect, it, vi } from "vitest";
import { hedgedCall, hedgeLocations, hedgePlanForRoute, joinSignals } from "./modelHedge.js";
import { VertexGeminiProvider } from "./modelRouter.js";
import { createTestConfig } from "../testConfig.js";
import { logger } from "../server/logger.js";

function deferred<T>() {
  let resolve!: (v: T) => void; let reject!: (e: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const plan = { delayMs: 4_000, maxLegs: 3 };
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("W11-AI hedgedCall", () => {
  it("a fast first leg never starts a second request", async () => {
    vi.useFakeTimers();
    const start = vi.fn(async () => "fast");
    await expect(hedgedCall({ plan, start })).resolves.toEqual({ value: "fast", leg: 0 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("a stuck first leg gets a partner after the delay; the partner wins and the stuck leg is aborted", async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const stuck = deferred<string>();
    const start = vi.fn(async ({ leg, signal }: { leg: number; signal: AbortSignal }) => { signals.push(signal); return leg === 0 ? stuck.promise : "partner"; });
    const run = hedgedCall({ plan, start });
    await vi.advanceTimersByTimeAsync(3_999);
    expect(start).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(run).resolves.toEqual({ value: "partner", leg: 1 });
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it("a late second answer is discarded, never returned", async () => {
    vi.useFakeTimers();
    const first = deferred<string>();
    const discard = vi.fn();
    const run = hedgedCall({ plan, start: async ({ leg }) => (leg === 0 ? first.promise : new Promise<string>(() => {})), discard });
    await vi.advanceTimersByTimeAsync(4_000);
    first.resolve("first");
    await expect(run).resolves.toEqual({ value: "first", leg: 0 });
    const late = hedgedCall({ plan: { delayMs: 10, maxLegs: 2 }, start: async ({ leg }) => (leg === 0 ? new Promise<string>((r) => setTimeout(() => r("slow"), 50)) : "quick"), discard });
    await vi.advanceTimersByTimeAsync(10);
    await expect(late).resolves.toEqual({ value: "quick", leg: 1 });
    await vi.advanceTimersByTimeAsync(50);
    expect(discard).toHaveBeenCalledWith("slow", 0);
  });

  it("stops at maxLegs and never starts a leg the remaining budget cannot hold", async () => {
    vi.useFakeTimers();
    const start = vi.fn(() => new Promise<string>(() => {}));
    const controller = new AbortController();
    const now = Date.now();
    void hedgedCall({ plan, budget: { signal: controller.signal, deadlineAt: now + 15_000, totalMs: 15_000 }, start }).catch(() => {});
    await vi.advanceTimersByTimeAsync(14_000);
    // Legs at 0, 4 and 8 s; at 12 s only 3 s remain (< 4 s delay), and the cap is 3 anyway.
    expect(start).toHaveBeenCalledTimes(3);
    const tight = vi.fn(() => new Promise<string>(() => {}));
    void hedgedCall({ plan, budget: { signal: controller.signal, deadlineAt: Date.now() + 9_000, totalMs: 9_000 }, start: tight }).catch(() => {});
    await vi.advanceTimersByTimeAsync(9_000);
    expect(tight).toHaveBeenCalledTimes(2); // 0 s and 4 s (5 s left); at 8 s only 1 s is left
    controller.abort();
  });

  it("the route deadline rejects with an abort and aborts every leg", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const signals: AbortSignal[] = [];
    const run = hedgedCall({ plan, budget: { signal: controller.signal }, start: async ({ signal }) => { signals.push(signal); return new Promise<string>(() => {}); } });
    const rejection = expect(run).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(4_000);
    controller.abort();
    await rejection;
    expect(signals).toHaveLength(2);
    expect(signals.every((s) => s.aborted)).toBe(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(signals).toHaveLength(2);
  });

  it("a transient failure starts the next leg at once; a permanent one rejects", async () => {
    const transient = Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 });
    const start = vi.fn(async ({ leg }: { leg: number }) => { if (leg === 0) throw transient; return "second"; });
    await expect(hedgedCall({ plan, start })).resolves.toEqual({ value: "second", leg: 1 });
    const permanent = Object.assign(new Error("bad request"), { status: 400 });
    const once = vi.fn(async () => { throw permanent; });
    await expect(hedgedCall({ plan, start: once })).rejects.toBe(permanent);
    expect(once).toHaveBeenCalledTimes(1);
  });

  it("ARBOR_MODEL_HEDGE=off is a single request", () => {
    expect(hedgePlanForRoute("analysis_structured", { ARBOR_MODEL_HEDGE: "off" } as NodeJS.ProcessEnv).maxLegs).toBe(1);
    expect(hedgePlanForRoute("analysis_structured", {} as NodeJS.ProcessEnv)).toEqual({ delayMs: 4_000, maxLegs: 3 });
    expect(hedgePlanForRoute("coach_high_stakes", {} as NodeJS.ProcessEnv)).toEqual({ delayMs: 18_000, maxLegs: 2 });
  });

  it("joinSignals follows both the route and the leg", () => {
    const route = new AbortController(); const leg = new AbortController();
    const joined = joinSignals(route.signal, leg.signal);
    expect(joined.aborted).toBe(false);
    route.abort();
    expect(joined.aborted).toBe(true);
    expect(joinSignals(undefined, leg.signal)).toBe(leg.signal);
  });
});

describe("W11-AI hedge locations stay in region", () => {
  const eu = (location: string) => location === "eu" || location.startsWith("europe");
  it("adds the EU multi-region after the configured region, only when the policy admits it", () => {
    expect(hedgeLocations("europe-west3", eu)).toEqual(["europe-west3", "eu"]);
    expect(hedgeLocations("eu", eu)).toEqual(["eu"]);
    expect(hedgeLocations("europe-west3", () => false)).toEqual(["europe-west3"]);
  });
  it("production text legs are europe-west3 then eu", () => {
    const provider = new VertexGeminiProvider(createTestConfig({ arborEnv: "prod", vertexLocation: "europe-west3" }), async () => ({}));
    expect(provider.textLocations()).toEqual(["europe-west3", "eu"]);
  });
});

describe("W11-AI VertexGeminiProvider hedges a stuck call", () => {
  const usage = { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 };
  const eligibility = { capability: "structured_text" as const, audience: "parent" as const, dataClasses: ["child_profile"] as const };
  const answer = (text: string) => ({ response: { usageMetadata: usage, candidates: [{ content: { parts: [{ text }] } }] } });

  it("generateJson: the eu partner answers while europe-west3 is stuck; the stuck call keeps one endedEarly receipt", async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(logger, "info").mockImplementation(() => {});
    const stuck = deferred<any>();
    const locations: string[] = [];
    const provider = new VertexGeminiProvider(createTestConfig({ vertexLocation: "europe-west3" }), async (location) => ({
      getGenerativeModel: () => ({ generateContent: () => { locations.push(location); return location === "eu" ? Promise.resolve(answer('{"from":"eu"}')) : stuck.promise; } }),
    }));
    const controller = new AbortController();
    const run = provider.generateJson({ route: "analysis_structured", prompt: "synthetic", eligibility, budget: { signal: controller.signal, deadlineAt: Date.now() + 15_000, totalMs: 15_000 } });
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(run).resolves.toEqual({ from: "eu" });
    expect(locations).toEqual(["europe-west3", "eu"]);
    stuck.resolve(answer('{"from":"west3"}'));
    await vi.advanceTimersByTimeAsync(0);
    const lines = spy.mock.calls.filter((c) => c[0] === "ai.usage").map((c) => c[1] as Record<string, unknown>);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ fallback: true });
    expect(lines[0]).not.toHaveProperty("endedEarly");
    expect(lines[1]).toMatchObject({ endedEarly: true, fallback: false });
  });

  it("streamText: only the winning leg's words are yielded", async () => {
    vi.useFakeTimers();
    vi.spyOn(logger, "info").mockImplementation(() => {});
    const chunk = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });
    const provider = new VertexGeminiProvider(createTestConfig({ vertexLocation: "europe-west3" }), async (location) => ({
      getGenerativeModel: () => ({ generateContentStream: async () => location === "eu"
        ? { stream: (async function* () { yield chunk("Choose "); yield chunk("the shoes."); })(), response: Promise.resolve({ usageMetadata: usage }) }
        : { stream: (async function* () { await new Promise(() => {}); yield chunk("never"); })(), response: new Promise(() => {}) } }),
    }));
    const controller = new AbortController();
    const out: string[] = [];
    const consume = (async () => { for await (const text of provider.streamText({ route: "analysis_structured", prompt: "synthetic", eligibility: { ...eligibility, capability: "text_stream" }, budget: { signal: controller.signal, deadlineAt: Date.now() + 20_000, totalMs: 20_000 } })) out.push(text); })();
    await vi.advanceTimersByTimeAsync(4_000);
    await consume;
    expect(out.join("")).toBe("Choose the shoes.");
  });
});

it("B-AIOPS-12 stops a pending hedge timer and aborts a sibling after an explicit spend denial", async () => {
  vi.useFakeTimers();
  const sibling = deferred<string>();
  const limit = { status: 429, reason: "SPENDING_LIMIT_EXCEEDED" };
  const signals: AbortSignal[] = [];
  const start = vi.fn(({ signal }: { signal: AbortSignal }) => {
    signals.push(signal);
    return signals.length === 1 ? sibling.promise : Promise.reject(limit);
  });
  const run = hedgedCall({ plan: { delayMs: 500, maxLegs: 3 }, start });
  const result = run.catch(error => error);
  await vi.advanceTimersByTimeAsync(2000);
  sibling.resolve("late");
  expect(await result).toBe(limit);
  expect(signals[0].aborted).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
});
