import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/* H17 · H37 (Arbor 2.0, board CAP-Areas) — My child › an area renders the
   six lanes in order for every area, EN and HE, with Do today in full (why,
   you need, change it, source, tried it), the moment offered from the
   parent's own words, one filled button, and no verdict. Synthetic data. */

afterEach(() => { vi.useRealTimers(); });

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  area: "talking",
  dob: "2023-08-01",
  logs: [] as unknown[],
  comp: "desk" as "desk" | "phone",
  obs: [] as unknown[],
  programs: [] as unknown[],
  gender: null as string | null,
}));
vi.mock("../../design/useComposition", () => ({ useComposition: () => state.comp }));

vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v), uiLang: state.lang }) };
});
vi.mock("../../context/ArborContext", async () => {
  const { ALL_MILESTONES } = await vi.importActual<typeof import("../../lib/milestoneData")>("../../lib/milestoneData");
  const milestones = ALL_MILESTONES.map((m) => ({ ...m, checked: false }));
  return {
    useArbor: () => ({
      childProfile: { id: "child-1", name: "Sam Example", gender: state.gender, birthDate: state.dob },
      milestones, behaviorLogs: state.logs, actionLoop: [],
      openCaptureSheet: () => undefined, seedCoach: () => undefined, fileMomentOnShelf: async () => undefined, restoreLog: async () => undefined,
      recordPracticeDose: () => undefined, removeTodayAction: async () => undefined,
    }),
  };
});
vi.mock("../../hooks/useChildCollection", () => ({
  useChildCollection: (_id: string, name: string) => ({ items: name === "programs" ? state.programs : [], loaded: true, error: false, remote: false, upsert: async () => undefined, remove: async () => undefined, replaceAll: async () => undefined }),
}));
vi.mock("../../hooks/useObservations", () => ({ useObservations: () => state.obs }));
vi.mock("../../hooks/useNoticeActions", () => ({
  useNoticeActions: () => ({ forMilestone: () => ({ onAnswer: async () => undefined }), scopeKey: "s", confirmed: true }),
}));
vi.mock("../../hooks/useHashQuery", () => ({
  useHashQuery: () => new URLSearchParams(`view=area&area=${state.area}`),
  goToRoute: () => undefined,
}));

import AreaPage from "./AreaPage";
import { DOMAIN_IDS } from "../../lib/domains/registry";
import { areaShelves } from "../../lib/areas/lanes";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

const render = () => renderToStaticMarkup(<AreaPage />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");

describe("H17 · My child › an area", () => {
  it("every area opens the same six lanes, in the same order, in both languages", () => {
    for (const lang of ["en", "he"] as const) for (const area of DOMAIN_IDS) {
      state.lang = lang; state.area = area;
      const html = render();
      const lanes = [...html.matchAll(/data-lane="([a-z]+)"/g)].map((m) => m[1]);
      expect(lanes, `${lang} ${area}`).toEqual(["record", "notice", "do", "play", "program", "ai", "others"]);
      expect(html).toContain(`data-area="${area}"`);
      expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
      expect(verdictTextTokens([text(html)]), `${lang} ${area}`).toBe(0);
      expect(text(html)).not.toMatch(/\d\s?%/);
    }
  });

  it("Talking: three catalogue items with their source, Do today in full with the five fields and Tried it", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 1) });
    state.lang = "en"; state.area = "talking";
    const html = render();
    expect((html.match(/class="ar-notice-item/g) ?? []).length).toBe(3);
    expect(html).toContain("Source: ");
    expect(html).toContain('id="ar-full"');
    // polish 2 Dec (CAP-Areas render): Purpose · Age · Time and things | Change it · Notice · Source.
    for (const k of ["Purpose", "Time and things", "Change it", "Source", "How did it go?", "Did it", "Easier", "Same", "Harder", "Next:"]) expect(html, k).toContain(k);
    expect((html.match(/data-primary-move="notice-in-area"/g) ?? []).length).toBe(1);
    expect(html).toContain("Talk Together");
    // polish 2 Dec: Seen it is each notice card's one filled pill; Not yet and Not sure sit beside it as text.
    expect((html.match(/class="ar-seen"/g) ?? []).length).toBe(3);
    expect((html.match(/class="ar-later"/g) ?? []).length).toBe(6);
    expect(html).toContain("most children by");
  });

  it("an empty lane says so in one line (Family: no game, no program)", () => {
    state.lang = "en"; state.area = "family";
    const html = render();
    expect(html).toContain('data-testid="area-empty-play"');
    expect(html).toContain("No program here");
    expect(html).toContain('data-testid="area-empty-notice"');
  });

  it("offers a moment in the parent's words to its area: Keep here (the one filled button) · Another area · Not this", () => {
    state.lang = "en"; state.area = "moving";
    state.logs = [{ id: "m1", timestamp: new Date(Date.now() - 3_600_000).toISOString(), behaviorType: "Moment", durationMinutes: 0, trigger: "He climbed the slide ladder all by himself today." }];
    const html = render();
    expect(html).toContain('data-testid="area-heard"');
    expect(html).toContain("He climbed the slide ladder all by himself today.");
    for (const k of ["Keep here", "Another area", "Not this"]) expect(html).toContain(k);
    expect((html.match(/ar-btn primary/g) ?? []).length).toBe(1);
    state.area = "talking";
    expect(render()).not.toContain('data-testid="area-heard"');
    state.logs = [];
  });

  it("phone (CAP-Phone): Arbor heard, Notice, then Help in the area as ONE list with the AI inside each row", () => {
    state.comp = "phone";
    for (const lang of ["en", "he"] as const) for (const area of DOMAIN_IDS) {
      state.lang = lang; state.area = area;
      const html = render();
      expect([...html.matchAll(/data-row="([a-z]+)"/g)].map((m) => m[1]), `${lang} ${area}`).toEqual(["do", "program", "play", "others"]);
      expect(html).not.toContain('data-lane="ai"');
      expect(html).not.toContain('data-lane="do"');
      expect(html).not.toContain('id="ar-full"'); // opens from the Do today row
      expect(html).toContain('data-testid="area-help"');
      expect(html).toContain("ar-help-ai");
      expect(verdictTextTokens([text(html)])).toBe(0);
    }
    state.lang = "en"; state.area = "talking";
    const html = render();
    expect(html).toContain("Help in Talking");
    expect(html).toContain("tap for Seen it, Not yet, Not sure");
    expect(html.indexOf('data-lane="notice"')).toBeLessThan(html.indexOf('data-testid="area-help"'));
    expect((html.match(/data-primary-move="notice-in-area"/g) ?? []).length).toBe(1);
    state.comp = "desk";
  });

  it("past the catalogue: things to listen for, programs not written yet", () => {
    state.lang = "he"; state.area = "talking"; state.dob = "2019-01-01";
    const html = render();
    expect(html).toContain("דברים להקשיב להם בגיל");
    expect(html).toContain("עוד לא נכתבו");
    state.dob = "2023-08-01";
  });
  it("ANSWER-12 (CAP-Areas desk): a compact wheel sits above the area list with this area open, drawing the list's own counts; phone has none", () => {
    // Invented record: three kept in Talking, one in Feelings, none elsewhere.
    const kept = (domain: "talking" | "feelings", i: number) => ({ id: `o${domain}${i}`, childId: "child-1", at: `2026-11-1${i}T10:00:00Z`, domains: [domain], shelf: areaShelves(domain)[0], kind: "moment", value: { type: "moment", behaviorType: "Moment" }, source: "parent_typed", origin: "behaviorLogs" });
    state.obs = [kept("talking", 1), kept("talking", 2), kept("talking", 3), kept("feelings", 4)];
    for (const lang of ["en", "he"] as const) {
      state.lang = lang; state.area = "feelings"; state.comp = "desk";
      const html = render();
      const wheel = html.indexOf('data-testid="area-wheel"');
      expect(wheel).toBeGreaterThan(-1);
      expect(wheel).toBeLessThan(html.indexOf('class="ar-areas"'));
      // One wedge and one small icon node per area, registry order; this area's wedge is the lit one.
      expect([...html.matchAll(/data-wedge="([a-z]+)"/g)].map((m) => m[1])).toEqual([...DOMAIN_IDS]);
      expect(DOMAIN_IDS.every((d) => html.includes(`data-testid="area-wheel-node-${d}"`))).toBe(true);
      expect([...html.matchAll(/data-wedge="[a-z]+"[^>]*data-open="true"/g)]).toHaveLength(1);
      expect(html).toMatch(/data-wedge="feelings"[^>]*data-open="true"/);
      // The wheel and the list say the same number for every area.
      for (const d of DOMAIN_IDS) {
        const wedge = html.match(new RegExp(`data-wedge="${d}" data-count="(\\d+)"`));
        const list = html.match(new RegExp(`data-testid="area-tab-${d}"[\\s\\S]*?(?:ar-area-count" aria-hidden="true">(\\d+)<|ar-area-none)`));
        expect(Number(wedge?.[1]), `${lang} ${d}`).toBe(Number(list?.[1] ?? 0));
      }
      expect(html).toMatch(/data-testid="area-wheel-pill"[^>]*>[^<]*·<span class="arbor-num">1<\/span>/);
      // The wheel is the pointer's shortcut: the list stays the one keyboard and screen-reader control.
      expect(html).toMatch(/class="ar-wheel-in" aria-hidden="true"/);
      expect(verdictTextTokens([text(html)])).toBe(0);
    }
    state.lang = "en"; state.area = "hands";
    expect(render()).toMatch(/data-testid="area-wheel-pill"[^>]*>[^<]*nothing yet/);
    state.comp = "phone";
    expect(render()).not.toContain('data-testid="area-wheel"');
    state.comp = "desk"; state.lang = "en"; state.area = "talking"; state.obs = [];
  });

  it("S5C2-01: the wheel, the list and the head count show the Portrait's own count per area (one filing, no third number)", async () => {
    const { portraitLeaves, keptByArea } = await import("../companion/portrait/portraitRings");
    const kept = (domain: "talking" | "feelings", i: number, over: Record<string, unknown> = {}) => ({ id: `o${domain}${i}`, childId: "child-1", at: `2026-11-1${i}T10:00:00Z`, domains: [domain], shelf: areaShelves(domain)[0], kind: "moment", value: { type: "moment", behaviorType: "Moment" }, source: "parent_typed", origin: "behaviorLogs", ...over });
    // Invented: two words, a moment with no shelf (still Talking on the Portrait), a child's own practice (never counted).
    state.obs = [kept("talking", 1), kept("talking", 2), kept("talking", 3, { shelf: undefined }), kept("feelings", 4), kept("talking", 5, { source: "kid_practice", value: { type: "practice", activity: "speech:s" }, origin: "speechAttempts" })];
    const portrait = keptByArea(portraitLeaves(state.obs as never, [], [], new Date()));
    expect(portrait.talking).toBe(3);
    for (const lang of ["en", "he"] as const) {
      state.lang = lang; state.area = "talking"; state.comp = "desk";
      const html = render();
      for (const d of DOMAIN_IDS) {
        const wedge = html.match(new RegExp(`data-wedge="${d}" data-count="(\\d+)"`));
        expect(Number(wedge?.[1]), `${lang} ${d}`).toBe(portrait[d]);
      }
      expect(html).toMatch(/data-testid="area-count"[\s\S]*?ar-count-n">3</);
    }
    state.lang = "en"; state.obs = [];
  });

  it("V15: no approved match (Family for a baby) says so once, offers the portrait's ask door and fixed Care line, one primary — EN/HE, desk/phone", () => {
    const d = new Date(); d.setMonth(d.getMonth() - 5);
    state.dob = d.toISOString().slice(0, 10); state.area = "family";
    for (const comp of ["desk", "phone"] as const) for (const lang of ["en", "he"] as const) {
      state.comp = comp; state.lang = lang;
      const html = render();
      const k = `${comp} ${lang}`;
      expect((html.match(/data-testid="area-no-match"/g) ?? []).length, k).toBe(1);
      expect(html, k).toContain(lang === "he" ? "עוד אין רעיון מוכן לתחום" : "No ready-made idea for");
      expect(html, k).toContain(lang === "he" ? "לשאול על" : "Ask about");
      expect(html, k).toMatch(/href="#\/consult" data-testid="portrait-worried-care"/);
      expect((html.match(/data-primary-move="notice-in-area"/g) ?? []).length, k).toBe(1);
      expect((html.match(/ar-btn primary/g) ?? []).length, k).toBe(0);
      // The no-match block is not a lane: the six lanes (desk) / four rows (phone) stay as they were.
      if (comp === "desk") expect([...html.matchAll(/data-lane="([a-z]+)"/g)].map((m) => m[1]), k).toEqual(["record", "notice", "do", "play", "program", "ai", "others"]);
      else expect([...html.matchAll(/data-row="([a-z]+)"/g)].map((m) => m[1]), k).toEqual(["do", "program", "play", "others"]);
      expect(verdictTextTokens([text(html)]), k).toBe(0);
      expect(text(html)).not.toMatch(/\d\s?%/);
    }
    // An area with ready ideas shows no such line.
    state.area = "talking"; state.comp = "desk"; state.lang = "en";
    expect(render()).not.toContain('data-testid="area-no-match"');
    state.dob = "2023-08-01";
  });

  it("V15 wave 3: the no-match Worried line takes the child's stored gender — girl/boy in EN and HE, neutral only when unknown", () => {
    const d = new Date(); d.setMonth(d.getMonth() - 5);
    state.dob = d.toISOString().slice(0, 10); state.area = "family"; state.comp = "desk";
    const want: Record<string, Record<"en" | "he", string>> = {
      girl: { en: "Worried, or Sam stopped doing something she used to do?", he: "דואגים, או ש⁨Sam⁩ הפסיקה לעשות משהו שעשתה קודם?" },
      boy: { en: "Worried, or Sam stopped doing something he used to do?", he: "דואגים, או ש⁨Sam⁩ הפסיק לעשות משהו שעשה קודם?" },
      unknown: { en: "Worried, or Sam stopped doing something they used to do?", he: "דואגים, או ש⁨Sam⁩ הפסיק לעשות משהו שעשה קודם?" },
    };
    for (const g of ["girl", "boy", "unknown"] as const) for (const lang of ["en", "he"] as const) {
      state.gender = g === "unknown" ? null : g; state.lang = lang;
      const html = render();
      const block = html.slice(html.indexOf('data-testid="area-no-match"'));
      const title = /class="pr-worried-t">([^<]*)</.exec(block)?.[1];
      expect(title, `${g} ${lang}`).toBe(want[g][lang]);
      expect(title, `${g} ${lang}`).not.toContain("/");
    }
    state.gender = null; state.lang = "en"; state.area = "talking"; state.dob = "2023-08-01";
  });

  it("V15: the Program lane reads the real enrolment — paused says paused (dots too), finished never shows as a running week", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 1) });
    const base = { programId: "talk-together", enrolledAt: "2026-10-01T08:00:00.000Z", currentWeek: 1, baseline: { childProxy: null, capturedAt: null }, updatedAt: "2026-10-01T08:00:00.000Z" };
    state.area = "talking"; state.comp = "desk";
    state.programs = [{ ...base, id: "talk-together.2026-10-01", startedAt: "2026-10-01", status: "paused", pausedAt: "2026-10-16" }];
    for (const lang of ["en", "he"] as const) {
      state.lang = lang;
      const html = render();
      const paused = lang === "he" ? "מושהה בשבוע 3 מתוך" : "Paused at week 3 of";
      expect(html).toMatch(new RegExp(`role="img" aria-label="${paused}[^"]*" data-testid="area-program-dots"`));
      expect((html.match(/class="here"/g) ?? []).length).toBe(1);
      expect((html.match(/class="past"/g) ?? []).length).toBe(2);
    }
    state.comp = "phone"; state.lang = "en";
    expect(render()).toContain("Paused at week 3 of");
    state.programs = [{ ...base, id: "talk-together.2026-09-01", startedAt: "2026-09-01", status: "done", currentWeek: 6, finishedAt: "2026-10-20T09:00:00.000Z" }];
    for (const comp of ["desk", "phone"] as const) for (const lang of ["en", "he"] as const) {
      state.comp = comp; state.lang = lang;
      const html = render();
      expect(html, `${comp} ${lang}`).not.toContain('data-testid="area-program-dots"');
      expect(html, `${comp} ${lang}`).not.toMatch(lang === "he" ? /שבוע \d+ מתוך/ : /Week \d+ of/);
      expect(html, `${comp} ${lang}`).toContain(lang === "he" ? "סיימתם אותה ב־" : "You finished it on");
    }
    state.programs = []; state.comp = "desk"; state.lang = "en";
  });
});
