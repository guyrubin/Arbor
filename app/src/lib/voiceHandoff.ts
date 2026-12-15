import { EscalationRequiredError } from "./api";
import type { LiveTurnVerdict } from "./liveTurnGuard";

/** The Live guard already knows how to halt, release audio and show a crisis
 * verdict. A screened 409 must reach that path too. Transport failures and
 * unrelated conflicts still use the guard's existing failure handling. */
export async function screenLiveVoice(response: Promise<LiveTurnVerdict>): Promise<LiveTurnVerdict> {
  try {
    return await response;
  } catch (error) {
    if (!(error instanceof EscalationRequiredError)) throw error;
    return { action: "stop_crisis", category: error.category };
  }
}

/** The proposal screen runs alongside /voice. A short answer can finish before
 * that screen. Never resume a microphone on a timeout, cancellation or failure.
 * Bound the extra wait by the same three seconds as the Live verdict deadline. */
export function waitForVoiceScreen(screen: Promise<boolean>, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise(resolve => {
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      resolve(ok);
    };
    const stop = () => finish(false);
    const timer = setTimeout(stop, 3000);
    signal.addEventListener("abort", stop, { once: true });
    screen.then(finish, stop);
  });
}
