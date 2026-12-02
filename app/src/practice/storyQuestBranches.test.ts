/**
 * H23 (KS-Studio "Play depth") — Story Quest has no wrong picks: every choice
 * opens its own next page, each story has three endings, and every word is in
 * English and Hebrew. Content checks (no render).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ADVENTURE_SCENARIOS, adventureEnding, adventurePage, adventureRunLength } from "./content";

const he = (s: string) => /[֐-׿]/.test(s) && !/[A-Za-z]/.test(s.replace(/\{name\}/g, "")) && !s.includes("/");

describe("H23 · Story Quest: every choice is a story", () => {
  for (const story of ADVENTURE_SCENARIOS) {
    it(`${story.id}: three endings, every choice leads somewhere, no grading field`, () => {
      expect(story.endings).toHaveLength(3);
      const start = adventurePage(story, story.start)!;
      expect(start.choices).toHaveLength(3);
      // The three first choices open three different pages; each path ends its own way.
      const middles = new Set(start.choices.map((c) => c.next));
      expect(middles.size).toBe(3);
      const reached = new Set<string>();
      for (const id of middles) {
        const page = adventurePage(story, id)!;
        expect(page, id).toBeTruthy();
        for (const c of page.choices) { expect(adventureEnding(story, c.next), c.next).toBeTruthy(); reached.add(c.next); }
      }
      expect(reached.size).toBe(3);
      for (const page of story.pages) for (const c of page.choices) expect(Object.keys(c)).not.toContain("correct");
      expect(adventureRunLength(story)).toBe(3);
    });
    it(`${story.id}: every page, choice, line and ending in EN and HE`, () => {
      const all = [story.intro, ...story.pages.flatMap((p) => [p.prompt, ...p.choices.flatMap((c) => [c.text, c.line])]), ...story.endings.map((e) => e.text)];
      for (const b of all) { expect(b.en.trim()).not.toBe(""); expect(he(b.he), b.he).toBe(true); }
    });
  }
  it("the kid page shows no 'not yet' state and no retry line", () => {
    const src = readFileSync(path.join(__dirname, "../components/practice/AdventuresTab.tsx"), "utf8");
    expect(src).not.toContain('"wrong"');
    expect(src).not.toContain("elev.practice.adventures.tryAnother");
    expect(src).toContain("correct: true");
  });
});
