import { expect, it } from "vitest";
import { margin } from "./DepartureCheck";
it("keeps unknown time separate from zero and counts the buffer once", () => {
  expect(margin(["8","6","1","3"])).toBe(-2);
  expect(margin(["10","6","1","3"])).toBe(0);
  expect(margin(["10","6","0","3"])).toBe(1);
  for (const v of ["", " ", "-2", "9999", "2e2"]) expect(margin(["10",v,"1","3"])).toBeNull();
});
