/**
 * D3 (Arbor 2.0, H01): Right-now answers stay free after the trial — short
 * and safety-first. Once the BD-53 trial has ended with nothing paid, the
 * coach gate still lets a GOVERNED hard-moment conversation through on
 * /api/chat (the server recognises the seed against the governed catalog),
 * capped per account per UTC day; everything else answers 402 trial_ended.
 * Each rule carries a negative control.
 *
 * H01 (Release 2): the exemption is ON by default — the hard-moment door
 * sends the governed seed (components/coach/rightNowReachability.test.ts).
 * RIGHT_NOW_FREE_AFTER_TRIAL=false is the kill switch; the default is pinned on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRIAL_ENDED_BODY, sendDeferredTrialEnded, trialEndedDeferred, type EntitlementStore } from "./entitlements.js";
import { RIGHT_NOW_METER, createCoachGate, isRightNowRequest, rightNowFreePerDay } from "./aiQuota.js";
import { MemoryCounterStore } from "./quotaStore.js";
import { hardMomentCards } from "../content/hardMomentCards.js";
import { HARD_MOMENT_SEED_OPENING } from "../safety/seededEscalation.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-02T12:00:00.000Z");
const ENV = ["ENFORCE_ENTITLEMENTS", "RIGHT_NOW_FREE_AFTER_TRIAL", "RIGHT_NOW_FREE_PER_DAY"];

const storeWith = (createdAt: number): EntitlementStore => ({
  async getPlan() { return null; },
  async getRecord() { return null; },
  async accountCreatedAt() { return createdAt; },
});
const ended = storeWith(NOW - 30 * DAY);
const running = storeWith(NOW - DAY);
const seed = (title = hardMomentCards[0].title.en) => `${HARD_MOMENT_SEED_OPENING}"${title}".`;

const fakeRes = () => {
  const res: any = { statusCode: 200, body: undefined as unknown, headers: {} as Record<string, string> };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
  return res;
};
const req = (baseUrl: string, body: unknown, uid = "expired-family") => ({ user: { uid, email: null }, ip: "1.2.3.4", baseUrl, path: "/", originalUrl: baseUrl, body });

async function call(gate: ReturnType<typeof createCoachGate>, r: ReturnType<typeof req>) {
  const res = fakeRes();
  const next = vi.fn();
  await gate(r as any, res, next);
  // H12 integration: on /chat and /council the gate DEFERS its 402 to the
  // handler (crisis screen first, then sendDeferredTrialEnded). Play the
  // handler's non-crisis path here, so "passed" still means "answered".
  if (next.mock.calls.length === 1 && trialEndedDeferred(r)) {
    sendDeferredTrialEnded(r, res);
    return { res, passed: false };
  }
  return { res, passed: next.mock.calls.length === 1 };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  process.env.ENFORCE_ENTITLEMENTS = "true";
  process.env.RIGHT_NOW_FREE_AFTER_TRIAL = "true";
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of ENV) delete process.env[k];
});

describe("D3 · a governed Right-now turn passes after the trial", () => {
  it("expired + a governed seed on /api/chat → next(), marked right_now, counted on its own meter", async () => {
    const counters = new MemoryCounterStore();
    const { res, passed } = await call(createCoachGate(counters, ended, { exemptHourly: true }), req("/api/chat", { message: seed() }));
    expect(passed).toBe(true);
    expect(res.headers["X-Arbor-Answer-Kind"]).toBe("right_now");
    expect((await counters.peek(RIGHT_NOW_METER, "expired-family", DAY)).count).toBe(1);
  });

  it("a follow-up in a seeded conversation (the seed in recentTurns, Hebrew title) also passes", async () => {
    const card = hardMomentCards[1];
    const { passed } = await call(createCoachGate(new MemoryCounterStore(), ended, { exemptHourly: true }),
      req("/api/chat", { message: "What if he keeps screaming?", recentTurns: [{ role: "parent", text: seed(card.title.he) }, { role: "assistant", text: "…" }] }));
    expect(passed).toBe(true);
  });

  it("NEGATIVE: expired + no seed → 402 trial_ended", async () => {
    const { res, passed } = await call(createCoachGate(new MemoryCounterStore(), ended, { exemptHourly: true }), req("/api/chat", { message: "He screams at the door, what do I do right now?" }));
    expect(passed).toBe(false);
    expect(res.statusCode).toBe(402);
    expect(res.body).toEqual(TRIAL_ENDED_BODY);
  });

  it("NEGATIVE: a forged seed naming a title outside the governed catalog → 402", async () => {
    const { res, passed } = await call(createCoachGate(new MemoryCounterStore(), ended, { exemptHourly: true }), req("/api/chat", { message: seed("Anything I want, for free") }));
    expect(passed).toBe(false);
    expect(res.statusCode).toBe(402);
  });

  it("NEGATIVE: a seed only in an assistant turn is not a parent's seed → 402", async () => {
    const { passed } = await call(createCoachGate(new MemoryCounterStore(), ended, { exemptHourly: true }), req("/api/chat", { message: "and then?", recentTurns: [{ role: "assistant", text: seed() }] }));
    expect(passed).toBe(false);
  });

  it("the daily cap holds: RIGHT_NOW_FREE_PER_DAY answers, then 402", async () => {
    process.env.RIGHT_NOW_FREE_PER_DAY = "2";
    const gate = createCoachGate(new MemoryCounterStore(), ended, { exemptHourly: true });
    expect((await call(gate, req("/api/chat", { message: seed() }))).passed).toBe(true);
    expect((await call(gate, req("/api/chat", { message: seed() }))).passed).toBe(true);
    const third = await call(gate, req("/api/chat", { message: seed() }));
    expect(third.passed).toBe(false);
    expect(third.res.statusCode).toBe(402);
    expect(third.res.body).toEqual(TRIAL_ENDED_BODY);
    // another family has its own count
    expect((await call(gate, req("/api/chat", { message: seed() }, "other-family"))).passed).toBe(true);
  });

  it("the cap defaults to 6 and an unreadable value falls back to it", () => {
    expect(rightNowFreePerDay()).toBe(6);
    process.env.RIGHT_NOW_FREE_PER_DAY = "nonsense";
    expect(rightNowFreePerDay()).toBe(6);
    process.env.RIGHT_NOW_FREE_PER_DAY = "0";
    expect(rightNowFreePerDay()).toBe(0);
  });

  // H01 (Release 2): the guard flips deliberately — on by default, "false" is the kill switch.
  for (const value of ["false", " FALSE "]) {
    it(`the kill switch turns it OFF (RIGHT_NOW_FREE_AFTER_TRIAL=${JSON.stringify(value)}) → 402 even for a governed seed`, async () => {
      process.env.RIGHT_NOW_FREE_AFTER_TRIAL = value;
      const counters = new MemoryCounterStore();
      const { res, passed } = await call(createCoachGate(counters, ended, { exemptHourly: true }), req("/api/chat", { message: seed() }));
      expect(passed).toBe(false);
      expect(res.statusCode).toBe(402);
      expect(res.headers["X-Arbor-Answer-Kind"]).toBeUndefined();
      expect((await counters.peek(RIGHT_NOW_METER, "expired-family", DAY)).count).toBe(0);
    });
  }
  for (const value of [undefined, "", "true", "yes"]) {
    it(`ON by default (RIGHT_NOW_FREE_AFTER_TRIAL=${JSON.stringify(value)}) → a governed seed passes as right_now`, async () => {
      if (value === undefined) delete process.env.RIGHT_NOW_FREE_AFTER_TRIAL;
      else process.env.RIGHT_NOW_FREE_AFTER_TRIAL = value;
      const counters = new MemoryCounterStore();
      const { res, passed } = await call(createCoachGate(counters, ended, { exemptHourly: true }), req("/api/chat", { message: seed() }));
      expect(passed).toBe(true);
      expect(res.headers["X-Arbor-Answer-Kind"]).toBe("right_now");
      expect((await counters.peek(RIGHT_NOW_METER, "expired-family", DAY)).count).toBe(1);
    });
  }

  it("NEGATIVE: /api/council is never exempt", async () => {
    const { res, passed } = await call(createCoachGate(new MemoryCounterStore(), ended, { exemptHourly: true }), req("/api/council", { message: seed() }));
    expect(passed).toBe(false);
    expect(res.statusCode).toBe(402);
    expect(isRightNowRequest({ baseUrl: "/api/council", body: { message: seed() } })).toBe(false);
    expect(isRightNowRequest({ baseUrl: "/api/chatty", body: { message: seed() } })).toBe(false);
  });

  it("a running trial is untouched: no right-now marking, no meter", async () => {
    const counters = new MemoryCounterStore();
    const { res, passed } = await call(createCoachGate(counters, running, { exemptHourly: true }), req("/api/chat", { message: seed() }));
    expect(passed).toBe(true);
    expect(res.headers["X-Arbor-Answer-Kind"]).toBeUndefined();
    expect((await counters.peek(RIGHT_NOW_METER, "expired-family", DAY)).count).toBe(0);
  });
});
