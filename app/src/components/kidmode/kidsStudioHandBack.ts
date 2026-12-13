/**
 * KS-09 KS-11 — "Parent handback: back to the quiet register", the pure half.
 *
 * On exit the recap (KidExitRecap) offers ONE card: how long the child played (active minutes from
 * the sitting's clock), how many places they opened, how many things they made and kept (read
 * back from the child's own store), a preview of one kept creation, then Keep in Moments / Share /
 * Not now and the counts-only footnote.
 *
 * FIREWALL (binding): three counts and nothing else. No per-game result, no correctness, no
 * score, no band, no trend, no colour that means good or bad (ruling G10). Nothing is written
 * until the parent taps Keep (one Moment) and nothing leaves the device until the parent sends
 * the Share draft themselves (Level 3: the OS share sheet or the clipboard, never an auto-send).
 *
 * The pending card lives in memory only (no write, no network).
 */
import type { FamilyIdeaId } from "./studioFamilyIdea";
import { useSyncExternalStore } from "react";
import type { StudioCreation } from "./studioV2/studioCreations";

export interface KidsStudioHandBack {
  /** The exact account+child scope at exit; ephemeral, never written or shared. */
  scope: string;
  /** Optional adult choice. Never part of saved or shared counts. */
  familyIdea?: FamilyIdeaId;
  childId: string;
  /** First name ("" when unknown). */
  name: string;
  gender?: string;
  minutes: number;
  places: number;
  /** Things made in this sitting and read back as kept. */
  made: number;
  /** One kept creation to preview (only when the child kept one). */
  creation: StudioCreation | null;
  /** The ledger's own parent line (rounds, stories, a finished book's ask-after), if any. */
  ledgerLine: string | null;
}

/** Worth a card: a timed sitting from the sheet, or anything at all opened, made or counted. */
export function handBackWorthShowing(input: { timed: boolean; places: number; made: number; ledgerLine: string | null }): boolean {
  return input.timed || input.places > 0 || input.made > 0 || !!input.ledgerLine;
}

/** Kinds made in this sitting: a kind that was not kept at the start, or whose kept content changed. */
export function madeSince(before: ReadonlyMap<string, string>, after: readonly { creation: StudioCreation }[]): StudioCreation[] {
  return after.filter(({ creation }) => before.get(creation.kind) !== JSON.stringify(creation)).map(({ creation }) => creation);
}

/** A card offered under one account/child never shows under another (unknown auth fails shut). */
export function studioHandBackMatchesScope(card: KidsStudioHandBack | null, liveScope: string | null): boolean {
  return !!card && !!liveScope && card.scope === liveScope;
}

let pending: KidsStudioHandBack | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function offerKidsStudioHandBack(card: KidsStudioHandBack): void {
  pending = card;
  emit();
}

export function dismissKidsStudioHandBack(): void {
  pending = null;
  emit();
}

export function useKidsStudioHandBack(): KidsStudioHandBack | null {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    () => pending,
    () => null,
  );
}
