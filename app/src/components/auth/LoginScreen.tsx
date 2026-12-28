import React, { useState } from "react";
import { Icon } from "../ui/Icon";
import { CarriedReceiptLine } from "../ui/Receipt";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { ArborMark } from "../ui/ArborMark";
import { LegalLinks } from "../billing/LegalLinks";
import { appleSignInOffered } from "../../lib/nativeSignIn";
import { readTrialEntry } from "../../lib/trialEntry";
import { SignInSituation } from "./SituationFirst";
import { DoorArt } from "./DoorArt";

export default function LoginScreen() {
  const { signInWithGoogle, signInWithApple, signInWithEmail, signUpWithEmail, resetPassword, error } = useAuth();
  // B-GA-19: dark until the Apple provider is configured (and, in a native shell, until iOS ships the plugin).
  const offerApple = appleSignInOffered();
  const { t } = useLanguage();
  const [trialEntry] = useState(() => readTrialEntry());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  // B-RESID-05: one e-mail form, two modes. A new family creates its account
  // here (Google stays); there is no invite-only gate and no access request.
  const [mode, setMode] = useState<"signin" | "signup">(trialEntry ? "signup" : "signin");
  const [busy, setBusy] = useState<"google" | "apple" | "email" | null>(null);
  const [resetMsg, setResetMsg] = useState("");

  const handleReset = async () => {
    if (!email.trim()) {
      setResetMsg(t("auth.resetNeedEmail"));
      return;
    }
    try {
      await resetPassword(email.trim());
      setResetMsg(t("auth.resetSent"));
    } catch {
      setResetMsg(t("auth.resetFail"));
    }
  };

  const handleGoogle = async () => {
    setBusy("google");
    try {
      await signInWithGoogle();
    } catch {
      /* surfaced via context error */
    } finally {
      setBusy(null);
    }
  };

  const handleApple = async () => {
    setBusy("apple");
    try {
      await signInWithApple();
    } catch {
      /* surfaced via context error */
    } finally {
      setBusy(null);
    }
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy("email");
    try {
      if (mode === "signup") {
        // B-RESID-05: the account exists and this screen unmounts; the
        // confirmation-link line is said where the parent lands (lib/signupNotice).
        await signUpWithEmail(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch {
      /* surfaced via context error */
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="arbor-app door login antialiased" data-ground="together">
      <DoorArt scene="together" />
      <div className="login-brand">
        <ArborMark size={40} />
        <h1>Arbor</h1>
      </div>
      {/* The value promise: the front door says WHY before HOW (blind-test F7/F10). */}
      <h2 className="login-title">{trialEntry ? t("elev.auth.trial.headline") : t("elev.auth.headline")}</h2>

      <div className="login-sheet">
        {trialEntry?.moment && <SignInSituation moment={trialEntry.moment} kept={trialEntry.kept} />}

        {/* B-STATUS-01: a deleted account answers here, where the parent lands. */}
        <CarriedReceiptLine place="signed-out" testId="signed-out-receipt" size="sm" />

        {error && (
          <div role="alert" className="login-error">
            {/* MOB-03: AuthContext hands an i18n KEY (lib/i18nElevation/storeShell
                authErrorKey); t() resolves it in the parent's language and passes
                any legacy literal through unchanged (missing key → the string). */}
            {t(error)}
          </div>
        )}

        <button onClick={handleGoogle} disabled={busy !== null} className="login-btn pri">
          <span className="g" aria-hidden="true">
            {busy === "google" ? <Icon name="refresh" size={18} className="animate-spin" style={{ color: "var(--arbor-ink)" }} /> : (
            <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5h-1.9V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8a12 12 0 1 1 7.9-21l5.7-5.7A20 20 0 1 0 24 44c11 0 20-8 20-20 0-1.3-.1-2.3-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7A20 20 0 0 0 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C41 39.3 44 32.5 44 24c0-1.3-.1-2.3-.4-3.5z" />
            </svg>
            )}
          </span>
          {t("auth.continueGoogle")}
        </button>

        {offerApple && (
          <button type="button" data-testid="auth-apple" onClick={handleApple} disabled={busy !== null} className="login-btn min-h-11">
            {busy === "apple" ? (
              <Icon name="refresh" size={18} className="animate-spin" />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <path d="M16.37 12.5c-.02-2.1 1.72-3.11 1.8-3.16-.98-1.43-2.5-1.63-3.04-1.65-1.29-.13-2.52.76-3.17.76-.66 0-1.67-.74-2.74-.72-1.41.02-2.71.82-3.44 2.08-1.47 2.55-.38 6.32 1.05 8.39.7 1.01 1.53 2.15 2.62 2.11 1.05-.04 1.45-.68 2.72-.68 1.27 0 1.63.68 2.74.66 1.13-.02 1.85-1.03 2.54-2.05.8-1.17 1.13-2.31 1.15-2.37-.03-.01-2.2-.84-2.23-3.37zM14.29 6.33c.58-.7.97-1.68.86-2.65-.83.03-1.84.55-2.44 1.25-.53.62-1 1.61-.88 2.57.93.07 1.88-.47 2.46-1.17z" />
              </svg>
            )}
            {t("auth.continueApple")}
          </button>
        )}

        {!showEmail ? (
          <button onClick={() => setShowEmail(true)} className="login-btn">
            <Icon name="mail" size={22} /> {t("auth.continueEmail")}
          </button>
        ) : (
          <form onSubmit={handleEmail} className="login-form">
            <input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("auth.emailPlaceholder")}
              aria-label={t("auth.emailPlaceholder")}
            />
            <input
              type="password"
              name="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? 6 : undefined}
              aria-describedby={mode === "signup" ? "login-password-hint" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("auth.passwordPlaceholder")}
              aria-label={t("auth.passwordPlaceholder")}
            />
            {mode === "signup" && <p id="login-password-hint" className="login-note">{t("elev.auth.signup.passwordHint")}</p>}
            <button type="submit" data-testid="login-email-submit" disabled={busy !== null} className="login-btn pri">
              {busy === "email" ? <Icon name="refresh" size={18} className="animate-spin" /> : null}
              {mode === "signup" ? t("elev.auth.signup.cta") : t("auth.signIn")}
            </button>
            <div className="login-links">
              {mode === "signin" && <button type="button" data-testid="login-forgot" onClick={handleReset} className="inline-flex items-center min-h-11 t-base">
                {t("auth.forgot")}
              </button>}
              <button type="button" data-testid="login-mode-switch" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setResetMsg(""); }}
                className="inline-flex items-center min-h-11 min-w-11 t-base font-bold">
                {mode === "signin" ? t("elev.auth.signup.toSignup") : t("elev.auth.signup.toSignin")}
              </button>
              {resetMsg && <span role="status" className="login-note">{resetMsg}</span>}
            </div>
          </form>
        )}
      </div>

      <div className="login-why">
        {trialEntry && <div data-testid="trial-entry-context" className="flex flex-col gap-2">
          <p className="font-semibold">{t("elev.auth.trial.promise")}</p>
          <p>{t("elev.auth.trial.steps")}</p>
          <p>{t("elev.auth.trial.existing")}</p>
        </div>}
        <ul>
          {(["elev.auth.p1", "elev.auth.p2", "elev.auth.p3"] as const).map((k) => <li key={k}>{t(k)}</li>)}
        </ul>
        {!trialEntry && <p>{t("elev.auth.evidence")}</p>}
      </div>

      {/* B-SHELL-15 / MOB-01: Privacy · Terms · Support before sign-in too. */}
      <div className="login-legal"><LegalLinks align="center" /></div>
    </div>
  );
}
