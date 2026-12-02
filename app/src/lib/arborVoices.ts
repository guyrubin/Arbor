/**
 * H32 — the voices a parent may choose for Arbor (Settings › On your phone).
 *
 * Pure and shared by the client (lib/phoneSettings.ts), the read-aloud route
 * (server/tts.ts) and the Talk token (lib/livePersona.ts). Every name here is
 * one voice the provider already serves in BOTH en-US and he-IL: a Chirp 3 HD
 * voice for read-aloud (`<locale>-Chirp3-HD-<Name>`) and the Gemini Live
 * prebuilt voice of the same name for Talk. Sulafat stays the default
 * (B-PROV-05). A name outside this list is never sent to a provider.
 */
export const ARBOR_VOICES = ["Sulafat", "Aoede", "Achird", "Charon"] as const;
export type ArborVoice = (typeof ARBOR_VOICES)[number];
export const DEFAULT_ARBOR_VOICE: ArborVoice = "Sulafat";
export const isArborVoice = (v: unknown): v is ArborVoice => typeof v === "string" && (ARBOR_VOICES as readonly string[]).includes(v);

/** The configured Chirp 3 HD voice with its name swapped for the parent's
 *  choice. Only a configured `<locale>-Chirp3-HD-<Name>` voice is swapped; any
 *  other configured voice (or none) is returned unchanged, so a deploy that
 *  pins a different family keeps it. */
export function chirpVoiceFor(configured: string, choice: unknown): string {
  if (!isArborVoice(choice) || choice === DEFAULT_ARBOR_VOICE) return configured;
  const m = /^([a-z]{2}-[A-Z]{2}-Chirp3-HD-)[A-Za-z]+$/.exec(configured);
  return m ? `${m[1]}${choice}` : configured;
}
