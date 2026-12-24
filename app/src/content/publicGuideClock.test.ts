import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchPublicGuideClock } from "./publicGuideClock";
import { publicGuideCards } from "./publicHardMoments";

const end = Date.parse("2026-12-03T00:00:00.000Z");

describe("public guide expiry while a page is open", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", new EventTarget());
    vi.setSystemTime(end - 30_002);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it.each(["en", "he"] as const)("withdraws the %s detail at cutoff even if the previous sweep was two ms earlier", locale => {
    let shown = false;
    const stop = watchPublicGuideClock(now => {
      shown = publicGuideCards({ locale, age: null }, now).some(card => card.id === "tantrum");
    });
    expect(shown).toBe(true);
    vi.advanceTimersByTime(30_001);
    expect(shown).toBe(true);
    vi.advanceTimersByTime(1);
    expect(shown).toBe(false);
    vi.advanceTimersByTime(30_000);
    expect(shown).toBe(false);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["visibilitychange", "pageshow", "focus", "online"])("refreshes immediately on %s with a suspended timer", event => {
    const publish = vi.fn();
    const stop = watchPublicGuideClock(publish);
    vi.setSystemTime(end + 2_000);
    const target = event === "visibilitychange" ? document : window;
    target.dispatchEvent(new Event(event));
    expect(publish).toHaveBeenLastCalledWith(new Date(end + 2_000));
    expect(vi.getTimerCount()).toBe(1);
    stop();
    target.dispatchEvent(new Event(event));
    expect(publish).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
