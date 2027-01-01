import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PracticeShelf } from "./PracticeShelf";

vi.mock("../../lib/plans/usePlanVisibility", () => ({
  usePlanVisibility: () => ({ composable: { "plan-poo-sit": { en: true, he: false }, "plan-dropoff": { en: true, he: true } } }),
}));

describe("parent practice navigation", () => {
  it.each(["en", "he"] as const)("links only eligible topics and keeps the chooser in %s", lang => {
    const html = renderToStaticMarkup(<PracticeShelf lang={lang} />);
    expect(html).toContain("#/plans?challenge=all");
    expect(html).toContain("#/plans?challenge=plan-dropoff");
    expect(html.includes("challenge=plan-poo-sit")).toBe(lang === "en");
    expect(html).not.toContain("plan-sleep-alone");
    expect(html).toContain(lang === "he" ? "פרידה בגן" : "Goodbyes at drop-off");
  });
});
