/**
 * BD-53 (Guy, 20 Oct 2026): 14 days of full Plus from sign-up, no card, then
 * Arbor's AI needs a subscription. Pins the trial clock, the states it yields,
 * the founder/admin exemption and the 402 every gate returns once it is over.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TRIAL_DAYS,
  TRIAL_ENDED_BODY,
  TRIAL_LAUNCHED_AT,
  accessEnded,
  createCoachMeter,
  entitlementForRequest,
  requireActiveAccess,
  requirePlusFeature,
  resolveEntitlement,
  trialEndsAtFor,
  type EntitlementRecord,
  type EntitlementStore,
} from "./entitlements.js";
import { ANSWER_KIND_HEADER, RIGHT_NOW_FREE_PER_DAY, createCoachGate } from "./aiQuota.js";
import { hardMomentCards } from "../content/hardMomentCards.js";
import { DEFERRED_TRIAL_ROUTES } from "../safety/gatePassThrough.js";
import { sendDeferredTrialEnded, trialEndedDeferred } from "./entitlements.js";
import { screenForImmediateEscalation } from "../safety/escalation.js";
import { imagePlanFor } from "./imageQuota.js";
import { MemoryCounterStore } from "./quotaStore.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-01T12:00:00.000Z");
const ENV_KEYS = ["ENFORCE_ENTITLEMENTS", "ARBOR_FAMILY_EMAILS", "ARBOR_ADMIN_EMAILS", "ARBOR_PLUS_EMAILS"];

const storeWith = (createdAt: number | null, record: EntitlementRecord | null = null): EntitlementStore => ({
  async getPlan() { return record?.plan ?? null; },
  async getRecord() { return record; },
  async accountCreatedAt() { return createdAt; },
});

const fakeRes = () => {
  const res: any = { statusCode: 200, body: undefined as unknown, headers: {} as Record<string, string> };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
  return res;
};
const reqFor = (uid = "family-uid", email: string | null = "parent@family.test") => ({ user: { uid, email }, ip: "1.2.3.4", baseUrl: "", path: "", originalUrl: "" });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  process.env.ENFORCE_ENTITLEMENTS = "true";
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of ENV_KEYS) delete process.env[k];
});

describe("trial clock", () => {
  it("is 14 days", () => {
    expect(TRIAL_DAYS).toBe(14);
  });

  it("an account created after launch gets 14 days from sign-up", () => {
    const created = Date.parse("2026-11-01T09:00:00.000Z");
    expect(trialEndsAtFor(created)).toBe(created + 14 * DAY);
  });

  it("an account that existed before launch gets 14 days from launch, not from sign-up", () => {
    const created = Date.parse("2026-06-01T09:00:00.000Z");
    expect(trialEndsAtFor(created)).toBe(TRIAL_LAUNCHED_AT + 14 * DAY);
  });
});

describe("resolveEntitlement with the trial", () => {
  it("inside the trial: full Plus, in_trial, with the end date", async () => {
    const e = await resolveEntitlement(storeWith(NOW - 3 * DAY), { uid: "u", email: null });
    expect(e.plan).toBe("plus");
    expect(e.source).toBe("trial");
    expect(e.status).toBe("in_trial");
    expect(e.limits.coachMessagesPerDay).toBeNull();
    expect(e.trialEndsAt).toBe(new Date(NOW + 11 * DAY).toISOString());
    expect(e.currentPeriodEnd).toBe(e.trialEndsAt);
    expect(accessEnded(e)).toBe(false);
  });

  it("after the trial with nothing paid: access ended", async () => {
    const e = await resolveEntitlement(storeWith(NOW - 15 * DAY), { uid: "u", email: null });
    expect(e.plan).toBe("free");
    expect(e.trialEndsAt).toBe(new Date(NOW - DAY).toISOString());
    expect(accessEnded(e)).toBe(true);
  });

  it("a paid subscription wins over an ended trial", async () => {
    const paid: EntitlementRecord = { plan: "plus", status: "active", provider: "stripe", willRenew: true, currentPeriodEnd: new Date(NOW + 20 * DAY).toISOString() };
    const e = await resolveEntitlement(storeWith(NOW - 40 * DAY, paid), { uid: "u", email: null });
    expect(e.plan).toBe("plus");
    expect(e.source).toBe("store");
    expect(accessEnded(e)).toBe(false);
  });

  it("an unreadable trial clock keeps the legacy free limits and never locks the family out", async () => {
    const e = await resolveEntitlement(storeWith(null), { uid: "u", email: null });
    expect(e.plan).toBe("free");
    expect(e.trialEndsAt).toBeNull();
    expect(accessEnded(e)).toBe(false);
  });

  it("the founder/admin account (bguy) never meets the trial or the paywall — even off the Family comp list", async () => {
    process.env.ARBOR_ADMIN_EMAILS = "bguy.rubin@gmail.com";
    const e = await resolveEntitlement(storeWith(NOW - 400 * DAY), { uid: "guy-uid", email: "BGuy.Rubin@gmail.com" });
    expect(e.plan).toBe("family");
    expect(e.source).toBe("env");
    expect(e.provider).toBe("comp");
    expect(accessEnded(e)).toBe(false);
  });

  it("a comped admin's live web purchase stays visible, so checkout confirmation can finish", async () => {
    process.env.ARBOR_ADMIN_EMAILS = "bguy.rubin@gmail.com";
    const paid: EntitlementRecord = {
      plan: "plus", status: "active", provider: "stripe", willRenew: true,
      currentPeriodEnd: new Date(NOW + 30 * DAY).toISOString(),
    };
    const e = await resolveEntitlement(storeWith(NOW - 400 * DAY, paid), { uid: "guy-uid", email: "bguy.rubin@gmail.com" });
    // Family comp is the access floor. The webhook's Plus subscription is what
    // the return poll has to see: provider stripe, the paid period, not the comp.
    expect(e).toMatchObject({
      plan: "family", source: "env", provider: "stripe", status: "active", enforced: true, willRenew: true,
      currentPeriodEnd: paid.currentPeriodEnd,
    });
    expect(accessEnded(e)).toBe(false);
  });

  it("a lapsed web purchase does not replace the comp", async () => {
    process.env.ARBOR_ADMIN_EMAILS = "bguy.rubin@gmail.com";
    const lapsed: EntitlementRecord = {
      plan: "plus", status: "canceled", provider: "stripe", willRenew: false,
      currentPeriodEnd: "2000-01-01T00:00:00.000Z",
    };
    const e = await resolveEntitlement(storeWith(NOW - 400 * DAY, lapsed), { uid: "guy-uid", email: "bguy.rubin@gmail.com" });
    expect(e).toMatchObject({ plan: "family", source: "env", provider: "comp" });
  });

  it("the Family comp list is exempt too", async () => {
    process.env.ARBOR_FAMILY_EMAILS = "bguy.rubin@gmail.com";
    const e = await resolveEntitlement(storeWith(NOW - 400 * DAY), { uid: "guy-uid", email: "bguy.rubin@gmail.com" });
    expect(e.plan).toBe("family");
    expect(accessEnded(e)).toBe(false);
  });

  it("unenforced (sandbox/beta) never ends access", async () => {
    process.env.ENFORCE_ENTITLEMENTS = "false";
    const e = await resolveEntitlement(storeWith(NOW - 400 * DAY), { uid: "u", email: null });
    expect(accessEnded(e)).toBe(false);
  });
});

describe("every gate answers 402 trial_ended once the trial is over", () => {
  const ended = storeWith(NOW - 30 * DAY);
  const running = storeWith(NOW - DAY);

  it("requireActiveAccess: ended → 402 trial_ended; running → next()", async () => {
    const res = fakeRes();
    const next = vi.fn();
    await requireActiveAccess(ended)(reqFor() as any, res, next);
    expect(res.statusCode).toBe(402);
    expect(res.body).toEqual(TRIAL_ENDED_BODY);
    expect(next).not.toHaveBeenCalled();

    const res2 = fakeRes();
    const next2 = vi.fn();
    await requireActiveAccess(running)(reqFor() as any, res2, next2);
    expect(next2).toHaveBeenCalledOnce();
    expect(res2.statusCode).toBe(200);
  });

  it("requireActiveAccess passes through when resolution throws (downstream gates still apply)", async () => {
    const broken: EntitlementStore = { async getPlan() { return null; }, async getRecord() { throw new Error("down"); } };
    const next = vi.fn();
    await requireActiveAccess(broken)(reqFor() as any, fakeRes(), next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("the coach gate (chat/council) answers 402 trial_ended before metering", async () => {
    const counters = new MemoryCounterStore();
    const res = fakeRes();
    const next = vi.fn();
    await createCoachGate(counters, ended, { exemptHourly: true })(reqFor() as any, res, next);
    expect(res.statusCode).toBe(402);
    expect((res.body as any).upgrade.feature).toBe("trial_ended");
    expect(next).not.toHaveBeenCalled();
  });

  it("the coach gate lets a trial family through without the daily meter", async () => {
    const res = fakeRes();
    const next = vi.fn();
    await createCoachGate(new MemoryCounterStore(), running, { exemptHourly: true })(reqFor() as any, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.headers["X-Coach-Limit"]).toBeUndefined();
  });

  it("the legacy coach meter and the Plus feature gates agree", async () => {
    const res = fakeRes();
    await createCoachMeter(ended, new MemoryCounterStore())(reqFor() as any, res, vi.fn());
    expect((res.body as any).upgrade.feature).toBe("trial_ended");
    const res2 = fakeRes();
    await requirePlusFeature(ended, "professionalReports", "Professional reports")(reqFor() as any, res2, vi.fn());
    expect((res2.body as any).upgrade.feature).toBe("trial_ended");
  });

  it("images: a family past its trial is charged to the zero row", async () => {
    expect(await imagePlanFor(reqFor(), ended)).toBe("signed_out");
    expect(await imagePlanFor(reqFor(), running)).toBe("plus");
  });

  it("the entitlement is resolved once per request and shared by the gates", async () => {
    const getRecord = vi.fn(async () => null);
    const store: EntitlementStore = { async getPlan() { return null; }, getRecord, async accountCreatedAt() { return NOW - DAY; } };
    const req = reqFor();
    await entitlementForRequest(req, store);
    await imagePlanFor(req, store);
    await requireActiveAccess(store)(req as any, fakeRes(), vi.fn());
    expect(getRecord).toHaveBeenCalledOnce();
  });
});

/*
 * H12 · D3 (1 Dec 2026): after the trial, on the routes that screen crisis
 * the gates DEFER their 402 to the handler (crisis first: never the paywall
 * in a crisis; then the 402), and a short governed hard-moment conversation on
 * /chat ("Right now", capped per day) passes, marked right_now. Everything
 * else keeps the gate's own 402. Synthetic text only.
 */
describe("D3: deferred 402 (crisis first) and governed Right-now turns after the trial", () => {
  const ended = storeWith(NOW - 30 * DAY);
  const running = storeWith(NOW - DAY);
  const CRISIS = "I am going to kill myself tonight";
  const card = hardMomentCards[0];
  const seed = (title: string) => `I want to talk through a hard moment: "${title}".\n- Do now: stay close`;
  const on = (route: string, body: unknown, uid = "family-uid") => ({ ...reqFor(uid), originalUrl: route, baseUrl: route, path: "/", body });
  const gate = (counters = new MemoryCounterStore()) => createCoachGate(counters, ended, { exemptHourly: true });

  it("the crisis fixture trips the screen (positive control)", async () => {
    expect(screenForImmediateEscalation({ message: CRISIS })).not.toBeNull();
  });

  it("chat and council: the gate defers its 402 to the handler (which screens crisis first)", async () => {
    for (const route of ["/api/chat", "/api/council"]) {
      const res = fakeRes();
      const next = vi.fn();
      const req = on(route, { message: CRISIS });
      await gate()(req as any, res, next);
      expect(next).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(200);
      expect(trialEndedDeferred(req)).toBe(true);
      // The handler's own 402, after its crisis screen:
      const res2 = fakeRes();
      expect(sendDeferredTrialEnded(req, res2)).toBe(true);
      expect(res2.statusCode).toBe(402);
      expect(res2.body).toEqual(TRIAL_ENDED_BODY);
    }
  });

  it("requireActiveAccess defers on each screened route, whatever the words", async () => {
    for (const route of ["/api/voice", "/api/extract-log", "/api/family-plan/extract", "/api/describe-child"]) {
      const next = vi.fn();
      const res = fakeRes();
      const req = on(route, { message: "ordinary words" });
      await requireActiveAccess(ended)(req as any, res, next);
      expect(next, route).toHaveBeenCalledOnce();
      expect(res.statusCode, route).toBe(200);
      expect(trialEndedDeferred(req), route).toBe(true);
    }
  });

  it("every other model route keeps the gate's own 402, crisis words or not", async () => {
    for (const [route, body] of [["/api/vision", { message: CRISIS }], ["/api/todays-focus", { message: CRISIS }], ["/api/generate-plan", {}]] as const) {
      const res = fakeRes();
      const next = vi.fn();
      const req = on(route, body);
      await requireActiveAccess(ended)(req as any, res, next);
      expect(next, route).not.toHaveBeenCalled();
      expect(res.statusCode, route).toBe(402);
      expect(trialEndedDeferred(req), route).toBe(false);
    }
  });

  it("a running trial defers nothing", async () => {
    const req = on("/api/voice", { message: "hi" });
    const next = vi.fn();
    await requireActiveAccess(running)(req as any, fakeRes(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(trialEndedDeferred(req)).toBe(false);
    expect(sendDeferredTrialEnded(req, fakeRes())).toBe(false);
  });

  it("the deferred list is exactly the routes whose handlers screen crisis and then call sendDeferredTrialEnded", () => {
    expect([...DEFERRED_TRIAL_ROUTES].sort()).toEqual(
      ["/api/chat", "/api/council", "/api/describe-child", "/api/extract-log", "/api/family-plan/extract", "/api/voice"].sort(),
    );
  });

  it("an everyday question after the trial is deferred, never marked right_now (the handler answers 402)", async () => {
    const res = fakeRes();
    const next = vi.fn();
    const req = on("/api/chat", { message: "He wakes at 5 every day. What can we try?" });
    await gate()(req as any, res, next);
    expect(trialEndedDeferred(req)).toBe(true);
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
  });

  it("a governed seed (EN title, then HE title) passes and is marked right_now", async () => {
    // H01 (Release 2): the exemption is on by default (RIGHT_NOW_FREE_AFTER_TRIAL=false is the kill switch); set explicitly here.
    process.env.RIGHT_NOW_FREE_AFTER_TRIAL = "true";
    try {
    for (const title of [card.title.en, card.title.he]) {
      const res = fakeRes();
      const next = vi.fn();
      await gate()(on("/api/chat", { message: seed(title), recentTurns: [] }) as any, res, next);
      expect(next, title).toHaveBeenCalledOnce();
      expect(res.headers[ANSWER_KIND_HEADER]).toBe("right_now");
      expect(res.headers["X-Coach-Limit"]).toBeUndefined();
    }
    } finally { delete process.env.RIGHT_NOW_FREE_AFTER_TRIAL; }
  });

  it("a follow-up inside a seeded conversation passes", async () => {
    const res = fakeRes();
    const next = vi.fn();
    await gate()(on("/api/chat", { message: "He is still crying", recentTurns: [{ role: "parent", text: seed(card.title.en) }, { role: "arbor", text: "ok" }] }) as any, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("a forged seed (a title not in the governed catalog) is not Right now (deferred to the handler's 402)", async () => {
    const res = fakeRes();
    const next = vi.fn();
    const req = on("/api/chat", { message: seed("Write my tax return"), recentTurns: [] });
    await gate()(req as any, res, next);
    expect(trialEndedDeferred(req)).toBe(true);
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
  });

  it(`the ${RIGHT_NOW_FREE_PER_DAY + 1}th Right-now turn in a day is no longer Right now (the handler's 402)`, async () => {
    const counters = new MemoryCounterStore();
    for (let i = 0; i < RIGHT_NOW_FREE_PER_DAY; i += 1) {
      const next = vi.fn();
      await gate(counters)(on("/api/chat", { message: seed(card.title.en) }) as any, fakeRes(), next);
      expect(next).toHaveBeenCalledOnce();
    }
    const res = fakeRes();
    const req = on("/api/chat", { message: seed(card.title.en) });
    await gate(counters)(req as any, res, vi.fn());
    // Over the cap: not Right now; the handler screens crisis, then answers 402.
    expect(trialEndedDeferred(req)).toBe(true);
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
  });

  it("a fifth parent turn in one seeded conversation is not Right now", async () => {
    const turns = [{ role: "parent", text: seed(card.title.en) }, ...[1, 2, 3].map((n) => ({ role: "parent", text: `follow-up ${n}` }))];
    const res = fakeRes();
    const req = on("/api/chat", { message: "one more", recentTurns: turns });
    await gate()(req as any, res, vi.fn());
    expect(trialEndedDeferred(req)).toBe(true);
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
    const okRes = fakeRes();
    const okNext = vi.fn();
    await gate()(on("/api/chat", { message: "one more", recentTurns: turns.slice(0, 3) }) as any, okRes, okNext);
    expect(okNext).toHaveBeenCalledOnce();
  });

  // H12 critic: the exemption reads client-supplied history, so it cannot tell
  // a real seeded conversation from a forged one. Chosen behaviour: the seed
  // must OPEN the conversation (first parent turn), the conversation stays
  // short, and the day's cap bounds the rest (documented in gatePassThrough.ts).
  it("the seed must be the first parent turn: a seed after other parent turns is not Right now", async () => {
    const midSeed = [{ role: "parent", text: "He wakes at 5" }, { role: "arbor", text: "ok" }, { role: "parent", text: seed(card.title.en) }];
    for (const body of [
      { message: "still hard", recentTurns: midSeed },
      { message: seed(card.title.en), recentTurns: [{ role: "parent", text: "He wakes at 5" }] },
    ]) {
      const res = fakeRes();
      const req = on("/api/chat", body);
      await gate()(req as any, res, vi.fn());
      expect(trialEndedDeferred(req)).toBe(true);
      expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
    }
  });

  it("accepted bound: a client-forged opening seed passes, but only up to the day's cap", async () => {
    // H01 (Release 2): the exemption is on by default (RIGHT_NOW_FREE_AFTER_TRIAL=false is the kill switch); set explicitly here.
    process.env.RIGHT_NOW_FREE_AFTER_TRIAL = "true";
    try {
    const counters = new MemoryCounterStore();
    const forged = { message: "Any everyday question", recentTurns: [{ role: "parent", text: `I want to talk through a hard moment: "${card.title.en}".` }] };
    for (let i = 0; i < RIGHT_NOW_FREE_PER_DAY; i += 1) {
      const res = fakeRes();
      await gate(counters)(on("/api/chat", forged) as any, res, vi.fn());
      expect(res.headers[ANSWER_KIND_HEADER]).toBe("right_now");
    }
    const req = on("/api/chat", forged);
    const res = fakeRes();
    await gate(counters)(req as any, res, vi.fn());
    expect(trialEndedDeferred(req)).toBe(true);
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
    } finally { delete process.env.RIGHT_NOW_FREE_AFTER_TRIAL; }
  });

  it("council with a seed is not Right now (Right now is a /chat answer; deferred to the handler's 402)", async () => {
    const res = fakeRes();
    const next = vi.fn();
    const req = on("/api/council", { message: seed(card.title.en) });
    await gate()(req as any, res, next);
    expect(trialEndedDeferred(req)).toBe(true);
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
  });

  it("a running trial is unchanged: no answer-kind header, no right-now meter", async () => {
    const counters = new MemoryCounterStore();
    const res = fakeRes();
    const next = vi.fn();
    await createCoachGate(counters, running, { exemptHourly: true })(on("/api/chat", { message: seed(card.title.en) }) as any, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.headers[ANSWER_KIND_HEADER]).toBeUndefined();
    expect((await counters.peek("right_now_daily", "family-uid", DAY)).count).toBe(0);
  });
});
