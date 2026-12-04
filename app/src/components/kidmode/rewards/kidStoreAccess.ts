import { firebaseEnabled } from "../../../lib/firebase";

/** Who may read a child's kid-mode ledgers (souvenirs, studio creations). The unauthenticated
 * hosted app is NOT the local sandbox: with Firebase configured, only a real signed-in owner on
 * the remote store; a signed-out or sandbox visitor, or a client without a usable remote store,
 * fails closed. Without Firebase (local sandbox) the device ledger is the owner's. */
export function kidStoreAccess(uid: string | null | undefined, remote: boolean): boolean {
  return !firebaseEnabled || (typeof uid === "string" && !!uid.trim() && uid !== "local-sandbox" && remote);
}
