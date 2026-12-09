/** H05 (ADR 0008): "Photo or screenshot" — a school note read as text ON THIS
 * DEVICE, then put into the message box for the parent to check and edit.
 *
 *  - `<input type="file" accept="image/*">` with NO `capture` attribute: on
 *    Android the Capacitor shell offers the photo library / picker only (an
 *    in-app camera would leave a copy in the app's Pictures folder; Guy,
 *    8 Dec 2026). iOS may still offer Take Photo; iOS removes its own
 *    temporary copy.
 *  - The file is never put in state, a preview or an object URL here; the
 *    input is cleared at once, and lib/noteOcr zeroes its canvas and ends the
 *    worker before the text comes back. Nothing is uploaded: the words go to
 *    Arbor only when the parent taps Read (the unchanged extract route).
 *  - One counts-only event: family_plan_photo_read { outcome, lang }.
 *  - A read can be stopped. A slow or lost connection while the engine gets
 *    ready says so ("the connection is slow or offline"), not "try a screenshot".
 *  - Not shown in the native iOS/Android apps (`native`): the engine's worker,
 *    3.9 MB core and language data have not yet been proven to load from
 *    capacitor://localhost / https://localhost (ADR 0008, native spike open).
 */
import React, { useEffect, useId, useRef, useState } from "react";
import { track } from "../../lib/analytics";
import { translate } from "../../lib/i18n";
import { isNativePlatform } from "../../lib/runtime";
import { Icon } from "../ui/Icon";
import type { NoteReadOutcome, NoteReadResult } from "../../lib/noteOcr/readNoteImage";
import { NOTE_OCR_LANGS } from "../../lib/noteOcr/language";
import { isOfflineOrChunkLoad } from "../../lib/noteOcr/chunkLoad";

export type NotePhotoStatus = { at: "idle" } | { at: "reading" } | { at: "done"; truncated: boolean } | { at: "empty" } | { at: "failed" } | { at: "network" };
type Read = (file: File, lang: "en" | "he", signal?: AbortSignal) => Promise<NoteReadResult>;

const OUTCOMES: readonly NoteReadOutcome[] = ["ok", "empty", "failed", "network", "cancelled"];
const outcomeProp = (o: string): NoteReadOutcome | "other" => (OUTCOMES.includes(o as NoteReadOutcome) ? (o as NoteReadOutcome) : "other");
const langProp = (l: string): "eng" | "heb+eng" | "other" => (l === "eng" || l === "heb+eng" ? l : "other");

/** One pick, read: the counts-only event, the words to the caller, and the status to show. */
/** The caller puts the words in its box and answers true when the box could not hold all of them. */
export type OnNoteText = (text: string) => boolean | void;

export async function readPickedNote(file: File, lang: "en" | "he", read: Read, onText: OnNoteText, signal?: AbortSignal): Promise<NotePhotoStatus> {
  let result: NoteReadResult;
  try {
    result = await read(file, lang, signal);
  } catch (err) {
    // The reader's own chunk could not be loaded (offline on the first pick):
    // that is the connection, not the picture (ADR 0008: offline is "network").
    result = { outcome: isOfflineOrChunkLoad(err) ? "network" : "failed", text: "", truncated: false, langs: NOTE_OCR_LANGS };
  }
  track("family_plan_photo_read", { outcome: outcomeProp(result.outcome), lang: langProp(result.langs) });
  // Stop tapped while the read was finishing: nothing goes in the box.
  if (signal?.aborted) return { at: "idle" };
  if (result.outcome === "ok" && result.text.trim()) {
    const cut = onText(result.text) === true;
    return { at: "done", truncated: result.truncated || cut };
  }
  if (result.outcome === "cancelled") return { at: "idle" };
  return { at: result.outcome === "empty" ? "empty" : result.outcome === "network" ? "network" : "failed" };
}

/** The reader, loaded only when a parent picks a photo (keeps the engine out of the first load). */
const defaultRead: Read = async (file, lang, signal) => (await import("../../lib/noteOcr/readNoteImage")).readNoteImage(file, lang, { signal });

export function NotePhotoButton({ lang, onText, onBusy, disabled = false, variant = "plan", read = defaultRead, initialStatus = { at: "idle" }, native = isNativePlatform }: {
  lang: "en" | "he";
  /** The read words (already cleaned); the caller puts them in its textarea (true = they did not all fit). */
  onText: OnNoteText;
  /** Told when a read starts and ends, so the caller holds its own Read button meanwhile. */
  onBusy?: (busy: boolean) => void;
  disabled?: boolean;
  /** Family plan sheet ("plan") or the H09 opening ("opening"): only the class names differ. */
  variant?: "plan" | "opening";
  /** Injectable for tests. */
  read?: Read;
  /** For static renders in tests. */
  initialStatus?: NotePhotoStatus;
  /** The native app hides the button until the native spike passes (ADR 0008). */
  native?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const stop = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<NotePhotoStatus>(initialStatus);
  // Leaving the screen stops a read in progress.
  useEffect(() => () => stop.current?.abort(), []);
  const t = (key: string) => translate(lang, key);
  const busy = status.at === "reading";
  useEffect(() => { onBusy?.(busy); }, [busy]);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Drop the input's own reference to the file at once.
    e.target.value = "";
    if (!file) return;
    stop.current?.abort();
    const controller = new AbortController();
    stop.current = controller;
    setStatus({ at: "reading" });
    const next = await readPickedNote(file, lang, read, onText, controller.signal);
    if (stop.current === controller) stop.current = null;
    if (!controller.signal.aborted) setStatus(next);
  };
  const onCancel = () => {
    stop.current?.abort();
    stop.current = null;
    setStatus({ at: "idle" });
  };

  if (native) return null;

  const plan = variant === "plan";
  const hintClass = plan ? "small" : "first-run-hint";
  return (
    <div className={plan ? "fp-col fp-photo" : "first-run-photo"} style={plan ? { gap: 6 } : undefined} data-testid="note-photo">
      <input ref={input} id={`${id}-file`} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
        disabled={disabled || busy} onChange={(e) => void onPick(e)} data-testid="note-photo-input" />
      <button type="button" className={plan ? "btn ghost sm" : "first-run-secondary"} style={{ alignSelf: "flex-start" }}
        disabled={disabled || busy} aria-describedby={`${id}-hint`} aria-busy={busy} onClick={() => input.current?.click()}>
        <Icon name="photo" size={18} /> {t("fp.photo.choose")}
      </button>
      <span id={`${id}-hint`} className={hintClass}>{t("fp.photo.hint")}</span>
      {busy && <p role="status" className={hintClass}>{t("fp.photo.reading")}</p>}
      {busy && (
        <button type="button" className={plan ? "btn ghost sm" : "first-run-secondary"} style={{ alignSelf: "flex-start" }} onClick={onCancel} data-testid="note-photo-cancel">{t("fp.photo.cancel")}</button>
      )}
      {status.at === "done" && (
        <div role="status" className={hintClass} data-testid="note-photo-done">
          <p>{t("fp.photo.done")} {t("fp.photo.names")}</p>
          {status.truncated && <p>{t("fp.photo.truncated")}</p>}
        </div>
      )}
      {(status.at === "empty" || status.at === "failed" || status.at === "network") && (
        <p role="alert" className={plan ? "fp-err" : "first-run-error"} data-testid="note-photo-problem">{t(`fp.photo.${status.at}`)}</p>
      )}
    </div>
  );
}

/** The textarea's new value: the read words added after anything already typed, within the 4000-character box. */
export function withReadText(current: string, read: string, max = 4000): string {
  return joinedReadText(current, read).slice(0, max);
}

/** Would adding the read words to the box cut some of them off? */
export function readTextCut(current: string, read: string, max = 4000): boolean {
  return joinedReadText(current, read).length > max;
}

const joinedReadText = (current: string, read: string) => (current.trim() ? `${current.replace(/\s+$/, "")}\n${read}` : read);
