/** The book shares Kids Studio's sample bank and audio bus. Only the small
 *  set of local effects named by this edition is decoded. Nothing autoplays. */
import { useCallback, useEffect, useRef } from "react";
import { createKidSoundBank, type KidSoundBank } from "../kidmode/audio/kidSoundBank";
import { STUDIO3_SFX_BASE } from "../kidmode/studioV2/studio3/studio3Sfx";
import { allBookPages, bookChoices } from "../../lib/library/bookShape";
import type { AnyBook, BookLang } from "../../lib/library/types";

export const REVEAL_NOTE = "marimba-c5";

/** A gesture may play a short phrase. Keep existing repair voice URLs on
 *  their own channel. The bank only accepts IDs in the shipped manifest. */
export function bookNotes(sound?: string): string[] {
  return sound && /^[a-z0-9-]+(?: [a-z0-9-]+){0,3}$/.test(sound) ? sound.split(" ") : [];
}

export function bookSamples(book: AnyBook): string[] {
  const sounds = bookChoices(book).flatMap((choice) => bookNotes(choice.sound));
  for (const page of allBookPages(book)) {
    for (const item of page.repair?.items ?? []) sounds.push(...bookNotes(item.sound));
    for (const state of page.artStates ?? []) sounds.push(...bookNotes(state.sound ?? (state.waitForTap ? REVEAL_NOTE : undefined)));
  }
  return [...new Set(sounds)];
}

/** Cut the previous gesture, including any notes still on the clock. The
 *  bank also stops on a child switch, mute, a hidden tab or disposal. */
export function playBookNotes(bank: KidSoundBank | null, sound: string | undefined, gain: number): boolean {
  if (!bank) return false;
  bank.stopNotes?.();
  const notes = bookNotes(sound);
  if (!notes.length || !notes.every((note) => bank.has(note))) return false;
  bank.unlock();
  const start = bank.audioTime?.(true);
  if (start == null) return false;
  return notes.every((note, i) => bank.play(note, {
    part: "book", pitched: true, at: start + i * 0.24, gain,
  }));
}

export function useBookFoley(book: AnyBook, lang: BookLang, page: string, muted: boolean, gain: number) {
  const bank = useRef<KidSoundBank | null>(null);
  useEffect(() => {
    if (muted) return;
    const foley = bookSamples(book);
    if (!foley.length) return;
    const channel = createKidSoundBank({ base: STUDIO3_SFX_BASE, lang, foley });
    bank.current = channel;
    void channel.load();
    return () => {
      channel.dispose();
      bank.current = null;
    };
  }, [book, lang, muted]);
  useEffect(() => { bank.current?.stopNotes?.(); }, [page]);
  return useCallback((sound?: string, underVoice = false) =>
    !muted && playBookNotes(bank.current, sound, gain * (underVoice ? 0.22 : 0.68)), [muted, gain]);
}
