/**
 * H05 S7: the household's children's names, read on the server so the
 * family-plan extract can redact every one of them (a photo of a school note
 * names siblings too), not only the name the client sent. Each child comes
 * with its stored `name` and, when set, its `nameLatin` (B-KID-168: the
 * English spelling of a Hebrew name), so an English note saying "Noa" is
 * redacted for a child stored as "נועה". Read-only; the names are used for
 * redaction and never logged or stored.
 */
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";

export type HouseholdChild = { name: string; nameLatin?: string };

export type HouseholdNameSource = (uid: string) => Promise<HouseholdChild[]>;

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
    const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    const children: HouseholdChild[] = [];
    for (const d of snap.docs) {
      const name = text(d.get("name"));
      const nameLatin = text(d.get("nameLatin"));
      if (!name && !nameLatin) continue;
      // One entry per child: createHouseholdRedaction gives each child one alias
      // for every form of both spellings (a note usually says only the first name).
      children.push(nameLatin ? { name: name ?? nameLatin, nameLatin } : { name: name! });
    }
    return children;
  };
}

export const createHouseholdNameSource = (config: ArborConfig): HouseholdNameSource =>
  config.memoryAdapter === "firestore" ? firestoreHouseholdNames(config) : localHouseholdNames;
