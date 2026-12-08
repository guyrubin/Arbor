/**
 * H05 S7: the household's children's first names, read on the server so the
 * family-plan extract can redact every one of them (a photo of a school note
 * names siblings too), not only the name the client sent. Read-only; the
 * names are used for redaction and never logged or stored.
 */
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";

export type HouseholdNameSource = (uid: string) => Promise<string[]>;

/** The local sandbox has no server-side child record: nothing beyond the client's name. */
export const localHouseholdNames: HouseholdNameSource = async () => [];

export function firestoreHouseholdNames(config: ArborConfig): HouseholdNameSource {
  let db: Firestore | null = null;
  return async (uid: string) => {
    if (!uid || uid === "local-sandbox") return [];
    if (!db) {
      if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
      db = getFirestore(config.firestoreDatabaseId);
    }
    const snap = await db.collection(`users/${uid}/children`).limit(12).get();
    const names = snap.docs.map((d) => d.get("name")).filter((n): n is string => typeof n === "string" && n.trim().length > 0).map((n) => n.trim());
    // Whole names, one per child: createHouseholdRedaction gives each child one
    // alias for both the whole name and its first word (a note usually says only the first).
    return [...new Set(names)];
  };
}

export const createHouseholdNameSource = (config: ArborConfig): HouseholdNameSource =>
  config.memoryAdapter === "firestore" ? firestoreHouseholdNames(config) : localHouseholdNames;
