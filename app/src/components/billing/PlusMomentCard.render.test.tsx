/**
 * H12 — the day-11 Plus moment on Now, rendered through its real hook against
 * a synthetic family: EN and HE (dir=rtl), counts only, one filled button,
 * the dismissed receipt with Undo, nothing in kid mode or before day 11.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";
import { PLUS_MOMENT_KEY, localDayKey } from "./plusMoment";

const NOW = new Date("2026-10-30T12:00:00.000Z");
const END = "2026-11-03T12:00:00.000Z";
const h = vi.hoisted(() => ({
  locale: "en" as "en" | "he",
  kid: false,
  entitlement: {} as Record<string, unknown>,
  store: new Map<string, string>(),
  lookBacks: [] as { id: string; feel: string; subject: string; at: string }[],
}));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ uiLang: h.locale, t: (k: string, v?: Record<string, string | number>) => translate(h.locale, k, v) }),
}));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({
    childProfile: { id: "c1", name: "Dylan Cohen" },
    actionPlans: [], behaviorLogs: [{ behaviorType: "Moment", timestamp: "2026-10-28T08:00:00.000Z" }, { behaviorType: "Moment", timestamp: "2026-10-27T08:00:00.000Z" }],
    playLogs: [{}], checkedMilestones: 3, approvedMemoryItems: [{}, {}], openPaywall: vi.fn(),
  }),
}));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: h.lookBacks, loaded: true }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../lib/api", () => ({ api: { listShares: vi.fn(async () => ({ shares: [] })) } }));
vi.mock("../../hooks/useEntitlement", () => ({ useEntitlement: () => ({ entitlement: h.entitlement, loading: false }) }));
vi.mock("../../lib/kidModeGate", () => ({ isKidModeActive: () => h.kid }));
vi.mock("../../lib/analytics", () => ({ track: vi.fn() }));
vi.mock("../ui/Icon", () => ({ default: ({ name }: { name: string }) => <i data-icon={name} />, Icon: ({ name }: { name: string }) => <i data-icon={name} /> }));

import PlusMomentCard, { usePlusMoment, type PlusMomentState } from "./PlusMomentCard";

const trial = { source: "trial", trialEndsAt: END, trialDays: 14, accessEnded: false, isAdmin: false };
(globalThis as any).localStorage = {
  getItem: (k: string) => h.store.get(k) ?? null,
  setItem: (k: string, v: string) => { h.store.set(k, v); },
  removeItem: (k: string) => { h.store.delete(k); },
};
function Harness({ now = NOW, withReceipt = false }: { now?: Date; withReceipt?: boolean }) {
  const moment = usePlusMoment({ lead: null, now });
  return <PlusMomentCard moment={moment} name="Dylan" withLookBackReceipt={withReceipt} />;
}
const render = (now?: Date, withReceipt = false) => renderToStaticMarkup(<Harness now={now} withReceipt={withReceipt} />);
// JOURNEY-07: the card's open is the one where the Sunday look-back was just kept (synthetic row, NOW's week).
const LOOK_BACK = { id: "2026-10-25", feel: "easier", subject: "Out the door", at: "2026-10-30T11:00:00.000Z" };
const reset = () => { h.locale = "en"; h.kid = false; h.entitlement = { ...trial }; h.store.clear(); h.lookBacks = [{ ...LOOK_BACK }]; };
afterEach(reset);

describe("the day-11 card", () => {
  it("EN: the family's record first, counts only, one filled button and a plain Not now", () => {
    reset();
    const html = render();
    expect(html).toContain('data-testid="plus-moment"');
    expect(html).toContain('data-module="now-plus-moment"');
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("In 10 days with Dylan, you built this.");
    // Board order: the portrait's leaves, the look-back just kept, then moments kept fill the missing kinds.
    expect([...html.matchAll(/data-row="([a-zA-Z]+)"/g)].map((m) => m[1])).toEqual(["portrait", "lookBack", "moments"]);
    expect(html).toContain("Dylan&#x27;s portrait");
    expect(html).toContain("3 leaves kept");
    expect(html).toContain("Your first look-back");
    expect(html).toContain("Out the door: easier");
    expect(html).toContain("3 moments kept");
    expect(html).toContain('data-kind="lookBack"');
    expect(html).toContain("All of it stays yours after the trial.");
    expect(html.match(/companion-primary/g)?.length).toBe(1);
    expect(html).toContain('data-testid="plus-moment-open"');
    // "Not now" is a text button, and the eyebrow carries a ✕ that dismisses too.
    expect(html).toMatch(/class="companion-text-button [^"]*" data-testid="plus-moment-dismiss"/);
    expect(html).toContain('data-testid="plus-moment-close"');
    expect(html).toContain(`aria-label="${translate("en", "elev.plusMoment.dismissAria").replace(/'/g, "&#x27;")}"`);
    expect(html).not.toMatch(/%|[€₪]\s?\d|\bof \d/);
  });

  it("HE: the same card in Hebrew, right to left", () => {
    reset();
    h.locale = "he";
    const html = render();
    expect(html).toContain('dir="rtl"');
    expect(html).toContain(translate("he", "elev.plusMoment.open"));
    expect(html).toContain(translate("he", "elev.plusMoment.row.moments", { n: 3 }));
  });

  it("nothing on day 11 until a look-back is kept that day (one card, after the look-back)", () => {
    reset();
    h.lookBacks = [];
    expect(render()).toBe("");
    reset();
    // Last week's look-back does not open it.
    h.lookBacks = [{ ...LOOK_BACK, id: "2026-10-18", at: "2026-10-18T17:00:00.000Z" }];
    expect(render()).toBe("");
    reset();
    // A second look-back is "this week's", not the first.
    h.lookBacks = [{ ...LOOK_BACK, id: "2026-10-18", at: "2026-10-18T17:00:00.000Z" }, { ...LOOK_BACK }];
    expect(render()).toContain("This week&#x27;s look-back");
  });

  it("under another lead, the card carries the kept look-back receipt above itself (EN and HE)", () => {
    reset();
    // Under the look-back lead the receipt is already on screen: the card draws none.
    expect(render()).not.toContain("plus-moment-look-back-receipt");
    const en = render(undefined, true).replace(/&#x27;/g, "'");
    expect(en).toContain('data-testid="plus-moment-look-back-receipt"');
    expect(en).toContain("Look-back kept · Out the door: Easier");
    // Receipt first, then the card.
    expect(en.indexOf("plus-moment-look-back-receipt")).toBeLessThan(en.indexOf('data-testid="plus-moment"'));
    reset();
    h.locale = "he";
    expect(render(undefined, true)).toContain("המבט לאחור נשמר · Out the door: ");
  });

  it("nothing in kid mode, before day 11, or once dismissed", () => {
    reset();
    h.kid = true;
    expect(render()).toBe("");
    reset();
    expect(render(new Date("2026-10-25T12:00:00.000Z"))).toBe("");
    reset();
    h.store.set(PLUS_MOMENT_KEY, JSON.stringify({ endsAt: END, shownDay: localDayKey(NOW.getTime()), dismissed: true }));
    expect(render()).toBe("");
  });

  it("nothing after the trial, for a paid family, or for the operator", () => {
    for (const over of [{ accessEnded: true }, { source: "store" }, { isAdmin: true }, { source: "client_fallback" }]) {
      reset();
      h.entitlement = { ...trial, ...over };
      expect(render(), JSON.stringify(over)).toBe("");
    }
  });
});

describe("the dismissed receipt", () => {
  const receipt: PlusMomentState = { active: true, card: null, dismissedReceipt: true, lookBackReceipt: null, dismiss: () => {}, undo: () => {}, open: () => {} };
  it("says Arbor won't mention it again, as a status, with Undo", () => {
    for (const lang of ["en", "he"] as const) {
      reset();
      h.locale = lang;
      const html = renderToStaticMarkup(<PlusMomentCard moment={receipt} name="Dylan" />).replace(/&#x27;/g, "'");
      expect(html).toContain('role="status"');
      expect(html).toContain(translate(lang, "elev.plusMoment.dismissed.title"));
      expect(html).toContain(translate(lang, "elev.plusMoment.dismissed.sub"));
      expect(html).toContain('data-testid="plus-moment-undo"');
      expect(html).toContain(translate(lang, "elev.keep.undo"));
    }
  });
});

describe("targets and colour", () => {
  const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "plusMoment.css"), "utf8");
  it("every button is at least 44px; icons wear kind tokens only, never a verdict colour", () => {
    expect(css).toMatch(/\.plus-moment-btn \{[^}]*min-block-size: 44px/);
    expect(css).not.toMatch(/--arbor-(green|peach|pink|yellow|danger|success)(-ink|-soft)?\b/);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    // JOURNEY-07: each record kind has its own token (AB-Plus), the same on every screen.
    for (const kind of ["routines", "portrait", "adult", "lookBack"]) expect(css).toContain(`.plus-moment-icon[data-kind="${kind}"]`);
  });
  it("the card keeps its own elevated surface inside Now's sheet, and Not now is centred", () => {
    expect(css).toMatch(/\.ds \.nh-sheet \.now-main-column > section\.plus-moment\[data-state="card"\][^{]*\{[^}]*background: var\(--arbor-paper-elevated\);[^}]*box-shadow: var\(--arbor-e2\)/);
    expect(css).toMatch(/\.plus-moment \.plus-moment-notnow \{[^}]*justify-content: center/);
  });
});
