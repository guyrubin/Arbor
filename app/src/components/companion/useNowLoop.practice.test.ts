import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { PRACTICE_ADAPTATIONS } from "../../content/practiceAdaptations";

// The same deterministic hook harness as useNoticeActions. Exercise the real
// chooser, the actual practice builder and the seam to the parent ledger.
const h = vi.hoisted(() => ({
  cursor: 0, slots: [] as any[], effects: [] as (() => void)[],
  child: "one", pin: undefined as string | undefined, lang: "en" as "en" | "he",
  confirmed: true, rows: [] as ActionLoopEntry[], record: vi.fn(), undo: vi.fn(),
}));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState: (initial: any) => {
    const i = h.cursor++;
    if (!(i in h.slots)) h.slots[i] = typeof initial === "function" ? initial() : initial;
    return [h.slots[i], (next: any) => { h.slots[i] = typeof next === "function" ? next(h.slots[i]) : next; }];
  },
  useMemo: (read: () => unknown) => read(),
  useRef: (initial: any) => h.slots[h.cursor++] ??= { current: initial },
  useEffect: (run: () => void, deps: unknown[]) => {
    const i = h.cursor++, last = h.slots[i];
    if (last && deps.every((dep, n) => Object.is(dep, last[n]))) return;
    h.slots[i] = deps;
    h.effects.push(run);
  },
}));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: h.child, name: "Noa", age: 4, gender: "girl" }, behaviorLogs: [], playLogs: [], milestones: [],
  actionLoop: h.rows, actionLoopConfirmed: h.confirmed, recordPracticeDose: h.record, undoPracticeDose: h.undo,
}) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (key: string) => key }) }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [] }) }));
vi.mock("../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../hooks/useNoticeActions", () => ({ useNoticeActions: () => {
  const child = h.child;
  return { scopeKey: child, keepsakes: { items: [] }, isCurrent: () => h.child === child };
} }));
vi.mock("../../lib/practice/todayPin", () => ({ readPracticeShown: () => undefined, readTodayPin: () => h.pin }));

import { useNowLoop } from "./useNowLoop";

function render(aiPracticeId?: string) {
  h.cursor = 0;
  const loop = useNowLoop({ now: new Date(), openPhotoCapture: vi.fn(), aiPracticeId });
  h.effects.splice(0).forEach(effect => effect());
  return loop;
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 12, 8));
  h.cursor = 0; h.slots = []; h.effects = [];
  h.child = "one"; h.pin = undefined; h.confirmed = true; h.rows = []; h.lang = "en";
  h.record = vi.fn(async (entry: ActionLoopEntry) => { h.rows = [entry]; });
  h.undo = vi.fn(async () => { h.rows = []; });
});
afterEach(() => { vi.useRealTimers(); });

describe("Today practice lifetime", () => {
  it("keeps the offered words when a different candidate returns late, without persisting the preview", () => {
    const initial = render();
    const id = initial.pick!.practice.id;
    const other = initial.journal!.candidatePracticeIds.find(key => key !== id);
    expect(other).toBeTruthy();
    expect(render(other).pick?.practice.id).toBe(other);
    render().setGuideOpen(true);
    const opened = render(other);
    expect(opened.pick?.practice.id).toBe(id);
    expect(opened.guideOpen).toBe(true);
    opened.setGuideOpen(false);
    expect(render(other).guideOpen).toBe(false);
    expect(h.record).not.toHaveBeenCalled();
  });

  it.each(["en", "he"] as const)("saves the chosen adaptation exactly once after confirmation and preserves the receipt until Undo (%s)", async lang => {
    h.lang = lang;
    h.pin = "pr-family-01";
    render().setAdaptation("two_minutes");
    render().setGuideOpen(true);
    const open = render();
    expect(open.pick?.practice.say).toEqual(PRACTICE_ADAPTATIONS[h.pin].two_minutes.say);
    let resolve!: () => void;
    h.record.mockImplementationOnce((entry: ActionLoopEntry) => {
      h.rows = [entry]; // even an early snapshot must wait for the pending operation
      return new Promise<void>(yes => { resolve = yes; });
    });
    const first = open.answerPractice("did");
    await expect(open.answerPractice("not_today")).resolves.toBe(false);
    expect(h.record).toHaveBeenCalledTimes(1);
    expect(render()).toMatchObject({ savingAnswer: "did", doseAnswer: null });
    resolve();
    await expect(first).resolves.toBe(true);
    const saved = render();
    expect(saved).toMatchObject({ savingAnswer: null, doseAnswer: "did", guideOpen: false });
    expect(saved.dose?.practiceAdaptation?.key).toBe("two_minutes");
    expect(saved.dose?.recommendation).toBe(open.pick!.practice.say[lang]);
    h.undo.mockImplementationOnce(() => {
      h.rows = [];
      return new Promise<void>(yes => { resolve = yes; });
    });
    const pending = saved.undoPractice!();
    expect(render().doseAnswer).toBe("did");
    expect(h.undo).toHaveBeenCalledExactlyOnceWith(saved.dose);
    resolve(); await pending;
    expect(render().doseAnswer).toBeNull();
  });

  it("blocks an uncertain save, then retries the identical request after a refusal", async () => {
    h.confirmed = false;
    await expect(render().answerPractice("did")).resolves.toBe(false);
    expect(h.record).not.toHaveBeenCalled();
    h.confirmed = true;
    h.record.mockRejectedValueOnce(new Error("offline"));
    await expect(render().answerPractice("not_today")).resolves.toBe(false);
    expect(render()).toMatchObject({ failedAnswer: "not_today", doseAnswer: null });
    vi.advanceTimersByTime(6000);
    await expect(render().answerPractice("not_today")).resolves.toBe(true);
    expect(h.record.mock.calls[0][0]).toBe(h.record.mock.calls[1][0]);
    expect(render().doseAnswer).toBe("not_today");
  });

  it.each(["child", "day", "practice"])("closes and drops stale callbacks after a %s change", async change => {
    h.pin = "pr-family-01";
    render().setGuideOpen(true);
    const stale = render();
    if (change === "child") h.child = "two";
    if (change === "day") vi.advanceTimersByTime(86400000);
    if (change === "practice") h.pin = "pr-family-02";
    expect(render().guideOpen).toBe(false);
    await expect(stale.answerPractice("did")).resolves.toBe(false);
    expect(h.record).not.toHaveBeenCalled();
  });
});
