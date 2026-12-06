// B-SHELL-42 — the tablet strip is truthful: it carries no "Working on" line (the one editable
// focus home is My child; v3 F-SHELL-3 removed the strip button that read the onboarding worry),
// and where it names the child in Hebrew it uses the child's gender, never a slash form.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { translate } from "../../lib/i18n";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";

const here = path.dirname(fileURLToPath(import.meta.url));
const strip = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (f: string) => strip(readFileSync(path.join(here, f), "utf8"));
// Everything the sm–lg strip renders: the shell row, its header, the child switcher, the phone dock.
const STRIP = ["Shell.tsx", "ChildContextHeader.tsx", "AccountMenu.tsx", "MobileNav.tsx", "PlaceEyebrow.tsx"];

/** A strip source that prints a focus line, or reads the onboarding worry / goals to make one. */
const focusLine = (src: string) =>
  /t\("top\.focus"\)|strip-working-on|elev\.shell\.focus\.|\bchallenges\s*\[\s*0\s*\]|\bfocusGoal\s*\(|\bactiveGoals\b/.test(src);

describe("B-SHELL-42 — the strip's Working on line is gone, everywhere it could come back", () => {
  it("no strip component prints a focus line or reads the worry or the goals", () => {
    for (const f of STRIP) expect(focusLine(read(f)), f).toBe(false);
  });

  it("NEGATIVE CONTROL: the 10 Oct strip button, put back into the real Shell, is caught", () => {
    const shell = read("Shell.tsx");
    // SHELL-06: the strip's actions are the Kids Studio button alone now.
    const anchor = '<KidsStudioButton variant="round" source="strip" />';
    const shipped = shell.replace(anchor, '<button data-testid="strip-working-on">{t("top.focus")} {profile.challenges[0]}</button>\n              ' + anchor);
    expect(shipped).not.toBe(shell);
    expect(focusLine(shipped)).toBe(true);
  });
});

/** Hebrew intake-form slash pairs ("ילד/ה", "פעיל/ה"): Hebrew letters either side of a slash. */
const SLASH = /[א-ת]\/[א-ת]/;
/** Every translation key a strip component names literally (t("…")). */
const stripKeys = (src: string) => [...new Set([...src.matchAll(/\b(?:t\(|key: )"([A-Za-z0-9_.]+)"/g)].map((m) => m[1]))];
/** The strip's Hebrew strings that still carry a slash pair, for any child. */
const slashed = (lookup: (key: string) => string) =>
  STRIP.flatMap((f) => stripKeys(read(f))).filter((k) => SLASH.test(lookup(k)));

describe("B-SHELL-42 r3 — no slash form in the strip, known gender or not", () => {
  it("every Hebrew string the strip and its switcher name is slash-free", () => {
    const keys = STRIP.flatMap((f) => stripKeys(read(f)));
    expect(keys.length).toBeGreaterThan(15); // sanity: the scan reads real keys
    // B-SHELL-35: the switcher is the avatar menu; its chip, list and rows name these.
    for (const k of ["nav.account.aria", "nav.account.children", "nav.account.edit", "nav.account.add", "nav.account.title"]) expect(keys).toContain(k);
    expect(slashed((k) => translate("he", k, { name: "Dylan" }))).toEqual([]);
  });

  it("the chip's label is the same neutral sentence for a boy, a girl and an unknown gender", () => {
    const he = translate("he", "nav.account.aria", { name: "Dylan" });
    expect(he).toContain("Dylan");
    expect(he.endsWith(translate("he", "nav.account.title"))).toBe(true);
    for (const gender of ["boy", "girl", undefined]) expect(resolveHebrewSlash(he, gender), String(gender)).toBe(he);
    for (const k of ["nav.account.children", "nav.account.add", "nav.account.edit"]) {
      const v = translate("he", k, { name: "Dylan" });
      for (const gender of ["boy", "girl", undefined]) expect(resolveHebrewSlash(v, gender), `${k} ${gender}`).toBe(v);
    }
    const src = read("AccountMenu.tsx");
    // H07 re-pin: the scope chip names the child on a child scope, else its marker words.
    expect(src).toContain('aria-label={t("nav.account.aria", { name: scope === "child" ? activeChild.name : scopeText })}');
    expect(src).toContain('aria-label={t("nav.account.children")}');
    // EN carries no pairs
    expect(translate("en", "nav.account.aria", { name: "Dylan" }).replace(/[\u2066-\u2069]/g, "")).toBe("Dylan. Your family and account");
  });

  it("NEGATIVE CONTROL: the 29 Oct tail (\"החלפת ילד/ה\"), put back into the real dictionary, is caught", () => {
    // (B-SHELL-35: the chip's label key is nav.account.aria now; the old tail put back into it is caught.)
    const shipped = (k: string) => (k === "nav.account.aria" ? "{name}. החלפת ילד/ה" : translate("he", k, { name: "Dylan" }));
    expect(slashed(shipped)).toEqual(["nav.account.aria"]);
    // and a girl's gendered head with the old generic tail still printed a slash
    const old = resolveHebrewSlash("ילד/ה פעיל/ה: Dylan. ", "girl") + "החלפת ילד/ה";
    expect(SLASH.test(old)).toBe(true);
  });
});
