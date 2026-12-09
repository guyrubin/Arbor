import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A2-13: every caller of the family-plan read sends the household's children,
// so the server can hide each child's name from the model, not only one.
const SRC = new URL("../../", import.meta.url).pathname;
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (statSync(p).isDirectory()) return f === "node_modules" ? [] : files(p);
  return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

describe("A2-13 — every family-plan read sends the household's names", () => {
  const sites = files(SRC).flatMap((p) => {
    const text = readFileSync(p, "utf8");
    return [...text.matchAll(/api\.extractFamilyPlan\((.*)$/gm)].map((m) => ({ p: p.slice(SRC.length), args: m[1] }));
  });

  it("finds the callers (review sheet and the sign-up opening)", () => {
    expect(sites.map((s) => s.p).sort()).toEqual(["components/auth/FamilyOpening.tsx", "components/familyPlan/ReviewSheet.tsx"]);
  });

  it.each(["childName", "otherChildNames"])("each caller passes %s", (field) => {
    for (const s of sites) expect(s.args, s.p).toContain(field);
  });
});
