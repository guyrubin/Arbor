import { describe, expect, it } from "vitest";
import { selectCouncil, runScholarTakes, councilLensDeadlineAt, COUNCIL_LENS_SHARE, COUNCIL_SYNTHESIS_RESERVE_SHARE } from "./council.js";
import type { ModelCallBudget, ModelProvider } from "../ai/modelRouter.js";
import { getScholarById, INTEGRATED } from "./scholars.js";

describe("selectCouncil (SAGE-2)", () => {
  it("always returns the requested size, no duplicates, never 'integrated'", () => {
    const c = selectCouncil(INTEGRATED, [], 3);
    expect(c).toHaveLength(3);
    expect(new Set(c.map((s) => s.id)).size).toBe(3);
    expect(c.some((s) => s.id === "integrated")).toBe(false);
  });

  it("puts the chosen lead scholar first", () => {
    const winnicott = getScholarById("winnicott")!;
    const c = selectCouncil(winnicott, [], 3);
    expect(c[0].id).toBe("winnicott");
  });

  it("prefers scholars whose domains match the child", () => {
    // attachment-heavy child → Bowlby (attachment_regulation) should be on the council
    const c = selectCouncil(INTEGRATED, ["attachment_regulation"], 3);
    expect(c.map((s) => s.id)).toContain("bowlby");
  });

  it("falls back to a sensible relationship-first triad with no domain signal", () => {
    const c = selectCouncil(INTEGRATED, [], 3);
    expect(c.map((s) => s.id)).toEqual(["bowlby", "vygotsky", "bronfenbrenner"]);
  });
});

// ── B-AIOPS-07: lens execution under the council sub-deadline ───────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A fake provider whose lens latency is chosen per scholar; it IGNORES the
 *  abort signal (the worst case — the lens seam must still drop it). */
const fakeLensProvider = (delayFor: (scholarName: string) => number, calls: { name: string; budget?: ModelCallBudget }[] = []) =>
  ({
    async generateJson(options: any) {
      const name = /You are (.+?), one voice/.exec(options.prompt)?.[1] ?? "?";
      calls.push({ name, budget: options.budget });
      await sleep(delayFor(name));
      return { takeaway: `${name} takeaway`, suggestion: `${name} suggestion` };
    },
  }) as unknown as ModelProvider;

const routeBudget = (totalMs: number): ModelCallBudget => ({
  signal: new AbortController().signal,
  deadlineAt: Date.now() + totalMs,
  totalMs,
});

const COUNCIL = selectCouncil(INTEGRATED, [], 3);
const CTX = { message: "Mornings are hard", childProfile: { ageBand: "3-4" } };

describe("runScholarTakes lens sub-deadline (B-AIOPS-07)", () => {
  it("the lens window at the production 45 s budget is ≈22 s and leaves synthesis ≥ ≈20 s", () => {
    const now = 1_000_000;
    const at = councilLensDeadlineAt({ deadlineAt: now + 45_000, totalMs: 45_000 }, now)!;
    expect(at - now).toBeCloseTo(45_000 * COUNCIL_LENS_SHARE, 0);
    expect(at - now).toBeLessThanOrEqual(22_100);
    expect(now + 45_000 - at).toBeGreaterThanOrEqual(45_000 * COUNCIL_SYNTHESIS_RESERVE_SHARE);
    // Lenses starting late (slow memory assembly) are cut to keep the synthesis reserve.
    const late = councilLensDeadlineAt({ deadlineAt: now + 30_000, totalMs: 45_000 }, now)!;
    expect(now + 30_000 - late).toBeCloseTo(45_000 * COUNCIL_SYNTHESIS_RESERVE_SHARE, 0);
    expect(councilLensDeadlineAt(undefined, now)).toBeUndefined();
  });

  it("(a) lenses run in parallel: wall time ≈ the slowest lens, not the sum", async () => {
    const provider = fakeLensProvider(() => 150);
    const started = Date.now();
    const { takes, missing } = await runScholarTakes(provider, COUNCIL, { ...CTX, budget: routeBudget(10_000) });
    const wall = Date.now() - started;
    expect(takes.map((t) => t.scholarId)).toEqual(COUNCIL.map((s) => s.id));
    expect(missing).toEqual([]);
    // Sequential would be ≥ 450 ms.
    expect(wall).toBeLessThan(400);
    expect(wall).toBeGreaterThanOrEqual(140);
  });

  it("(b) one slow lens is dropped at the sub-deadline and reported; the others are kept, within the lens window", async () => {
    const calls: { name: string; budget?: ModelCallBudget }[] = [];
    const slow = COUNCIL[1].name;
    const provider = fakeLensProvider((name) => (name === slow ? 5_000 : 50), calls);
    const totalMs = 1_000; // window = min(490, 1000 − 440) = 490 ms
    const started = Date.now();
    const { takes, missing } = await runScholarTakes(provider, COUNCIL, { ...CTX, budget: routeBudget(totalMs) });
    const wall = Date.now() - started;
    expect(takes.map((t) => t.name)).toEqual(COUNCIL.filter((s) => s.name !== slow).map((s) => s.name));
    expect(missing).toEqual([{ scholarId: COUNCIL[1].id, name: slow, reason: "timeout" }]);
    // Never a fabricated take for the dropped lens.
    expect(takes.some((t) => t.name === slow)).toBe(false);
    expect(wall).toBeGreaterThanOrEqual(totalMs * COUNCIL_LENS_SHARE - 20);
    expect(wall).toBeLessThan(totalMs * (1 - COUNCIL_SYNTHESIS_RESERVE_SHARE));
    // Each lens got the bounded child budget, not the whole route budget.
    for (const c of calls) {
      expect(c.budget?.totalMs).toBeLessThanOrEqual(totalMs * COUNCIL_LENS_SHARE);
      expect(c.budget?.signal).toBeDefined();
    }
  });

  it("(c) every lens slow: no takes, every lens reported as a timeout", async () => {
    const provider = fakeLensProvider(() => 5_000);
    const started = Date.now();
    const { takes, missing } = await runScholarTakes(provider, COUNCIL, { ...CTX, budget: routeBudget(400) });
    expect(Date.now() - started).toBeLessThan(400);
    expect(takes).toEqual([]);
    expect(missing.map((m) => m.reason)).toEqual(["timeout", "timeout", "timeout"]);
  });

  it("a failing lens is reported as unavailable (not a timeout) and does not hold the others", async () => {
    const failing = COUNCIL[0].name;
    const provider = {
      async generateJson(options: any) {
        if (options.prompt.includes(`You are ${failing},`)) throw new Error("upstream 400");
        return { takeaway: "t", suggestion: "s" };
      },
    } as unknown as ModelProvider;
    const { takes, missing } = await runScholarTakes(provider, COUNCIL, { ...CTX, budget: routeBudget(10_000) });
    expect(takes).toHaveLength(2);
    expect(missing).toEqual([{ scholarId: COUNCIL[0].id, name: failing, reason: "unavailable" }]);
  });
});
