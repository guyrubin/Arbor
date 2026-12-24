/**
 * KS3-I C6 (IA-10 / DUP-11): the cozy-corner quest page shows no numeral — a step not yet taken
 * is a dot, as on the home rail — and a finished corner ends like a game: "Look closer"
 * and the large way back home (its onHome prop). EN and HE, before, during and after the quest.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", quest: [] as unknown[] }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "local-sandbox" } }) }));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: 5, languages: ["English"] } }), useArborOptional: () => ({ childProfile: { id: "kid" } }) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../hooks/useChildCollection", () => ({ useChildCollection: (_id: string, name: string) => ({ items: name === "studioQuestProgress" ? h.quest : [], loaded: true, confirmed: true, error: false, remote: false, isCurrent: () => true, upsert: vi.fn(async () => {}) }) }));
vi.mock("../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../audio/kidAudio", () => ({ kidSfx: vi.fn(), kidSay: vi.fn() }));
vi.mock("../rewards/KidSouvenir", () => ({ KidFinishMoment: () => <div data-finish-moment="" /> }));
vi.mock("./studioShell", () => ({ StudioSky: () => <div data-sky="" /> }));

import { StudioQuest } from "./StudioQuest";
import { QUEST_STEPS, QUEST_CHOICES, STUDIO_QUEST_ID, questChoiceText } from "./studioProgress";

const quest = (onHome = () => {}) => renderToStaticMarkup(<StudioQuest onHome={onHome} />);
function childFacing(html: string): string {
  const attrs = [...html.matchAll(/\s(?:aria-label|title|alt|aria-valuetext)="([^"]*)"/g)].map((m) => m[1]);
  return [html.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " "), ...attrs].join(" ");
}
const steps = (n: number) => QUEST_STEPS.slice(0, n).map((step) => ({ id: `${STUDIO_QUEST_ID}:${step}`, questId: STUDIO_QUEST_ID, step, choice: QUEST_CHOICES[step][0] }));

beforeEach(() => { h.lang = "en"; h.quest = []; });

describe("KS3-I C6: the quest page", () => {
  for (const lang of ["en", "he"] as const) {
    it.each([0, 2, QUEST_STEPS.length])(`${lang}: with %s steps taken it shows no numeral`, (n) => {
      h.lang = lang; h.quest = steps(n);
      const html = quest();
      expect(html).toContain("data-studio-quest");
      expect(childFacing(html)).not.toMatch(/\d/);
    });
  }
  it.each(["en", "he"] as const)("keeps physical locations and previews the chosen props in %s", lang => {
    h.lang = lang;
    h.quest = [];
    expect(quest()).toContain('data-choice-step="spot" dir="ltr"');
    h.quest = steps(1);
    expect(quest()).toContain('item-cushion.webp');
    expect(quest()).toContain('rest-rug.webp');
  });
  it("a step not yet taken is a dot, a step taken is a check", () => {
    h.quest = steps(1);
    const html = quest();
    expect(html.match(/studio-v2__quest-dot/g)).toHaveLength(QUEST_STEPS.length - 1);
  });
  it("before the end there is no finish pair", () => {
    h.quest = steps(2);
    expect(quest()).not.toContain("data-studio-quest-finish");
  });
  for (const lang of ["en", "he"] as const) it(`${lang}: the finish shows two choices — look closer, then the large way back home`, () => {
    h.lang = lang; h.quest = steps(QUEST_STEPS.length);
    const html = quest();
    const pair = html.slice(html.indexOf("data-studio-quest-finish"));
    const buttons = [...pair.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain("data-studio-quest-again");
    expect(buttons[0]).toContain("studio-v2__glass-button");
    expect(buttons[1]).toContain("data-studio-quest-home");
    expect(buttons[1]).toContain("studio-v2__action-button");
    expect(pair).toContain(lang === "he" ? "מבט מקרוב" : "Look closer");
    expect(pair).toContain(lang === "he" ? "בית" : "Home");
    expect(pair).toContain('aria-controls="studio-quest-picture"');
    expect(html.indexOf("data-finish-moment")).toBeLessThan(html.indexOf("data-studio-quest-finish"));
  });
  for (const lang of ["en", "he"] as const) it(`${lang}: a saved room shows the actual choices once, in physical room coordinates`, () => {
    h.lang = lang;
    h.quest = steps(QUEST_STEPS.length);
    const html = quest();
    expect(html).toContain('data-spot="left"');
    expect(html).toContain('data-pause="quiet"');
    expect(html).toContain('data-soft="pillow"');
    expect(html).toContain('class="studio-quest__lamp"');
    expect(html).not.toContain('studio-keepsakes__choices-kept');
    expect(childFacing(html).split(questChoiceText[lang].pillow)).toHaveLength(2);
    h.quest = steps(QUEST_STEPS.length).map(row => ({ ...row, choice: QUEST_CHOICES[row.step].at(-1) }));
    const sunny = quest();
    expect(sunny).toContain('data-spot="right"');
    expect(sunny).toContain('data-pause="look"');
    expect(sunny).toContain('data-soft="blanket"');
    expect(sunny).not.toContain('class="studio-quest__lamp"');
    expect(childFacing(sunny)).toContain(questChoiceText[lang].blanket);
  });
  it("Back is the quest's own onHome (the prop is wired, no longer ignored)", () => {
    const source = readFileSync(new URL("./StudioQuest.tsx", import.meta.url), "utf8");
    expect(source).toMatch(/function Quest\(\{ childId, onHome \}/);
    expect(source).toMatch(/data-studio-quest-home="" onClick=\{onHome\}/);
  });
});
