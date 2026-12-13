import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidSoundBank } from "./kidSoundBank";
import { playRoomCue } from "./roomCue";
import { ROOM_CUES } from "../studioV2/studio3/studio3Sfx";

const voice = vi.hoisted(() => ({ active: false, listener: null as null | ((state: { speaking: boolean }) => void) }));
vi.mock("../../../lib/voice", () => ({
  voiceState: () => ({ speaking: voice.active }),
  subscribeVoice(fn: typeof voice.listener) {
    voice.listener = fn;
    return () => { voice.listener = null; };
  },
}));

describe("optional room invitations", () => {
  beforeEach(() => { vi.useFakeTimers(); voice.active = false; });
  afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); });
  const bank = () => ({ unlock: vi.fn(), stopNotes: vi.fn(), play: vi.fn(), audioTime: vi.fn((): number | null => 3) });
  it("plays each room's phrase at its own offsets on one clock", () => {
    const b = bank();
    for (const room of ["story", "sound", "trail", "cozy", "toybox"] as const) {
      b.play.mockClear();
      playRoomCue(room, b as unknown as KidSoundBank);
      expect(b.play.mock.calls).toEqual(ROOM_CUES[room].map(([at, id, gain]) =>
        [id, { at: 3 + at, gain, pitched: true, part: "room-cue" }]));
    }
    vi.advanceTimersByTime(1600);
    expect(voice.listener).toBeNull();
  });
  it("is silent when muted or speaking, then yields to the guide during playback", () => {
    const b = bank();
    const tap = () => playRoomCue("cozy", b as unknown as KidSoundBank);
    voice.active = true; tap();
    expect(b.unlock).not.toHaveBeenCalled();
    voice.active = false; b.audioTime.mockReturnValueOnce(null); tap();
    expect(b.play).not.toHaveBeenCalled();
    tap();
    expect(b.play).toHaveBeenCalled();
    b.stopNotes.mockClear();
    voice.listener?.({ speaking: true });
    expect(b.stopNotes).toHaveBeenCalledWith("room-cue");
  });
});
