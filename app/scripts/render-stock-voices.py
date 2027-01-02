"""Offline stock book press. See stock-voices/README.md for voice credits and setup."""
import argparse
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

import numpy as np
import onnxruntime as rt
import pyloudnorm as pyln
from scipy.ndimage import maximum_filter1d, uniform_filter1d

APP = Path(__file__).resolve().parents[1]
REPORTS = APP / "scripts" / "stock-voices"
SET = "studio-v1"
EN = "kokoro-v1.0.onnx"
VOICES = "voices-v1.0.bin"
HE = "he_IL-noa-medium.onnx"
HASHES = {
    EN: "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5",
    VOICES: "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
    HE: "83b18c0b8fad6ac00fcea5c5bdf3c1fdbec182f9eadad9f97bc423ab4e22be7d",
    HE + ".json": "109a7a2a0739061510f318d987e81c27ba81ca57c9303444298f712f71b1082c",
}
CREDITS = {
    "en": "Synthetic narration, Kokoro-82M af_heart by hexgrad, Apache 2.0, https://huggingface.co/hexgrad/Kokoro-82M",
    "he": "Synthetic narration, Piper Noa by thewh1teagle, CC BY 4.0, https://huggingface.co/thewh1teagle/piper-he-noa | https://creativecommons.org/licenses/by/4.0/",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def new_session(models, name):
    for model in ([EN, VOICES] if name == EN else [HE, HE + ".json"]):
        if digest((models / model).read_bytes()) != HASHES[model]:
            raise ValueError(f"Unexpected model: {model}")
    options = rt.SessionOptions()
    options.intra_op_num_threads = 2
    options.enable_cpu_mem_arena = False
    options.inter_op_num_threads = 1
    return rt.InferenceSession(str(models / name), options, providers=["CPUExecutionProvider"])


def english(models):
    from kokoro_onnx import Kokoro
    voice = Kokoro.from_session(new_session(models, EN), str(models / VOICES))

    @lru_cache(maxsize=256)
    def speak(sentence, bedtime):
        phones = voice.tokenizer.phonemize(sentence, "en-us")
        # Default English letter-to-sound rules get the names (and our long note) wrong.
        for default, spoken in {
            "mjˈuːzi": "mˈuːzi",
            "bᵻbˈɛ": "bˈɛbɛ",
            "ɡˈɑːb ɡˈɑːb": "ɡˈɑːbɡɑːb",
            "wæŋɡˈɑːɹɹi": "wɑːŋɡˈɑːɹi",
            "mˈɑːɾaɪ": "mɑːθˈaɪ",
            "tˈɪaɪɪŋ": "tˈiːŋ",
            "pˌiːˌɑːɹɹˈɑːɹɹˌɑːɹɹˌɛmpˈiː": "pɹˈʌmp",
            "ˈoʊˈoʊˈoʊuːˌoʊ": "ˈaʊ ˈaʊ aʊwˈuː",
            "lˌæ lˌæ lˈææə": "lˈɑː lˈɑː lˈɑːː",
        }.items():
            phones = phones.replace(default, spoken)
        if not 0 < len(phones) <= 500:
            raise ValueError(f"Check English phrase: {sentence}")
        samples, _ = voice.create(phones, "af_heart", speed=.83 if bedtime else .89, is_phonemes=True)
        return samples

    return speak, 24000


def hebrew(models):
    from piper_tts import PiperConfig, PiperVoice, SynthesisConfig
    config = PiperConfig.from_dict(json.loads((models / (HE + ".json")).read_text()))
    voice = PiperVoice(new_session(models, HE), config)
    pronunciation = json.loads((REPORTS / "hebrew.json").read_text())

    @lru_cache(maxsize=256)
    def speak(sentence, bedtime):
        phones = pronunciation[sentence]
        unknown = set(phones) - set(config.phoneme_id_map)
        if unknown:
            raise ValueError(f"Unsupported phonemes: {unknown}")
        ids = voice.phonemes_to_ids(list(phones))
        return voice.phoneme_ids_to_audio(ids, SynthesisConfig(speaker_id=0, length_scale=1.24 if bedtime else 1.15,
                                                               noise_scale=.54, noise_w_scale=.51))

    return speak, config.sample_rate


def phrases(text, lang):
    text = re.sub('[״“”"]', '', text).replace("’", "'").replace("…", ".")
    if lang == "he":
        text = re.sub(r'[\u0591-\u05bd\u05bf-\u05c7]', '', text)
    return re.split(r"(?<=[.!?])\s+", text.strip())


def pause(sentence, bedtime):
    return .4 if bedtime else .29 if sentence.endswith("?") else .23


def page(speak, rate, line, lang):
    chunks = [np.zeros(round(rate * .08))]
    cues = {}
    bedtime = line["id"] == "last-little-sound"
    for sentence in phrases(line["text"], lang):
        if line["cues"] and sentence in ("There it is!", "הנה הבמה!"):
            cues["show"] = round(sum(map(len, chunks)) * 1000 / rate)
        samples = speak(sentence, bedtime)
        chunks.extend((samples, np.zeros(round(rate * pause(sentence, bedtime)))))
    if line["cues"] != bool(cues):
        raise ValueError(f"Missing cue: {line['id']}/{line['file']}")
    return np.concatenate(chunks), cues


def encode(samples, rate, path, lang, ceiling=.72):
    # Apply gain to the full page, then smooth short peak excursions without hard clipping.
    meter = pyln.Meter(rate)
    db = meter.integrated_loudness(samples)
    if not np.isfinite(db):
        raise ValueError(f"No measurable narration: {path}")
    samples = samples * 10 ** ((-17.65 - db) / 20)
    for _ in range(3 if lang == "he" else 1):
        peaks = maximum_filter1d(np.abs(samples), round(rate * .025))
        samples *= uniform_filter1d(ceiling / np.maximum(peaks, ceiling), round(rate * .018))
        if lang == "he":
            gain = -17.65 - meter.integrated_loudness(samples)
            samples *= 10 ** (min(1.0, gain) / 20)
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / "voice.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1",
                        "-i", "-", "-metadata", f"comment={CREDITS[lang]}", "-codec:a", "libmp3lame",
                        "-b:a", "72k", str(target)], input=samples.astype("<f4").tobytes(), check=True)
        # Re-measure the decoded MP3, including inter-sample peaks, before publishing it.
        measure = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(target),
                                  "-af", "ebur128=peak=true", "-f", "null", "-"],
                                 capture_output=True, check=True, text=True).stderr.split("Summary:")[-1]
        lufs = float(re.search(r"I:\s+(-?[\d.]+) LUFS", measure)[1])
        peak = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", measure)[1])
        # A codec can overshoot the original peaks. Retry once with extra headroom.
        if peak > -1 and ceiling > .6:
            return encode(samples, rate, path, lang, ceiling=.59)
        if abs(lufs + 18) > 1 or peak > -1:
            raise ValueError(f"Mix out of bounds {path}: {lufs} LUFS, {peak} dBTP")
        data = target.read_bytes()
        path.write_bytes(data)
        return {"audio": digest(data), "ms": round(len(samples) * 1000 / rate), "lufs": lufs, "dbtp": peak}


def index_phrases(lines):
    """Verify pauses on the released MP3s. Keep each seek 65 ms inside the gap
    before the next sentence so a decoder cannot clip the first consonant."""
    starts = {}
    for line in lines:
        book, folder, file = line["id"], line["folder"], line["file"]
        src = f"/audio/books/{book}/{SET}/{folder}/{file}"
        path = APP / "public" / src.lstrip("/")
        report = json.loads((REPORTS / f"{book}.{folder}.json").read_text())[file]
        if digest(path.read_bytes()) != report["audio"] or digest(line["text"].encode()) != report["text"]:
            raise ValueError(f"Stale recording: {src}")
        encoded = subprocess.check_output(["ffmpeg", "-v", "error", "-threads", "1", "-i", path, "-f", "f32le", "-"])
        pcm = np.frombuffer(encoded, dtype="<f4")
        rate = 24000 if folder == "en" else 22050
        voiced = np.flatnonzero(np.abs(pcm) > 1e-4)
        if not len(voiced) or abs(len(pcm) * 1000 / rate - report["ms"]) > 1:
            raise ValueError(f"Empty or truncated recording: {src}")
        gaps = np.flatnonzero(np.diff(voiced) > .155 * rate)
        measured = (voiced[gaps + 1] - voiced[gaps]) / rate
        words = phrases(line["text"], folder[:2])
        expected = [pause(s, book == "last-little-sound") for s in words[:-1]]
        if len(measured) != len(expected) or not np.allclose(measured, expected, atol=.045):
            raise ValueError(f"Unverified phrase split: {src} {measured} expected {expected}")
        starts[src] = [0] + [round(sample / rate - .065, 3) for sample in voiced[gaps + 1]]
    body = ",\n".join(f'  "{src}": {json.dumps(times)}' for src, times in sorted(starts.items()))
    (APP / "src/lib/library/stockPhrases.json").write_text("{\n" + body + "\n}\n")
    print(f"Verified {sum(map(len, starts.values()))} phrases in {len(starts)} recordings.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument("--models", type=Path)
    modes.add_argument("--index", action="store_true", help="Verify and index all published phrase starts")
    modes.add_argument("--list-selection", action="store_true", help="List exact selected recordings and text hashes; never render or write files")
    parser.add_argument("--lang", choices=["en", "he"])
    parser.add_argument("--folder", choices=["en", "he-m", "he-f"], help="Limit selection to one exact voice folder")
    parser.add_argument("--file", action="append", help="Render only the specified filename (repeatable)")
    parser.add_argument("--force", action="store_true", help="Re-render even unchanged source lines")
    parser.add_argument("books", nargs="*")
    args = parser.parse_args()
    if args.index and (args.books or args.lang or args.folder or args.file or args.force):
        parser.error("--index reads the complete shelf and cannot be filtered")
    if args.folder and args.lang and not args.folder.startswith(args.lang):
        parser.error("--folder and --lang must agree")
    if args.list_selection and args.force:
        parser.error("--list-selection does not render; omit --force")
    lines = json.loads(subprocess.check_output(
        ["node", "--import", "tsx", "scripts/stock-voice-input.mts", *args.books], cwd=APP))
    if not lines or set(args.books) - {line["id"] for line in lines}:
        raise ValueError("Expected registered stock books")
    if args.index:
        return index_phrases(lines)
    # Apply language and folder before validating filenames: a match in another
    # voice folder must not make an empty or unintended repair appear valid.
    if args.lang:
        lines = [line for line in lines if line["folder"].startswith(args.lang)]
    if args.folder:
        lines = [line for line in lines if line["folder"] == args.folder]
    if args.file:
        if set(args.file) - {line["file"] for line in lines}:
            raise ValueError("File is outside the selected book/voice folder script")
        lines = [line for line in lines if line["file"] in args.file]
    if not lines:
        raise ValueError("No recordings in selection")
    if args.list_selection:
        selected = [{**{k: line[k] for k in ("id", "folder", "file", "cues")},
                     "textSha256": digest(line["text"].encode())} for line in lines]
        print(json.dumps(sorted(selected, key=lambda row: (row["id"], row["folder"], row["file"])), indent=2))
        return
    for lang in ([args.lang] if args.lang else ["en", "he"]):
        renderer = None
        for line in lines:
            book, folder, file = line["id"], line["folder"], line["file"]
            if not folder.startswith(lang):
                continue
            path = APP / "public" / "audio" / "books" / book / SET / folder / file
            path.parent.mkdir(parents=True, exist_ok=True)
            sidecar = path.with_suffix(".cues.json")
            report = REPORTS / f"{book}.{folder}.json"
            qa = json.loads(report.read_text()) if report.exists() else {}
            prev = qa.get(file, {})
            text_hash = digest(line["text"].encode())
            if (not args.force and prev.get("text") == text_hash and path.exists()
                    and digest(path.read_bytes()) == prev["audio"]
                    and (not line["cues"] or sidecar.exists() and json.loads(sidecar.read_text()) == prev.get("cues"))):
                continue
            if renderer is None:
                renderer = (english if lang == "en" else hebrew)(args.models)
            speak, rate = renderer
            audio, cues = page(speak, rate, line, lang)
            row = {"text": text_hash, **encode(audio, rate, path, lang)}
            if cues:
                sidecar.write_text(json.dumps(cues) + "\n")
                row["cues"] = cues
            # Another take may have completed during model inference.
            if report.exists():
                qa = json.loads(report.read_text())
            qa[file] = row
            report.write_text(json.dumps(qa, indent=2, sort_keys=True) + "\n")
            print(f"{book}/{folder}/{file}: {row['ms']} ms, {row['lufs']} LUFS, {row['dbtp']} dBTP", flush=True)


if __name__ == "__main__":
    main()
