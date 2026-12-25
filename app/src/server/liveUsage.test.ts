import { afterEach, describe, expect, it, vi } from "vitest";
import { advanceLiveUsage, withLiveUsageDeadline, splitLiveUsageDays, MemoryLiveUsageStore, type LiveUsageSession } from "./liveUsage.js";

const session = (): LiveUsageSession => ({ uid: "parent", familyId: "family", plan: "free",
  model: "test-model", createdAt: 1_000, expiresAt: 181_000, observedMs: 0, closed: false, incomplete: false });
afterEach(() => vi.useRealTimers());
describe("Live observed duration", () => {
  it("does not count token mint or microphone setup as a call", () => {
    const r = advanceLiveUsage(session(), "closed", 20_000);
    expect(r.deltaMs).toBe(0); expect(r.session.closed).toBe(true);
  });
  it("counts server elapsed time once across heartbeats and duplicate closes", () => {
    let s = advanceLiveUsage(session(), "opened", 5_000).session;
    s = advanceLiveUsage(s, "heartbeat", 20_000).session;
    s = advanceLiveUsage(s, "closed", 25_000).session;
    expect(s.observedMs).toBe(20_000);
    expect(advanceLiveUsage(s, "closed", 30_000).deltaMs).toBe(0);
    expect(advanceLiveUsage(s, "opened", 35_000).opened).toBe(false);
  });
  it("does not reopen or charge a startup that closed before open arrived", () => {
    const closed = advanceLiveUsage(session(), "closed", 3_000).session;
    expect(advanceLiveUsage(closed, "opened", 4_000).session.openedAt).toBeUndefined();
  });
  it("marks a heartbeat without an open incomplete instead of inventing a start", () => {
    const heartbeat = advanceLiveUsage(session(), "heartbeat", 2_000);
    expect(heartbeat.session).toMatchObject({ incomplete: true, observedMs: 0, closed: false });
    expect(heartbeat.session.openedAt).toBeUndefined();
    const lateOpen = advanceLiveUsage(heartbeat.session, "opened", 3_000);
    const close = advanceLiveUsage(lateOpen.session, "closed", 4_000);
    expect(close.session).toMatchObject({ incomplete: true, observedMs: 1_000, closed: true });
  });

  it("only a clean explicit close confirms a complete session at expiry", () => {
    const opened = advanceLiveUsage(session(), "opened", 171_000).session;
    const clean = advanceLiveUsage(opened, "closed", opened.expiresAt);
    expect(clean.session).toMatchObject({ closed: true, incomplete: false, observedMs: 10_000 });
    for (const event of ["heartbeat", "opened", "failed"] as const) {
      const ended = advanceLiveUsage(opened, event, opened.expiresAt);
      expect(ended.session).toMatchObject({ closed: true, incomplete: true, observedMs: 10_000 });
      expect(advanceLiveUsage(ended.session, "closed", opened.expiresAt + 1).session).toEqual(ended.session);
    }
    const failed = advanceLiveUsage(opened, "failed", 172_000);
    expect(failed.session).toMatchObject({ closed: true, incomplete: true, observedMs: 1_000 });
  });

  it("marks gaps incomplete and never invents hours of audio", () => {
    const s = advanceLiveUsage(session(), "opened", 5_000).session;
    const r = advanceLiveUsage(s, "closed", 300_000);
    expect(r.session).toMatchObject({ incomplete: true, closed: true, observedMs: 45_000 });
  });
  it("ignores clock reversal and never counts beyond token expiry", () => {
    let s = advanceLiveUsage(session(), "opened", 170_000).session;
    s = advanceLiveUsage(s, "heartbeat", 160_000).session;
    expect(s.lastSeenAt).toBe(170_000);
    expect(advanceLiveUsage(s, "closed", 190_000).deltaMs).toBe(11_000);
  });
  it("never trusts another parent's session id", async () => {
    vi.useFakeTimers(); vi.setSystemTime(1_000);
    const store = new MemoryLiveUsageStore();
    const id = await store.create(session());
    expect(await store.report("other-parent", id, "opened")).toBeNull();
    expect(await store.report("parent", "../invalid", "opened")).toBeNull();
    await store.report("parent", id, "opened");
    vi.setSystemTime(11_000);
    // B-AIOPS-02: the report also carries the family/budget pointer for the
    // route's reconciliation write; the client still sees observedMs/incomplete only.
    expect(await store.report("parent", id, "closed")).toEqual({ observedMs: 10_000, incomplete: false, closed: true, familyId: "family", opened: true });
    vi.setSystemTime(21_000);
    expect(await store.report("parent", id, "closed")).toEqual({ observedMs: 10_000, incomplete: false, closed: true, familyId: "family", opened: true });
  });
});

it("splits UTC days without dropping or duplicating midnight duration", () => {
  const midnight = Date.parse("2026-10-16T00:00:00Z");
  expect(Object.fromEntries(splitLiveUsageDays(midnight + 5_000, 15_000))).toEqual({
    "2026-10-16": 5_000, "2026-10-15": 10_000,
  });
  expect(Object.fromEntries(splitLiveUsageDays(midnight, 15_000))).toEqual({ "2026-10-15": 15_000 });
});

it("bounded accounting setup cannot strand a minted voice token", async () => {
  vi.useFakeTimers();
  const pending = withLiveUsageDeadline(() => new Promise(() => {}));
  const checked = expect(pending).rejects.toThrow("Live usage setup timed out");
  await vi.advanceTimersByTimeAsync(1_000);
  await checked;
  expect(vi.getTimerCount()).toBe(0);
  expect(await withLiveUsageDeadline(async () => "session-id")).toBe("session-id");
  expect(vi.getTimerCount()).toBe(0);
});
