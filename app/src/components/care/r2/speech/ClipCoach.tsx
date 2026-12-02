import React, { useEffect, useRef, useState } from "react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { useChildCollection } from "../../../../hooks/useChildCollection";
import { api } from "../../../../lib/api";
import { fmtDayV10 } from "../../../../lib/formatDate";
import { voiceConsentState, VOICE_CONSENT_PURPOSE, type VoiceConsentState } from "../../../practice/speechConsentGate";
import { tryNextKey, turnNotes, type Turn as ClipTurn, type TurnNotes } from "../../../../lib/care/turnAnalysis";
import { RecordingLine } from "../../../ui/RecordingIndicator";
import { TrustPanel } from "../../../ui/TrustPanel";
import { careR2Copy } from "../careR2Copy";

/* H18 — "Your turns, played back" (CAP-Speech): a 2-minute play clip coaches
   the PARENT's turns.
   D7: the clip stays on the phone. The recording lives in this page's memory
   only (never written to storage, never uploaded; gone when the page closes,
   always within 24 hours, and dropped as soon as it is read). The turns,
   waits and the one line to try are worked out ON THIS PHONE
   (lib/care/turnAnalysis: times and voice pitch only), so nothing is sent to
   any provider and nothing can train a model; the processor policy of 24 Nov
   sends no child voice anywhere. The line to try is authored from the
   parent's own counts — never a sentence about the child, so there is no
   generated child-describing output to fail. What is kept is the notes
   (`talkClips`). Revoking voice consent deletes them. */

export interface TalkClipDoc {
  id: string;
  at: string;
  durationSec: number;
  turns: ClipTurn[];
  waits: number;
  parentRun: number;
  /** The authored line to try (lib/care/turnAnalysis tryNextKey). */
  tryKey: string;
}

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
  const { childProfile } = useArbor();
  const { uiLang, t } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang).clip;
  const name = (childProfile.name || "").split(" ")[0];
  const clips = useChildCollection<TalkClipDoc>(childProfile.id, "talkClips");
  const [consent, setConsent] = useState<VoiceConsentState>("unknown");
  const [consentTick, setConsentTick] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [phase, setPhase] = useState<"idle" | "recording" | "recorded" | "coaching">("idle");
  // B-VOICE-04: the notes stay in pencil until the parent keeps them.
  const [draft, setDraft] = useState<TalkClipDoc | null>(null);
  const [secs, setSecs] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    let live = true;
    api.listConsent(childProfile.id)
      .then((r) => { if (live) setConsent(voiceConsentState(r.grants)); })
      .catch(() => { if (live) setConsent("unknown"); });
    return () => { live = false; };
  }, [childProfile.id]);

  // Revoking voice consent deletes the clip notes (B-PROG-08): the consent routes
  // delete them on the server (server/voiceClipPurge); this also clears any left
  // on the device (the local sandbox) once the card sees the grant is gone.
  useEffect(() => {
    if (consent !== "absent" || !clips.loaded || !clips.items.length) return;
    for (const doc of clips.items) void clips.remove(doc.id);
  }, [consent, clips.loaded, clips.items, clips]);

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
  const coach = async () => {
    const blob = blobRef.current;
    if (!blob) return;
    setPhase("coaching");
    setError(null);
    try {
      const pcm = await decode(blob);
      if (!pcm) { setError(c.failed); setPhase("recorded"); return; }
      const notes: TurnNotes = turnNotes(pcm.data, pcm.rate);
      if (!notes.turns.length) { setError(c.failed); setPhase("recorded"); return; }
      const doc: TalkClipDoc = {
        id: `clip-${Date.now().toString(36)}`, at: new Date().toISOString(), durationSec: Math.min(MAX_SEC, secs),
        turns: notes.turns, waits: notes.waits, parentRun: notes.parentRun, tryKey: tryNextKey(notes),
      };
      setDraft(doc);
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
      if (await grantClipConsent(consentTick, () => api.grantConsent({ childId: childProfile.id, purpose: VOICE_CONSENT_PURPOSE }))) setConsent("granted");
    } catch {
      setError(t("prac.speech.voiceConsent.error"));
    } finally {
      setConsentBusy(false);
    }
  };

  const keep = async () => { if (!draft) return; await clips.upsert(draft); setDraft(null); };
  const last = draft ?? [...clips.items].sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  const counts = last ? { you: last.turns.filter((t) => t.who === "parent").length, child: last.turns.filter((t) => t.who === "child").length } : { you: 0, child: 0 };
  const tryLine = last ? c.tryLines[(last.tryKey in c.tryLines ? last.tryKey : "keep") as keyof typeof c.tryLines] : "";

  return (
    <section className="c2-card" aria-labelledby="c2-clip-t" data-testid="care-clip-coach">
      <span className="c2-small">{c.kicker(name)}</span>
      <h3 id="c2-clip-t" className="c2-t">{c.title}</h3>
      <p className="c2-body">{c.intro(name)}</p>
      {consent === "absent" ? (
        <ClipConsent name={name} checked={consentTick} busy={consentBusy} onCheck={setConsentTick} onAllow={() => void allow()} />
      ) : (
        <div className="c2-row">
          {phase === "recording" ? (
            <>
              <RecordingLine label={c.recordingWord} testId="care-clip-recording" />
              <button type="button" className="c2-btn fill" onClick={stop} data-testid="care-clip-stop">{c.stop}</button>
            </>
          ) : phase === "recorded" || phase === "coaching" ? (
            <>
              {audioUrl && <audio controls src={audioUrl} style={{ maxWidth: "100%" }} />}
              <button type="button" className="c2-btn fill" disabled={phase === "coaching"} onClick={() => void coach()} data-testid="care-clip-coach-go">{phase === "coaching" ? c.coaching : c.coach}</button>
              <button type="button" className="c2-btn line" disabled={phase === "coaching"} onClick={() => { dropAudio(); setPhase("idle"); }}>{c.again}</button>
            </>
          ) : (
            <button type="button" className={`c2-btn ${last ? "line" : "fill"}`} disabled={consent === "unknown" || !!draft} onClick={() => void record()} data-testid="care-clip-record">{last ? c.again : c.record}</button>
          )}
        </div>
      )}
      {error && <p role="alert" className="c2-small">{error}</p>}
      {last && (
        <div className="flex flex-col gap-2" data-testid="care-clip-notes">
          <span className="c2-small">{c.lastNotes(fmtDayV10(last.at, lang))}</span>
          <div className="c2-legend" aria-hidden="true">
            <span><i style={{ background: "var(--arbor-lav-ink)" }} />{c.you}</span>
            <span><i style={{ background: "var(--arbor-green-ink)" }} />{c.child(name)}</span>
            <span><i style={{ background: "var(--arbor-rule-strong)" }} />{c.waited}</span>
          </div>
          <TurnBar turns={last.turns} label={c.barLabel(counts.you, counts.child, last.waits)} />
          <h4 className="c2-hd"><i aria-hidden="true" />{c.did}</h4>
          <ul className="flex flex-col gap-1 c2-body" style={{ margin: 0, paddingInlineStart: 18 }}>
            <li>{c.turnsLine(counts.you, counts.child)}</li>
            <li>{c.waits(last.waits)}</li>
            {last.parentRun >= 3 && <li>{c.run(last.parentRun)}</li>}
          </ul>
          <h4 className="c2-hd"><i aria-hidden="true" />{c.tryHead}</h4>
          <p className="c2-say" dir="auto">{tryLine}</p>
          {draft ? (
            <div className="c2-row">
              <span className="c2-chip previewed">{c.pencil}</span>
              <button type="button" className="c2-btn fill" onClick={() => void keep()} data-testid="care-clip-keep">{c.keep}</button>
              <button type="button" className="c2-btn line" onClick={() => setDraft(null)} data-testid="care-clip-discard">{c.discard}</button>
            </div>
          ) : (
            <button type="button" className="c2-link" onClick={() => void clips.remove(last.id)} data-testid="care-clip-remove">{c.remove}</button>
          )}
        </div>
      )}
      <p className="c2-small">{c.privacy}</p>
    </section>
  );
}
