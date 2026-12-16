import { describe, expect, it, vi } from "vitest";
import { ACTION_LOOP_WINDOW, commitLearnStep, learnWindowReady, type LearnActionRequest } from "./learnAction";
import type { ActionLoopEntry } from "./model";

const clock = () => new Date(2026, 11, 13, 14);
const original: ActionLoopEntry = {
  id: "today.demo.2026-12-13", status: "accepted", capacity: "tiny",
  acceptedAt: clock().toISOString(), recommendation: "Choose a story", source: "coach",
};
const input: LearnActionRequest = {
  childId: "demo", day: "2026-12-13", cardId: "turn-taking", requestId: "r1",
  recommendation: "Wait for a turn", expected: original,
};
const setup = (items: ActionLoopEntry[] = [original]) => {
  const replaceIfCurrent = vi.fn(async (..._args: unknown[]) => true);
  const ledger = { items, confirmed: true, replaceIfCurrent };
  const save = (patch: Partial<LearnActionRequest> = {}, current = () => true) =>
    commitLearnStep({ ...input, ...patch }, ledger, "demo", current, clock);
  return { ledger, replaceIfCurrent, save };
};
describe("Atlas → Today", () => {
  it("commits precisely the selected replacement, preserving history and yesterday", async () => {
    const prior = { ...original, id: "today.demo.2026-12-12" };
    const completed = { ...original, id: original.id + ".2", status: "completed" as const };
    const { save, replaceIfCurrent } = setup([original, completed, prior]);
    expect(await save()).toBe("saved");
    expect(replaceIfCurrent).toHaveBeenCalledWith(null,
      expect.objectContaining({ id: original.id + ".3", source: "learn-read", learnCardId: input.cardId, acceptanceKey: "learn.r1" }),
      expect.objectContaining({ also: [{ before: original, after: { ...original, status: "superseded" } }] }));
    expect(original.status).toBe("accepted");
  });
  it("keeps the active choice through a locale change and distinguishes identical words", async () => {
    const row = { ...original, source: "learn-read" as const, learnCardId: input.cardId, recommendation: input.recommendation };
    const { save, replaceIfCurrent } = setup([row]);
    expect(await save({ expected: row, recommendation: "לחכות לתור" })).toBe("saved");
    expect(replaceIfCurrent).not.toHaveBeenCalled();
    expect(await save({ expected: row, cardId: "pause" })).toBe("saved");
    expect(replaceIfCurrent).toHaveBeenCalledTimes(1);
  });
  it("refuses stale, hidden, unconfirmed or ambiguous choices and late responses", async () => {
    const { ledger, save, replaceIfCurrent } = setup();
    for (const patch of [{ childId: "other" }, { day: "2026-12-14" }, { expected: null }, { expected: { ...original, capacity: "roomy" as const } }]) {
      expect(await save(patch)).toBe("conflict");
    }
    ledger.confirmed = false;
    expect(await save()).toBe("conflict");
    ledger.confirmed = true;
    ledger.items = [{ ...original, source: "learn-read" }];
    expect(await save({ expected: ledger.items[0] })).toBe("conflict");
    ledger.items = [{ ...original, acceptanceKey: "onboarding-urgent.1" }];
    expect(await save()).toBe("conflict");
    expect(replaceIfCurrent).not.toHaveBeenCalled();
    ledger.items = [original];
    let active = true;
    replaceIfCurrent.mockImplementationOnce(async () => { active = false; return true; });
    expect(await save({}, () => active)).toBe("conflict");
  });
  it("never treats a hidden or truncated open plan as an empty slot", async () => {
    const rows = Array.from({ length: ACTION_LOOP_WINDOW }, (_, n) => ({ ...original, id: "other." + n }));
    const { ledger, replaceIfCurrent } = setup(rows);
    expect(await commitLearnStep({ ...input, expected: null }, { ...ledger, remote: true }, "demo", () => true, clock)).toBe("conflict");
    expect(replaceIfCurrent).not.toHaveBeenCalled();
    expect(learnWindowReady(rows, "demo", clock(), false)).toBe(true);
    rows[0].acceptedAt = new Date(2026, 11, 12, 23).toISOString();
    expect(learnWindowReady(rows, "demo", clock(), true)).toBe(true);
    rows[1] = { ...original, acceptanceKey: "onboarding-urgent.1" };
    expect(learnWindowReady(rows, "demo", clock(), true)).toBe(false);
  });
  it("retries the same intent and never replays over a later completion", async () => {
    const { ledger, save, replaceIfCurrent } = setup([]);
    replaceIfCurrent.mockRejectedValueOnce(Error("offline"));
    await expect(save({ expected: null })).rejects.toThrow("offline");
    expect(await save({ expected: null })).toBe("saved");
    expect(replaceIfCurrent.mock.calls[0][1]).toEqual(replaceIfCurrent.mock.calls[1][1]);
    ledger.items = [{ ...original, status: "completed", acceptanceKey: "learn.r1" }];
    expect(await save({ expected: null })).toBe("conflict");
    expect(replaceIfCurrent).toHaveBeenCalledTimes(2);
  });
});
