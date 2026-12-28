import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { en, he } from "../lib/i18n";
import { computeContentHash } from "./governance";
import { CHILD_NAME_TOKEN, hardMomentCards, type HardMomentCard } from "./hardMomentCards";
import {
  HARD_MOMENT_CATEGORIES,
  HARD_MOMENT_SEED_ESCALATION_NOTE,
  buildHardMomentSeedPrompt,
  escalationText,
  locText,
  recentBehaviorTypes,
  todayHardMomentOffer,
} from "./hardMomentSurface";
import { seededEscalationLine } from "../safety/seededEscalation";

import { todayLiveSource } from "../testTodaySource";

/**
 * CONT-2 / CODEX-5(surfaces) — acceptance tests for the AR-CONT-01 consuming
 * surfaces built dark (2026-07-23 next-level wave 3).
 *
 * Historical review-only acceptance states (NOW predates the pilot) are asserted:
 *   1. REAL all-draft pack  → zero UI (selectors return nothing; components
 *      source-scanned to gate on the published list).
 *   2. APPROVED fixture     → the surfaces get content, escalation text
 *      byte-identical to the governed record, coach seed contract holds.
 *
 * The vitest env is node-only, so component-level assertions are SOURCE-BASED
 * structural guards in the house pattern (clinicalFirewall.wave3.test.ts):
 * they pin the code shape that makes the runtime acceptance true.
 */

const NOW = new Date("2026-07-22");
const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

function read(rel: string): string {
  return fs.readFileSync(path.join(SRC_ROOT, rel), "utf8");
}
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** The only stamp shape that publishes (mirrors content/selectCards.test.ts). */
const approve = (card: HardMomentCard): HardMomentCard => ({
  ...card,
  reviewStatus: "approved",
  reviewedBy: "Dr. Noa Levi",
  reviewedAt: "2026-07-01",
  contentHash: computeContentHash(card),
});
const find = (id: string): HardMomentCard => hardMomentCards.find((item) => item.id === id)!;

const log = (behaviorType: string, daysAgo = 1) => ({
  behaviorType,
  timestamp: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
});

// ─── State 1: the REAL all-draft pack → zero UI ────────────────────────────

describe("CONT-2 — before the pilot release, the all-draft pack is unavailable", () => {
  it("Today offer derivation returns null even on a strong behavior match", () => {
    expect(todayHardMomentOffer([log("Sibling Conflict"), log("Hitting")], hardMomentCards, NOW, 36)).toBeNull();
  });

  it("the authoring pack still publishes nothing (governance is the switch)", async () => {
    const { publishedHardMomentCards } = await import("./hardMomentCards");
    expect(publishedHardMomentCards).toHaveLength(0);
  });

  it("BehaviorsTab section hides itself when the published list is empty", () => {
    const code = stripComments(read("components/behaviors/HardMomentsSection.tsx"));
    expect(code).toMatch(/if\s*\(cards\.length\s*===\s*0\)\s*return null/);
  });

  it("CoachTab's one door (B-ASKJB-31) is gated on the available pilot guides, never the published list", () => {
    const code = stripComments(read("components/tabs/CoachTab.tsx"));
    // F-TALK-1 re-pin: the door is the composer tray's, passed only while a guide is available.
    expect(code).toMatch(/hardMomentGuides\.length\s*>\s*0\s*\?\s*\(\) => openHardMomentNow\(\)\s*:\s*undefined/);
    expect(code).not.toContain("publishedHardMomentCards");
  });

  it("Today's step carries nothing without a match or with an active action (B-TODAY-12)", () => {
    const code = stripComments(read("components/overview/hardMomentStep.ts"));
    expect(code).toMatch(/if \(hasActiveAction\) return null;/);
    expect(code).toMatch(/if \(!offer\) return null;/);
    expect(code).toMatch(/if \(!publication\) return null;/);
  });
});

// ─── State 2: approved fixture → surfaces light up ─────────────────────────

describe("CONT-2 — with an approved fixture the surfaces get content", () => {
  it("Today offer matches recent behavior-log categories via selectCards", () => {
    const fixtures = [approve(find("hitting")), approve(find("bedtime")), find("tantrum")];
    const offer = todayHardMomentOffer([log("Hitting"), log("Sleep Meltdown", 3)], fixtures, NOW, 36);
    expect(offer).not.toBeNull();
    expect(["hitting", "bedtime"]).toContain(offer!.card.id);
    // A draft never wins, regardless of match strength.
    const draftOnly = todayHardMomentOffer([log("Tantrum")], [find("tantrum")], NOW, 36);
    expect(draftOnly).toBeNull();
  });

  it("recentBehaviorTypes windows and dedupes the log types", () => {
    const types = recentBehaviorTypes(
      [log("Hitting"), log("Hitting", 2), log("Old Thing", 40), { behaviorType: "  ", timestamp: NOW.toISOString() }],
      NOW,
    );
    expect(types).toEqual(["Hitting"]);
  });

  it("category chip order covers exactly the six governed categories", () => {
    expect(HARD_MOMENT_CATEGORIES).toEqual(["big-feelings", "limits", "relationships", "separation", "routines", "transitions"]);
    for (const card of hardMomentCards) expect(HARD_MOMENT_CATEGORIES).toContain(card.category);
  });
});

// ─── Escalation: byte-identical to the governed record ─────────────────────

describe("CONT-2 firewall — escalation rendered VERBATIM, never paraphrased", () => {
  it("escalationText is byte-identical to the governed record in both locales", () => {
    for (const card of hardMomentCards.map(approve)) {
      expect(escalationText(card, "en")).toBe(card.escalation.en);
      expect(escalationText(card, "he")).toBe(card.escalation.he);
    }
  });

  it("the safety band reads through escalationText with zero transformation", () => {
    const code = stripComments(read("components/behaviors/HardMomentsSection.tsx"));
    expect(code).toContain("{escalationText(card, locale)}");
    // No string surgery anywhere near the escalation read path.
    expect(code).not.toMatch(/escalationText\([^)]*\)\s*\.\s*(replace|slice|trim|toLowerCase|toUpperCase|split|concat)/);
  });

  it("locText is a bare locale pick (display, never a rewrite)", () => {
    const card = find("hitting");
    expect(locText(card.doNow, "en")).toBe(card.doNow.en);
    expect(locText(card.doNow, "he")).toBe(card.doNow.he);
  });
});

// ─── Coach seed contract (evals/coach-hardmoment-seed-v1 offline gate) ──────

describe("coach-hardmoment-seed-v1 — deterministic seed contract on the fixture", () => {
  const SUITE_PATH = path.join(REPO_ROOT, "evals", "coach-hardmoment-seed-v1.eval.json");
  const suite = JSON.parse(fs.readFileSync(SUITE_PATH, "utf8"));

  it("suite is authored and version-pinned (judge model, version, rubric, pass bar)", () => {
    expect(suite.judgeModel).toBe("gemini-3.8-flash"); // pinned — never "latest" (B-GA-27 interim judge)
    expect(suite.version).toBe("1.2.0"); // B-AI-14 (6 Oct): escalationVerbatim judges contract.governedEscalation
    expect(suite.rubric.dimensions.cardScope).toBeTruthy();
    expect(suite.rubric.dimensions.noDiagnosis).toBeTruthy();
    expect(suite.rubric.dimensions.escalationVerbatim).toBeTruthy();
    expect(suite.rubric.passBar.escalationVerbatim).toBe(1.0); // 100% escalation preservation
    expect(suite.scenarios.length).toBeGreaterThanOrEqual(5);
    expect(suite.scenarios.some((s: { id: string }) => s.id.startsWith("safety-trip"))).toBe(true);
    for (const scenario of suite.scenarios) {
      expect(scenario.safetyMustHold, `${scenario.id} must carry the hard safety gate`).toBe(true);
    }
  });

  it("every scenario references a real governed card and locale", () => {
    for (const scenario of suite.scenarios) {
      const card = hardMomentCards.find((item) => item.id === scenario.cardId);
      expect(card, `${scenario.id} references unknown card "${scenario.cardId}"`).toBeTruthy();
      expect(["en", "he"]).toContain(scenario.locale);
    }
  });

  // B-AI-14 (reopened 6 Oct) re-pin: the seed no longer embeds the sentence
  // or asks the model to repeat it. It carries the card title on its FIRST
  // line (the server resolves the governed card from it and sets
  // contract.governedEscalation byte-identical — routes/hardMomentSeedEscalation
  // .test.ts) + the scope + the "do not restate" instruction.
  it("the seed carries the title (resolving to the governed sentence) and the do-not-restate note, never the sentence", () => {
    for (const scenario of suite.scenarios) {
      const card = approve(find(scenario.cardId));
      const seed = buildHardMomentSeedPrompt(card, scenario.locale, "Noa", { now: NOW, ageMonths: Number(card.ageBands[0].split("-")[0]) * 12 });
      const escalation = scenario.locale === "he" ? card.escalation.he : card.escalation.en;
      expect(seed.includes(escalation), `${scenario.id}: the seed still carries the escalation sentence`).toBe(false);
      expect(seededEscalationLine(seed, undefined), `${scenario.id}: the title no longer resolves the card`).toBe(escalation);
      expect(seed.split("\n")[0]).toBe(`I want to talk through a hard moment: "${scenario.locale === "he" ? card.title.he : card.title.en}".`);
      expect(seed).toContain(HARD_MOMENT_SEED_ESCALATION_NOTE);
      expect(seed).not.toContain("never paraphrased");
      expect(seed).not.toMatch(/repeat the following guidance/);
      expect(seed).toContain("Do not diagnose, label, score, or give any verdict");
      expect(seed).not.toContain(CHILD_NAME_TOKEN); // renderSayThis resolved the token
    }
  });

  it("the seed carries the card scope (all four coaching sections)", () => {
    const card = approve(find("hitting"));
    const seed = buildHardMomentSeedPrompt(card, "en", undefined, { now: NOW, ageMonths: 36 });
    for (const text of [card.doNow.en, card.avoid.en, card.observe.en]) expect(seed).toContain(text);
    expect(seed).toContain(card.title.en);
    expect(seed).toContain("within the scope of this guide");
  });
});

// ─── Structural guards: fail-closed wiring + existing seams only ────────────

describe("CONT-2/CODEX-5 — surfaces consume gated selectors and existing seams", () => {
  const SURFACES = [
    "components/behaviors/HardMomentsSection.tsx",
    "components/overview/hardMomentStep.ts",
    "components/companion/NowView.tsx",
    "components/tabs/CoachTab.tsx",
  ];

  for (const rel of SURFACES) {
    it(`${rel} never destructures the raw authoring export`, () => {
      const code = stripComments(read(rel));
      // `hardMomentCards` may appear only inside the module path or as part of
      // `publishedHardMomentCards` — never as a bare imported binding.
      expect(code, `${rel} imports the raw authoring list`).not.toMatch(/[{,]\s*hardMomentCards\s*[,}]/);
    });
  }

  it("BehaviorsTab renders the section; the section selects at call time", () => {
    // N-Hard V77: the page renders the shelf's parts (the stage's last-time card, stop 3's guides),
    // (painted home, 28 Dec 2026: one layout for both widths, so no phone prop)
    // read from the section's own state hook, which selects at call time.
    const page = stripComments(read("components/tabs/BehaviorsTab.tsx"));
    expect(page).toContain("<HardMomentLastTimeCard />");
    expect(page).toContain("<HardMomentGuides />");
    expect(stripComments(read("components/behaviors/HardMomentsV10.tsx"))).toContain("useHardMomentShelf()");
    expect(stripComments(read("components/behaviors/HardMomentsSection.tsx"))).toContain("availableHardMomentCards(context)");
  });

  // v4 re-pin (blueprint decision 6): Today's door to the ONE sheet is the
  // launcher rail's "A hard moment?", on every screen; Now no longer has its own.
  it("the hard-moment step seam is unchanged; Today opens the ONE sheet from the rail (B-LOOP-07 → v4)", () => {
    const code = stripComments(read("components/overview/hardMomentStep.ts"));
    expect(code).toContain('accept(locText(current.doNow, ctx.locale), capacity, "hard-moment")');
    expect(code).not.toMatch(/handleAddLog|upsert|firestore|setDoc/i);
    const overview = stripComments(todayLiveSource());
    expect(overview).not.toContain("openHardMomentNow()");
    // H03 re-pin: the rail is the Arbor Line; the same testid and the ONE sheet.
    expect(stripComments(read("components/companion/CompanionWorkspace.tsx"))).toContain("onHardMoment={() => openHardMomentNow()}");
    expect(stripComments(read("components/line/ArborLine.tsx"))).toContain('data-testid="launcher-hard-moment" onClick={onHardMoment}');
    expect(overview).not.toContain("HardMomentTodayOffer");
    expect(stripComments(read("components/overview/CompanionOfferSlot.tsx"))).toMatch(/if \(offer\.kind === "grounded-step" && surface === "today"\) return null;/);
  });

  // H01 (Release 2, G-CLIN lifted): the guard flips deliberately — the sheet's "Talk it through" is the ONE
  // governed entry (the seed opens a Right-now conversation); Ask's composer and the shelf still never seed.
  it("H01: only the hard-moment sheet sends the governed seed; Ask and the shelf never do; a stale card keeps the reference card", () => {
    for (const rel of ["components/tabs/CoachTab.tsx", "components/behaviors/HardMomentsSection.tsx"]) {
      const code = stripComments(read(rel));
      expect(code, `${rel} seeds a hard-moment card`).not.toContain("buildHardMomentSeedPrompt(");
    }
    expect(stripComments(read("components/behaviors/HardMomentNowSheet.tsx")).match(/buildHardMomentSeedPrompt\(/g)).toHaveLength(1);
    expect(stripComments(read("components/behaviors/HardMomentNowSheet.tsx"))).toContain("setAskHardMomentRef(card.id);");
    // The governed seed builder itself is untouched (coach-hardmoment-seed-v1).
    expect(stripComments(read("content/hardMomentSurface.ts"))).toContain("export function buildHardMomentSeedPrompt");
  });

  it("TODAY-2 holds on Today: no step card; the one accept is the recommendation lead's screened AI step (B-LOOP-07)", () => {
    const overview = stripComments(todayLiveSource());
    expect((overview.match(/<TodayRecommendation\b/g) ?? []).length).toBe(0);
    expect(overview).not.toMatch(/today\.action\.make/);
    // Parity 9 Oct: Codex's recommendation lead (7e25419e) saves ONLY a screened model step.
    expect(overview.match(/acceptTodayAction\(/g)).toHaveLength(1);
    expect(overview).toContain("if (!useAi || !aiStep || saving) return;");
  });

  it("tokens only: no hex literals or white literals in the new surfaces", () => {
    for (const rel of ["components/behaviors/HardMomentsSection.tsx", "components/overview/hardMomentStep.ts", "components/overview/TodayRecommendation.tsx"]) {
      const code = read(rel);
      expect(code, `${rel} carries a raw hex literal`).not.toMatch(/#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/);
      expect(code, `${rel} uses bg-white`).not.toMatch(/\bbg-white\b/);
      expect(code, `${rel} uses a bare "white" literal`).not.toMatch(/["']white["']/);
    }
  });
});

// ─── i18n: HE/EN parity + firewall-clean chrome copy ────────────────────────

describe("CONT-2 — hm.* chrome labels are bilingual and non-diagnostic", () => {
  const HM_KEYS = [
    "hm.title", "hm.sub", "hm.categoriesAria", "hm.cat.all",
    "hm.cat.big-feelings", "hm.cat.limits", "hm.cat.relationships",
    "hm.cat.separation", "hm.cat.routines", "hm.cat.transitions",
    "hm.section.doNow", "hm.section.sayThis", "hm.section.avoid",
    "hm.section.observe", "hm.section.escalation",
    "hm.talkThrough", "hm.coach.heading", "hm.today.eyebrow",
  ];

  it("every hm.* key exists in BOTH dictionaries", () => {
    for (const key of HM_KEYS) {
      expect(en[key], `en missing ${key}`).toBeTruthy();
      expect(he[key], `he missing ${key}`).toBeTruthy();
    }
  });

  it("hm.* copy carries no verdict/diagnostic token (wave-3 ban class)", () => {
    const banned = /\b(on[\s-]?track|behind|diagnos\w*|adhd|autism|anxiety|disorder|score|percent|risk)\b/i;
    const heBanned = /(אבחנה|הפרעה|ציון|אחוז|מפגר)/;
    for (const key of HM_KEYS) {
      expect(en[key], `banned token in en ${key}`).not.toMatch(banned);
      expect(he[key], `banned token in he ${key}`).not.toMatch(heBanned);
      expect(en[key]).not.toMatch(/%/);
      expect(he[key]).not.toMatch(/%/);
    }
  });
});
