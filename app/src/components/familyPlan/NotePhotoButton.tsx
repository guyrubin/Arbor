/** H05 (ADR 0008): "Photo or screenshot" — a school note read as text ON THIS
 * PHONE, then put into the message box for the parent to check and edit.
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
 */
import React, { useId, useRef, useState } from "react";
import { track } from "../../lib/analytics";
import { translate } from "../../lib/i18n";
import { Icon } from "../ui/Icon";
import type { NoteReadOutcome, NoteReadResult } from "../../lib/noteOcr/readNoteImage";

export type NotePhotoStatus = { at: "idle" } | { at: "reading" } | { at: "done"; truncated: boolean } | { at: "empty" } | { at: "failed" };

const OUTCOMES: readonly NoteReadOutcome[] = ["ok", "empty", "failed"];
const outcomeProp = (o: string): NoteReadOutcome | "other" => (OUTCOMES.includes(o as NoteReadOutcome) ? (o as NoteReadOutcome) : "other");
const langProp = (l: string): "eng" | "heb+eng" | "other" => (l === "eng" || l === "heb+eng" ? l : "other");

/** One pick, read: the counts-only event, the words to the caller, and the status to show. */
export async function readPickedNote(file: File, lang: "en" | "he", read: (file: File, lang: "en" | "he") => Promise<NoteReadResult>, onText: (text: string) => void): Promise<NotePhotoStatus> {
  let result: NoteReadResult;
  try {
    result = await read(file, lang);
  } catch {
    result = { outcome: "failed", text: "", truncated: false, langs: lang === "he" ? "heb+eng" : "eng" };
  }
  track("family_plan_photo_read", { outcome: outcomeProp(result.outcome), lang: langProp(result.langs) });
  if (result.outcome === "ok" && result.text.trim()) {
    onText(result.text);
    return { at: "done", truncated: result.truncated };
  }
  return { at: result.outcome === "empty" ? "empty" : "failed" };
}

/** The reader, loaded only when a parent picks a photo (keeps the engine out of the first load). */
const defaultRead = async (file: File, lang: "en" | "he"): Promise<NoteReadResult> => (await import("../../lib/noteOcr/readNoteImage")).readNoteImage(file, lang);

export function NotePhotoButton({ lang, onText, disabled = false, variant = "plan", read = defaultRead, initialStatus = { at: "idle" } }: {
  lang: "en" | "he";
  /** The read words (already cleaned); the caller puts them in its textarea. */
  onText: (text: string) => void;
  disabled?: boolean;
  /** Family plan sheet ("plan") or the H09 opening ("opening"): only the class names differ. */
  variant?: "plan" | "opening";
  /** Injectable for tests. */
  read?: (file: File, lang: "en" | "he") => Promise<NoteReadResult>;
  /** For static renders in tests. */
  initialStatus?: NotePhotoStatus;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<NotePhotoStatus>(initialStatus);
  const t = (key: string) => translate(lang, key);
  const busy = status.at === "reading";

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Drop the input's own reference to the file at once.
    e.target.value = "";
    if (!file) return;
    setStatus({ at: "reading" });
    setStatus(await readPickedNote(file, lang, read, onText));
  };

  const plan = variant === "plan";
  const hintClass = plan ? "small" : "first-run-hint";
  return (
    <div className={plan ? "fp-col fp-photo" : "first-run-photo"} style={plan ? { gap: 6 } : undefined} data-testid="note-photo">
      <input ref={input} id={`${id}-file`} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
        disabled={disabled || busy} onChange={(e) => void onPick(e)} data-testid="note-photo-input" />
      <button type="button" className={plan ? "btn ghost sm" : "first-run-secondary"} style={{ alignSelf: "flex-start" }}
        disabled={disabled || busy} aria-describedby={`${id}-hint`} aria-busy={busy} onClick={() => input.current?.click()}>
        <Icon name="photo" size={18} /> {busy ? t("fp.photo.reading") : t("fp.photo.choose")}
      </button>
      <span id={`${id}-hint`} className={hintClass}>{t("fp.photo.hint")}</span>
      {busy && <p role="status" className={hintClass}>{t("fp.photo.reading")}</p>}
      {status.at === "done" && (
        <div role="status" className={hintClass} data-testid="note-photo-done">
          <p>{t("fp.photo.done")} {t("fp.photo.names")}</p>
          {status.truncated && <p>{t("fp.photo.truncated")}</p>}
        </div>
      )}
      {(status.at === "empty" || status.at === "failed") && (
        <p role="alert" className={plan ? "fp-err" : "first-run-error"} data-testid="note-photo-problem">{t(status.at === "empty" ? "fp.photo.empty" : "fp.photo.failed")}</p>
      )}
    </div>
  );
}

/** The textarea's new value: the read words added after anything already typed, within the 4000-character box. */
export function withReadText(current: string, read: string, max = 4000): string {
  const next = current.trim() ? `${current.replace(/\s+$/, "")}\n${read}` : read;
  return next.slice(0, max);
}
