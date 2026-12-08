import { describe, expect, it } from "vitest";
import { AI_WAIT, aiWaitFailureOf, singleFlight, waitSeconds } from "./aiWaitPolicy";
import { ApiError } from "./api";

describe("V15 UX-05 — the AI wait policy", () => {
  it("states the real budgets: describe stops at 15 s, coach at 45 s; slow appears after the usual time", () => {
    expect(AI_WAIT.describe.limitMs).toBe(15_000);
    expect(AI_WAIT.coach.limitMs).toBe(45_000);
    for (const s of Object.values(AI_WAIT)) expect(s.usualMs < s.slowAfterMs && s.slowAfterMs < s.limitMs).toBe(true);
  });
  it("504 and the client backstop are a timeout; offline outranks; anything else is a plain error", () => {
    expect(aiWaitFailureOf(new ApiError("Arbor is taking longer than usual", 504), true)).toBe("timeout");
    expect(aiWaitFailureOf(new Error("describe-timeout"), true)).toBe("timeout");
    expect(aiWaitFailureOf(new TypeError("Failed to fetch"), false)).toBe("offline");
    expect(aiWaitFailureOf(new ApiError("Could not prepare the readback", 500), true)).toBe("error");
    expect(aiWaitFailureOf(null, true)).toBe("error");
  });
  it("whole seconds, never 0 once waiting", () => {
    expect(waitSeconds(0)).toBe(1);
    expect(waitSeconds(6_400)).toBe(6);
  });
  it("singleFlight: a double tap sends exactly ONE request; the next tap after it settles sends again", async () => {
    const once = singleFlight();
    let sent = 0;
    let release!: () => void;
    const run = () => { sent += 1; return new Promise<void>((r) => { release = r; }); };
    const first = once(run);
    const second = once(run);
    expect(await second).toBe(false);
    expect(sent).toBe(1);
    release();
    expect(await first).toBe(true);
    await once(async () => { sent += 1; });
    expect(sent).toBe(2);
  });
  it("singleFlight releases after a failed request too", async () => {
    const once = singleFlight();
    await expect(once(async () => { throw new Error("x"); })).rejects.toThrow("x");
    expect(await once(async () => {})).toBe(true);
  });
});
