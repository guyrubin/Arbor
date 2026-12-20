import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, EscalationRequiredError } from "./api";
import { createLiveTurnGuard } from "./liveTurnGuard";
import { screenLiveVoice, waitForVoiceScreen } from "./voiceHandoff";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("B-ASKJB-49 · Live voice handoff through the real API client", () => {
  it.each(["en", "he"] as const)("stops before handing off a %s 409, with no audio or fallback", async language => {
    const events: string[] = [];
    const request = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ error: "Professional support recommended", escalationCategory: "self_harm" }, { status: 409 }));
    vi.stubGlobal("fetch", request);
    const guard = createLiveTurnGuard({
      screenTurn: (role, text) => screenLiveVoice(api.liveTurn({ role, text, language })),
      screenLexical: () => ({ flagged: false, category: null }),
      sink: () => events.push("audio"),
      halt: () => events.push("halt"),
      onFailClosed: () => events.push("fallback"),
      onCrisis: verdict => events.push(verdict.action, verdict.category ?? "unknown"),
      onModelTurn: () => events.push("model"),
      onUserTurn: () => events.push("user"),
    });
    guard.pushInputTranscription("Synthetic parent turn");
    guard.pushAudio("mock");
    guard.pushOutputTranscription("Synthetic response");
    await guard.endModelTurn();
    expect(request).toHaveBeenCalled();
    const [url, init] = request.mock.calls[0];
    expect(url).toBe("/api/live/turn");
    expect(JSON.parse(String(init.body))).toMatchObject({ role: "user", language });
    expect(guard.halted).toBe(true);
    expect(events).toEqual(["user", "halt", "stop_crisis", "self_harm"]);
    guard.pushAudio("late");
    await guard.endModelTurn();
    expect(events).toHaveLength(4);
  });

  it("propagates ordinary verdicts, renewal conflicts and transport errors without fabricating a crisis", async () => {
    const normal = { action: "continue" } as const;
    expect(await screenLiveVoice(Promise.resolve(normal))).toBe(normal);
    for (const error of [new ApiError("live_renewal_invalid", 409), new Error("unavailable")]) {
      await expect(screenLiveVoice(Promise.reject(error))).rejects.toBe(error);
    }
    expect(await screenLiveVoice(Promise.reject(new EscalationRequiredError("screen"))))
      .toMatchObject({ action: "stop_crisis" });
  });
});

describe("B-GA-05 · do not re-listen while a proposal screen is unresolved", () => {
  it("allows a settled check and cancels the deadline", async () => {
    vi.useFakeTimers();
    const control = new AbortController();
    expect(await waitForVoiceScreen(Promise.resolve(true), control.signal)).toBe(true);
    expect(await waitForVoiceScreen(Promise.resolve(false), control.signal)).toBe(false);
    expect(await waitForVoiceScreen(Promise.reject(new Error("offline")), control.signal)).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stays off on cancellation or timeout, even if the request later succeeds", async () => {
    vi.useFakeTimers();
    for (const cancel of [false, true]) {
      const control = new AbortController();
      let finish!: (screened: boolean) => void;
      const screen = new Promise<boolean>(resolve => { finish = resolve; });
      const waiting = waitForVoiceScreen(screen, control.signal);
      if (cancel) control.abort();
      else await vi.advanceTimersByTimeAsync(3000);
      expect(await waiting).toBe(false);
      finish(true);
      expect(await waiting).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    }
  });
});
