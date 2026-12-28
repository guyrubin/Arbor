/**
 * ENG-07 / AI-19 · OBJ-GROWTH-07 · RUN-10 · OBJ-TODAY-07 · RUN-18 (item 20) ·
 * ENG-03 — seven sentences the app could not back.
 *
 * Each named a mechanism that does not exist:
 *   1. Learn why-lines claimed "your Development Map" at zero milestones —
 *      `devScore.focusDomain` is set for a day-0 profile too, because "room to
 *      grow" is measured against the catalogue, not against what was noticed.
 *   2. The Routines footer chip said "Feeds the Development Map" on a surface
 *      whose own contract declares `threadWrite: "none"`.
 *   3. Masterclasses said "Our first lessons are in production; here's what's
 *      coming." beside ten live courses.
 *   4. Weekly's empty state said the report "will build itself"; it builds when
 *      the parent taps the header button.
 *   5. Journal's eyebrow said "The journal that writes itself".
 *   6. The weekly-email opt-in said "you're on the list"; nothing is POSTed.
 *   7. The paywall + Settings sold Arbor Family as "a seat for a co-parent" /
 *      "a co-parent seat to share the account". The only family-over-plus gate
 *      is `coParentSeats: 1`, and all it buys is ONE share grant — a read-only,
 *      scope-exact, revocable packet. No second adult ever enters the account.
 *
 * Retired strings are asserted absent from BOTH dictionaries — a claim removed
 * in English and left standing in Hebrew is still shipped.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { en, he, translate, type UiLang } from "./i18n";
import { en as recapEn, he as recapHe } from "./i18nElevation/recap";
import { en as planEn, he as planHe } from "./i18nElevation/planclarity";
import { PLAN_LIMITS } from "../server/entitlements";
import { devMapHasSignal, focusDomainContributed } from "../learn/todaysPick";
import { SURFACE_CONTRACTS } from "./surfaceContract";

const LANGS: UiLang[] = ["en", "he"];
const SRC = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf8");

/** Every string a parent can be shown, from both base dictionaries and the
 *  elevation module that owns the recap copy. */
const allCopy = (): string[] => [
  ...Object.values(en), ...Object.values(he),
  ...Object.values(recapEn), ...Object.values(recapHe),
  // ENG-03: the paywall's plan bullets live in their own module (PaywallModal
  // and PlanBadge import it directly), so a claim could sit there and never be
  // seen by this scan. It is in the corpus now.
  ...Object.values(planEn), ...Object.values(planHe),
];

const RETIRED = [
  "in production",           // masterclasses
  "will build itself",       // weekly empty state
  "writes itself",           // journal eyebrow
  "on the list",             // weekly email opt-in
  // ENG-03 — the Family "seat". Family grants ONE co-parent share grant, and
  // that grant is a read-only, scope-exact, revocable packet. Nobody gets a
  // seat in the account: no second sign-in, no writing, no shared session.
  "a seat for a co-parent",
  "seat to share the account",
  "בהפקה",
  "ייבנה מעצמו",
  "שכותב את עצמו",
  "ברשימה",
  "מושב להורה שותף",
  // B-GROWTH-24 — the Routines completion toast promised a star in the
  // child's world; nothing is written there, and a child reward is law 3.
  "earned a star",
  "זכה בכוכב",
];

describe("1 · the retired claims are gone from BOTH dictionaries", () => {
  it("no shipped string contains a retired claim", () => {
    const copy = allCopy();
    const offenders = RETIRED.flatMap((needle) => copy.filter((s) => s.includes(needle)).map((s) => `${needle} → ${s}`));
    expect(offenders).toEqual([]);
  });

  it("the four replaced keys still say something, in both languages", () => {
    for (const key of ["sec.master.sub", "journal.eyebrow", "elev.wk.emptyThisWeek", "elev.recap.email.soon"]) {
      for (const lang of LANGS) {
        const s = translate(lang, key);
        expect(s, `${lang}:${key}`).not.toBe(key);
        expect(s.length).toBeGreaterThan(10);
      }
    }
  });

  it("negative control: the retired sentences are still detectable as strings", () => {
    // Proves the needles are the right ones — each matches the sentence it
    // was written for, so the scan above is not passing on a typo'd needle.
    expect("Our first lessons are in production; here's what's coming.").toContain("in production");
    expect("log a moment and this week's report will build itself.").toContain("will build itself");
    expect("The journal that writes itself").toContain("writes itself");
    expect("Coming soon — you're on the list.").toContain("on the list");
    expect("השיעורים הראשונים בהפקה").toContain("בהפקה");
    expect("Everything in Plus, plus a seat for a co-parent").toContain("a seat for a co-parent");
    expect("Everything in Plus, plus a co-parent seat to share the account.").toContain("seat to share the account");
    expect("כל מה שבפלוס, בתוספת מושב להורה שותף").toContain("מושב להורה שותף");
  });
});

/**
 * ENG-03 — the Family plan describes the thing the server actually grants.
 *
 * `PLAN_LIMITS.family.coParentSeats = 1` is the ONLY family-over-plus gate, and
 * all it unlocks is `POST /shares` with `role: "co_parent"`. What the invited
 * adult then receives is `GET /shared/:grantId/packet`: a read-only, scope-exact
 * packet, server-enforced expiry, revocable by the owner. "A seat for a
 * co-parent" and "a co-parent seat to share the account" both promise a second
 * adult inside the account — a sign-in, a session, the ability to write. No such
 * thing exists, at either price.
 */
describe("5 · co-parent sharing is free, never sold as Family's differentiator", () => {
  it("existing Family keeps its Plus features while sharing is free for everyone", () => {
    expect(PLAN_LIMITS.family.coParentSeats).toBe(1);
    expect(PLAN_LIMITS.plus.coParentSeats).toBe(1);
    expect(PLAN_LIMITS.free.coParentSeats).toBe(1);
    // Everything else Family "adds" is already in Plus, which is exactly why
    // this one bullet had to carry the difference honestly.
    expect(PLAN_LIMITS.family.maxChildren).toBe(PLAN_LIMITS.plus.maxChildren);
    expect(PLAN_LIMITS.family.coachMessagesPerDay).toBe(PLAN_LIMITS.plus.coachMessagesPerDay);
  });

  it("both surfaces name free sharing and revocation, in both languages", () => {
    for (const s of [planEn["elev.plan.family.1"], en["set.plan.familyDesc"]]) {
      expect(s).toMatch(/[Cc]o-parent sharing is free on every plan/);
      expect(s).toMatch(/revoke|revocable/);
      expect(s).not.toMatch(/\bseat\b/);
    }
    for (const s of [planHe["elev.plan.family.1"], he["set.plan.familyDesc"]]) {
      expect(s).toContain("ללא תשלום בכל מסלול");
      expect(s).toContain("לבטל");
      expect(s).not.toContain("מושב");
    }
  });

  it("no future tense: the copy never sells what has not shipped", () => {
    // The rejected alternative was "the family plan when it launches". A plan
    // a parent is being charged for today may not be described in the future.
    for (const s of [planEn["elev.plan.family.1"], en["set.plan.familyDesc"]]) {
      expect(s).not.toMatch(/when it launches|coming soon|will be|soon\b/i);
    }
    for (const s of [planHe["elev.plan.family.1"], he["set.plan.familyDesc"]]) {
      expect(s).not.toMatch(/בקרוב|כשי|יושק/);
    }
  });
});

describe("2 · the Development-Map claim is re-derived, never asserted", () => {
  const featuredWithFocus = [{ domains: ["language_communication"] }, { domains: ["sleep"] }];

  it("day 0: a focus domain exists, and the claim is still refused", () => {
    // devScore sets focusDomain from the CATALOGUE (lowest score with room to
    // grow), so a brand-new profile has one while having noticed nothing.
    const dayZero = { focusDomain: "language_communication", domains: [{ reached: 0 }, { reached: 0 }] };
    expect(dayZero.focusDomain).toBeTruthy();
    expect(devMapHasSignal(dayZero)).toBe(false);
    expect(focusDomainContributed(dayZero, featuredWithFocus)).toBe(false);
  });

  it("with one milestone noticed the claim is allowed — if the domain carries a shown card", () => {
    const seeded = { focusDomain: "language_communication", domains: [{ reached: 1 }, { reached: 0 }] };
    expect(devMapHasSignal(seeded)).toBe(true);
    expect(focusDomainContributed(seeded, featuredWithFocus)).toBe(true);
    // A focus domain that moved nothing on screen still cannot be named.
    expect(focusDomainContributed(seeded, [{ domains: ["motor"] }])).toBe(false);
  });

  it("a null / absent score never produces a claim", () => {
    expect(devMapHasSignal(null)).toBe(false);
    expect(devMapHasSignal({})).toBe(false);
    expect(focusDomainContributed({ focusDomain: null, domains: [{ reached: 4 }] }, featuredWithFocus)).toBe(false);
  });

  it("negative control: the shipped expression claimed the map from focusDomain alone", () => {
    const dayZero = { focusDomain: "language_communication", domains: [{ reached: 0 }] };
    expect(Boolean(dayZero.focusDomain)).toBe(true);           // the shipped test
    expect(focusDomainContributed(dayZero, featuredWithFocus)).toBe(false); // the fixed one
    // …and the library reads the fixed one.
    const lib = read("components/sections/LearnLibrary.tsx");
    expect(lib).toContain("focusDomainContributed(score, featured)");
    expect(lib).not.toMatch(/score\.focusDomain && logsContributed \?/);
  });
});

describe("3 · Routines claims no write path it does not have", () => {
  it("the surface declares threadWrite none, and the chip that contradicted it is gone", () => {
    const contract = SURFACE_CONTRACTS.find((c) => c.route === "routines");
    expect(contract?.threadWrite).toBe("none");
    const tab = read("components/tabs/RoutinesTab.tsx");
    expect(tab).not.toContain('t("routines.feeds")');
  });

  it("negative control: the claim is gone from the dictionary too, not just unmounted", () => {
    // An unmounted key is a chip waiting to be re-mounted. `routines.feeds` no
    // longer resolves in either language, so re-introducing it is a visible
    // decision rather than a one-line import.
    for (const lang of LANGS) expect(translate(lang, "routines.feeds")).toBe("routines.feeds");
    // The sentence itself is still recognisable — the needle is right.
    expect("Feeds the Development Map").toContain("Development Map");
  });
});

describe("4 · Weekly's empty state offers the move instead of describing it", () => {
  const tab = read("components/tabs/WeeklyTab.tsx");

  it("the empty state carries a 44 px Log-a-moment control wired to QuickLogModal", () => {
    expect(tab).toContain('data-testid="weekly-log-a-moment"');
    expect(tab).toContain('t("elev.wk.logMoment")');
    expect(tab).toContain("<QuickLogModal open={logOpen}");
    const btn = /data-testid="weekly-log-a-moment"[\s\S]{0,400}?<\/button>/.exec(tab)?.[0] ?? "";
    // v10: a design-system button; the empty card's moves hold the 44 px floor in CSS.
    expect(btn).toContain('className="btn ghost sm"');
    // painted home, 28 Dec 2026: the floor is now 48 px, written with the logical property.
    expect(read("components/weekly/v10/weeklyV10.css")).toMatch(/\.wk10-empty-moves \.btn \{[^}]*min-block-size: 48px/);
  });

  it("negative control: the promise key is gone, and the honest sibling stayed", () => {
    // `wk.emptyThisWeek` was the sentence, so the key went with it — in both
    // languages. `wk.noReports` never made a false claim and is untouched, so
    // this is a retirement, not a blanket rewrite of the empty states.
    for (const lang of LANGS) expect(translate(lang, "wk.emptyThisWeek")).toBe("wk.emptyThisWeek");
    expect(tab).not.toContain('t("wk.emptyThisWeek")');
    expect(translate("en", "wk.noReports")).toContain("No reports yet");
    expect(tab).toContain('t("wk.noReports")');
  });
});

/* B-GROWTH-08 — the Milestones domain CTA promised "it lands in {name}'s world
   as a quest" (no quest is written) and the map hint said marking skills "feeds
   the Map, Academy & Care Network". The CTA seeded an ENGLISH coach prompt and
   then navigated to Daily Play, so the prompt sat unused. It now opens Daily
   Play and nothing else. */
describe("5 · Milestones promises no quest and no feed it does not write", () => {
  const msEntries = (dict: Record<string, string>) => Object.entries(dict).filter(([k]) => k.startsWith("ms."));

  it("no ms.* string claims a quest landing or a feed, in EN or HE", () => {
    const offenders: string[] = [];
    for (const [k, v] of msEntries(en)) {
      if (/lands in/i.test(v) && /quest/i.test(v)) offenders.push(`en:${k}`);
      if (/feeds the Map/i.test(v)) offenders.push(`en:${k}`);
      if (/\bquest\b|Academy|Care Network/i.test(v)) offenders.push(`en:${k} → ${v}`);
    }
    for (const [k, v] of msEntries(he)) {
      if (/משימה|משימת|האקדמיה|רשת הטיפול|מזין את המפה/.test(v)) offenders.push(`he:${k} → ${v}`);
    }
    expect(offenders).toEqual([]);
  });

  it("the retired keys are gone in both languages and the CTA resolves", () => {
    for (const lang of LANGS) {
      for (const key of ["ms.mapHint", "ms.assignHint", "ms.assignActivity"]) expect(translate(lang, key)).toBe(key);
      const cta = translate(lang, "ms.playIdeas", { area: "X" });
      expect(cta).not.toBe("ms.playIdeas");
      expect(cta).toContain("X");
    }
  });

  it("the CTA routes to daily-play and seeds no coach prompt or lens", () => {
    const tab = read("components/tabs/MilestonesTab.tsx");
    const fn = /const openPlayIdeas = \(\) => \{([\s\S]*?)\};/.exec(tab)?.[1] ?? "";
    expect(fn).toContain('setActiveTab("daily-play")');
    expect(tab).not.toContain("setChatInput");
    expect(tab).not.toContain("setSelectedLens");
    expect(tab).not.toMatch(/t\("ms\.(mapHint|assignHint|assignActivity)"/);
    // B-LOOP-05: the CTA sits inside each shelf's door and names the shelf.
    expect(tab).toContain('t("ms.playIdeas", { area: shelfLabel(shelf, t) })');
  });

  it("NEGATIVE CONTROL — the pre-fix strings trip the scan", () => {
    const pre = "Pick a playful activity for this area — it lands in {name}'s world as a quest.";
    expect(/lands in/i.test(pre) && /quest/i.test(pre)).toBe(true);
    expect(/feeds the Map/i.test("Mark each skill you've noticed — it feeds the Map, Academy & Care Network.")).toBe(true);
  });
});

/**
 * B-ASKJB-08 — "Want a human? Ask a specialist" promised a person. There is
 * none: ARBOR_PROFESSIONALS is empty and the button opens Consult, which
 * builds a summary the parent chooses to share. Care is a handoff, never a
 * staffed human-expert layer (claim gate). The four keys say what it does.
 */
describe("B-ASKJB-08 · the Ask secondary row promises no human", () => {
  const KEYS = ["coach.specialist.cta", "coach.specialist.lead", "coach.specialist.toast", "coach.specialist.aria"];
  const FORBIDDEN = [/specialist/i, /\bhuman\b/i, /talk to a human/i, /מומחה/, /מומחית/];

  it("NEGATIVE CONTROL — the pre-fix strings trip the scan", () => {
    for (const pre of ["Ask a specialist", "Want a human?", "שאל מומחה", "פותח את ההעברה למומחה — אתה בוחר מה לשתף."]) {
      expect(FORBIDDEN.some((re) => re.test(pre)), pre).toBe(true);
    }
  });

  it("none of the four keys promises a specialist or a human (EN + HE)", () => {
    for (const lang of LANGS) {
      for (const key of KEYS) {
        const v = translate(lang, key);
        expect(v, `${lang} ${key} missing`).not.toBe(key);
        for (const re of FORBIDDEN) expect(v, `${lang} ${key}: ${v}`).not.toMatch(re);
      }
    }
  });

  it("the row names the real destination (Prepare for a visit)", () => {
    expect(en["coach.specialist.lead"]).toBe("Preparing for a visit?");
    expect(en["coach.specialist.cta"]).toBe("Build a summary");
    expect(he["coach.specialist.lead"]).toBe("נפגשים עם איש מקצוע?");
    expect(he["coach.specialist.cta"]).toBe("להכין סיכום");
    // H01: "Prepare for a visit" opens Care › Visits at its real address
    // (Back returns) instead of a tab switch plus an info toast.
    expect(read("components/tabs/CoachTab.tsx")).toMatch(/onPrepareVisit=\{\(\) => goToRoute\("consult"\)\}/);
  });
});

/**
 * B-ASKJB-22 — Behaviors copy and counts. "Toughest place / day / time" graded
 * the child's week (the shipped patterns card reads "Most-logged …" since
 * OBJ-BEH-04; the dead "Toughest" keys are deleted), and the hero printed
 * "{settled}/{total} Resolved". Forbidden tokens across both dictionaries.
 */
describe("B-ASKJB-22 · no 'Toughest' / 'worst' grade in the copy; resolved is a count", () => {
  const FORBIDDEN_EN = [/\bToughest\b/i, /\bworst\b/i];
  const FORBIDDEN_HE = [/הכי קשה/];

  it("NEGATIVE CONTROL — the pre-fix labels trip the scan", () => {
    expect(FORBIDDEN_EN.some((re) => re.test("Toughest place"))).toBe(true);
    expect(FORBIDDEN_HE.some((re) => re.test("הזמן הכי קשה"))).toBe(true);
  });

  it("no EN value says Toughest/worst; no HE value says 'הכי קשה'", () => {
    for (const [k, v] of Object.entries(en)) for (const re of FORBIDDEN_EN) expect(`${k}: ${v}`).not.toMatch(re);
    for (const [k, v] of Object.entries(he)) for (const re of FORBIDDEN_HE) expect(`${k}: ${v}`).not.toMatch(re);
  });

  it("the Behaviors hero prints the settled count with its label, no '/' ratio", () => {
    const beh = fs.readFileSync(path.join(__dirname, "..", "components", "tabs", "BehaviorsTab.tsx"), "utf8");
    expect(beh).toContain("resolved: resolvedWeek,");
    expect(beh).not.toMatch(/`\$\{resolvedWeek\}\/\$\{last7\.length\}`/);
    // NEXTLEVEL r1: the hero trio is cut; the settled count rides the one
    // muted week line, with its own label, never a ratio.
    expect(beh).toContain('t("elev.beh.week.settled", { n: heroStats.resolved })');
    expect(translate("en", "elev.beh.week.settled", { n: 1 })).toMatch(/^\D*1\D*settled$/);
    expect(translate("he", "elev.beh.week.settled", { n: 1 })).toMatch(/נרגעו/);
    for (const lang of ["en", "he"] as const) expect(translate(lang, "elev.beh.week.settled", { n: 2 })).not.toContain("/");
  });
});
