import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A2-13: the review sheet sends the household's children, so the server can hide
// each child's name from the model, not only one. The sign-up opening reads the
// message before the parent enters any child's name (share → review → names), so
// it sends none, as on main; a re-read there would hide a first child named
// after a weekday or month (שני, May) from the dates on that screen.
const SRC = new URL("../../", import.meta.url).pathname;
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (statSync(p).isDirectory()) return f === "node_modules" ? [] : files(p);
  return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

describe("A2-13 — which family-plan reads send the household's names", () => {
  const sites = files(SRC).flatMap((p) => {
    const text = readFileSync(p, "utf8");
    return [...text.matchAll(/api\.extractFamilyPlan\((.*)$/gm)].map((m) => ({ p: p.slice(SRC.length), args: m[1] }));
  });
  const at = (p: string) => sites.find((s) => s.p === p)?.args ?? "";

  it("finds the callers (review sheet and the sign-up opening)", () => {
    expect(sites.map((s) => s.p).sort()).toEqual(["components/auth/FamilyOpening.tsx", "components/familyPlan/ReviewSheet.tsx"]);
  });

  it.each(["childName", "otherChildNames"])("the review sheet passes %s", (field) => {
    expect(at("components/familyPlan/ReviewSheet.tsx")).toContain(field);
  });

  it("the sign-up opening sends no names: none are entered before its read", () => {
    expect(at("components/auth/FamilyOpening.tsx")).not.toMatch(/childName|otherChildNames/);
  });
});
