/**
 * useNarration — B-BOOK-04/12: plays a page's pre-rendered narration FILE on
 * page show (RULINGS BR8: whole-page files with the child's name inside;
 * reading never calls a voice service). No file, a missing file, Sound off, no
 * user gesture yet, or a hidden tab = silence, never an error.
 *
 * - ONE reused HTMLAudioElement per channel (kidVoicePlayer: "page" for the
 *   narration, "clip" for a tap's one-off), blessed by the child's first tap
 *   so an iPhone plays every later page without a gesture of its own (10 Oct:
 *   a fresh `new Audio()` per page was refused on iOS Safari and the book was
 *   silent there). A page change pauses the channel and detaches its handlers.
 * - A file is tried as `.mp3`, then as `.wav` (a performed reading set may be
 *   delivered as WAV); retrying after a connection loss is always possible.
 * - `settled` turns true when the narration ends, fails, or never starts.
 * - `heard`: audio actually started on this page show (else the page is
 *   SILENT: the art states use their silent timings). `heard` is keyed by
 *   `showKey`, so a page never sees the previous page's value.
 * - `onClock` (v3, the art-state cues): called with the file's position and
 *   duration on every time update, and once with `ended: true`.
 * - `playClip(src)` plays a short one-off (a choice label, a repair line, a
 *   prompt, the cover title) under the same Sound rule, pausing the page
 *   narration; a page part that starts while a clip plays waits for its end.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { pageHasUserGesture } from "../kidmode/audio/kidAudio";
import { kidVoiceElement } from "../../lib/kidVoicePlayer";
import stockPhrases from "../../lib/library/stockPhrases.json";
import type { NarrationClock } from "../../lib/library/bookArtStates";

const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

/** The URLs to try for a narration file: the file, then its `.wav` twin. */
export function narrationCandidates(src: string): string[] {
  const out = [src];
  if (/\.mp3$/.test(src)) out.push(src.replace(/\.mp3$/, ".wav"));
  return out;
}

/** Set an element's speed so it holds across its next load. */
export function setRate(a: HTMLAudioElement, rate: number): void {
  try {
    a.defaultPlaybackRate = rate;
    a.playbackRate = rate;
  } catch {
    /* an element without rate control plays at its own speed */
  }
}

export interface NarrationState {
  /** The page narration finished, failed, or never started. */
  settled: boolean;
  /** Audio is playing now. */
  playing: boolean;
  /** Audio started on this page show. */
  heard: boolean;
  replay: () => void;
  replayPhrase: () => void;
  hasPhrases: boolean;
  playClip: (src: string | null | undefined) => void;
}

/** At a phrase boundary leave a short grace period for the reaction tap. */
export function phraseStart(starts: readonly number[], seconds: number): number {
  return starts.reduce((at, cue) => cue >= 0 && cue <= seconds - 0.3 && cue > at ? cue : at, 0);
}

export function useNarration(
  src: string | null,
  opts: { showKey: string; muted: boolean; enabled: boolean; onClock?: (c: NarrationClock) => void; rate?: number },
): NarrationState {
  const { showKey, muted, enabled } = opts;
  // B-BOOK-45: bedtime reads at 0.92x. The channel element is shared, so every
  // play sets its rate (a new src resets playbackRate to defaultPlaybackRate).
  const rate = opts.rate && Number.isFinite(opts.rate) && opts.rate > 0 ? opts.rate : 1;
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const onClock = useRef(opts.onClock);
  onClock.current = opts.onClock;
  const stopPage = useRef<() => void>(() => {});
  const stopClip = useRef<() => void>(() => {});
  const clipDone = useRef<(() => void) | null>(null);
  const clipActive = useRef(false);
  const starts = src && Object.prototype.hasOwnProperty.call(stockPhrases, src)
    ? (stockPhrases as Record<string, number[]>)[src] : [];
  const seek = useRef<{ key: string; seconds: number } | null>(null);
  const position = useRef(0);
  const [attempt, retry] = useState(0);
  const [settled, setSettled] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [heardFor, setHeardFor] = useState<string | null>(null);

  useEffect(() => {
    setSettled(false);
    setPlaying(false);
    setHeardFor(null);
    const target = seek.current?.key === showKey ? seek.current.seconds : 0;
    seek.current = null;
    position.current = target;
    const channel = kidVoiceElement("page");
    if (!enabled || !src || muted || !pageHasUserGesture() || hidden() || !channel) {
      setSettled(true);
      return;
    }
    const urls = narrationCandidates(src);
    let revision = 0;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const finish = (unmount = false) => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      clipDone.current = null;
      channel.onended = channel.onerror = channel.ontimeupdate = null;
      channel.pause();
      if (!unmount) {
        setSettled(true);
        setPlaying(false);
      }
    };
    stopPage.current = finish;
    const clock = (a: HTMLAudioElement, ended: boolean) =>
      onClock.current?.({ positionMs: a.currentTime * 1000, durationMs: Number.isFinite(a.duration) ? a.duration * 1000 : NaN, ended });
    const play = (i: number) => {
      if (!active) return;
      if (i >= urls.length || hidden()) return finish();
      const a = channel;
      const run = ++revision;
      const current = () => active && revision === run;
      const watch = () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(), 9000);
      };
      const next = () => { if (current()) play(i + 1); };
      a.src = urls[i];
      setRate(a, rateRef.current);
      if (target > 0) {
        try { a.currentTime = target; } catch { /* No seeking support. Replay the page. */ }
      }
      a.onended = () => {
        if (!current()) return;
        position.current = a.currentTime;
        clock(a, true);
        finish();
      };
      a.onerror = next;
      a.ontimeupdate = () => {
        if (!current()) return;
        watch();
        position.current = a.currentTime;
        clock(a, false);
      };
      watch();
      a.play().then(() => {
        if (!current()) return;
        setPlaying(true);
        setHeardFor(showKey);
      }).catch((e: unknown) => {
        if (!current()) return;
        if ((e as { name?: string } | null)?.name === "NotAllowedError") finish();
        else next();
      });
    };
    // A selected label or the last repair line may finish before the next page.
    if (clipActive.current) {
      clipDone.current = () => { clipDone.current = null; play(0); };
    } else play(0);
    return () => { finish(true); stopPage.current = () => {}; };
  }, [src, showKey, muted, enabled, attempt]);

  const playClip = useCallback((clip: string | null | undefined) => {
    if (!enabled || muted || hidden()) return;
    stopPage.current();
    stopClip.current();
    if (!clip) return;
    const a = kidVoiceElement("clip");
    if (!a) return;
    const urls = narrationCandidates(clip);
    let revision = 0;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    clipActive.current = true;
    const done = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      a.onerror = a.onended = null;
      a.pause();
      clipActive.current = false;
      clipDone.current?.();
    };
    stopClip.current = done;
    const tryAt = (i: number) => {
      if (!active) return;
      if (i >= urls.length || hidden()) return done();
      const run = ++revision;
      const next = () => { if (active && run === revision) tryAt(i + 1); };
      a.src = urls[i];
      setRate(a, rateRef.current);
      a.onerror = next;
      a.onended = done;
      a.play().catch(next);
    };
    timer = setTimeout(done, 10000);
    tryAt(0);
  }, [muted, enabled]);

  const stop = useCallback(() => {
    stopPage.current();
    stopClip.current();
  }, []);
  const replayPhrase = () => {
    seek.current = { key: showKey, seconds: phraseStart(starts, position.current) };
    stop();
    retry(n => n + 1);
  };
  const replay = useCallback(() => {
    seek.current = null;
    stop();
    retry(n => n + 1);
  }, [stop]);
  useEffect(() => {
    if (muted || !enabled) stop();
  }, [muted, enabled, stop]);
  useEffect(() => {
    const onVisibility = () => { if (hidden()) stop(); };
    globalThis.document?.addEventListener?.("visibilitychange", onVisibility);
    globalThis.window?.addEventListener?.("pagehide", stop);
    return () => {
      globalThis.document?.removeEventListener?.("visibilitychange", onVisibility);
      globalThis.window?.removeEventListener?.("pagehide", stop);
      clipDone.current = null;
      stopClip.current();
    };
  }, [stop]);

  return { settled, playing, heard: heardFor === showKey, playClip, replay, replayPhrase, hasPhrases: starts.length > 1 };
}
