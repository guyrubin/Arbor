import { describe, expect, it } from "vitest";
import { localized, routineById } from "./routines";

describe("BD-13 • screen wind-down", () => {
  it.each(["en", "he"] as const)("%s: describes the warning, timer and next choice without promising an outcome", (lang) => {
    const screens = routineById("screens");
    const why = localized(screens.why, lang);
    const steps = screens.steps.map((step) => localized(step.label, lang));
    expect(screens.steps.map((step) => step.key)).toEqual(["s1", "s2", "s3"]);
    expect(why).toMatch(lang === "en" ? /five minutes.*timer.*choose/i : /חמש דקות.*טיימר.*בוחרים/);
    expect(steps[0]).toMatch(lang === "en" ? /five minutes/i : /חמש דקות/);
    expect(steps[1]).toMatch(lang === "en" ? /timer rings/i : /הטיימר מצלצל/);
    expect(steps[2]).toMatch(lang === "en" ? /choose/i : /בוחרים/);
    expect([why, ...steps].join(" ")).not.toMatch(/without a fight|conflict[- ]free|villain|בלי ריב|ללא ריב|הרע/i);
  });
});
