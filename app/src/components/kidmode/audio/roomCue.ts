import { subscribeVoice, voiceState } from "../../../lib/voice";
import type { Studio3RoomId } from "../../../lib/studio3Art";
import { ROOM_CUES, ROOM_CUE_PART } from "../studioV2/studio3/studio3Sfx";
import type { KidSoundBank } from "./kidSoundBank";

const release = new WeakMap<KidSoundBank, () => void>();

/** One deliberate tap. The room's own bank cancels scheduled sources on
 *  exit, mute and hide. If the guide starts speaking it wins immediately. */
export function playRoomCue(room: Studio3RoomId, bank: KidSoundBank | null): void {
  if (!bank || voiceState().speaking) return;
  release.get(bank)?.();
  bank.unlock();
  bank.stopNotes?.(ROOM_CUE_PART);
  const start = bank.audioTime?.(true);
  if (start == null) return;
  for (const [at, id, gain] of ROOM_CUES[room]) {
    bank.play(id, { pitched: true, gain, part: ROOM_CUE_PART, at: start + at });
  }
  const unsubscribe = subscribeVoice(({ speaking }) => {
    if (speaking) bank.stopNotes?.(ROOM_CUE_PART);
  });
  // Unsubscribe just beyond the longest possible cue. A replay resets this timer.
  const done = () => { clearTimeout(timer); unsubscribe(); release.delete(bank); };
  const timer = setTimeout(done, 1600);
  release.set(bank, done);
}
