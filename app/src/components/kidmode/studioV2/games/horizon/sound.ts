import { kidAudioAllowed, kidAudioContext, onKidHush } from "../../../audio/kidAudio";
import type { Signal } from "./round";

/** One short-lived voice group on the child sound bus. No extra context,
 * autoplay, audio requests or persistent mixer state. Silence is normal. */
export function horizonSound() {
  const live = new Set<AudioScheduledSourceNode>();
  let gust: AudioBuffer | undefined;
  let lastLift = -1;
  const stop = () => {
    live.forEach((source) => {
      try {
        source.stop();
        source.disconnect();
      } catch {
        /* already ended */
      }
    });
    live.clear();
  };
  const detach = onKidHush(stop);
  function play({ cue, pitch, x }: Signal) {
    if (!kidAudioAllowed()) return;
    const ac = kidAudioContext();
    if (!ac) return;
    try {
      if (ac.state === "suspended") void ac.resume().catch(() => {});
      const now = ac.currentTime;
      function envelope(
        src: AudioScheduledSourceNode,
        output: AudioNode,
        at: number,
        length: number,
        peak: number,
      ) {
        if (live.size >= 18) return;
        const gain = ac!.createGain(),
          start = now + at;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
        output.connect(gain);
        // Spatial attacks follow the event across the stage. Old audio
        // implementations keep the original centred mix.
        const pan = ac!.createStereoPanner?.();
        if (pan) {
          pan.pan.value = Math.max(-0.62, Math.min(0.62, (x - 480) / 760));
          gain.connect(pan);
          pan.connect(ac!.destination);
        } else gain.connect(ac!.destination);
        live.add(src);
        src.onended = () => {
          live.delete(src);
          src.disconnect();
          output.disconnect();
          gain.disconnect();
          pan?.disconnect();
        };
        src.start(start);
        src.stop(start + length + 0.01);
      }
      function note(hz: number, at = 0, d = 0.24, peak = 0.049, end = hz, type: OscillatorType = "sine") {
        const o = ac!.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(hz, now + at);
        o.frequency.exponentialRampToValueAtTime(end, now + at + d);
        envelope(o, o, at, d, peak);
      }
      function air(freq: number, seconds: number) {
        if (!gust) {
          gust = ac!.createBuffer(1, Math.ceil(ac!.sampleRate * 0.31), ac!.sampleRate);
          const data = gust.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        const s = ac!.createBufferSource();
        s.buffer = gust;
        const f = ac!.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 0.85;
        f.frequency.setValueAtTime(freq, now);
        f.frequency.exponentialRampToValueAtTime(freq * 2.7, now + seconds);
        s.connect(f);
        envelope(s, f, 0, seconds, 0.094);
      }
      function chime(hz: number, at = 0) {
        note(hz, at, 0.39, 0.046);
        note(hz * 2.01, at, 0.155, 0.014);
        note(hz / 2, at + 0.008, 0.26, 0.026);
      }
      switch (cue) {
        case "lift":
          if (now - lastLift > 0.1) {
            air(590, 0.22);
            note(130, 0, 0.18, 0.044, 311);
            lastLift = now;
          }
          break;
        case "dash":
          air(1100, 0.23);
          note(155, 0, 0.24, 0.046, 620, "triangle");
          note(740, 0.07, 0.29, 0.025, 988);
          break;
        case "puff":
          air(890, 0.29);
          note(215, 0, 0.22, 0.038, 488);
          break;
        case "flip":
          note(117, 0, 0.16, 0.085, 406);
          note(490, 0.04, 0.16, 0.025, 740, "triangle");
          air(415, 0.15);
          break;
        case "plate":
          chime(523.25);
          if (pitch) chime(784, 0.075);
          break;
        case "hat":
          note(350, 0, 0.14, 0.075, 625, "triangle");
          note(466, 0.1, 0.245, 0.073, 210);
          break;
        case "miss":
        case "drop":
          note(310, 0, 0.24, 0.057, 165);
          note(165, 0.062, 0.28, 0.044, 110);
          break;
        case "gem":
          chime([392, 523.25, 659.26, 784, 987.77, 1174.66][pitch] ?? 784);
          note(196, 0, 0.12, 0.028, 146);
          break;
        case "star":
        case "gate-clear":
        case "berry":
          chime([392, 493.88, 587.33, 659.26, 784, 987.77][pitch] ?? 587);
          break;
        case "rush":
        case "bank":
        case "finish":
          [293.66, 440, 587.33, 740, 880]
            .slice(0, cue === "finish" ? 5 : 4)
            .forEach((hz, i) => chime(hz, i * 0.081));
          break;
      }
    } catch {
      stop();
    }
  }
  return {
    play,
    stop,
    dispose() {
      detach();
      stop();
    },
  };
}
