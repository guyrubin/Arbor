import type { ModelProvider } from "./modelRouter.js";
import { abortableIterate, raceWithAbort, type ModelCallBudget } from "./modelRetry.js";
import { markProviderCall } from "./routeOutcome.js";

/** V15 AI-05: mark the provider call on the ROUTE's budget (pending/settled,
 *  provider error vs abort) so the route outcome can tell a slow provider from
 *  our own deadline. The underlying promise is observed, never re-issued. */
const observed = <T>(budget: ModelCallBudget | undefined, call: Promise<T>): Promise<T> => {
  const settle = markProviderCall(budget);
  call.then(() => settle(), (error) => settle(error ?? new Error("provider error")));
  return call;
};
async function* observedStream<T>(budget: ModelCallBudget | undefined, stream: AsyncIterable<T>): AsyncGenerator<T> {
  const settle = markProviderCall(budget);
  try {
    yield* stream;
    settle();
  } catch (error) {
    settle(error ?? new Error("provider error"));
    throw error;
  } finally {
    settle();
  }
}

/** Last-resort deadline for legacy routes without a route-owned cancellation budget. */
export const withDefaultModelDeadlines = (provider: ModelProvider): ModelProvider => {
  const bounded = <T extends { budget?: ModelCallBudget }>(options: T, ms = 45000): T => options.budget?.signal ? options : {
    ...options, budget: { signal: AbortSignal.timeout(ms), deadlineAt: Date.now() + ms, totalMs: ms },
  };
  return {
    routeDecision: route => provider.routeDecision(route),
    generateJson(options) { const call = bounded(options); return raceWithAbort(observed(options.budget, provider.generateJson(call)), call.budget!.signal); },
    generateImage(options) { const call = bounded(options, 60000); return raceWithAbort(observed(options.budget, provider.generateImage(call)), call.budget!.signal); },
    async *generateJsonStream(options) { const call = bounded(options); yield* abortableIterate(observedStream(options.budget, provider.generateJsonStream(call)), call.budget!.signal); },
    async *streamText(options) { const call = bounded(options); yield* abortableIterate(observedStream(options.budget, provider.streamText(call)), call.budget!.signal); },
  };
};
