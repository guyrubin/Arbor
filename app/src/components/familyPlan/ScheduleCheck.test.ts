import { expect, it } from "vitest";
import { compareTimes } from "./ScheduleCheck";

it("checks actual intervals, travel and time reserved without inferring availability", () => {
  const check = (start: string, travel = "15", rest = "0") =>
    compareTimes("15:00", "15:30", start, "16:00", travel, rest);
  expect(check("15:10", "")).toEqual({ kind: "unknown", overlap: 20 });
  expect(check("15:40")).toMatchObject({ margin: -5, earliest: 945, latestEnd: 965 });
  expect(check("15:45")).toMatchObject({ margin: 0 });
  expect(check("15:45", "15", "5")).toMatchObject({ margin: -5 });
  for (const travel of ["-1", "9.5", "1441", " "]) expect(check("15:45", travel).kind).toBe("unknown");
  expect(check("16:00").kind).toBe("order");
  expect(check("25:10").kind).toBe("missing");
  expect(compareTimes("10:00", "12:00", "10:15", "10:20", "0", "0")).toMatchObject({ overlap: 5, margin: -105 });
});
