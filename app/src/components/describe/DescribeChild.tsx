/**
 * B-SHELL-39 — "Tell Arbor about {name}": the opening of the ONE guided
 * conversation. Arbor asks "Tell me about {name}" with three hint lines; the
 * parent answers by voice or text. Every answer in the thread (DescribeThread)
 * uses the same two inputs:
 *  - dictation (lib/speech, in the AI language) that starts ONLY on the
 *    parent's tap, with the RecordingIndicator while the microphone is live
 *    and the voice-door data line on first use;
 *  - a 2,000-character field.
 * The eight areas are quick fills on the "Tell Arbor more" door (onboarding
 * keeps its own one-worry tiles). v3 F-CHILD-3: a fill picks the AREA the
 * conversation opens on (the About pill's eight areas; the opening question
 * names it; the picked fill is pressed), so the fills render only where the
 * container takes the pick (onAspect). The About pill's "Tell Arbor by
 * voice" opens the same surface with the mic first. Where dictation is not supported (a
 * native-shell WebView, Firefox) the mic hides and typing works. The
 * container owns Skip and the primary action.
 */
import React, { useEffect, useId, useRef, useState } from "react";
import Icon from "../ui/Icon";
import RecordingIndicator from "../ui/RecordingIndicator";
import { useLanguage } from "../../context/LanguageContext";
import { type DictationPhase, speechSupported, startDictation } from "../../lib/speech";
import { microphoneRecovery } from "../../lib/microphoneRecovery";
import { markVoiceDoorNoticeSeen, voiceDoorNoticeSeen } from "../../lib/voiceDoor";
import { ASPECT_ICONS, ASPECT_IDS, type AspectId } from "../../lib/aboutAspects";
import { DESCRIBE_TEXT_MAX } from "../../lib/describeChild";
import "./describe.css";
import AiDisclosureLine from "../companion/AiDisclosureLine";

/** A mic for one text field: starts dictation in the AI language, shows the
 *  RecordingIndicator while it is live, and appends the parent's words. */
export function DictateButton({ lang, value, onChange, disabled, label, aria, testId = "describe-mic", onListen, onVoiceText, dataUse = true, autoFocus, disclosureId }: {
  lang: "en" | "he"; value: string; onChange: (text: string) => void; disabled?: boolean; label: string; aria: string; testId?: string;
  /** Voice mode: the mic takes the focus (dictation still starts only on the tap). */
  autoFocus?: boolean;
  disclosureId?: string;
  /** The first-use data line; the thread's answer boxes leave it to the opening. */
  dataUse?: boolean;
  /** The parent tapped the mic (e.g. stop a question being read aloud). */
  onListen?: () => void;
  /** Dictated words arrived: the answer came by voice. */
  onVoiceText?: () => void;
}) {
  const { t } = useLanguage();
  const [supported] = useState(() => speechSupported());
  const [capturePhase, setCapturePhase] = useState<DictationPhase | null>(null);
  const listening = capturePhase !== null;
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const [firstUse, setFirstUse] = useState(() => !voiceDoorNoticeSeen());
  const stopRef = useRef<(() => void) | null>(null);
  const scope = useRef(0);
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => () => { scope.current++; stopRef.current?.(); stopRef.current = null; }, []);
  useEffect(() => { if (disabled && listening) stopRef.current?.(); }, [disabled, listening]);
  if (!supported) return null;
  const toggle = () => {
    if (listening) { stopRef.current?.(); return; }
    const turn = ++scope.current;
    onListen?.();
    setError(""); setCapturePhase("starting");
    if (firstUse) { markVoiceDoorNoticeSeen(); }
    stopRef.current = startDictation({
      onResult: (text) => { if (turn === scope.current && text.trim()) { onChange([valueRef.current.trim(), text.trim()].filter(Boolean).join(" ").slice(0, DESCRIBE_TEXT_MAX)); onVoiceText?.(); } },
      onPhase: phase => { if (turn === scope.current) setCapturePhase(phase); },
      onInterim: (text) => { if (turn === scope.current) setInterim(text); },
      onError: (reason) => { if (turn === scope.current) setError(microphoneRecovery(reason, lang)); },
      onEnd: () => { if (turn === scope.current) { setCapturePhase(null); setInterim(""); stopRef.current = null; setFirstUse(false); } },
    }, lang === "he" ? "he-IL" : "en-US", { continuous: true });
  };
  return <div className="describe-mic">
    {/* The voice-door data line, once per device (lib/voiceDoor): this flow
        has no Live, so it says what dictation and the spoken question do. */}
    {firstUse && dataUse && <p className="describe-note" data-testid={`${testId}-data-use`}>{t("elev.describe.voiceDataUse")}</p>}
    {!listening && <button type="button" className="describe-secondary" onClick={toggle}
      onKeyDown={event => {
        // Enter can still be held when focus moves from the voice door to this mic.
        if (event.key === "Enter" && event.repeat) event.preventDefault();
      }}
      disabled={disabled} aria-label={aria} aria-describedby={disclosureId} data-testid={testId} autoFocus={autoFocus}>
      <Icon name="mic" size={20} /><span>{label}</span>
    </button>}
    {listening && <RecordingIndicator phase={capturePhase} language={lang} interim={interim} hint={t("elev.describe.listening")} label={t("elev.rec.on")} stopLabel={t("elev.describe.done")}
      stopAria={t("elev.rec.stopAria")} onStop={() => stopRef.current?.()} testId={`${testId}-recording`} captionTestId={`${testId}-caption`} />}
    {error && <p className="describe-note" role="alert">{error}</p>}
  </div>;
}

export interface DescribeChildProps {
  /** The child's first name. */
  name: string;
  /** The AI language: dictation and the parent's words. */
  lang: "en" | "he";
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  /** The answer came (at least partly) by voice: the next question is read aloud. */
  onVoiceText?: () => void;
  /** v3 F-CHILD-3 — the area the conversation opens on (its fill is pressed). */
  aspect?: AspectId | null;
  /** The eight areas as quick fills (the "Tell Arbor more" door): a tapped
   *  fill picks the area and the container re-asks the opening on it. */
  onAspect?: (aspect: AspectId) => void;
  /** The opening question as the container asks it (default "Tell me about {name}"). */
  opening?: string;
  /** "Tell Arbor by voice": the mic comes first and takes the focus. */
  voice?: boolean;
  /** V15 UX-05: the wait / recovery card, right under the parent's words. */
  notice?: React.ReactNode;
}

export default function DescribeChild({ name, lang, value, onChange, disabled, autoFocus, onVoiceText, aspect = null, onAspect, opening, voice = false, notice }: DescribeChildProps) {
  const { t, uiLang } = useLanguage();
  const fieldId = useId();
  const hintsId = useId();
  const disclosureId = useId();
  const askId = useId();
  // Voice mode without dictation (a native-shell WebView, Firefox) says so
  // once and falls back to the field, which then takes the focus.
  const [canSpeak] = useState(() => speechSupported());
  const micFirst = voice && canSpeak;
  // Keep optional examples below the first-use notice when the microphone has focus.
  const hints = <div id={hintsId} className="describe-hints">
      <p className="describe-hints-label">{t("elev.describe.hintsLabel")}</p>
      <ul>
        <li>{t("elev.describe.hint1", { name })}</li>
        <li>{t("elev.describe.hint2")}</li>
        <li>{t("elev.describe.hint3")}</li>
      </ul>
    </div>;
  const mic = <div className="describe-row">
    <DictateButton lang={lang} value={value} onChange={onChange} disabled={disabled} label={t("elev.describe.speak")} aria={t("elev.describe.speakAria", { name })} onVoiceText={onVoiceText} autoFocus={micFirst} disclosureId={disclosureId} />
    <span className="describe-count" aria-live="off">{t("elev.describe.count", { n: value.length.toLocaleString(lang === "he" ? "he-IL" : "en-GB") })}</span>
  </div>;
  return <div className="describe-surface" data-testid="describe-child" data-voice={voice ? "" : undefined}>
    <p id={askId} className="describe-ask" data-testid="describe-opening">{opening ?? t("elev.describe.opening", { name })}</p>
    {!micFirst && hints}
    {micFirst && <p className="describe-note" data-testid="describe-voice-lead">{t("elev.describe.voiceLead")}</p>}
    {voice && !canSpeak && <p className="describe-note" role="status" data-testid="describe-voice-unavailable">{t("elev.describe.voiceUnavailable")}</p>}
    {micFirst && mic}
    <label className="describe-field" htmlFor={fieldId}>
      <span className="sr-only">{t("elev.describe.field", { name })}</span>
      <textarea id={fieldId} rows={micFirst ? 3 : 5} maxLength={DESCRIBE_TEXT_MAX} value={value} disabled={disabled} autoFocus={autoFocus && !micFirst} dir="auto"
        aria-labelledby={askId} aria-describedby={`${disclosureId} ${hintsId}`} placeholder={t("elev.describe.placeholder")} data-testid="describe-text"
        onChange={(event) => onChange(event.target.value)} />
    </label>
    {!micFirst && mic}
    {notice}
    {/* B-GA-11: the Art. 50 line where the conversation starts, as Talk's
        composer foot, in the screen's language (the AI language may differ). */}
    <AiDisclosureLine language={uiLang === "he" ? "he" : "en"} id={disclosureId} />
    {micFirst && hints}
    {onAspect && <div className="describe-fills" role="group" aria-label={t("elev.describe.quickFills")}>
      <p className="describe-hints-label">{t("elev.describe.quickFills")}</p>
      <div>{ASPECT_IDS.map((id) => <button type="button" key={id} className="describe-chip" disabled={disabled} onClick={() => onAspect?.(id)} data-fill={id}
        aria-pressed={aspect === id}>
        <Icon name={ASPECT_ICONS[id]} size={18} /><span>{t(`companion.about.aspect.${id}`)}</span>
      </button>)}</div>
    </div>}
  </div>;
}
