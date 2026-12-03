/**
 * KS3-I C7 (DUP-10): the "I tried!" write semantics live with their one owner, useStudioPlanRail
 * (shared by the 2.0 home and the 3.0 valley), so both homes are covered by one test. The hook
 * runs inside a real (server) render; StudioHome.plan.test keeps only what the 2.0 home shows.
 *
 * FIREWALL: "I tried!" writes one local day key on the plan row, nothing else — a count, never a
 * streak, never "missed" — and never for an account or child that lost ownership of the rows.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PlanBookDoc } from "../../../lib/library/plans/planBookDoc";
import { getPattern } from "../../../lib/library/plans/planBooks";
import { recordTry } from "../../../lib/plans/planWeek";

const h = vi.hoisted(() => ({
  rows: [] as unknown[],
  books: [] as { book: { id: string; kind?: string; title: { en: string; he: string } }; doc: { sheetId: string } }[],
  upsert: vi.fn(async (_doc: unknown, _options?: { merge?: boolean }) => {}),
  current: true,
  confirmed: true,
  user: { uid: "local-sandbox" } as { uid: string } | null,
  sfx: vi.fn(),
}));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: h.user }) }));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: 3, languages: ["English"] } }) }));
vi.mock("../../../hooks/useChildCollection", () => ({ useChildCollection: (_id: string, name: string) => ({ items: name === "books" ? h.rows : [], loaded: true, confirmed: h.confirmed, error: false, remote: false, isCurrent: () => h.current, upsert: h.upsert }) }));
vi.mock("../../../lib/timeOfDay", () => ({ bedtimeDoorOpen: () => false }));
vi.mock("../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => h.books }));
vi.mock("../audio/kidAudio", () => ({ kidSfx: (n: string) => h.sfx(n), kidSay: vi.fn() }));

import { useStudioPlanRail, type StudioPlanRailOptions } from "./useStudioPlanRail";

type Rail = ReturnType<typeof useStudioPlanRail>;
/** renderHook without a DOM: one server render of a probe that calls the hook. */
function renderHook(options: Partial<StudioPlanRailOptions> = {}): Rail {
  let result: Rail | undefined;
  const Probe = () => { result = useStudioPlanRail({ lang: "en", onWorld: () => {}, ...options }); return null; };
  renderToStaticMarkup(createElement(Probe));
  return result!;
}
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };

const def = getPattern("plan-poo-sit")!;
const plan: PlanBookDoc = {
  id: "plan-poo-sit.kid", bookId: "plan-poo-sit.kid", kind: "plan", pattern: "plan-poo-sit", lang: "en",
  stepMenuIds: ["sit-after-meal", "the-box", "just-try"], minutes: 5, time: "evening", boxItemIds: ["song"], durationDays: 14,
  approvedAt: new Date(Date.now() - 2 * 86400000).toISOString(), approvedBy: "p", createdAt: "t", updatedAt: "t", status: "active",
};
const entry = { book: { id: "plan-poo-sit.kid", kind: "plan", title: def.title }, doc: { sheetId: "s" } };

beforeEach(() => {
  h.rows = [plan]; h.books = [entry]; h.current = true; h.confirmed = true; h.user = { uid: "local-sandbox" };
  h.upsert.mockReset(); h.upsert.mockImplementation(async () => {}); h.sfx.mockClear();
});

describe("useStudioPlanRail: the one 'I tried!' writer", () => {
  it("writes one local day key on the plan row, once per day (a count, never a streak)", async () => {
    const rail = renderHook();
    expect(rail.plan?.doc.id).toBe(plan.id);
    expect(rail.tried).toBe(false);
    expect(rail.tryReady).toBe(true);
    await rail.tryTonight();
    expect(h.sfx).toHaveBeenCalledWith("tap");
    expect(h.upsert).toHaveBeenCalledTimes(1);
    const [written, options] = h.upsert.mock.calls[0] as [PlanBookDoc, unknown];
    expect(options).toEqual({ merge: true, requireAcknowledgement: true });
    expect(Object.keys(written).sort()).toEqual(["id", "tries", "updatedAt"]);
    expect(written.id).toBe(plan.id);
    expect(written.tries).toHaveLength(1);
    expect(written.tries![0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.stringify(written)).not.toMatch(/streak|missed|score/);
    // Already tried today (a confirmed row): the rail reads done and a second tap writes nothing.
    h.rows = [recordTry(plan, new Date())];
    const done = renderHook();
    expect(done.tried).toBe(true);
    await done.tryTonight();
    expect(h.upsert).toHaveBeenCalledTimes(1);
  });

  it("writes nothing for an old child or account once the rows lose live ownership", async () => {
    h.current = false;
    const rail = renderHook();
    expect(rail.tryReady).toBe(false);
    await rail.tryTonight();
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.sfx).not.toHaveBeenCalled();
    h.current = true; h.user = null;
    const signedOut = renderHook();
    expect(signedOut.tryReady).toBe(false);
    await signedOut.tryTonight();
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("ignores a duplicate tap while the first try is pending, and cheers only on acknowledgement", async () => {
    let ack!: () => void;
    h.upsert.mockImplementationOnce(() => new Promise<void>((resolve) => { ack = resolve; }));
    const rail = renderHook();
    const first = rail.tryTonight();
    void rail.tryTonight();
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.sfx).not.toHaveBeenCalled();
    ack(); await first; await settle();
    expect(h.sfx).toHaveBeenCalledTimes(1);
  });

  it("permits a retry after a rejected acknowledgement, without claiming a save on failure", async () => {
    let reject!: (error: Error) => void;
    h.upsert.mockImplementationOnce(() => new Promise<void>((_resolve, fail) => { reject = fail; }));
    const rail = renderHook();
    const first = rail.tryTonight();
    reject(new Error("not acknowledged")); await first; await settle();
    expect(h.sfx).not.toHaveBeenCalled();
    await rail.tryTonight();
    expect(h.upsert).toHaveBeenCalledTimes(2);
    expect(h.sfx).toHaveBeenCalledTimes(1);
  });

  it("ignores a late acknowledgement after child or account ownership changes", async () => {
    let ack!: () => void;
    h.upsert.mockImplementationOnce(() => new Promise<void>((resolve) => { ack = resolve; }));
    const rail = renderHook();
    const first = rail.tryTonight();
    h.current = false;
    ack(); await first; await settle();
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.sfx).not.toHaveBeenCalled();
  });

  it("does not treat an unconfirmed cached day as a try, and does not write over it", async () => {
    h.rows = [recordTry(plan, new Date())]; h.confirmed = false;
    const rail = renderHook();
    expect(rail.tried).toBe(false);
    expect(rail.tryReady).toBe(false);
    await rail.tryTonight();
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("Open my book deep-links to the plan book; without a printed sheet it opens Hero Stories", () => {
    const onOpenBook = vi.fn(), onWorld = vi.fn();
    renderHook({ onOpenBook, onWorld }).openPlanBook();
    expect(onOpenBook).toHaveBeenCalledWith("plan-poo-sit.kid");
    h.books = [];
    renderHook({ onOpenBook, onWorld }).openPlanBook();
    expect(onWorld).toHaveBeenCalledWith("stories");
    expect(onOpenBook).toHaveBeenCalledTimes(1);
  });

  it("no plan: no rail and nothing to write", async () => {
    h.rows = [];
    const rail = renderHook();
    expect(rail.plan).toBeNull();
    await rail.tryTonight();
    expect(h.upsert).not.toHaveBeenCalled();
  });
});
