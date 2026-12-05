/**
 * H07 (Arbor 2.0, DS-Scope §4) — every screen carries one scope marker; the honesty gate keeps
 * the Family and You markers off until their data stops following the child (A2-03 opened it).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { translate } from "./i18n";
import { homeIdForTab, type HomeId } from "./navigation";
import { ROUTE_IDS } from "./routes";
import { LIVE_SCOPE, PLACE_SCOPE, familyNames, scopeFor, scopeLabel, scopeShownFor } from "./scope";

const tEn = (k: string, v?: Record<string, string | number>) => translate("en", k, v);
const tHe = (k: string, v?: Record<string, string | number>) => translate("he", k, v);
const KIDS = [{ id: "d", name: "Dylan Cohen" }, { id: "l", name: "Leni" }];

describe("H07 · the scope each place is about (the design)", () => {
  it("Now and Family: the family; My child, Together and Care: one child; For you: you", () => {
    expect(PLACE_SCOPE).toEqual({ now: "family", family: "family", child: "child", together: "child", learn: "you", care: "child", talk: "family" });
    expect(scopeFor("care", "safety")).toBe("family");
    expect(scopeFor("care", "consult")).toBe("child");
  });
});

describe("H07 · the honesty gate", () => {
  it("A2-03: open — the plan is the household's and the reads are the parent's, so Now and Family say Family and For you says You", () => {
    expect(LIVE_SCOPE).toEqual({ family: true, you: true });
    expect(scopeShownFor("now", "overview")).toBe("family");
    expect(scopeShownFor("now", "weekly")).toBe("family");
    expect(scopeShownFor("family" as HomeId, "family-plan")).toBe("family");
    expect(scopeShownFor("learn", "masterclasses")).toBe("you");
    // Switching the child moves only the child places (rule 2).
    for (const tab of ["development", "timeline", "practice", "consult"] as const) expect(scopeShownFor(homeIdForTab(tab), tab), tab).toBe("child");
  });

  it("opens per scope when its data stops following the child", () => {
    expect(scopeShownFor("now", "overview", { family: true, you: false })).toBe("family");
    expect(scopeShownFor("learn", "masterclasses", { family: true, you: false })).toBe("child");
    expect(scopeShownFor("learn", "masterclasses", { family: false, you: true })).toBe("you");
    expect(scopeShownFor("child", "development", { family: true, you: true })).toBe("child");
  });

  it("A2-03 GUARD: nothing reads the family plan, saved reads or read marks through a child-keyed hook while the gate is open", () => {
    const root = new URL("../", import.meta.url).pathname;
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk(root);
    const childKeyed = /useChildCollection\s*(?:<[\s\S]*?>)?\s*\([^)]*?,\s*(?:"(?:familyPlanDates|savedLearn|learnReads)"|FAMILY_PLAN_COLLECTION|LEARN_READS)/;
    const offenders = files.filter((f) => childKeyed.test(readFileSync(f, "utf8"))).map((f) => f.slice(root.length));
    expect(offenders, "a family or You place would follow the child again").toEqual([]);
    // The Family place and Now read the household; For you reads the parent's own.
    expect(readFileSync(join(root, "hooks/useFamilyPlan.ts"), "utf8")).toMatch(/useScopedCollection<FamilyPlanDate>\(HOUSEHOLD_PLAN_COLLECTION/);
    expect(readFileSync(join(root, "context/ArborContext.tsx"), "utf8")).toMatch(/useScopedCollection<SavedLearnItem>\(PARENT_SAVED_LEARN_COLLECTION/);
    expect(readFileSync(join(root, "learn/useLearnReads.ts"), "utf8")).toMatch(/useScopedCollection<LearnRead>\(PARENT_LEARN_READS_COLLECTION/);
  });
});

describe("H07 · the markers' words", () => {
  const childLine = "Dylan";
  it("child: the child line; one child: the family marker is the child line too (rule 3)", () => {
    expect(scopeLabel("child", { profiles: KIDS, childLine, lang: "en", t: tEn })).toBe("Dylan");
    expect(scopeLabel("family", { profiles: [KIDS[0]], childLine, lang: "en", t: tEn })).toBe("Dylan");
  });

  it("family names the children by first name, never 'both' or 'all' (rule 4)", () => {
    expect(familyNames(KIDS, "en")).toBe("Dylan and Leni");
    expect(scopeLabel("family", { profiles: KIDS, childLine, lang: "en", t: tEn })).toBe("Family · Dylan and Leni");
    const he = scopeLabel("family", { profiles: [{ id: "d", name: "דילן" }, { id: "l", name: "לני" }], childLine, lang: "he", t: tHe });
    expect(he).toBe("משפחה · דילן ולני");
    expect(scopeLabel("family", { profiles: KIDS, childLine, lang: "en", t: tEn })).not.toMatch(/\bboth\b|\ball\b/i);
  });

  it("you: 'You · {name}', or 'You' with no name; Hebrew has no Latin", () => {
    expect(scopeLabel("you", { profiles: KIDS, childLine, parentName: "Maya Levi", lang: "en", t: tEn })).toBe("You · Maya");
    expect(scopeLabel("you", { profiles: KIDS, childLine, parentName: null, lang: "en", t: tEn })).toBe("You");
    for (const k of ["scope.family", "scope.you", "scope.you.bare"]) expect(translate("he", k).replace(/\{[a-z]+\}/g, "")).not.toMatch(/[A-Za-z]/);
  });

  it("never a count or a verdict: no digits in any marker but the age the caller already shows", () => {
    for (const scope of ["family", "you"] as const) {
      expect(scopeLabel(scope, { profiles: KIDS, childLine, parentName: "Maya", lang: "en", t: tEn })).not.toMatch(/\d/);
    }
  });
});
