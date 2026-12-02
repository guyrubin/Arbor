/**
 * B-PLAY-24 guard — the Kid Mode door is hidden (never removed) under three:
 * a 22-month-old is not handed Pattern Power. H13 (re-pinned from B-SHELL-35):
 * the hand-over lives in the ONE Kids Studio sheet (KidsStudioSheetBody), which
 * both doors open — the Kids Studio button (the chrome's only Kid Mode door) and
 * Together's hand-over (Together › Play, PlayHandOver). "Start playing" renders for
 * a five-year-old; for a toddler the sheet and the card say "From 3, {name} can
 * play on her own" instead. Tonight for a toddler offers the parent's question.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate, type UiLang } from "../../lib/i18n";
import type { ChildProfile } from "../../types";

const ISO = new Date().toISOString().slice(0, 10);
const LENI = { id: "leni", name: "Leni", age: 1, ageMonths: 22, ageMonthsAsOf: ISO, gender: "girl" } as unknown as ChildProfile;
const DYLAN = { id: "dylan", name: "Dylan", age: 5, ageMonths: 62, ageMonthsAsOf: ISO, gender: "boy" } as unknown as ChildProfile;

const ui = vi.hoisted(() => ({ lang: "en" as "en" | "he", child: null as unknown }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(ui.lang as UiLang, k, v), uiLang: ui.lang }),
}));
vi.mock("../../context/ArborContext", () => ({
  useArborOptional: () => (ui.child ? { childProfile: ui.child } : null),
  useArbor: () => ({ childProfile: ui.child ?? { id: "x", name: "Leni" } }),
}));
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: () => undefined, step: null }) }));
vi.mock("../kidmode/parentGate", () => ({ readParentPin: () => "" }));
vi.mock("../../lib/analytics", () => ({ track: () => undefined }));

import { PlayHandOver, type PlayStudio } from "../together/PlayStudio";
import { KidsStudioSheetBody } from "../kidmode/KidsStudioSheet";
import { kidsStudioCopy } from "../kidmode/kidsStudioCopy";
import TonightCard from "../overview/TonightCard";
import { kidModeOpenFor } from "../../lib/age/playGate";

const handOver = (child: ChildProfile) => {
  ui.child = child;
  const studio = { kidAvailable: kidModeOpenFor(child), requestKidMode: () => undefined } as unknown as PlayStudio;
  return renderToStaticMarkup(React.createElement(PlayHandOver, { studio, composition: "phone" }));
};

describe("B-PLAY-24 · the Kid Mode door by age (Together's hand-over)", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: no Start playing for Leni (22 m); shown for Dylan (5 y)`, () => {
      ui.lang = lang;
      const leni = handOver(LENI);
      expect(leni).not.toContain('data-testid="together-start-playing"');
      expect(leni).toContain('data-testid="together-gate"');
      expect(handOver(DYLAN)).toContain('data-testid="together-start-playing"');
    });
  }

  it("hidden, not removed: the gate is the age band, and the chrome mounts only the Kids Studio button", () => {
    const studio = readFileSync(path.join(__dirname, "../together/PlayStudio.tsx"), "utf8");
    expect(studio).toContain("const kidAvailable = kidModeOpenFor(childProfile);");
    expect(studio).toMatch(/if \(!studio\.kidAvailable\) \{/);
    for (const f of ["Shell.tsx", "Topbar.tsx", "Sidebar.tsx", "MobileNav.tsx"]) {
      expect(readFileSync(path.join(__dirname, f), "utf8"), f).not.toMatch(/<KidModeButton\b|useKidModeEntry\(|openKidMode\(/);
    }
    for (const f of ["Shell.tsx", "Topbar.tsx"]) expect(readFileSync(path.join(__dirname, f), "utf8"), f).toMatch(/<KidsStudioButton\b/);
  });
});

describe("H24 · the Kids Studio sheet: who plays, what is open, for how long (one sheet, both doors)", () => {
  // H24 re-pin (from H13): the sheet now carries the board's who / what / how long,
  // the rules (Sprout's goodbye, microphone off, the gate) and "Hand the phone to {name}".
  const sheet = (child: ChildProfile, lang: "en" | "he", pinSet = false) => renderToStaticMarkup(React.createElement(KidsStudioSheetBody, {
    child, childrenList: [DYLAN, LENI], lang, pinSet, t: (k: string, v?: Record<string, string | number>) => translate(lang, k, v), onStart: () => undefined, onSetPin: () => undefined,
  }));
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: Leni (22 m) gets the from-three line and no Start; Dylan (5 y) gets one Start, the PIN door and the rules`, () => {
      const copy = kidsStudioCopy(lang);
      const leni = sheet(LENI, lang);
      expect(leni).not.toContain('data-testid="kids-studio-start"');
      expect(leni).toContain('data-testid="kids-studio-from-three"');
      expect(leni).not.toContain('data-testid="kids-studio-worlds"');
      expect(leni.replace(/&#x27;/g, "'")).toContain(translate(lang, "elev.ages.practice.fromThree.girl", { name: "Leni" }));
      const dylan = sheet(DYLAN, lang);
      expect(dylan.match(/data-testid="kids-studio-start"/g)).toHaveLength(1);
      expect(dylan).toContain(copy.sheet.handOver("Dylan"));
      expect(dylan).toContain('data-testid="kids-studio-pin"');
      expect(dylan).toContain('data-testid="kids-studio-gate"');
      expect(dylan).not.toContain('data-testid="kids-studio-from-three"');
      expect(sheet(DYLAN, lang, true)).not.toContain('data-testid="kids-studio-pin"');
      // Who is playing: every child; Leni is shown, never selectable, until three.
      expect(dylan).toContain(copy.sheet.who);
      expect(dylan).toContain(copy.sheet.fromThree("Leni"));
      expect(dylan).toMatch(/data-kids-studio-child="leni" aria-disabled="true"/);
      expect(dylan).toMatch(/role="radio" aria-checked="true"[^>]*data-kids-studio-child="dylan"/);
      // What is open: Story Quest and Hero Pose ticked, Beat Keeper offered but off
      // (polish 2 Dec, KS-Studio §1); never Sound Lab (D7).
      for (const id of ["adventures", "pose"]) expect(dylan).toMatch(new RegExp(`role="switch" aria-checked="true"[^>]*data-kids-studio-world="${id}"`));
      expect(dylan).toMatch(/role="switch" aria-checked="false"[^>]*data-kids-studio-world="beat"/);
      expect(dylan).not.toContain('data-kids-studio-world="speech"');
      // For how long: 10 / 15 / 20 min, 15 chosen; the rules name the goodbye and the microphone.
      for (const m of [10, 15, 20]) expect(dylan).toContain(`data-kids-studio-minutes="${m}"`);
      expect(dylan).toMatch(/aria-checked="true"[^>]*data-kids-studio-minutes="15"/);
      expect(dylan).toContain(copy.sheet.micOff);
      expect(dylan).toContain(copy.sheet.ends(15));
      if (lang === "he") expect(dylan).toContain('dir="rtl"');
      // Polish 2 Dec (KS-Studio §1): Story Quest names whose stories ("his stories")
      // and the footnote says Together's card opens the same sheet.
      expect(dylan).toContain(copy.sheet.whatFor("adventures", "boy"));
      expect(copy.sheet.whatFor("adventures", "boy")).not.toBe(copy.sheet.whatFor("adventures", "unspecified"));
      expect(dylan).toContain('data-testid="kids-studio-same-sheet"');
    });
  }
  it("no score, grade or verdict on the sheet; the one filled button is the hand-over", () => {
    const html = sheet(DYLAN, "en");
    expect(html).not.toMatch(/score|percent|stars?\b|level|streak/i);
    expect(html.match(/class="ks-start"/g)).toHaveLength(1);
  });
});

describe("B-PLAY-24 · Tonight for a toddler is the parent's question", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: no Read button when no story fits; the question names her`, () => {
      ui.lang = lang;
      const html = renderToStaticMarkup(React.createElement(TonightCard, {
        momentsToday: 2, childName: "Leni", onRead: () => undefined, onRoutine: () => undefined, storyFits: false, onWrite: () => undefined,
      }));
      expect(html).not.toContain('data-testid="today-tonight-read"');
      expect(html).toContain('data-testid="today-tonight-write"');
      expect(html.replace(/&#x27;/g, "'")).toContain(translate(lang, "elev.ages.tonight.question", { name: "Leni" }));
      const story = renderToStaticMarkup(React.createElement(TonightCard, {
        momentsToday: 2, childName: "Dylan", onRead: () => undefined, onRoutine: () => undefined,
      }));
      expect(story).toContain('data-testid="today-tonight-read"');
    });
  }
  it("no upper-case label and nothing under 12 px on the card", () => {
    const src = readFileSync(path.join(__dirname, "../overview/TonightCard.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const card = src.slice(src.indexOf("export default function TonightCard"), src.indexOf("export function DayCloseLine"));
    expect(card).not.toMatch(/uppercase|text-\[(?:[0-9]|1[01])px\]/);
  });
});
