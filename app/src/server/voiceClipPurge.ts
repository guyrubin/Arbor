/**
 * H18 (Arbor 2.0 R2, D7 / B-PROG-08): revoking voice_processing consent deletes
 * the child's clip notes (`users/{uid}/children/{childId}/talkClips`: turn
 * timings and the kept note, never audio). The consent routes call this on
 * every revocation, so the promise holds whether or not the parent ever opens
 * the clip coach again. Locally (no Firestore) clip notes live on the device
 * and the client's own clean-up covers them.
 */
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";

export const VOICE_CLIP_COLLECTION = "talkClips";

export interface VoiceClipPurger {
  /** Delete every clip note of the owner's child. */
  purge(ownerUid: string, childId: string): Promise<void>;
}

export class FirestoreVoiceClipPurger implements VoiceClipPurger {
  private readonly db: Firestore;
  constructor(config: ArborConfig) {
    if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    this.db = getFirestore(config.firestoreDatabaseId);
  }
  async purge(ownerUid: string, childId: string) {
    await this.db.recursiveDelete(this.db.collection(`users/${ownerUid}/children/${childId}/${VOICE_CLIP_COLLECTION}`));
  }
}

export const nullVoiceClipPurger: VoiceClipPurger = { async purge() {} };

export const createVoiceClipPurger = (config: ArborConfig): VoiceClipPurger =>
  config.memoryAdapter === "firestore" ? new FirestoreVoiceClipPurger(config) : nullVoiceClipPurger;
