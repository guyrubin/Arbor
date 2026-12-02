import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOW_HOUR_COPY } from "./nowHourCopy";

/* H04 (DS-Objects: each child's line, newest and next) — one line per child,
   the parent's own words only, the next thing to notice, never a ratio. */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  active: "kid-a",
  profiles: [] as { id: string; name: string; age?: number; gender?: string }[],
  logs: {} as Record<string, unknown[]>,
  loops: {} as Record<string, unknown[]>,
  setActiveChild: vi.fn(),
  route: vi.fn(),
  buttons: [] as { onClick?: () => void; "data-testid"?: string }[],
  continuation: null as null | { childId: string; reasonKey: string },
}));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: state.profiles.find((p) => p.id === state.active), milestones: [] }) }));
vi.mock("../../../context/ProfileContext", () => ({ useProfileOptional: () => ({ profiles: state.profiles, setActiveChild: state.setActiveChild }) }));
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../../hooks/useChildCollection", () => ({ useChildCollection: (id: string, name: string) => ({
  items: name === "behaviorLogs" ? state.logs[id] ?? [] : name === "actionLoops" ? state.loops[id] ?? [] : [], loaded: true, confirmed: true, error: false, isCurrent: () => true, upsert: vi.fn(),
}) }));
vi.mock("../../../hooks/useHashQuery", () => ({ goToRoute: (...args: unknown[]) => state.route(...args) }));
vi.mock("../../../lib/companionOffer", async (original) => {
  const real = await original<typeof import("../../../lib/companionOffer")>();
  return { ...real, familyOfferLines: (rows: { childId: string }[]) => rows.map((row) => ({ childId: row.childId, offer: state.continuation?.childId === row.childId ? { kind: "follow-up", reasonKey: state.continuation.reasonKey, reasonVars: {} } : null })) };
});
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") state.buttons.push(props as typeof state.buttons[number]);
});
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});
import NowChildLines, { ownWords } from "./NowChildLines";

const NOW = new Date(2026, 10, 16, 19, 40);
const render = () => renderToStaticMarkup(<NowChildLines now={NOW} />);
const lines = (html: string) => [...html.matchAll(/<li class="nh-child" data-testid="now-child-line" data-child-id="([^"]+)"/g)].map((m) => m[1]);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

beforeEach(() => {
  state.lang = "en"; state.active = "kid-a"; state.buttons = []; state.logs = {}; state.loops = {}; state.continuation = null;
  state.route.mockReset(); state.setActiveChild.mockReset();
  state.profiles = [{ id: "kid-b", name: "Leni", age: 2 }, { id: "kid-a", name: "Dylan", age: 3 }];
});

describe("H04 · the children, one line each", () => {
  it("two children: two lines, the active child first", () => {
    expect(lines(render())).toEqual(["kid-a", "kid-b"]);
  });
  it("one child: one line", () => {
    state.profiles = [{ id: "kid-a", name: "Dylan", age: 3 }];
    expect(lines(render())).toEqual(["kid-a"]);
  });
  it("Newest is the parent's own words, never a generated response", () => {
    state.logs["kid-a"] = [{ id: "m1", timestamp: "2026-11-15T08:10:00", behaviorType: "Moment", trigger: "He zipped his coat.", notes: "", response: "Generated reply, never quoted." }];
    const html = render();
    expect(html).toContain("“He zipped his coat.”");
    expect(html).not.toContain("Generated reply");
    expect(ownWords({ trigger: "", notes: "Her own note." })).toBe("Her own note.");
  });
  it("the newest moment without words (a photo, a structured answer) does not hide an older one with words", () => {
    state.logs["kid-a"] = [
      { id: "m2", timestamp: "2026-11-16T09:00:00", behaviorType: "Moment", trigger: "", notes: "", photoUrl: "x" },
      { id: "m1", timestamp: "2026-11-15T08:10:00", behaviorType: "Moment", trigger: "He zipped his coat.", notes: "" },
    ];
    const html = render();
    const a = html.slice(html.indexOf('data-child-id="kid-a"'), html.indexOf('data-child-id="kid-b"'));
    expect(a).toContain("“He zipped his coat.”");
    expect(a).not.toContain(NOW_HOUR_COPY.en.nothingKept);
  });
  // H04 critic r2: Newest quotes only what the parent wrote (lib/recordCounts parentWords, fail closed),
  // never an AI draft, an unverified or co-parent row, nor Arbor's own photo caption.
  const NOT_THE_PARENTS: [string, Record<string, unknown>][] = [
    ["an AI-drafted moment", { trigger: "AI drafted words here", contentSource: "ai_draft" }],
    ["an unverified moment", { trigger: "Words of unknown source", contentSource: "unverified" }],
    ["a co-parent's row", { trigger: "Co-parent words", captureSource: "co_parent" }],
    ["a photo-only moment (EN caption)", { trigger: "A photo moment", photoAttachment: "photos/p1.jpg" }],
    ["a photo-only moment (HE caption)", { trigger: "רגע בתמונה", photoAttachment: "photos/p2.jpg" }],
  ];
  for (const [label, extra] of NOT_THE_PARENTS) {
    it(`${label} is skipped for an older moment the parent wrote`, () => {
      state.logs["kid-a"] = [
        { id: "m2", timestamp: "2026-11-16T09:00:00", behaviorType: "Moment", notes: "", ...extra },
        { id: "m1", timestamp: "2026-11-15T08:10:00", behaviorType: "Moment", trigger: "He zipped his coat.", notes: "" },
      ];
      const html = render();
      const a = html.slice(html.indexOf('data-child-id="kid-a"'), html.indexOf('data-child-id="kid-b"'));
      expect(a).toContain("“He zipped his coat.”");
      expect(a).not.toContain(String(extra.trigger));
    });
    it(`${label} alone: the Newest row is omitted`, () => {
      state.logs["kid-a"] = [{ id: "m2", timestamp: "2026-11-16T09:00:00", behaviorType: "Moment", notes: "", ...extra }];
      const html = render();
      const a = html.slice(html.indexOf('data-child-id="kid-a"'), html.indexOf('data-child-id="kid-b"'));
      expect(a).not.toContain('data-testid="now-child-newest"');
      expect(a).not.toContain(String(extra.trigger));
    });
  }
  it("a non-Moment incident's trigger is not quoted; its parent-written notes are", () => {
    expect(ownWords({ behaviorType: "Tantrum", trigger: "Bedtime", notes: "" })).toBe("");
    expect(ownWords({ behaviorType: "Tantrum", trigger: "Bedtime", notes: "She calmed with the song." })).toBe("She calmed with the song.");
  });
  it("moments kept without any words omit the Newest row instead of saying nothing was kept", () => {
    state.logs["kid-a"] = [{ id: "m2", timestamp: "2026-11-16T09:00:00", behaviorType: "Moment", trigger: "", notes: "" }];
    const html = render();
    const a = html.slice(html.indexOf('data-child-id="kid-a"'), html.indexOf('data-child-id="kid-b"'));
    expect(a).not.toContain('data-testid="now-child-newest"');
    expect(a).not.toContain(NOW_HOUR_COPY.en.nothingKept);
    // A child with nothing kept still says so.
    const b = html.slice(html.indexOf('data-child-id="kid-b"'));
    expect(b).toContain(NOW_HOUR_COPY.en.nothingKept);
  });
  it("Hebrew: the quote pair comes from elev.loop.ms.quoted; the line mirrors with the page", () => {
    state.lang = "he";
    state.logs["kid-a"] = [{ id: "m1", timestamp: "2026-11-15T08:10:00", behaviorType: "Moment", trigger: "סגר את המעיל לבד.", notes: "" }];
    const html = render();
    expect(html).toContain("״סגר את המעיל לבד.״");
    expect(html).toContain(NOW_HOUR_COPY.he.children);
  });
  it("opening a sibling's portrait switches to that child, then goes to the timeline; the active child goes straight there", () => {
    render();
    const opens = state.buttons.filter((b) => b["data-testid"] === "now-child-open");
    expect(opens).toHaveLength(2);
    opens[1].onClick?.();
    expect(state.setActiveChild).toHaveBeenCalledWith("kid-b");
    expect(state.route).toHaveBeenCalledWith("timeline");
    state.setActiveChild.mockReset();
    opens[0].onClick?.();
    expect(state.setActiveChild).not.toHaveBeenCalled();
  });
  it("a sibling's continuation replaces Next for that sibling only", () => {
    state.continuation = { childId: "kid-b", reasonKey: "elev.brief.family.aria" };
    const html = render();
    const b = html.slice(html.indexOf('data-child-id="kid-b"'));
    expect(b).toContain('data-next="continuation"');
    expect(words(b)).toContain(NOW_HOUR_COPY.en.nextUp);
    const a = html.slice(html.indexOf('data-child-id="kid-a"'), html.indexOf('data-child-id="kid-b"'));
    expect(a).not.toContain('data-next="continuation"');
  });
  it("Next is the next thing to notice (labelled so), and no line carries a ratio or a percent", () => {
    const html = render();
    // G-CLIN: the visible label says "to notice", so a catalogue title never reads as a target (no aria-label on a generic span).
    expect(words(html)).toContain(NOW_HOUR_COPY.en.next);
    expect(NOW_HOUR_COPY.en.next).toBe("Next to notice:");
    expect(html).not.toMatch(/<span[^>]*aria-label=/);
    expect(html).toContain('data-next="notice"');
    expect(words(html)).not.toMatch(/\d+\s*(?:of|\/|מתוך)\s*\d+|\d\s*%/);
    expect(words(html)).not.toMatch(/should|most children/i);
  });
});
