import { expect, it } from "vitest";
import { departurePlan, margin } from "./DepartureCheck";
it("keeps unknown time separate from zero and counts the buffer once", () => {
  expect(margin(["8","6","1","3"])).toBe(-2);
  expect(margin(["10","6","1","3"])).toBe(0);
  expect(margin(["10","6","0","3"])).toBe(1);
  for (const v of ["", " ", "-2", "9999", "2e2"]) expect(margin(["10",v,"1","3"])).toBeNull();
});

it("compares alternatives against the same deadline without assuming help", () => {
  const values = ["8","6","1","3"];
  const move = departurePlan("en", values, 2, "1", [1,2]);
  expect(move.fit).toContain("exactly");
  expect(move.draft).toContain("Minutes to protect it 1");
  expect(move.draft).toContain("everyone involved agrees");
  expect(move.draft).toContain("Did we leave on time? Yes. Did the creation stay intact? No.");
  expect(departurePlan("en", values, 3, "1", [0,0]).fit).toBe("Minutes short · 2");
  expect(departurePlan("he", values, 1, "0", [2,1]).draft).toContain("יצאנו בזמן? לא. היצירה נשארה שלמה? כן.");
});
it("keeps missing estimates and outcomes unknown and excludes invalid input", () => {
  const p = departurePlan("en", ["4","6","1","oops"], 1, "", [0,0]);
  expect(p.leave).toContain("past the planned departure · 3");
  expect(p.fit).toBe("Unknown");
  expect(p.draft).not.toMatch(/oops|Did we leave|Did the creation/);
  expect(departurePlan("he", ["","6","1","2"], 2, "1", [0,3]).fit).toBe("לא ידוע");
});
