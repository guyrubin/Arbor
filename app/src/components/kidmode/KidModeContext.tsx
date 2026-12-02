/**
 * AP-048: Kid Mode — lightweight context holding open/closed state.
 *
 * Scope: PURE UI state. No Firestore write, no child-data mutation.
 * Enter = sets isKidModeOpen true.
 * Exit  = sets isKidModeOpen false, restores nothing (no mutation was made).
 *
 * Placed as a standalone context so Shell, Topbar, and the overlay can all
 * read/write the flag without prop-drilling or touching ArborContext.
 *
 * KID-LOCK (W0.9):
 *  - LEAK 1: the open flag persists in localStorage (arbor.kidmode.active via
 *    lib/kidModeGate) and rehydrates SYNCHRONOUSLY in the useState initializer,
 *    so a reload/webview-kill lands the child back inside Kid Mode on first
 *    paint — never in the parent app.
 *  - This provider is the ONLY writer of the module-level kidModeGate
 *    singleton, which non-React modules (native.ts back button, ArborContext
 *    setActiveTab, ToastProvider, Shell hotkeys/modals) read to seal their own
 *    escape paths. open/close set the gate synchronously — guards are correct
 *    within the same tick as the click, before React re-renders.
 */
import React, { createContext, useContext, useEffect, useState } from "react";
import { isKidModeActive, setKidModeActive, subscribeKidActivity, writeKidModeState } from "../../lib/kidModeGate";
// H24: the Kids Studio sheet's session (who, what is open, how long).
import { clearStudioSession, endStudioSession, noteStudioSitting, startStudioSession, type KidsStudioPlan } from "../../lib/kidsStudioSession";
// KID-12: the parent strip on EXIT. Mounted only while Kid Mode is open, so
// the practice listeners live exactly as long as the child's session; the
// component renders nothing and reads only (the no-write contract holds).
import KidExitRecap from "./KidExitRecap";
// B-GAME-10: the hand-back card (parent register), shown only once Kid Mode is
// closed and the exit recap offered it (memory only, no write).
import SneakHandBackCard from "./SneakHandBackCard";

/**
 * B-KID-11: where Kid Mode opens. `view` is a kid surface id ("home" by
 * default, "arcade", "feelings", "journeys"…) and `worldId` pre-selects the
 * HeroArcade world (or the journeys story) — the same device-local channel
 * the kid dashboard tiles already use. The overlay validates both on arrival.
 */
export interface KidModeTarget {
  view?: string;
  worldId?: string | null;
  /** B-BOOK-46: open this library book on arrival; `together` = a grown-up reads with the child. */
  book?: string;
  together?: boolean;
  /** H24: the Kids Studio sheet's plan (the worlds opened and the minutes). */
  studio?: KidsStudioPlan;
}

interface KidModeContextValue {
  isKidModeOpen: boolean;
  openKidMode: (target?: KidModeTarget) => void;
  closeKidMode: () => void;
}

const KidModeContext = createContext<KidModeContextValue>({
  isKidModeOpen: false,
  openKidMode: () => undefined,
  closeKidMode: () => undefined,
});

export function KidModeProvider({ children }: { children: React.ReactNode }) {
  // LEAK 1: the gate module already rehydrated from localStorage at load —
  // start from it so the overlay is up on the very first paint after reload.
  const [isKidModeOpen, setIsKidModeOpen] = useState<boolean>(isKidModeActive);

  const openKidMode = (target?: KidModeTarget) => {
    // H24: a sheet hand-over starts its session; every other door plays as before.
    if (target?.studio) startStudioSession(target.studio); else clearStudioSession();
    setKidModeActive(true); // gate first — non-React guards see it this tick
    writeKidModeState({ open: true, view: target?.view ?? "home", worldId: target?.worldId ?? null });
    // B-BOOK-46: a grown-up's door may open straight into a book, read Together.
    if (target?.book) writeKidModeState({ open: true, view: target.view ?? "home", worldId: target.worldId ?? null, book: target.book, together: target.together === true });
    setIsKidModeOpen(true);
  };
  // Exit makes no Firestore call and mutates no child record.
  const closeKidMode = () => {
    // H24: the session ends with the gate; its counts wait for the exit recap.
    endStudioSession();
    setKidModeActive(false);
    writeKidModeState({ open: false });
    setIsKidModeOpen(false);
  };

  // Keep the module gate in lockstep with React state (covers StrictMode
  // remounts, where effects re-run but initializers don't).
  useEffect(() => {
    setKidModeActive(isKidModeOpen);
  }, [isKidModeOpen]);
  // H24: a finished sitting counts once for the world in view (counts only).
  useEffect(() => subscribeKidActivity(noteStudioSitting), []);

  return (
    <KidModeContext.Provider value={{ isKidModeOpen, openKidMode, closeKidMode }}>
      {/* KID-12 — the parent hands over the device and gets something back.
          Unmounting on exit is the trigger: the recap diffs the practice
          ledgers against the moment Kid Mode opened and raises ONE toast, in
          the PARENT register, after the hold-exit gate has already closed the
          child surface. */}
      {isKidModeOpen && <KidExitRecap />}
      {!isKidModeOpen && <SneakHandBackCard />}
      {children}
    </KidModeContext.Provider>
  );
}

export function useKidMode(): KidModeContextValue {
  return useContext(KidModeContext);
}
