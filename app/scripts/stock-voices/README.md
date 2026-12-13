# Arbor Kids Studio narration

Each recording under `public/audio/books/<book>/studio-v1/` is an offline synthetic reading of the corresponding published book line. Covers, choices, tap feedback, branch echoes and endings are included. Both Hebrew forms use the same file when their words match. The Last Little Sound has a slower reading and longer pauses. The Festival of Many Flowers uses the start of the final announcement on page six to reveal the design.

The renderer takes only stock manuscripts. It has no family data, accounts, remote inference, microphone access or child voice samples. Only MP3s and picture cue sidecars go into the reader. These assets do not replace the existing private, personalized or legacy narration sets.

## Voices and sources

| Language | Voice and credit | Local inputs |
| --- | --- | --- |
| English | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, `af_heart`, [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). [ONNX conversion and voice bank](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) by thewh1teagle. | `kokoro-v1.0.onnx`, `voices-v1.0.bin` |
| Hebrew | [Piper Hebrew Noa](https://huggingface.co/thewh1teagle/piper-he-noa) by thewh1teagle, speaker 0, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). | `he_IL-noa-medium.onnx`, `he_IL-noa-medium.onnx.json` |

The MP3 metadata credits the voice sources. Arbor generated new speech with edited pronunciation and timing, normalized the levels and encoded mono MP3. Model weights stay outside the repository. Credits for the two adapted Book Dash manuscripts are in the books and the [source ledger](../../src/lib/library/books/bookDashSources.md).

## Rebuild or update

From `app/` with the Node dependencies installed, Python 3.12 and FFmpeg 7.1 with libmp3lame, put the four files above in a local directory outside the repository. The renderer verifies model checksums before inference.

```sh
python3 -m venv /tmp/arbor-voice-tools
. /tmp/arbor-voice-tools/bin/activate
python3 -m pip install piper-tts==1.9.1 kokoro-onnx==0.5.0 onnxruntime==1.32.0 pyloudnorm==0.2.0 numpy==2.5.5 scipy==1.18.1
node --import tsx scripts/stock-voice-input.mts
python3 scripts/render-stock-voices.py --models /path/to/voices
python3 scripts/render-stock-voices.py --index
npx vitest run --config scripts/vitest.config.mjs scripts/stockVoices.test.ts src/components/library/bookRelease.guard.test.ts
```

Append one or more book IDs to render a subset. Use `--lang en` or `--lang he` for one language and `--file p1.mp3` for a single recording. The cache skips verified matches by manuscript and MP3 hash. For pronunciation or performance changes with unchanged display text, use `--force` for the affected book and language. The models can vary between takes. Keep the chosen files and measurement reports together.

- English pronunciation overrides are in `render-stock-voices.py`. Hebrew uses sentence-level stressed IPA in `hebrew.json`. A new Hebrew sentence needs its own entry. An absent entry stops rendering.
- Each book and folder report records the SHA-256 of every displayed line and MP3, duration in milliseconds, decoded integrated loudness in LUFS, decoded true peak in dBTP and any picture cues. A mix outside −18 ± 1 LUFS or above −1 dBTP fails before publication.
- After any render run `--index` across the full shelf. It decodes the MP3s again, checks durations and matches the measured silence intervals to the expected pauses. It writes the resulting seek times in seconds to `src/lib/library/stockPhrases.json`, with 65 ms of lead-in inside each pause. Any mismatch stops the update.
- The release guard rejects extra or missing files. When removing a line, remove its recording, any sidecar and its measurement entry. Technical checks cannot certify pronunciation, interpretation or a native-language listening review.
