/** H36 (Arbor 2.0 Release 2): the caregiver task view, rendered (static markup)
 * in EN and HE. One ask, its instructions, "Picked up", access that ends; one
 * filled button per state; never the child's record. Synthetic only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: null, signOut: async () => {} }) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: "en" }) }));
import { CARER_COPY, CarerTaskBody } from "./CarerGate";
import type { CarerTask } from "../../lib/familyPlan/carerView";

const task = (over: Partial<CarerTask> = {}): CarerTask => ({ grantId: "g1", childFirstName: "Dylan", askedBy: "Maya", title: "Early pickup", date: "2026-11-24", time: "13:00", version: 1,
  status: "asked", note: "Kindergarten closes early.", instructions: ["Sunflower group, gate B"], endsAt: "2026-11-26T00:00:00.000Z", ...over });
const noop = () => {};
const render = (t: CarerTask | null, lang: "en" | "he" = "en", failure: "verify" | "wrong" | "ended" | "error" | null = null) =>
  renderToStaticMarkup(<CarerTaskBody task={t} failure={failure} busy={false} lang={lang} c={CARER_COPY[lang]} onYes={noop} onNo={noop} onPickedUp={noop} onHandBack={noop} onRetry={noop} onClose={noop} onSignOut={noop} />);
const filled = (html: string) => (html.match(/class="carer-primary/g) ?? []).length;

describe("H36 · the caregiver's one ask", () => {
  for (const lang of ["en", "he"] as const) {
    const c = CARER_COPY[lang];
    it(`${lang}: asked → the ask, the note, Yes (filled) and Can't this time; the scope line`, () => {
      const html = render(task(), lang);
      expect(html).toContain("Early pickup");
      expect(html).toContain("Kindergarten closes early.");
      expect(html).toContain('data-testid="carer-yes"');
      expect(html).toContain('data-testid="carer-no"');
      expect(filled(html)).toBe(1);
      expect(html).not.toContain("Sunflower group");
      expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    });
    it(`${lang}: after yes → only what the task needs, Picked up (the one filled button), Hand it back`, () => {
      const html = render(task({ status: "accepted" }), lang);
      expect(html).toContain("Sunflower group, gate B");
      expect(html).toContain('data-testid="carer-picked-up"');
      expect(html).toContain('data-testid="carer-hand-back"');
      expect(filled(html)).toBe(1);
    });
    it(`${lang}: done → "Picked up · time", no button to act, access ended`, () => {
      const html = render(task({ status: "done", doneAt: "2026-11-24T11:04:00.000Z" }), lang);
      expect(html).toContain('data-testid="carer-done"');
      expect(filled(html)).toBe(0);
      expect(html).toContain(c.ended);
    });
    it(`${lang}: a 403 says the access ended or the ask is for another address; never a blank page`, () => {
      expect(render(null, lang, "ended")).toContain(c.ended);
      expect(render(null, lang, "wrong")).toContain(c.wrongAccount);
    });
  }
  it("Hebrew copy is Hebrew, gender-neutral (no slash forms), same keys as English", () => {
    expect(Object.keys(CARER_COPY.he).sort()).toEqual(Object.keys(CARER_COPY.en).sort());
    for (const v of Object.values(CARER_COPY.he)) {
      const line = typeof v === "function" ? (v as (x: string) => string)("x") : v;
      expect(line.replace(/x/g, "")).not.toMatch(/[A-Za-z]/);
      expect(line).not.toMatch(/\/[הת]\b/);
    }
  });
  it("the view never names the child's record: no portrait, Care or plan fields reach it", () => {
    const html = render(task({ status: "accepted" }));
    expect(html).not.toMatch(/portrait|milestone|appointment|behaviorLog/i);
  });
});
