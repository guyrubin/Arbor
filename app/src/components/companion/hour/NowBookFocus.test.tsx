import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { activePlans, recordNight } from "../../../lib/plans/planWeek";
import { NOW_HOUR_COPY } from "./nowHourCopy";
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ uiLang: "en", t: (key: string, vars?: Record<string, string | number>) => translate("en", key, vars) }) };
});
import { NowBookFocus, EveningChips, bookFocusStrip } from "./NowBookFocus";

/** NOW-02/03 (AB-Now-D evening, AB-Phone): tonight's book as Now's focus card. */
const NOW = new Date(2026, 11, 4, 19, 10);
const at = new Date(2026, 10, 26, 18).toISOString();
const row = { id: "plan-dropoff.x", bookId: "plan-dropoff.x", kind: "plan", pattern: "plan-dropoff", lang: "en", stepMenuIds: ["goodbye-ritual", "thing-from-home", "door-opens-again"], minutes: 5, time: "evening", boxItemIds: ["book"], durationDays: 14, approvedAt: at, createdAt: at, approvedBy: "p", updatedAt: at, status: "active" };
const plan = activePlans([row], NOW)[0];

const render = (lang: "en" | "he", desk: boolean, p = plan) => renderToStaticMarkup(<NowBookFocus plan={p} lang={lang} childName="Noa" now={NOW} desk={desk}
  copy={NOW_HOUR_COPY[lang]} bedtimeFrom="20:00" routine={null} source="your plan of 26 Nov" titleId="t"
  primaryAttrs={{ "data-primary-move": "choose-next-step" }} onOpen={vi.fn()} onRead={vi.fn()} onUndoNight={vi.fn()} />);

describe("NowBookFocus", () => {
  it("is built from the running plan book", () => { expect(plan).toBeTruthy(); });
  it.each(["en", "he"] as const)("desk (%s): cover, timed kicker, serif title, track, night dots, Open book + Read it on the phone, source; one primary", (lang) => {
    const html = render(lang, true);
    for (const id of ["now-book-cover", "now-book-kicker", "now-evening-strip", "now-book-read", "now-book-source"]) expect(html).toContain(`data-testid="${id}"`);
    expect(html).toContain("19:55");
    expect(html).toContain("data-plan-open");
    expect(html).toContain("data-plan-trail");
    expect(html.match(/data-primary-move=/g)).toHaveLength(1);
    // Not the old card: no yes/no night question, no "How Arbor decides" foot.
    expect(html).not.toMatch(/How Arbor decides|Not tonight/);
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/%|score/i);
  });
  it("phone: no track, no second button inside the card (the chips sit under the greeting)", () => {
    const html = render("en", false);
    expect(html).not.toContain('data-testid="now-evening-strip"');
    expect(html).not.toContain('data-testid="now-book-read"');
    const chips = renderToStaticMarkup(<EveningChips strip={bookFocusStrip({ plan, now: NOW, bedtimeFrom: "20:00", routine: null, copy: NOW_HOUR_COPY.en, lang: "en" })} copy={NOW_HOUR_COPY.en} name="Noa" />);
    expect(chips).toContain('data-testid="now-evening-strip"');
    expect(chips).toContain("20:00");
  });
  it("a confirmed night shows its receipt with Undo", () => {
    const kept = { ...plan, doc: recordNight(plan.doc, NOW) };
    const html = render("en", true, kept);
    expect(html).toContain('data-testid="now-book-night-kept"');
    expect(html).toContain("data-plan-night-done");
  });
});
