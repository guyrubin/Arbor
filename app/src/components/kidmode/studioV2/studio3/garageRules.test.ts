import { describe, expect, it } from "vitest";
import { GARAGE_ADDONS, GARAGE_RUN_MS, GARAGE_WHEELS, garageMissionDone, garageOutcome, garagePower, nextWinds, type GarageBuild, type GarageWinds } from "./garageRules";

const all: GarageBuild[] = GARAGE_WHEELS.flatMap((wheels) => ([1, 2, 3] as GarageWinds[]).flatMap((winds) => GARAGE_ADDONS.map((addon) => ({ wheels, winds, addon }))));

describe("Chaos Garage rules (KS-03/04)", () => {
  it("every one of the 27 builds has exactly one authored outcome, deterministically", () => {
    expect(all).toHaveLength(27);
    for (const b of all) expect(garageOutcome(b)).toBe(garageOutcome({ ...b }));
    expect(new Set(all.map(garageOutcome))).toEqual(new Set(["short", "boing", "jump", "splash", "loop"]));
  });
  it("power is the wind-up plus one for big wheels", () => {
    expect(garagePower({ wheels: "big", winds: 1, addon: "flag" })).toBe(2);
    expect(garagePower({ wheels: "small", winds: 3, addon: "flag" })).toBe(3);
  });
  it("too little power never leaves the start, whatever the add-on", () => {
    for (const addon of GARAGE_ADDONS) {
      expect(garageOutcome({ wheels: "small", winds: 1, addon })).toBe("short");
      expect(garageOutcome({ wheels: "bouncy", winds: 1, addon })).toBe("short");
    }
  });
  it("each add-on is a visible cause: wing flies, bumper boings, a flag needs full power", () => {
    expect(garageOutcome({ wheels: "small", winds: 2, addon: "wing" })).toBe("jump");
    expect(garageOutcome({ wheels: "small", winds: 2, addon: "bumper" })).toBe("boing");
    expect(garageOutcome({ wheels: "small", winds: 2, addon: "flag" })).toBe("splash");
    expect(garageOutcome({ wheels: "small", winds: 3, addon: "flag" })).toBe("jump");
  });
  it("the one secret is bouncy wheels, three winds and the wing", () => {
    expect(all.filter((b) => garageOutcome(b) === "loop")).toEqual([{ wheels: "bouncy", winds: 3, addon: "wing" }]);
  });
  it("the mission (5–8) is crossing the water; a result is never a score", () => {
    expect(garageMissionDone("jump")).toBe(true);
    expect(garageMissionDone("loop")).toBe(true);
    for (const o of ["short", "boing", "splash"] as const) expect(garageMissionDone(o)).toBe(false);
  });
  it("every outcome has a run length, and the wind-up cycles 1→2→3→1", () => {
    for (const b of all) expect(GARAGE_RUN_MS[garageOutcome(b)]).toBeGreaterThan(0);
    expect([nextWinds(1), nextWinds(2), nextWinds(3)]).toEqual([2, 3, 1]);
  });
});
