import { describe, expect, it } from "vitest";
import { ALL_MILESTONES } from "../../../lib/milestoneData";
import type { Milestone } from "../../../types";
import { ageParts, areaRows, mapBands, milestoneMap } from "./milestoneMap";

/* H15 (Arbor 2.0) — the milestone map's model: three bands at the child's
   age, CDC 2022 rows only, a today line between the child's band and the
   next, numbers per area, no totals. */
const catalogue = (): Milestone[] => ALL_MILESTONES.map(m => ({ ...m }));

describe("milestoneMap", () => {
  it("at 44 months the bands are 30 (context), 36 (now) and 48 (next)", () => {
    expect(mapBands(44).map(b => [b.key, b.months])).toEqual([["context", 30], ["now", 36], ["next", 48]]);
  });
  it("only CDC 2022 rows of those bands; the today line sits between now and next", () => {
    const model = milestoneMap(catalogue(), 44);
    expect(model.rows.length).toBeGreaterThan(0);
    for (const r of model.rows) {
      expect(r.milestone.source?.org).toBe("CDC");
      expect([30, 36, 48]).toContain(r.band === "context" ? 30 : r.band === "now" ? 36 : 48);
    }
    const now = model.bands.find(b => b.key === "now")!.radius;
    const next = model.bands.find(b => b.key === "next")!.radius;
    expect(model.todayRadius).toBeGreaterThan(now);
    expect(model.todayRadius).toBeLessThan(next);
  });
  it("seen, next (Arbor's one pick) and not noticed yet; numbers run 1..n per area, context unnumbered", () => {
    const ms = catalogue();
    const model0 = milestoneMap(ms, 44);
    const talk = areaRows(model0, "talking");
    const [a, b] = talk.filter(r => r.band === "now");
    const marked = ms.map(m => (m.id === a.milestone.id ? { ...m, checked: true, observationStatus: "yes" as const } : m));
    const model = milestoneMap(marked, 44, { talking: b.milestone.id });
    const rows = areaRows(model, "talking");
    expect(rows.find(r => r.milestone.id === a.milestone.id)?.state).toBe("seen");
    expect(rows.find(r => r.milestone.id === b.milestone.id)?.state).toBe("next");
    const numbered = rows.filter(r => r.n !== null).map(r => r.n);
    expect(numbered).toEqual(numbered.map((_, i) => i + 1));
    expect(rows.filter(r => r.band === "context").every(r => r.n === null)).toBe(true);
    // A Not yet answer is never "next": the row is not noticed yet, asked again later.
    const answered = marked.map(m => (m.id === b.milestone.id ? { ...m, observationStatus: "not_yet" as const } : m));
    expect(areaRows(milestoneMap(answered, 44, { talking: b.milestone.id }), "talking").find(r => r.milestone.id === b.milestone.id)).toMatchObject({ state: "open", answer: "not_yet" });
  });
  it("the model carries no totals or shares", () => {
    const model = milestoneMap(catalogue(), 44) as unknown as Record<string, unknown>;
    expect(Object.keys(model).sort()).toEqual(["bands", "noAgeLine", "rows", "todayRadius"]);
    expect(ageParts(44)).toEqual({ years: 3, months: 8 });
  });
});
