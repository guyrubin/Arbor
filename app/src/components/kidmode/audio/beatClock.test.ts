import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBeatClock } from "./beatClock";
import type { KidSoundBank } from "./kidSoundBank";

describe("shared workshop and band clock", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it.each([240, 320, 480])("schedules the next chord at %d ms and draws it only at its beat", (stepMs) => {
    const play = vi.fn(), draw = vi.fn(), stopNotes = vi.fn();
    const bank = { audioTime: () => performance.now() / 1000, stopNotes } as unknown as KidSoundBank;
    const stop = runBeatClock({ stepMs, play, draw, bank });
    vi.advanceTimersByTime(stepMs - 1);
    expect(play).toHaveBeenCalledTimes(2);
    expect(play.mock.calls[1][1]).toBeCloseTo(stepMs / 1000);
    expect(draw).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(draw).toHaveBeenLastCalledWith(1);
    expect(play).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(stepMs - 1);
    expect(play).toHaveBeenCalledTimes(3);
    stop();
    expect(stopNotes).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(stepMs * 20);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(play).toHaveBeenCalledTimes(3);
  });

  it("a finite show ends without queuing a stray final note", () => {
    const play = vi.fn(), draw = vi.fn(), onEnd = vi.fn();
    const bank = { audioTime: () => performance.now() / 1000 } as unknown as KidSoundBank;
    const stop = runBeatClock({ stepMs: 320, bank, draw, play, endStep: 32, onEnd });
    vi.advanceTimersByTime(32 * 320);
    expect(draw).toHaveBeenCalledTimes(32);
    expect(play).toHaveBeenCalledTimes(32);
    expect(onEnd).toHaveBeenCalledOnce();
    stop();
  });
});
