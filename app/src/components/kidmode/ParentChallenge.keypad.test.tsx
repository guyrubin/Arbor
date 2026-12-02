/** Polish 2 Dec (KS-Studio §4): the grown-up gate is drawn as a sheet with an
 *  eyebrow, the sum as its question, a 1–9 / 0 / delete keypad and the line
 *  about what Together shows. The one input, the submit button and the
 *  left-to-right sum that the browser checks drive stay in place. */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { en, he } from "../../lib/i18nElevation/gate";

vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ t: (key: string, vars?: Record<string, string | number>) => vars ? `${key}:${JSON.stringify(vars)}` : key, uiLang: "en" }) }));

import { ParentChallenge } from "./ParentChallenge";

const html = () => renderToStaticMarkup(<ParentChallenge onSuccess={() => undefined} onDismiss={() => undefined} />);

describe("the grown-up gate, as KS-Studio draws it", () => {
  it("names itself, asks the sum as its question and offers a keypad", () => {
    const out = html();
    expect(out).toContain("elev.gate.eyebrow");
    expect(out).toMatch(/id="parent-challenge-title"[^>]*>elev\.gate\.whatIs /);
    // The sum keeps its left-to-right span (kids-exit-browser reads it).
    expect(out).toMatch(/<bdi dir="ltr"[^>]*><span[^>]*>\d+ \+ \d+<\/span><\/bdi>/);
    for (const key of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "del"]) expect(out).toContain(`data-gate-key="${key}"`);
    expect(out).toContain('aria-label="elev.gate.keyDelete"');
    expect(out).toContain("elev.gate.after");
  });

  it("keeps one input and one filled submit (the keypad keys are tonal buttons)", () => {
    const out = html();
    expect(out.match(/<input/g)).toHaveLength(1);
    expect(out.match(/type="submit"/g)).toHaveLength(1);
    expect(out).toContain('inputMode="none"');
  });

  it("the new gate words exist in both languages", () => {
    for (const key of ["elev.gate.eyebrow", "elev.gate.whatIs", "elev.gate.keyDelete", "elev.gate.after"]) {
      expect(en[key], key).toBeTruthy();
      expect(he[key], key).toBeTruthy();
    }
  });
});
