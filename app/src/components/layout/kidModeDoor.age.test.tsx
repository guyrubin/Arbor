/**
 * B-PLAY-24 guard — the Kid Mode door is hidden (never removed) under three:
 * a 22-month-old is not handed Pattern Power. B-SHELL-35: the door is
 * Together's hand-over (Together › Play, PlayHandOver) — the chrome carries
 * none. "Start playing" renders for a five-year-old; for a toddler the card
 * says "From 3, {name} can play on her own" instead. Tonight for a toddler
 * offers the parent's question, not a story.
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

  it("hidden, not removed: the gate is the age band, and the chrome carries no Kid Mode door", () => {
    const studio = readFileSync(path.join(__dirname, "../together/PlayStudio.tsx"), "utf8");
    expect(studio).toContain("const kidAvailable = kidModeOpenFor(childProfile);");
    expect(studio).toMatch(/if \(!studio\.kidAvailable\) \{/);
    for (const f of ["Shell.tsx", "Topbar.tsx", "Sidebar.tsx", "MobileNav.tsx"]) {
      expect(readFileSync(path.join(__dirname, f), "utf8"), f).not.toMatch(/<KidModeButton\b|useKidModeEntry\(/);
    }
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
