import { useSyncExternalStore } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useChildCollection } from '../../../hooks/useChildCollection';
import { kidStoreAccess } from '../rewards/kidStoreAccess';
import { CORNER_OBJECTS, type CornerLayout } from './games/gameRules';
import type { NoteId } from './games/adventures/adventureRules';
import { validDance, type MoveId } from './games/adventures/heroBandRules';
import { validBowl, type BowlCreation } from './games/makers/mendBowl/mendBowlRules';
import { validTextile, type TextileCreation } from './games/makers/stitchGarden/stitchGardenRules';
import { validBottle, type BottleCreation } from './games/makers/bottleLab/bottleLabRules';
import type { StudioActivityId } from './studioCatalog';

export type StudioCreation =
  | { kind: 'corner'; layout: CornerLayout; light: 'day' | 'evening' | 'night'; scene: 'treehouse' | 'garden' | 'sky' }
  | { kind: 'melody'; notes: NoteId[]; tempo: number }
  | { kind: 'dance'; moves: (MoveId | null)[]; tempo: number }
  | BowlCreation
  | TextileCreation
  | BottleCreation;
/** "Open and remix": the activity that made each kind (one saved doc per kind). */
export const CREATION_ACTIVITY: Record<StudioCreation['kind'], StudioActivityId> = { corner: 'calm-builder', melody: 'rhythm-garden', dance: 'rhythm-garden', bowl: 'mend-bowl', textile: 'stitch-garden', bottle: 'bottle-lab' };
export interface SavedStudioCreation { id: string; ownerId: string; childId: string; creation: StudioCreation }
/** Only bounded toy choices are saved. No portrait, photo, feeling, recording,
 * free text, ability score or interaction history is part of this contract. */
export function validStudioCreation(value: unknown): value is StudioCreation {
  if (!value || typeof value !== 'object') return false;
  const v = value as StudioCreation;
  if (v.kind === 'dance') return validDance(v.moves, v.tempo);
  if (v.kind === 'bowl') return validBowl(v);
  if (v.kind === 'textile') return validTextile(v);
  if (v.kind === 'bottle') return validBottle(v);
  if (v.kind === 'melody') return Array.isArray(v.notes) && v.notes.length > 0 && v.notes.length <= 8 && v.notes.every(n => [0, 1, 2].includes(n)) && [500, 760, 1000].includes(v.tempo);
  if (v.kind !== 'corner' || !['day', 'evening', 'night'].includes(v.light) || !['treehouse', 'garden', 'sky'].includes(v.scene) || !Array.isArray(v.layout) || v.layout.length !== 6) return false;
  const objects = v.layout.filter(v => v !== null);
  return objects.length > 0 && new Set(objects).size === objects.length && objects.every(v => CORNER_OBJECTS.includes(v));
}
export function creationForScope(row: SavedStudioCreation, ownerId: string, childId: string): boolean {
  return row?.ownerId === ownerId && row.childId === childId && row.id === row.creation?.kind && validStudioCreation(row.creation);
}
export function useStudioCreations(childId: string) {
  const { user } = useAuth();
  const ownerId = user?.uid ?? 'local';
  const store = useChildCollection<SavedStudioCreation>(childId, 'studioCreations');
  const items = store.items.filter(item => creationForScope(item, ownerId, childId));
  return {
    items, loaded: store.loaded, error: store.error, isCurrent: store.isCurrent,
    async save(creation: StudioCreation) {
      if (!validStudioCreation(creation) || !store.loaded || store.error || !store.isCurrent()) throw new Error('Creation is not ready to save');
      const clean: StudioCreation = creation.kind === 'dance' ? { kind: 'dance', moves: [...creation.moves], tempo: creation.tempo } : creation.kind === 'melody'
        ? { kind: 'melody', notes: [...creation.notes], tempo: creation.tempo }
        : creation.kind === 'bowl' ? { kind: 'bowl', glaze: creation.glaze, pattern: creation.pattern, seams: [...creation.seams] }
        : creation.kind === 'textile' ? { kind: 'textile', cloth: creation.cloth, motifs: creation.motifs.map(({ flower, cell, thread }) => ({ flower, cell, thread })) }
        : creation.kind === 'bottle' ? { kind: 'bottle', shape: creation.shape, tint: creation.tint, finish: creation.finish, stickers: creation.stickers.map(({ art, slot }) => ({ art, slot })) }
        : { kind: 'corner', layout: [...creation.layout], light: creation.light, scene: creation.scene };
      // A Firestore offline queue or four-second timeout is not a saved receipt.
      // Keep the deterministic per-kind ID retryable until the server confirms.
      // Sandbox mode still acknowledges only after localStorage persisted.
      const key = saveKey(childId, clean.kind);
      setKindSave(key, 'saving');
      try {
        await store.upsert({ id: clean.kind, ownerId, childId, creation: clean }, { requireAcknowledgement: true });
        setKindSave(key, null);
      } catch (err) {
        setKindSave(key, 'failed');
        throw err;
      }
    },
  };
}

/** KS3 Stream G (BP H6): the creations the valley home may offer to continue. Read-only, no new
 *  saved kind. A row counts only once it is read back as acknowledged: the listener tracks write
 *  metadata (a snapshot holding a pending local write is not confirmed), a listener error or a
 *  stale scope shows nothing, and every row passes the same scope/shape guard as the collection. */
export function useConfirmedStudioCreations(childId: string) {
  const { user } = useAuth();
  const ownerId = user?.uid ?? 'local';
  const store = useChildCollection<SavedStudioCreation>(childId, 'studioCreations', { trackConfirmation: true, acceptCachedNoPendingWrites: true });
  // The souvenirs' access rule (kidStoreAccess): with Firebase configured, only a real signed-in
  // owner on the remote store; a signed-out or sandbox visitor sees nothing.
  const canAccess = kidStoreAccess(user?.uid, store.remote);
  const confirmed = canAccess && store.loaded && store.confirmed && !store.error && store.isCurrent();
  return { loaded: store.loaded, items: confirmed ? store.items.filter(item => creationForScope(item, ownerId, childId)) : [] };
}

/** KS-09: each creation's own save state on this device, so a chip speaks for ITS card, not the
 *  whole shelf. A kind is "saving" while its write waits for the store's acknowledgement and
 *  "failed" when that write was refused (the creation stays in its maker); otherwise it has none. */
type KindSave = 'saving' | 'failed';
const kindSaves = new Map<string, KindSave>();
let kindSavesTick = 0;
const kindSaveListeners = new Set<() => void>();
const saveKey = (childId: string, kind: string) => `${childId}\u0000${kind}`;
function setKindSave(key: string, state: KindSave | null): void {
  if (state) kindSaves.set(key, state); else kindSaves.delete(key);
  kindSavesTick += 1;
  kindSaveListeners.forEach((fn) => fn());
}
function subscribeKindSaves(fn: () => void): () => void { kindSaveListeners.add(fn); return () => { kindSaveListeners.delete(fn); }; }
/** Test seam: forget every per-kind save state. */
export function resetStudioCreationSaves(): void { kindSaves.clear(); kindSavesTick += 1; kindSaveListeners.forEach((fn) => fn()); }

export type StudioCreationSave = 'saved' | 'saving' | 'failed';
/** Pure: one card's chip. Its own write wins; else the store says it (failed on an error, saved once
 *  read back). A pending write of ANOTHER kind does not turn this card back to "Saving…". */
export function creationSaveState(own: KindSave | undefined, store: { loaded: boolean; confirmed: boolean; error: unknown }, otherPending: boolean): StudioCreationSave {
  if (own) return own;
  if (store.error) return 'failed';
  return store.loaded && (store.confirmed || otherPending) ? 'saved' : 'saving';
}
/** KS-09 "I made": the chip for each card, by kind. Read-only. */
export function useStudioCreationSaveStates(childId: string): (kind: StudioCreation['kind']) => StudioCreationSave {
  useSyncExternalStore(subscribeKindSaves, () => kindSavesTick, () => kindSavesTick);
  const store = useChildCollection<SavedStudioCreation>(childId, 'studioCreations', { trackConfirmation: true, acceptCachedNoPendingWrites: true });
  const prefix = saveKey(childId, '');
  const pendingKinds = [...kindSaves].filter(([key, state]) => key.startsWith(prefix) && state === 'saving').map(([key]) => key.slice(prefix.length));
  return (kind) => creationSaveState(kindSaves.get(saveKey(childId, kind)), store, pendingKinds.some((k) => k !== kind));
}

/** KS-09 save state of the whole collection (the hand-back's "made and kept" reads it): saved once
 *  read back (sandbox: once persisted), saving while a write is pending, not saved when the store
 *  failed. Read-only. */
export function useStudioCreationsSaveState(childId: string): 'saved' | 'saving' | 'failed' {
  const store = useChildCollection<SavedStudioCreation>(childId, 'studioCreations', { trackConfirmation: true, acceptCachedNoPendingWrites: true });
  if (store.error) return 'failed';
  return store.loaded && store.confirmed ? 'saved' : 'saving';
}
