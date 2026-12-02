import React from "react";
import { MotionConfig } from "motion/react";
import { Icon } from "./components/ui/Icon";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ProfileProvider, useProfile } from "./context/ProfileContext";
import { ArborProvider } from "./context/ArborContext";
import { ToastProvider, ToastScope } from "./context/ToastContext";
import { LanguageProvider, useLanguage } from "./context/LanguageContext";
import Shell from "./components/layout/Shell";
import LoginScreen from "./components/auth/LoginScreen";
import OnboardingFlow from "./components/auth/OnboardingFlow";
import CoParentGate from "./components/sharing/CoParentGate";
import CarerGate from "./components/sharing/CarerGate";
import PurchaseIntentGate from "./components/billing/PurchaseIntentGate";
import KeepInboundGate from "./components/keep/KeepInboundGate";
import { firebaseClientMisconfigured, missingFirebaseClientConfig } from "./lib/firebase";
import { refreshEntitlement, markBillingReturn } from "./hooks/useEntitlement";
import { recordBillingTransition } from "./lib/billingTransition";
import { eraseEverything } from "./lib/childData";
import { finishPendingErases } from "./lib/pendingErase";

/**
 * Gates the app behind authentication. When Firebase is configured, unauthenticated
 * users only ever see the LoginScreen. In sandbox mode (no Firebase config) the
 * AuthProvider supplies a synthetic local user, so the gate passes through.
 */
function FamilyToastScope({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { activeChild, loading, loadError } = useProfile();
  const scopeKey = JSON.stringify([user?.uid ?? null, activeChild.id, loading, loadError]);
  return <ToastScope scopeKey={scopeKey}>{children}</ToastScope>;
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useLanguage();

  if (firebaseClientMisconfigured) return <ProductionAuthConfigError />;

  if (loading) {
    return (
      <div
        className="arbor-app min-h-screen flex items-center justify-center"
        style={{ color: "var(--arbor-muted)" }}
        role="status"
        aria-label={t("aria.loading")}
      >
        <Icon name="refresh" size={20} className="animate-spin" style={{ color: "var(--arbor-clay)" }} />
      </div>
    );
  }

  if (!user) return <LoginScreen />;
  return <>{children}</>;
}

function ProductionAuthConfigError() {
  return (
    <div className="arbor-app min-h-screen flex items-center justify-center px-6" style={{ background: "var(--arbor-paper)" }}>
      <div className="w-full max-w-xl rounded-2xl p-6 shadow-sm" style={{ background: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-rule)" }}>
        <div className="flex items-start gap-3">
          <div className="rounded-2xl p-2" style={{ background: "var(--arbor-peach-soft)", color: "var(--arbor-peach-ink)" }}>
            <Icon name="warning" size={20} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold" style={{ color: "var(--arbor-ink)" }}>Arbor sign-in is not configured</h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--arbor-muted)" }}>
              This production build is missing Firebase client configuration, so Arbor cannot attach the required sign-in token to AI requests.
            </p>
            <p className="mt-3 text-xs leading-relaxed" style={{ color: "var(--arbor-muted)" }}>
              Missing: {missingFirebaseClientConfig.join(", ")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Routes a signed-in user to onboarding (new account, no children) or the app.
 */
// Dev-only QA affordance: `?onboarding=1` forces the onboarding flow in the local
// sandbox, where the Firestore gate never fires. `import.meta.env.DEV` is false in
// production builds, so this is tree-shaken out of prod entirely.
const forceOnboardingPreview =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has("onboarding");

function ProfileGate({ children }: { children: React.ReactNode }) {
  const { loading, needsOnboarding, loadError, retryProfiles } = useProfile();
  const { t } = useLanguage();

  if (loadError) return <div className="arbor-app min-h-screen flex flex-col items-center justify-center gap-4 px-6" role="alert">
    <p>{t("err.profiles.load")}</p>
    <button type="button" className="min-h-11 rounded-xl px-5 py-3" onClick={retryProfiles}>{t("err.retry")}</button>
  </div>;
  if (loading) {
    return (
      <div
        className="arbor-app min-h-screen flex items-center justify-center"
        style={{ color: "var(--arbor-muted)" }}
        role="status"
        aria-label={t("aria.loading")}
      >
        <Icon name="refresh" size={20} className="animate-spin" style={{ color: "var(--arbor-clay)" }} />
      </div>
    );
  }
  if (needsOnboarding || forceOnboardingPreview) return <><PendingEraseSettler /><OnboardingFlow /></>;
  return <>{children}</>;
}

/**
 * B-GA-09 round 5: a parent who deleted their only child lands on onboarding,
 * where Your data (and its "Finish deleting a child's data") cannot be opened.
 * An unfinished erase of this account is then finished here, once per start;
 * one that still fails stays offered in Your data once a child exists.
 */
function PendingEraseSettler() {
  const { user } = useAuth();
  const uid = user?.uid ?? "";
  React.useEffect(() => {
    void finishPendingErases(uid, (childId) => eraseEverything(uid || undefined, childId));
  }, [uid]);
  return null;
}

/**
 * Pay-funnel instrumentation (P0-4). Runs once for a signed-in user: if we
 * returned from a hosted checkout (`?billing=success`), refresh the cached
 * entitlement and strip the param; then re-read the entitlement and let
 * recordBillingTransition() fire `trial_start`/`paid` exactly once per real
 * transition (deduped in localStorage, beta/comp excluded). Driving off the
 * entitlement transition — not the query param — means native RevenueCat
 * upgrades fire correctly too, since they never see the web redirect.
 */
function BillingReturnWatcher() {
  const { user } = useAuth();
  const uid = user?.uid;
  React.useEffect(() => {
    let alive = true;
    const params = new URLSearchParams(window.location.search);
    const returnedFromCheckout = params.get("billing") === "success";

    if (returnedFromCheckout) {
      // MOB-07 / IA-15: this watcher mounts BEFORE Shell and strips the param,
      // so Shell's MON-2 activation sequence never saw it. Leave the session
      // flag FIRST; Shell takes (and clears) it and owns the poll + toasts.
      markBillingReturn();
      params.delete("billing");
      params.delete("app_user_id"); // provider metadata never selects the signed-in account
      const qs = params.toString();
      const clean = window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
      try { window.history.replaceState({}, "", clean); } catch { /* ignore */ }
    }

    // Always evaluate the transition on boot — refreshEntitlement() forces a
    // fresh fetch, which covers both the web checkout redirect-back and native
    // RevenueCat upgrades (no web redirect). The localStorage dedup makes the
    // unconditional boot read cheap and idempotent.
    void refreshEntitlement().then((e) => { if (alive) recordBillingTransition(e); });

    return () => { alive = false; };
  }, [uid]);
  return null;
}

/** Thin application shell: auth gate → profile gate → state provider → layout.
 *
 * PLAT-5 — `MotionConfig reducedMotion="user"` makes every motion/react call
 * site (91 `animate=` sites incl. Shell's tab slide) honor the OS
 * prefers-reduced-motion setting: transform/layout animations are disabled,
 * opacity transitions are retained. The CSS rule in index.css only tames CSS
 * animations; motion/react drives WAAPI/JS animations that need this config.
 * Per-component useReducedMotion logic keeps working unchanged. */
export default function App() {
  return (
    <MotionConfig reducedMotion="user">
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <AuthGate>
            <BillingReturnWatcher />
            <ProfileProvider>
              <FamilyToastScope>
              {/* H36 (Release 2): a carer's one ask opens before any child onboarding. */}
              <CarerGate>
              <CoParentGate>
              <ProfileGate>
                <ArborProvider>
                  <PurchaseIntentGate />
                  {/* H26 / H30: words shared or spoken to Arbor from outside the app (never in Kid Mode). */}
                  <KeepInboundGate />
                  <Shell />
                </ArborProvider>
              </ProfileGate>
              </CoParentGate>
              </CarerGate>
              </FamilyToastScope>
            </ProfileProvider>
          </AuthGate>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
    </MotionConfig>
  );
}
