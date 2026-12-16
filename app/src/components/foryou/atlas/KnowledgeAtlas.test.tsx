import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* V16 — For you › Knowledge map, rendered as the parent's browser gets
   it, walked R1 → R5 by following the real links the page draws (every level
   is an anchor in the For you hash, so Back returns), then back up by the
   page's own up path. Synthetic child only. */

const h = vi.hoisted(() => ({ hash: "view=atlas", composition: "desk" as "desk" | "phone", writes: 0, kept: null as null | Record<string, number> }));
vi.mock("../../../context/ArborContext", () => ({
  useArbor: () => ({
    childProfile: { id: "child-atlas", name: "Sam Example", gender: null, birthDate: "2023-06-01" },
    milestones: [], behaviorLogs: [], actionLoop: [], actionLoopConfirmed: true,
    commitLearnAction: () => { h.writes += 1; return Promise.resolve("saved"); },
    seedCoach: () => {}, requestLearnRead: () => {}, acceptTodayAction: () => { h.writes += 1; return Promise.resolve(); },
  }),
}));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: "en", t: (k: string) => k }) }));
vi.mock("../../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(h.hash), goToRoute: () => {} }));
vi.mock("../../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../../design/useComposition", () => ({ useComposition: () => h.composition }));
vi.mock("../../companion/portrait/portraitRings", async (orig) => {
  const real = await orig<typeof import("../../companion/portrait/portraitRings")>();
  return { ...real, keptByArea: (leaves: Parameters<typeof real.keptByArea>[0]) => (h.kept ?? real.keptByArea(leaves)) as ReturnType<typeof real.keptByArea> };
});

import KnowledgeAtlas from "./KnowledgeAtlas";
import { ATLAS_COPY } from "./atlasCopy";

const render = (hash: string, lang: "en" | "he" = "en") => { h.hash = hash; return renderToStaticMarkup(<KnowledgeAtlas lang={lang} />); };
const unesc = (s: string) => s.replace(/&amp;/g, "&");
/** The href of the anchor carrying data-testid=`id`, as a hash query. */
function follow(html: string, testid: string): string {
  const m = html.match(new RegExp(`<a[^>]*href="([^"]+)"[^>]*data-testid="${testid}"`)) ?? html.match(new RegExp(`<a[^>]*data-testid="${testid}"[^>]*href="([^"]+)"`));
  expect(m, `link ${testid}`).toBeTruthy();
  const href = unesc(m![1]);
  expect(href.startsWith("#/masterclasses?")).toBe(true);
  return href.split("?")[1];
}
const level = (html: string) => Number(html.match(/data-level="(\d)"/)![1]);

describe("Knowledge map — R1", () => {
  it.each(["en", "he"] as const)("puts the five named links first in Myself and keeps one secondary catalogue (%s)", (lang) => {
    const html = render("view=atlas", lang);
    expect(level(html)).toBe(1);
    expect(html.indexOf('data-testid="atlas-person"')).toBeLessThan(html.indexOf('data-testid="atlas-catalogue"'));
    expect(html).toMatch(/<details[^>]*data-testid="atlas-catalogue"/);
    expect(html).not.toMatch(/<details[^>]* open/);
    for (const l of ["self", "family", "child"]) expect(html).toContain(`data-testid="atlas-layer-${l}"`);
    const labels = [...html.matchAll(/data-testid="atlas-figure-link-([^"]+)"/g)].map((m) => m[1]);
    expect(labels).toEqual(["state", "emotion", "cognition", "identity", "relation"]);
    const svg = html.match(/<svg class="atl-fig-svg".*?<\/svg>/)?.[0];
    expect(svg).toContain('role="img"');
    expect(svg).not.toMatch(/<a[ >]|tabindex=|href=/i);
    expect(html).toContain(`<ol class="atl-fig-list" aria-label="${ATLAS_COPY[lang].person.listTitle}"`);
  });

  it.each(["en", "he"] as const)("has only the selected lens's topics before All topics (%s)", (lang) => {
    const topics = (lens: string) => {
      const html = render(`view=atlas&lens=${lens}`, lang);
      expect(html).not.toContain('data-testid="atlas-person"');
      expect(html.match(/data-testid="atlas-search"/g)).toHaveLength(1);
      expect(html.match(/data-testid="atlas-lens-/g)).toHaveLength(3);
      return [...html.matchAll(/data-testid="atlas-node-([^"]+)"/g)].map((m) => m[1]);
    };
    expect(topics("child")).toEqual(["talking", "moving", "hands", "thinking", "playing", "feelings", "body", "family"].map((id) => `area-${id}`));
    expect(topics("family")).toEqual(["caregiver", "responsive", "daily", "dynamics", "media"]);
  });

  it("assigns each path into a topic a distinct focus target", () => {
    const overview = render("view=atlas&lens=child");
    const result = render("view=atlas&lens=child&q=Talking");
    const link = follow(overview, "atlas-node-area-talking");
    expect(follow(overview, "atlas-catalogue-area-talking")).toBe(link);
    expect(follow(result, "atlas-result-area-talking")).toBe(link);
    expect(overview).toContain('data-atlas-key="d:area-talking"');
    expect(overview).toContain('data-atlas-key="catalogue:area-talking"');
    expect(result).toContain('data-atlas-key="result:d:area-talking"');
    for (const page of [overview, result]) {
      const keys = [...page.matchAll(/data-atlas-key="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(link).not.toContain("q=");
  });

  it("a node in each lens opens its R2", () => {
    expect(level(render(follow(render("view=atlas"), "atlas-figure-link-emotion")))).toBe(2);
    expect(level(render(follow(render("view=atlas&lens=family"), "atlas-node-responsive")))).toBe(2);
    const area = render(follow(render("view=atlas&lens=child"), "atlas-node-area-talking"));
    expect(area).toContain('data-testid="atlas-open-area"');
    expect(area).toContain('href="#/development?view=area&amp;area=talking"');
    expect(area).toContain('data-testid="atlas-record"');
    expect(area).not.toContain('data-testid="atlas-record-timeline"');
  });

  it("an area with kept records also opens its timeline, not only the area page", () => {
    const q = follow(render("view=atlas&lens=child"), "atlas-node-area-talking");
    h.kept = { talking: 3 };
    try {
      const area = render(q);
      expect(area).toContain('data-testid="atlas-record-timeline"');
      expect(area).toContain('href="#/development?view=area&amp;area=talking&amp;rec=timeline"');
    } finally { h.kept = null; }
  });
});

describe("Knowledge map — R1 → R5 and back", () => {
  it("walks every resolution by its links and returns by the up path to the same selection", () => {
    let q = "view=atlas";
    const r1 = render(q);
    q = follow(r1, "atlas-figure-link-emotion");
    const r2 = render(q);
    expect(level(r2)).toBe(2);
    expect(r2).toContain('data-testid="atlas-regions"');
    for (const t of ["atlas-known", "atlas-unknown", "atlas-neighbours", "atlas-do"]) expect(r2).toContain(`data-testid="${t}"`);
    q = follow(r2, "atlas-region-emotion.regulation");
    const r3 = render(q);
    expect(level(r3)).toBe(3);
    expect(r3).toMatch(/class="atl-region sel"[^>]*aria-current="true"/);
    q = follow(r3, "atlas-concept-tantrums-development");
    const r4 = render(q);
    expect(level(r4)).toBe(4);
    expect(r4).toContain('data-testid="atlas-connections" data-view="map"');
    expect(r4).toContain('data-testid="atlas-source"');
    // the list view works too
    const r4list = render(follow(r4, "atlas-view-list"));
    expect(r4list).toContain('data-testid="atlas-conn-list"');
    q = follow(r4, "atlas-try");
    const r5 = render(q);
    expect(level(r5)).toBe(5);
    expect(r5).toContain('data-testid="atlas-add-today"');
    expect(r5).toContain('data-testid="atlas-open-read"');
    expect(r5).toContain('data-testid="atlas-ask-read"');
    expect(h.writes).toBe(0); // browsing writes nothing
    // back up, level by level, keeping the lens and the selection
    const up4 = follow(r5, "atlas-up");
    expect(up4).toContain("c=tantrums-development");
    expect(level(render(up4))).toBe(4);
    const up3 = follow(render(up4), "atlas-up");
    expect(up3).toContain("f=emotion.regulation");
    const up2 = follow(render(up3), "atlas-up");
    expect(level(render(up2))).toBe(2);
    const up1 = follow(render(up2), "atlas-up");
    expect(up1).toBe("view=atlas");
  });

  it("each level marks the control that opened the next, so focus returns to it", () => {
    expect(render("view=atlas")).toContain('data-atlas-key="d:emotion"');
    expect(render("view=atlas&d=emotion")).toContain('data-atlas-key="f:emotion.regulation"');
    expect(render("view=atlas&d=emotion&f=emotion.regulation")).toContain('data-atlas-key="c:tantrums-development"');
    expect(render("view=atlas&d=emotion&f=emotion.regulation&c=tantrums-development")).toContain('data-atlas-key="step:do"');
  });

  it("a withdrawn or unknown read is not shown; its family says so", () => {
    const html = render("view=atlas&d=emotion&f=emotion.regulation&c=withdrawn-read");
    expect(level(html)).toBe(3);
    expect(html).toContain('data-testid="atlas-withdrawn"');
  });
});

describe("Knowledge map — search, Hebrew, phone", () => {
  it.each(["Talking", "דיבור", "דִּיבּוּר"])("finds a child topic in either language without reflecting search terms into any new link (%s)", (q) => {
    const html = render(`view=atlas&lens=child&q=${encodeURIComponent(q)}`, "he");
    const link = follow(html, "atlas-result-area-talking");
    expect(link).toBe("view=atlas&lens=child&d=area-talking");
    expect(html).not.toMatch(/href="[^"]*[?&;]q=/);
    expect(follow(render(link), "atlas-up")).toBe("view=atlas&lens=child");
  });
  it("a question lists reads that jump straight to R4", () => {
    const html = render("view=atlas&q=why%20does%20my%20toddler%20wake%20so%20early");
    expect(html).toContain('data-testid="atlas-results"');
    const to = follow(html, "atlas-result-early-waking");
    expect(level(render(to))).toBe(4);
  });
  it("no match says so and offers Ask Arbor (prefill only)", () => {
    expect(render("view=atlas&q=zzqxv")).toContain('data-testid="atlas-search-none"');
  });
  it("renders RTL in Hebrew with Hebrew words", () => {
    const html = render("view=atlas&d=emotion&f=emotion.regulation&c=tantrums-development", "he");
    expect(html).toContain('dir="rtl"');
    expect(html).toContain(ATLAS_COPY.he.r4.connections);
    expect(html).not.toContain(ATLAS_COPY.en.r4.connections);
  });
  it("renders on a phone", () => {
    h.composition = "phone";
    expect(render("view=atlas")).toContain('data-testid="atlas-person"');
    h.composition = "desk";
  });
});
