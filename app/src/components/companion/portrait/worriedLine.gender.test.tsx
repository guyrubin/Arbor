import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WorriedLine } from "./AreaPanel";
import { fill, portraitRingsCopy } from "./portraitRingsCopy";

/* V15 wave 3 — the Worried line is shared by the portrait's AreaPanel and the
   area page's NoMatch block. A girl named Mia read "Mia stopped doing
   something they used to do": `fill` only resolved Hebrew slashes. Both
   callers pass childProfile.gender ("girl" | "boy" | "other" | "unspecified"),
   so the fix lives in `fill`. Synthetic name only. */

const WANT: Record<string, Record<"en" | "he", string>> = {
  girl: { en: "Worried, or Mia stopped doing something she used to do?", he: "דואגים, או שMia הפסיקה לעשות משהו שעשתה קודם?" },
  boy: { en: "Worried, or Mia stopped doing something he used to do?", he: "דואגים, או שMia הפסיק לעשות משהו שעשה קודם?" },
  // HE "unknown" is lib/hebrewSlashGender's grammatical generic (never a slash on screen).
  unknown: { en: "Worried, or Mia stopped doing something they used to do?", he: "דואגים, או שMia הפסיק לעשות משהו שעשה קודם?" },
};

describe("WorriedLine takes the child's stored gender (portrait and area-page NoMatch)", () => {
  for (const g of ["girl", "boy", "unknown"] as const) for (const lang of ["en", "he"] as const) {
    it(`${g} · ${lang}`, () => {
      const gender = g === "unknown" ? null : g;
      const html = renderToStaticMarkup(<WorriedLine name="Mia" copy={portraitRingsCopy(lang)} gender={gender} />);
      expect(/class="pr-worried-t">([^<]*)</.exec(html)?.[1]).toBe(WANT[g][lang]);
      expect(html).toContain(`aria-label="${WANT[g][lang]}"`);
    });
  }

  it("other/unspecified stay neutral in English", () => {
    for (const g of ["other", "unspecified", undefined]) expect(fill(portraitRingsCopy("en").worriedTitle, { name: "Mia" }, g)).toContain("they used to do");
  });

  it("only the template is pronoun-resolved: a parent's words in a slot are never rewritten", () => {
    expect(fill("{name}: {words}", { name: "Mia", words: "they said hi" }, "girl")).toBe("Mia: they said hi");
  });
});
