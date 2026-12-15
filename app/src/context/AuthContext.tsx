import React, { createContext, useContext, useEffect, useState } from "react";
import { bindPhoneSettingsAccount } from "../lib/phoneSettings";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import { auth, firebaseEnabled } from "../lib/firebase";
import { setAuthTokenProvider } from "../lib/api";
import { setEntitlementOwner } from "../hooks/useEntitlement";
import { authErrorKey } from "../lib/i18nElevation/storeShell";
import { initNaturalVoice, resetNaturalVoice } from "../lib/naturalVoice";
import { setAnalyticsUser } from "../lib/analytics";
import { recordLandingEntry } from "../lib/trialEntry";
import { trackSessionOpen } from "../lib/loopEvents";
import { recordRetentionSession } from "../lib/retentionRollup";
import { purgeAllComicPages } from "../lib/comicPageStore";
import { purgeAllHeroRenders } from "../lib/heroRenderStore";
import { purgeBookAssets } from "../lib/bookAssetStore";
import { purgeAllStatuePictures } from "../components/kidmode/games/sneakFreeze/statueStore";
import { clearPrewarmedComic } from "../lib/comicPrewarm";
import { clearMathExit } from "../components/kidmode/parentGate";
import { clearLineCrisis } from "../lib/lineCrisis";
import { markVerifySent } from "../lib/signupNotice";
import { clearPhoneSurfaces } from "../lib/phoneSurfaces";
import { clearIOSShare, reconcileIOSShareAccount } from "../lib/iosShare";
import { appleProvider, isNativeCancel, nativeAppleSignIn, nativeGoogleSignIn, nativeSignInAvailable, nativeSignOut } from "../lib/nativeSignIn";

export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  firebaseEnabled: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  /** B-GA-19: Sign in with Apple — web popup/redirect, or the iOS system sheet (lib/nativeSignIn). */
  signInWithApple: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** B-RESID-05: a new family creates its account with e-mail (Google stays). */
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
};

const SANDBOX_USER: AuthUser = {
  uid: "local-sandbox",
  email: null,
  displayName: "Sandbox Parent",
  photoURL: null,
};

const toAuthUser = (u: User): AuthUser => ({
  uid: u.uid,
  email: u.email,
  displayName: u.displayName,
  photoURL: u.photoURL,
});

/** Map raw Firebase auth error codes to an i18n KEY (Wave T, MOB-03): the
 *  LoginScreen renders `t(error)`, so a Hebrew parent gets Hebrew copy.
 *  Never surface "Firebase: Error (auth/…)" strings to a parent. */
const friendlyAuthError = (err: any): string => authErrorKey(err?.code);

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // In sandbox mode (no Firebase config) we expose a synthetic local user so the
  // product remains fully usable without an auth backend.
  const [user, setUser] = useState<AuthUser | null>(firebaseEnabled ? null : SANDBOX_USER);
  const [loading, setLoading] = useState<boolean>(firebaseEnabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseEnabled || !auth) {
      setEntitlementOwner(SANDBOX_USER.uid);
      void reconcileIOSShareAccount(SANDBOX_USER.uid);
      bindPhoneSettingsAccount(SANDBOX_USER.uid); // H32
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      // H03 · B-ASKJB-49: a crisis stop never outlives its account (sign-out, account change).
      clearLineCrisis();
      setEntitlementOwner(u?.uid ?? null);
      // H32: Settings › On your phone are per account on this device.
      void reconcileIOSShareAccount(u?.uid ?? null);
      bindPhoneSettingsAccount(u?.uid ?? null);
      setUser(u ? toAuthUser(u) : null);
      setLoading(false);
      // STORE-2: RevenueCat keys native purchases on its App User ID, and the
      // billing webhook writes entitlements/{uid} — so the RC identity must
      // track Firebase auth exactly. No-op on web (dynamic import, inert
      // module); never allowed to break auth.
      void import("../lib/nativeBilling")
        .then((m) => m.syncNativeBillingUser(u ? u.uid : null))
        .catch(() => undefined);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    if (!firebaseEnabled || !auth) return;
    setError(null);
    // B-GA-19: a native binary that ships the auth plugin signs in through the platform
    // (a popup cannot complete inside the webview); every other surface keeps the web path.
    if (nativeSignInAvailable()) {
      try {
        await nativeGoogleSignIn(auth);
        clearMathExit(); // STORE-3: credentialed sign-in = parent verification
      } catch (err: any) {
        if (isNativeCancel(err)) return;
        setError(friendlyAuthError(err));
        throw err;
      }
      return;
    }
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      // STORE-3: a credentialed sign-in IS parent verification — lift any
      // math-exit commerce restriction. (Never done in onAuthStateChanged,
      // which also fires for the persisted session on every reload.)
      clearMathExit();
    } catch (err: any) {
      if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") return;
      if (err?.code === "auth/popup-blocked") {
        // MOB-03: a blocked popup is not a dead end — fall back to the
        // redirect flow (the page returns to the app after Google).
        await signInWithRedirect(auth, new GoogleAuthProvider());
        return;
      }
      setError(friendlyAuthError(err));
      throw err;
    }
  };

  // B-GA-19: Sign in with Apple. iOS with the native plugin uses the system sheet; the web
  // uses Firebase's apple.com provider (popup, redirect when blocked). Offered only when the
  // provider is configured (lib/nativeSignIn appleSignInOffered).
  const signInWithApple = async () => {
    if (!firebaseEnabled || !auth) return;
    setError(null);
    try {
      if (nativeSignInAvailable()) await nativeAppleSignIn(auth);
      else {
        try {
          await signInWithPopup(auth, appleProvider());
        } catch (err: any) {
          if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") return;
          if (err?.code === "auth/popup-blocked") { await signInWithRedirect(auth, appleProvider()); return; }
          throw err;
        }
      }
      clearMathExit(); // STORE-3: credentialed sign-in = parent verification
    } catch (err: any) {
      if (isNativeCancel(err)) return;
      setError(friendlyAuthError(err));
      throw err;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (!firebaseEnabled || !auth) return;
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      clearMathExit(); // STORE-3: credentialed sign-in = parent verification
    } catch (err: any) {
      setError(friendlyAuthError(err));
      throw err;
    }
  };

  // B-RESID-05: e-mail sign-up. The account is created signed in; a link to
  // confirm the address follows (shares match a VERIFIED address only, see
  // server/authMiddleware), and recovery is the existing password reset.
  const signUpWithEmail = async (email: string, password: string) => {
    if (!firebaseEnabled || !auth) return;
    setError(null);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      clearMathExit(); // STORE-3: credentialed sign-in = parent verification
      try {
        await sendEmailVerification(credential.user);
        // Said where the new family lands; the login screen is gone by now.
        markVerifySent();
      } catch {
        /* the account exists either way; the link can be sent again later */
      }
    } catch (err: any) {
      setError(friendlyAuthError(err));
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    if (!firebaseEnabled || !auth) return;
    setError(null);
    await sendPasswordResetEmail(auth, email);
  };

  const signOut = async () => {
    // H03 · B-ASKJB-49: the Line's helplines card leaves with the session, first.
    clearLineCrisis();
    // AIX-S5 firewall condition: sign-out purges the device-local IndexedDB
    // comic-page store (all children) — child-derivative art never outlives
    // the session owner on a shared device. Best effort, before auth teardown,
    // and independent of firebaseEnabled (the store is device-local).
    try {
      await purgeAllComicPages();
    } catch {
      /* best effort */
    }
    // B-KID-127: the kept story text (device copy) leaves with the session too.
    try {
      await purgeAllHeroRenders();
      await purgeBookAssets(); // B-BOOK release: every child's private book files on this device
    } catch {
      /* best effort */
    }
    // Same rule for the in-memory prewarm slot: it holds a generated page with
    // a child's NAME drawn into it. clearPrewarmedComic() documented that it
    // was called here and had no call site anywhere, so on a shared tab the
    // next account's onboarding could take the previous child's comic.
    clearPrewarmedComic();
    // The Sneak album is device-local child artwork: scrub both legacy
    // unowned and current owner-scoped keys before account handover.
    purgeAllStatuePictures();
    // H27/H28: the lock screen and widgets never show the last account's evening (native only; no-op on the web).
    await clearIOSShare();
    await clearPhoneSurfaces();
    // B-GA-09 round 6: arbor.pendingErase is deliberately NOT purged here. Its
    // entries are per uid and nameless (lib/pendingErase), so the next account
    // never sees them, and the same account must find its Finish offer again
    // after signing back in: the server still holds what the erase missed.
    if (!firebaseEnabled || !auth) return;
    await nativeSignOut(); // B-GA-19: the platform account too (no-op on the web)
    await firebaseSignOut(auth);
  };

  const getIdToken = async (): Promise<string | null> => {
    if (!firebaseEnabled || !auth?.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  // Let the API layer attach the current ID token to outgoing requests.
  useEffect(() => {
    setAuthTokenProvider(getIdToken);
    setAnalyticsUser(() => user?.uid);
    if (user?.uid) recordLandingEntry(user.uid);
    // Epic A / AI-V4: activate the neural-voice engine when the server reports
    // /api/tts configured (TTS_PROVIDER — single server env flip, no client
    // build flag). No-op otherwise (browser floor).
    // Only probe once there IS a user: /api/tts requires auth, so calling it
    // signed-out produced a red 401 on every cold load and (before the latch
    // fix in naturalVoice.ts) permanently disabled the neural engine.
    if (user?.uid) void initNaturalVoice();
    // N8 KPI 1: session_open — auth is ready and setAnalyticsUser (above) can
    // resolve a uid, so this event actually lands in prod (unlike the boot-time
    // app_open). Once per browser session, guarded inside the helper.
    if (user?.uid) trackSessionOpen();
    // N1-04: the same auth-ready moment is the one write cadence for the
    // per-family retention rollup (retentionRollups/{uid}) — once per browser
    // session, merging today into the stored day set. Fire-and-forget and
    // never throws; a retention fact is never worth degrading a session.
    if (user?.uid) recordRetentionSession(user.uid);
    const retryVoice = () => { if (user?.uid) void initNaturalVoice(); };
    window.addEventListener("online", retryVoice);
    return () => {
      window.removeEventListener("online", retryVoice);
      resetNaturalVoice();
    };
  }, [user?.uid]);

  const value: AuthContextValue = {
    user,
    loading,
    firebaseEnabled,
    error,
    signInWithGoogle,
    signInWithApple,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    signOut,
    getIdToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
