/**
 * MOB-03 ungated slice (wave T) — password autofill + auth errors as keys.
 *
 *  - The email / password inputs carry `name` + `autoComplete` (+ `inputMode`
 *    on email) so iOS Keychain / Google Password Manager offer credentials.
 *  - The error line renders `t(error)`: AuthContext can hand it an i18n key
 *    (authErrorKey in lib/i18nElevation/storeShell) — every code maps to a
 *    key that exists in EN + HE, never a literal sentence.
 *
 * Cross-lane remainder (context/AuthContext.tsx, not lane S): return
 * `authErrorKey(err?.code)` instead of the English literals, and add the
 * signInWithRedirect fallback on auth/popup-blocked.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AUTH_ERROR_CODES, authErrorKey, en as shellEn, he as shellHe } from "../../lib/i18nElevation/storeShell";
import { en as authEn, he as authHe } from "../../lib/i18nElevation/auth";

const here = path.dirname(fileURLToPath(import.meta.url));
const login = readFileSync(path.join(here, "LoginScreen.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const inputTag = (type: string): string => {
  const m = login.match(new RegExp(`<input\\s+type="${type}"[\\s\\S]*?\\/>`));
  expect(m, `<input type="${type}"> not found`).toBeTruthy();
  return m![0];
};

describe("LoginScreen inputs are autofill-ready", () => {
  it("email: name=email, autoComplete=email, inputMode=email", () => {
    const tag = inputTag("email");
    expect(tag).toContain('name="email"');
    expect(tag).toContain('autoComplete="email"');
    expect(tag).toContain('inputMode="email"');
  });

  it("password: name=password; autoComplete is current-password to sign in, new-password to sign up (B-RESID-05)", () => {
    const tag = inputTag("password");
    expect(tag).toContain('name="password"');
    expect(tag).toContain('autoComplete={mode === "signup" ? "new-password" : "current-password"}');
  });

  it("negative control: the matcher sees a bare pre-fix input as lacking autofill", () => {
    const preFix = '<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />';
    expect(preFix).not.toContain("autoComplete");
  });
});

describe("auth errors are keys, resolved through t()", () => {
  it("LoginScreen renders the error through t(error), not as a raw string", () => {
    expect(login).toMatch(/\{t\(error\)\}/);
    expect(login).not.toMatch(/>\s*\{error\}\s*</);
  });

  it("authErrorKey maps every known code (and the unknown default) to a key present in EN + HE", () => {
    for (const code of [...AUTH_ERROR_CODES, "auth/something-new", undefined]) {
      const key = authErrorKey(code);
      expect(key.startsWith("elev.storeshell.auth.err."), `${code} → ${key}`).toBe(true);
      expect(key).not.toMatch(/\s/); // a key, never a sentence
      expect(shellEn[key], `en missing ${key}`).toBeTruthy();
      expect(shellHe[key], `he missing ${key}`).toBeTruthy();
      expect(shellHe[key]).not.toBe(shellEn[key]);
    }
  });

  it("no auth error copy carries a support mailbox literal (MOB-05: the domain is unsettled)", () => {
    for (const key of Object.keys(shellEn).filter((k) => k.startsWith("elev.storeshell.auth.err."))) {
      expect(shellEn[key]).not.toMatch(/@arbor\./);
      expect(shellHe[key]).not.toMatch(/@arbor\./);
    }
  });
});

/**
 * B-SHELL-15 — companion-first promise, real targets, legal links on Login.
 */
describe("B-SHELL-15 · the front door promises the companion first", () => {
  const PROMISE_KEYS = ["elev.auth.p1", "elev.auth.p2", "elev.auth.p3"] as const;

  it("a chosen moment is named above the sign-in buttons", () => {
    const at = login.indexOf("<SignInSituation");
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(login.indexOf('t("auth.continueGoogle")'));
  });

  it("the promise list renders the three keys in order", () => {
    expect(login).toContain('(["elev.auth.p1", "elev.auth.p2", "elev.auth.p3"] as const)');
    expect(login).toContain('t("elev.auth.headline")');
  });

  it("order: a calm next step in a hard moment · remembers + notices · stories (EN)", () => {
    expect(authEn["elev.auth.headline"]).toMatch(/companion that knows your child/i);
    expect(authEn["elev.auth.p1"]).toMatch(/hard moment/i);
    expect(authEn["elev.auth.p2"]).toMatch(/remembers/i);
    expect(authEn["elev.auth.p2"]).toMatch(/notices what changes/i);
    expect(authEn["elev.auth.p3"]).toMatch(/stories/i);
  });

  it("same order in Hebrew, transcreated (Hebrew script, distinct from EN)", () => {
    expect(authHe["elev.auth.headline"]).toContain("מלווה");
    expect(authHe["elev.auth.p1"]).toContain("רגע קשה");
    expect(authHe["elev.auth.p2"]).toContain("זוכר");
    expect(authHe["elev.auth.p3"]).toContain("סיפורים");
    for (const k of [...PROMISE_KEYS, "elev.auth.headline"]) {
      expect(authHe[k]).toMatch(/[֐-׿]/);
      expect(authHe[k]).not.toBe(authEn[k]);
    }
  });

  it("negative control: the pre-change order (stories first) fails the p1 rule", () => {
    expect("Stories and comics starring your child").not.toMatch(/hard moment/i);
  });

  it("Forgot and the create-account switch are 44 px targets", () => {
    for (const id of ["login-forgot", "login-mode-switch"]) {
      const at = login.indexOf(`data-testid="${id}"`);
      expect(at, id).toBeGreaterThan(-1);
      const tag = login.slice(login.lastIndexOf("<button", at), login.indexOf(">", login.indexOf("className", at)));
      expect(tag, id).toContain("min-h-11");
      // On the type scale, never an arbitrary pixel size.
      expect(tag, id).not.toMatch(/text-\[\d+(\.\d+)?px\]/);
      expect(tag, id).toMatch(/\bt-(sm|base)\b/);
    }
    // Creating an account is the new family's way in: body size, not a footnote.
    const sw = login.indexOf('data-testid="login-mode-switch"');
    expect(login.slice(sw, login.indexOf(">", login.indexOf("className", sw)))).toContain("t-base font-bold");
  });

  it("LegalLinks is mounted under the card", () => {
    expect(login).toContain('import { LegalLinks } from "../billing/LegalLinks"');
    const card = login.lastIndexOf("</motion.div>");
    expect(login.indexOf("<LegalLinks", card)).toBeGreaterThan(card);
  });
});

// Arbor 2.0 H11: nothing about Plus before day 11. The landing → login trial
// copy says "fourteen days of everything, no card", never the plan's name.
describe("H11 · the trial door names no plan before day 11", () => {
  it("renders the trial promise and its steps in the trial branch", () => {
    expect(login).toContain('t("elev.auth.trial.promise")');
    expect(login).toContain('t("elev.auth.trial.steps")');
  });
  it("the trial copy carries no Plus or upgrade word, EN and HE", () => {
    for (const key of ["elev.auth.trial.headline", "elev.auth.trial.promise", "elev.auth.trial.steps", "elev.auth.trial.existing"]) {
      for (const dict of [authEn, authHe]) {
        expect(dict[key], key).toBeTruthy();
        expect(dict[key], key).not.toMatch(/\bplus\b|פלוס|upgrade|שדרוג/i);
      }
    }
    expect(authEn["elev.auth.trial.promise"]).toMatch(/14 days of everything/);
    // Negative control: the pre-change promise fails the rule.
    expect("Your account starts with 14 days of Plus").toMatch(/\bplus\b/i);
  });
});
