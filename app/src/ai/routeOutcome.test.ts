import { describe, it, expect, beforeEach } from "vitest";
import {
  buildRouteOutcomeEvent, classifyRouteOutcome, markProviderCall, observeRouteLatency, percentile,
  providerCallSnapshot, resetRouteLatencyWindows, routeKeyOf, ROUTE_WINDOW,
} from "./routeOutcome.js";
import { withDefaultModelDeadlines } from "./modelDeadlines.js";
import { newAbortError, type ModelCallBudget, type ModelProvider } from "./modelRouter.js";
import { routeOutcomeRollupFields } from "../server/usageRollup.js";

const base = { status: 200, timedOut: false, providerPendingAtDeadline: false, providerFailed: false, clientGone: false };

describe("classifyRouteOutcome (V15 AI-05)", () => {
  it("app deadline with the provider still working → provider_slow", () => {
    expect(classifyRouteOutcome({ ...base, status: 504, timedOut: true, providerPendingAtDeadline: true })).toBe("provider_slow");
  });
  it("app deadline with no provider call pending → app_deadline (our own work ran out the clock)", () => {
    expect(classifyRouteOutcome({ ...base, status: 504, timedOut: true })).toBe("app_deadline");
  });
  it("a provider exception answered 5xx → provider_error; any other 5xx → app_error", () => {
    expect(classifyRouteOutcome({ ...base, status: 500, providerFailed: true })).toBe("provider_error");
    expect(classifyRouteOutcome({ ...base, status: 500 })).toBe("app_error");
    expect(classifyRouteOutcome({ ...base, status: 503 })).toBe("app_error");
  });
  it("handled refusals are not errors; success is ok; the client leaving first is client_gone", () => {
    for (const status of [400, 402, 409, 422, 429, 451]) expect(classifyRouteOutcome({ ...base, status })).toBe("refused");
    expect(classifyRouteOutcome(base)).toBe("ok");
    expect(classifyRouteOutcome({ ...base, clientGone: true })).toBe("client_gone");
  });
  it("the deadline outranks a client that left afterwards", () => {
    expect(classifyRouteOutcome({ ...base, status: 504, timedOut: true, providerPendingAtDeadline: true, clientGone: true })).toBe("provider_slow");
  });
});

describe("provider-call state on the route budget", () => {
  it("tracks pending, counts calls, and an abort is NOT a provider error", () => {
    const budget: ModelCallBudget = {};
    const settleA = markProviderCall(budget);
    expect(providerCallSnapshot(budget)).toEqual({ pending: true, calls: 1, failed: false });
    settleA(newAbortError());
    settleA(new Error("twice")); // idempotent
    expect(providerCallSnapshot(budget)).toEqual({ pending: false, calls: 1, failed: false });
    markProviderCall(budget)(new Error("503"));
    expect(providerCallSnapshot(budget)).toEqual({ pending: false, calls: 2, failed: true });
  });

  it("withDefaultModelDeadlines marks the ROUTE's budget without a second provider call", async () => {
    const controller = new AbortController();
    const budget: ModelCallBudget = { signal: controller.signal, totalMs: 1000 };
    let calls = 0;
    const wrapped = withDefaultModelDeadlines({ generateJson: () => { calls += 1; return new Promise(() => {}); } } as unknown as ModelProvider);
    const call = wrapped.generateJson({ route: "analysis_structured", prompt: "x", budget }).catch((e) => e);
    expect(providerCallSnapshot(budget).pending).toBe(true);
    controller.abort();
    expect(((await call) as { name?: string }).name).toBe("AbortError");
    expect(calls).toBe(1);
  });

  it("a provider throw is recorded as failed; a resolved call is not", async () => {
    const failing: ModelCallBudget = { signal: new AbortController().signal };
    const ok: ModelCallBudget = { signal: new AbortController().signal };
    const wrapped = withDefaultModelDeadlines({ generateJson: async (o: { budget: ModelCallBudget }) => { if (o.budget === failing) throw new Error("upstream"); return {}; } } as unknown as ModelProvider);
    await wrapped.generateJson({ route: "analysis_structured", prompt: "x", budget: failing }).catch(() => {});
    await wrapped.generateJson({ route: "analysis_structured", prompt: "x", budget: ok });
    await new Promise((r) => setTimeout(r, 0));
    expect(providerCallSnapshot(failing)).toMatchObject({ failed: true, pending: false });
    expect(providerCallSnapshot(ok)).toMatchObject({ failed: false, pending: false, calls: 1 });
  });

  it("a stream stays pending until it ends, and a stream error is a provider error", async () => {
    const budget: ModelCallBudget = { signal: new AbortController().signal };
    const wrapped = withDefaultModelDeadlines({
      async *streamText() { yield "a"; throw new Error("stream broke"); },
    } as unknown as ModelProvider);
    const it = wrapped.streamText({ route: "coach_high_stakes", prompt: "x", budget } as never)[Symbol.asyncIterator]();
    await it.next();
    expect(providerCallSnapshot(budget).pending).toBe(true);
    await expect(it.next()).rejects.toThrow("stream broke");
    expect(providerCallSnapshot(budget)).toMatchObject({ pending: false, failed: true });
  });
});

describe("rolling p50/p95 per route", () => {
  beforeEach(() => resetRouteLatencyWindows());
  it("nearest-rank percentiles", () => {
    expect(percentile([], 50)).toBeNull();
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(ten, 50)).toBe(5);
    expect(percentile(ten, 95)).toBe(10);
  });
  it("the 6 Dec shape: normal ~1.5 s, then a 10x episode moves p95 to the deadline", () => {
    for (let i = 0; i < 18; i += 1) observeRouteLatency("describe-child", 1500);
    const slow = observeRouteLatency("describe-child", 15000);
    observeRouteLatency("describe-child", 15000);
    expect(slow.p50Ms).toBe(1500);
    expect(observeRouteLatency("describe-child", 15000).p95Ms).toBe(15000);
    expect(observeRouteLatency("chat", 14000)).toMatchObject({ p50Ms: 14000, window: 1 });
  });
  it("the window is bounded", () => {
    for (let i = 0; i < ROUTE_WINDOW + 50; i += 1) observeRouteLatency("r", i);
    expect(observeRouteLatency("r", 0).window).toBe(ROUTE_WINDOW);
  });
  it("the event carries no content, only route, class, timing and counts", () => {
    const event = buildRouteOutcomeEvent({ ...base, status: 504, timedOut: true, providerPendingAtDeadline: true, route: "describe-child", budgetKind: "analysis", budgetMs: 15000, elapsedMs: 15003.4, providerCalls: 1 });
    expect(event).toEqual({ route: "describe-child", budgetKind: "analysis", budgetMs: 15000, status: 504, outcome: "provider_slow", elapsedMs: 15003, providerCalls: 1, p50Ms: 15003, p95Ms: 15003, window: 1 });
  });
  it("route keys are safe labels", () => {
    expect(routeKeyOf("/describe-child")).toBe("describe-child");
    expect(routeKeyOf("/memory/:childId/propose")).toBe("memory_childId_propose");
    expect(routeKeyOf(undefined)).toBe("unknown");
  });
  it("the rollup fields count the class and bucket the latency per endpoint", () => {
    const fields = routeOutcomeRollupFields("describe-child", "provider_slow", 15003) as { byEndpoint: Record<string, Record<string, unknown>> };
    const row = fields.byEndpoint["describe-child"];
    expect(Object.keys(row.outcomes as object)).toEqual(["provider_slow"]);
    expect(Object.keys(row.latencyBuckets as object)).toEqual(["le30000"]);
    expect(Object.keys((routeOutcomeRollupFields("bad key/../x", "Nope!", 1) as { byEndpoint: object }).byEndpoint)).toEqual(["unknown"]);
  });
});
