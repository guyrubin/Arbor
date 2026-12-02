import { describe, expect, it } from "vitest";
import { ARBOR_VOICES, DEFAULT_ARBOR_VOICE, chirpVoiceFor, isArborVoice } from "./arborVoices";
import { liveSpeechConfig } from "./livePersona";

describe("H32 voice choice", () => {
  it("Sulafat stays the default and leads the list", () => {
    expect(DEFAULT_ARBOR_VOICE).toBe("Sulafat");
    expect(ARBOR_VOICES[0]).toBe("Sulafat");
  });

  it("swaps only the name of a configured Chirp 3 HD voice, for both languages", () => {
    expect(chirpVoiceFor("en-US-Chirp3-HD-Sulafat", "Aoede")).toBe("en-US-Chirp3-HD-Aoede");
    expect(chirpVoiceFor("he-IL-Chirp3-HD-Sulafat", "Charon")).toBe("he-IL-Chirp3-HD-Charon");
    expect(chirpVoiceFor("en-US-Chirp3-HD-Sulafat", undefined)).toBe("en-US-Chirp3-HD-Sulafat");
    expect(chirpVoiceFor("", "Aoede")).toBe("");
    expect(chirpVoiceFor("en-US-Neural2-F", "Aoede")).toBe("en-US-Neural2-F");
  });

  it("never passes an unlisted name to a provider", () => {
    expect(isArborVoice("Kore; drop")).toBe(false);
    expect(chirpVoiceFor("en-US-Chirp3-HD-Sulafat", "../x")).toBe("en-US-Chirp3-HD-Sulafat");
    expect(liveSpeechConfig("en", "Evil").voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Sulafat");
    expect(liveSpeechConfig("he", "Achird")).toEqual({ languageCode: "he-IL", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Achird" } } });
  });
});
