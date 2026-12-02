import React, { useEffect, useRef, useState } from "react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { useChildCollection } from "../../../../hooks/useChildCollection";
import { api, ApiError, EscalationRequiredError } from "../../../../lib/api";
import { fmtDayV10 } from "../../../../lib/formatDate";
import { clipConsentState, voiceConsentState, VOICE_CONSENT_PURPOSE, type VoiceConsentState } from "../../../practice/speechConsentGate";
import { tryNextKey, turnNotes, type Turn as ClipTurn, type TurnNotes } from "../../../../lib/care/turnAnalysis";
import { barTurns, isClipCoachResponse, lineWords, newChildWords, parentRunOf, type ClipLine, type ClipCoachResponse } from "../../../../lib/care/clipCoachNotes";
import type { LangObservation } from "../../../../growth/vocabAgg";
import { RecordingLine } from "../../../ui/RecordingIndicator";
import { UrgentSupport } from "../../../safety/UrgentSupport";
import AiDisclosureLine from "../../../companion/AiDisclosureLine";
import { TrustPanel } from "../../../ui/TrustPanel";
import { careR2Copy } from "../careR2Copy";

/* H18 — "Your turns, played back" (CAP-Speech): a 2-minute play clip coaches
   the PARENT's turns.
   Guy Rubin, 2 Dec 2026: "Approve child_voice for the clip coach, ship it."
   When the parent taps "Get coaching", the clip goes ONCE to Arbor's EU
   processor (POST /api/speech/clip-coach: voice consent, no training, nothing
   stored) and comes back as the words heard (speaker turns), counts and one
   line about the parent's turns. The line above the button says what leaves
   the phone.
   D7: the recording lives in this page's memory only (never written to
   storage), is dropped as soon as it is written out or counted, and is gone
   when the page closes, always within 24 hours. The notes stay in pencil
   until "Keep these notes" (`talkClips`); Undo follows every keep, discard
   and delete. Revoking voice consent deletes the notes (server/voiceClipPurge
   and the clean-up below).
   Offline fallback: when the server cannot coach (offline, not configured,
   resting, an error), the phone counts the turns and waits itself
   (lib/care/turnAnalysis: times and pitch only, no words). A crisis in the
   transcript (409) shows the helplines and keeps nothing. */

export interface TalkClipDoc {
  id: string;
  at: string;
  durationSec: number;
  turns: ClipTurn[];
  waits: number;
  parentRun: number;
  /** The authored line to try (lib/care/turnAnalysis tryNextKey), for notes counted on the phone. */
  tryKey: string;
  /** Where the notes were made: Arbor's transcript, or this phone's count (absent = phone, older notes). */
  source?: "arbor" | "phone";
  /** Arbor's transcript: who spoke, the words heard, when. */
  transcript?: ClipLine[];
  /** Arbor's one line about the parent's turns. */
  coachingLine?: string;
  addedWords?: number;
  questionRun?: number;
  childWords?: number;
  /** The child's words no earlier kept clip held (a count). */
  newWords?: number;
}

/** The clip as a data URL, read in memory. */
const dataUrlOf = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Decode the clip on this phone. */
async function decode(blob: Blob): Promise<{ data: Float32Array; rate: number } | null> {
  const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    return { data: buf.getChannelData(0).slice(), rate: buf.sampleRate };
  } catch {
    return null;
  } finally {
    void ctx.close();
  }
}

const MAX_SEC = 120;

/** polish 2 Dec (CAP-Speech): a "What you did" line leads with its count, in bold. */
export function countLine(text: string): React.ReactNode {
  const m = /\d+/.exec(text);
  if (!m) return text;
  return [text.slice(0, m.index), <b key="n" className="c2-num">{m[0]}</b>, text.slice(m.index + m[0].length)];
}

/** The child's words in a transcript, once each, in the order heard (the chips; at most 8). */
export function heardWords(lines: readonly ClipLine[], max = 8): string[] {
  const out: string[] = [];
  for (const l of lines) if (l.who === "child") for (const w of lineWords(l.text)) if (!out.includes(w)) out.push(w);
  return out.slice(0, max);
}
/** A kept word's Words-shelf row id: one per clip and word, so keeping twice writes once. */
export const keptWordId = (clipId: string, word: string) => `clipword-${clipId}-${word}`;

export function TurnBar({ turns, label }: { turns: readonly ClipTurn[]; label: string }) {
  const end = Math.max(1, ...turns.map((t) => t.endSec));
  const W = 340;
  return (
    <svg className="c2-turns" viewBox={`0 0 ${W} 56`} role="img" aria-label={label} preserveAspectRatio="none">
      {turns.map((t, i) => {
        const x = (t.startSec / end) * W;
        const w = Math.max(2, ((t.endSec - t.startSec) / end) * W - 2);
        const y = t.who === "parent" ? 6 : t.who === "child" ? 32 : 22;
        const h = t.who === "pause" ? 12 : 18;
        const fill = t.who === "parent" ? "var(--arbor-lav-ink)" : t.who === "child" ? "var(--arbor-green-ink)" : "var(--arbor-rule-strong)";
        return <rect key={i} x={x} y={y} width={w} height={h} rx={4} fill={fill} />;
      })}
    </svg>
  );
}

/** H18 fix: the voice_processing grant also opens Speech Coach's platform
 *  recognizer (speechConsentGate.platformAsrAllowed) and /api/score-utterance,
 *  so it is never one tap: it needs the parent's tick under the full
 *  uses/stores/controls disclosure. Returns whether it granted. */
export async function grantClipConsent(checked: boolean, grant: () => Promise<unknown>): Promise<boolean> {
  if (!checked) return false;
  await grant();
  return true;
}

/** The consent block: the disclosure, the parent's tick, and the one button, disabled until ticked. */
export function ClipConsent({ name, checked, busy, onCheck, onAllow }: { name: string; checked: boolean; busy: boolean; onCheck: (v: boolean) => void; onAllow: () => void }) {
  const { uiLang, t } = useLanguage();
  const c = careR2Copy(uiLang).clip;
  return (
    <div className="flex flex-col gap-2" data-testid="care-clip-consent">
      <p className="c2-small">{c.consent}</p>
      <TrustPanel tone="panel" uses={[...c.consentUses]} stores={[c.consentStores]} controls={[c.consentControls]} />
      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, minHeight: 44, cursor: "pointer" }}>
        <input type="checkbox" checked={checked} onChange={(e) => onCheck(e.target.checked)} style={{ marginTop: 3, width: 20, height: 20, accentColor: "var(--arbor-clay)" }} data-testid="care-clip-consent-tick" />
        <span className="c2-body">{t("prac.speech.voiceConsent.checkbox", { name })}</span>
      </label>
      <button type="button" className="c2-btn fill" style={{ alignSelf: "flex-start" }} disabled={!checked || busy} onClick={onAllow} data-testid="care-clip-allow">{c.allow}</button>
    </div>
  );
}

export default function ClipCoach() {
  const { childProfile, setActiveTab } = useArbor();
  const { uiLang, t } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang).clip;
  const name = (childProfile.name || "").split(" ")[0];
  const clips = useChildCollection<TalkClipDoc>(childProfile.id, "talkClips");
  // CAP-Speech: "Kept words go to the Words shelf" — the parent's own word list (langObs).
  const shelf = useChildCollection<LangObservation>(childProfile.id, "langObs");
  const [consent, setConsent] = useState<VoiceConsentState>("unknown");
  const [consentTick, setConsentTick] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [phase, setPhase] = useState<"idle" | "recording" | "recorded" | "coaching">("idle");
  // B-VOICE-04: the notes stay in pencil until the parent keeps them.
  const [draft, setDraft] = useState<TalkClipDoc | null>(null);
  const [secs, setSecs] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [crisis, setCrisis] = useState(false);
  // Undo after every keep, discard and delete.
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);
  // Voice processing itself is off (no active grant at all), as opposed to a
  // grant from Speech Coach that never covered the clip: only this deletes notes.
  const [voiceOff, setVoiceOff] = useState(false);

  useEffect(() => {
    let live = true;
    api.listConsent(childProfile.id)
      .then((r) => { if (!live) return; setConsent(clipConsentState(r.grants)); setVoiceOff(voiceConsentState(r.grants) === "absent"); })
      .catch(() => { if (live) setConsent("unknown"); });
    return () => { live = false; };
  }, [childProfile.id]);

  // Revoking voice consent deletes the clip notes (B-PROG-08): the consent routes
  // delete them on the server (server/voiceClipPurge); this also clears any left
  // on the device (the local sandbox) once the card sees the grant is gone, and
  // drops a draft still in pencil.
  useEffect(() => {
    if (consent !== "absent") return;
    setDraft(null);
    setUndo(null);
    if (!voiceOff || !clips.loaded || !clips.items.length) return;
    for (const doc of clips.items) void clips.remove(doc.id);
  }, [consent, voiceOff, clips.loaded, clips.items, clips]);

  const dropAudio = () => {
    blobRef.current = null;
    setAudioUrl((u) => { if (u) URL.revokeObjectURL(u); return null; });
  };
  useEffect(() => () => {
    if (timer.current) window.clearInterval(timer.current);
    recRef.current?.stream.getTracks().forEach((t) => t.stop());
    blobRef.current = null;
  }, []);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const stop = () => {
    if (timer.current) { window.clearInterval(timer.current); timer.current = null; }
    if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
  };
  const record = async () => {
    setError(null);
    setNotice(null);
    setCrisis(false);
    setUndo(null);
    dropAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        blobRef.current = blob;
        setAudioUrl(URL.createObjectURL(blob));
        setPhase("recorded");
      };
      recRef.current = rec;
      rec.start();
      setSecs(0);
      setPhase("recording");
      const started = Date.now();
      timer.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - started) / 1000);
        setSecs(s);
        if (s >= MAX_SEC) stop();
      }, 500);
    } catch {
      setError(c.mic);
    }
  };

  /** Arbor's transcript → notes in pencil. */
  const fromArbor = (r: ClipCoachResponse, durationSec: number): TalkClipDoc => {
    const lines = r.turns.map((l) => ({ who: l.who, text: l.text, startSec: l.startSec, endSec: l.endSec }));
    return {
      id: `clip-${Date.now().toString(36)}`, at: new Date().toISOString(), durationSec,
      turns: barTurns(lines), waits: r.counts.waits, parentRun: parentRunOf(lines), tryKey: "keep",
      source: "arbor", transcript: lines, coachingLine: r.coachingLine,
      addedWords: r.counts.addedWords, questionRun: r.counts.questionRun, childWords: r.counts.childWords,
      newWords: newChildWords(lines, clips.items.map((d) => d.transcript ?? [])),
    };
  };
  /** The offline fallback: this phone counts the turns (times and pitch only). */
  const onPhone = async (blob: Blob, durationSec: number): Promise<TalkClipDoc | null> => {
    const pcm = await decode(blob);
    if (!pcm) return null;
    const notes: TurnNotes = turnNotes(pcm.data, pcm.rate);
    if (!notes.turns.length) return null;
    return {
      id: `clip-${Date.now().toString(36)}`, at: new Date().toISOString(), durationSec,
      turns: notes.turns, waits: notes.waits, parentRun: notes.parentRun, tryKey: tryNextKey(notes), source: "phone",
    };
  };
  const coach = async () => {
    const blob = blobRef.current;
    if (!blob) return;
    setPhase("coaching");
    setError(null);
    setNotice(null);
    setCrisis(false);
    const durationSec = Math.max(1, Math.min(MAX_SEC, secs));
    try {
      let doc: TalkClipDoc | null = null;
      try {
        const r = await api.clipCoach({ childId: childProfile.id, audio: { dataUrl: await dataUrlOf(blob) }, durationSec, language: lang, childName: name || undefined });
        if (isClipCoachResponse(r)) doc = fromArbor(r, durationSec);
      } catch (e) {
        if (e instanceof EscalationRequiredError) {
          // A crisis in what was said: the helplines, and nothing is kept.
          dropAudio();
          setCrisis(true);
          setPhase("idle");
          return;
        }
        if (e instanceof ApiError && e.status === 451) { setConsent("absent"); dropAudio(); setPhase("idle"); return; }
        setNotice(e instanceof ApiError && e.status === 429 ? c.resting : c.onPhone);
      }
      if (!doc) {
        setNotice((n) => n ?? c.onPhone);
        doc = await onPhone(blob, durationSec);
      }
      if (!doc) { setError(c.failed); setPhase("recorded"); return; }
      setDraft(doc);
      setUndo(null);
      // The notes are made: the recording is not needed any more.
      dropAudio();
      setPhase("idle");
    } catch (e) {
      void e;
      setError(c.failed);
      setPhase("recorded");
    }
  };
  const allow = async () => {
    setConsentBusy(true);
    setError(null);
    try {
      if (await grantClipConsent(consentTick, () => api.grantConsent({ childId: childProfile.id, purpose: VOICE_CONSENT_PURPOSE, clipCoach: true }))) { setConsent("granted"); setVoiceOff(false); }
    } catch {
      setError(t("prac.speech.voiceConsent.error"));
    } finally {
      setConsentBusy(false);
    }
  };

  const keep = async () => {
    if (!draft) return;
    const doc = draft;
    await clips.upsert(doc);
    setDraft(null);
    setNotice(null);
    setUndo({ label: c.kept, run: () => { void clips.remove(doc.id); setDraft(doc); setUndo(null); } });
  };
  const discard = () => {
    if (!draft) return;
    const doc = draft;
    setDraft(null);
    setNotice(null);
    setUndo({ label: c.notKept, run: () => { setDraft(doc); setUndo(null); } });
  };
  const remove = (doc: TalkClipDoc) => {
    void clips.remove(doc.id);
    setUndo({ label: c.removed, run: () => { void clips.upsert(doc); setUndo(null); } });
  };

  const last = draft ?? [...clips.items].sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  const counts = last ? { you: last.turns.filter((t) => t.who === "parent").length, child: last.turns.filter((t) => t.who === "child").length } : { you: 0, child: 0 };
  const tryLine = !last ? "" : last.source === "arbor" && last.coachingLine
    ? last.coachingLine
    : c.tryLines[(last.tryKey in c.tryLines ? last.tryKey : "keep") as keyof typeof c.tryLines];
  const words = careR2Copy(uiLang).words;
  const shelfLang = (childProfile as { languages?: string[] }).languages?.[0] || (lang === "he" ? "Hebrew" : "English");
  const keptIds = new Set(shelf.items.map((o) => o.id));
  const toggleWord = (clipId: string, word: string) => {
    const id = keptWordId(clipId, word);
    if (keptIds.has(id)) void shelf.remove(id);
    else void shelf.upsert({ id, timestamp: new Date().toISOString(), language: shelfLang, phrase: word.slice(0, 120) });
  };
  const speaker = (who: ClipLine["who"]) => (who === "parent" ? c.you : who === "child" ? c.child(name) : c.other);

  return (
    <section className="c2-card" aria-labelledby="c2-clip-t" data-testid="care-clip-coach">
      <span className="c2-small">{c.kicker(name)}</span>
      <h3 id="c2-clip-t" className="c2-t">{c.title}</h3>
      <p className="c2-body">{c.intro(name)}</p>
      {consent === "absent" ? (
        <ClipConsent name={name} checked={consentTick} busy={consentBusy} onCheck={setConsentTick} onAllow={() => void allow()} />
      ) : phase === "recording" ? (
        <div className="c2-row">
          <RecordingLine label={c.recordingWord} testId="care-clip-recording" />
          <button type="button" className="c2-btn fill" onClick={stop} data-testid="care-clip-stop">{c.stop}</button>
        </div>
      ) : phase === "recorded" || phase === "coaching" ? (
        <>
          {audioUrl && <audio controls src={audioUrl} style={{ maxWidth: "100%" }} />}
          <p className="c2-small" data-testid="care-clip-leaves">{c.leaves}</p>
          <div className="c2-row">
            <button type="button" className="c2-btn fill" disabled={phase === "coaching"} onClick={() => void coach()} data-testid="care-clip-coach-go">{phase === "coaching" ? c.coaching : c.coach}</button>
            <button type="button" className="c2-btn line" disabled={phase === "coaching"} onClick={() => { dropAudio(); setPhase("idle"); }}>{c.again}</button>
          </div>
          <AiDisclosureLine language={lang} />
        </>
      ) : (
        <div className="c2-row">
          <button type="button" className={`c2-btn ${last ? "line" : "fill"}`} disabled={consent === "unknown" || !!draft} onClick={() => void record()} data-testid="care-clip-record">{last ? c.again : c.record}</button>
        </div>
      )}
      {error && <p role="alert" className="c2-small">{error}</p>}
      {crisis && <UrgentSupport testId="care-clip-urgent-support" requestLang={lang} lead={c.crisisLead} onSafety={() => setActiveTab("safety")} />}
      {notice && <p className="c2-small" role="status" data-testid="care-clip-notice">{notice}</p>}
      {last && !crisis && (
        <div className="flex flex-col gap-2" data-testid="care-clip-notes" data-source={last.source ?? "phone"}>
          <span className="c2-small">{c.lastNotes(fmtDayV10(last.at, lang))}</span>
          <TurnBar turns={last.turns} label={c.barLabel(counts.you, counts.child, last.waits)} />
          <div className="c2-legend" aria-hidden="true">
            <span><i style={{ background: "var(--arbor-lav-ink)" }} />{c.you}</span>
            <span><i style={{ background: "var(--arbor-green-ink)" }} />{c.child(name)}</span>
            <span><i style={{ background: "var(--arbor-rule-strong)" }} />{c.waited}</span>
          </div>
          {/* CAP-Speech (polish 2 Dec): "What you did" is a card; each line leads with its count in bold. */}
          <div className="c2-clip-card" data-testid="care-clip-did">
            <h4 className="c2-hd c2-clip-hd did"><i aria-hidden="true" />{c.did}</h4>
            <ul className="c2-did">
              <li>{countLine(c.waits(last.waits))}</li>
              {last.source === "arbor" && <li>{countLine(c.added(last.addedWords ?? 0))}</li>}
              {last.source === "arbor" && (last.questionRun ?? 0) >= 2 && <li>{countLine(c.questions(last.questionRun ?? 0))}</li>}
              <li>{countLine(c.turnsLine(counts.you, counts.child))}</li>
              {last.source !== "arbor" && last.parentRun >= 3 && <li>{countLine(c.run(last.parentRun))}</li>}
            </ul>
          </div>
          {/* CAP-Speech: "Try next time" sits in the lavender panel, plain body text. */}
          <div className="c2-clip-try">
            <h4 className="c2-hd c2-clip-hd try"><i aria-hidden="true" />{c.tryHead}</h4>
            <p className="c2-body" dir="auto" data-testid="care-clip-try">{tryLine}</p>
          </div>
          {last.source === "arbor" && last.transcript?.length ? (
            <div className="c2-clip-card" data-testid="care-clip-heard">
              <h4 className="c2-hd c2-clip-hd heard"><i aria-hidden="true" />{c.heardHead}</h4>
              {/* CAP-Speech: the child's words as chips; the parent decides what is theirs, and a kept word goes to the Words shelf. */}
              <div className="c2-wchips" role="group" aria-label={c.heardHead}>
                {heardWords(last.transcript).map((w) => {
                  const kept = keptIds.has(keptWordId(last.id, w));
                  return (
                    <span key={w} className={`c2-wd${kept ? " kept" : ""}`} data-testid="care-clip-word">
                      <span dir="auto">{w}</span>
                      <button type="button" aria-pressed={kept} aria-label={kept ? words.unkeepLabel(w) : words.keepLabel(w, name)} onClick={() => toggleWord(last.id, w)} data-testid="care-clip-word-keep"><span className="p">{kept ? words.kept : words.mine(name)}</span></button>
                    </span>
                  );
                })}
              </div>
              <p className="c2-small">{words.note(name)}</p>
              <details className="c2-said">
                <summary>{words.whoSaid}</summary>
                <ol className="c2-heard" data-testid="care-clip-transcript">
                  {last.transcript.map((l, i) => (
                    <li key={i} className={`c2-heard-line ${l.who}`}><b>{speaker(l.who)}</b><span dir="auto">{l.text}</span></li>
                  ))}
                </ol>
              </details>
              <p className="c2-small">{c.childWords(name, last.childWords ?? 0, last.newWords ?? 0)}</p>
              {draft && <p className="c2-small">{c.heardNote}</p>}
            </div>
          ) : null}
          {draft ? (
            <div className="c2-row">
              <span className="c2-chip previewed">{c.pencil}</span>
              <button type="button" className="c2-btn fill" onClick={() => void keep()} data-testid="care-clip-keep">{c.keep}</button>
              <button type="button" className="c2-btn line" onClick={discard} data-testid="care-clip-discard">{c.discard}</button>
            </div>
          ) : (
            <button type="button" className="c2-link" onClick={() => remove(last)} data-testid="care-clip-remove">{c.remove}</button>
          )}
        </div>
      )}
      {undo && (
        <div className="c2-row" role="status" data-testid="care-clip-undo">
          <span className="c2-small">{undo.label}</span>
          <button type="button" className="c2-link" onClick={undo.run} data-testid="care-clip-undo-btn">{c.undo}</button>
        </div>
      )}
      <p className="c2-small">{c.privacy}</p>
    </section>
  );
}
