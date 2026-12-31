import { describe, expect, it } from "vitest";
import { EchoRound, SkyshiftRound, FlipRound } from "./round";
import { nextRound, playCue } from "./coaching";

describe("Horizon play cues", () => {
  it("offers the fork before talking about a streak, and never promises turbo at the finish", () => {
    const flight = new SkyshiftRound();
    flight.streak = 2;
    expect(playCue(flight, false)).toContain("turbo");
    flight.passed = 3;
    expect(playCue(flight, true)).toContain("זהב");
    flight.passed = flight.gates.length - 1;
    expect(playCue(flight, false) ?? "").not.toContain("turbo");
  });
  it("shows the upcoming order during cooldown and leaves aiming feedback alone", () => {
    const flip = new FlipRound();
    flip.wait = 1;
    expect(playCue(flip, false)).toContain("hat");
    flip.wait = 0;
    flip.aim(520);
    expect(playCue(flip, true)).toBeUndefined();
  });
  it("only asks for a last deposit with gems to bank", () => {
    const echo = new EchoRound();
    echo.time = echo.seconds - 5;
    expect(playCue(echo, true)).toBeUndefined();
    echo.carried = 1;
    expect(playCue(echo, true)).toContain("הביתה");
  });
  it("keeps even a zero-point pass fair, but varies solo replays", () => {
    const solo = nextRound({ key: 0, course: 0 }, null);
    const pass = nextRound(solo, 0);
    expect(pass.course).toBe(solo.course);
    expect(pass.key).not.toBe(solo.key);
    expect(nextRound(pass, pass.mark).course).toBe(solo.course);
    expect(nextRound(solo, null).course).not.toBe(solo.course);
  });
});
