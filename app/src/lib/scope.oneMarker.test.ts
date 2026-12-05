/**
 * A2-03 / SHELL-02 / NOW-05 / FORYOU-08 — one scope marker per screen (A-System §2, DS-Scope §1).
 * The shell's scope chip (AccountMenu, `data-scope-chip`) is the marker on every screen, desk and
 * phone; no page draws a scope chip of its own (Week's family chip and For you's "You" chip are
 * gone now that the shell says "Family · …" and "You · …").
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_DRAWS_SCOPE, homeIdForTab } from "./navigation";
import { ROUTE_IDS } from "./routes";
import { scopeShownFor } from "./scope";

const SRC = new URL("../", import.meta.url).pathname;
const files: { rel: string; code: string }[] = [];
const walk = (dir: string) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts|css)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) files.push({ rel: p.slice(SRC.length), code: readFileSync(p, "utf8") });
  }
};
walk(join(SRC, "components"));

describe("A2-03 · one scope marker per screen", () => {
  it("no page draws its own scope chip: the shell's is the only one (the desk scope line is never hidden)", () => {
    expect([...PAGE_DRAWS_SCOPE]).toEqual([]);
    const pageChips = files.filter((f) => /fyw-scope|data-testid="week-family"|wk14-family/.test(f.code)).map((f) => f.rel);
    expect(pageChips).toEqual([]);
    const chipOwners = files.filter((f) => /\bdata-scope-chip\b/.test(f.code)).map((f) => f.rel);
    expect(chipOwners).toEqual(["components/layout/AccountMenu.tsx"]);
  });

  it("every route carries exactly one scope: Family on Family, You on For you, the child elsewhere (Now and coach included)", () => {
    for (const tab of ROUTE_IDS) {
      const scope = scopeShownFor(homeIdForTab(tab), tab);
      expect(["family", "child", "you"], tab).toContain(scope);
    }
    expect(scopeShownFor(homeIdForTab("overview"), "overview")).toBe("child");
    expect(scopeShownFor(homeIdForTab("weekly"), "weekly")).toBe("child");
    expect(scopeShownFor(homeIdForTab("coach"), "coach")).toBe("child");
    expect(scopeShownFor(homeIdForTab("family-plan"), "family-plan")).toBe("family");
    expect(scopeShownFor(homeIdForTab("masterclasses"), "masterclasses")).toBe("you");
    expect(scopeShownFor(homeIdForTab("development"), "development")).toBe("child");
    // Safety's contacts follow the child in view: its marker names that child.
    expect(scopeShownFor(homeIdForTab("safety"), "safety")).toBe("child");
  });

  it("the chip's picture follows its scope: stacked initials for the family, the parent for You", () => {
    const menu = readFileSync(join(SRC, "components/layout/AccountMenu.tsx"), "utf8");
    expect(menu).toMatch(/scope === "family" && profiles\.length > 1/);
    expect(menu).toMatch(/data-scope-faces/);
    // Rule 3: one child, no "Family ·" prefix — the chip is the child chip.
    expect(menu).toMatch(/designed === "family" && profiles\.length < 2 \? "child"/);
  });
});
