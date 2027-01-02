import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import PracticeGame, { echoBeats } from "./PracticeGame";

it.each(["en", "he"] as const)("offers parent-led rhythm choices in %s", lang => {
  const html = renderToStaticMarkup(<PracticeGame lang={lang} />);
  expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
  expect(html).toContain(lang === "he" ? "תנועות" : "Movements");
  expect(html).toContain(lang === "he" ? "צלילים" : "Sounds");
  for (const mode of ["sound", "movement"] as const) {
    for (const length of [2, 3, 4]) {
      const patterns = [0, 1, 2].map(round => echoBeats(lang, mode, round, length));
      expect(new Set(patterns.map(p => p.join(","))).size).toBe(3);
      expect(patterns.every(p => p.length === length && p.every(Boolean))).toBe(true);
    }
  }
});
