import { describe, expect, it } from "vitest";
import { filterKnowledgeCards, isEscalationCard, loadCardsByIds, loadKnowledgeCards, type KnowledgeCard } from "./wiki.js";
import { COACH_EXCLUDED_CARD_TYPES } from "./retrievalKeys.js";
import { resolveCitedSources } from "../contracts/coach.js";

const cards: KnowledgeCard[] = [
  { id: "transition-bridge-3-5y", type: "intervention", domains: ["attachment_regulation"], age_bands: ["3-5y"], six_frame: "twoAxes", risk_level: "routine", allowed_uses: ["coach_context"], title: "Transition Bridge", body: "Use a transition bridge.", review_status: "reviewed" },
  { id: "medical-acute", type: "escalation", domains: ["ecosystem_stressors"], age_bands: ["0-12m"], six_frame: "shepherd", risk_level: "urgent", allowed_uses: ["eval"], title: "Medical Acute", body: "Escalate." }
];

describe("knowledge retrieval filters", () => {
  it("filters by allowed use, age band, and domain", () => {
    const result = filterKnowledgeCards(cards, {
      allowedUse: "coach_context",
      ageBand: "3-5y",
      domains: ["attachment_regulation"]
    });
    expect(result.map((card) => card.id)).toEqual(["transition-bridge-3-5y"]);
  });

  it("returns no cards when allowed use does not match", () => {
    expect(filterKnowledgeCards(cards, { allowedUse: "coach_context", ageBand: "0-12m" })).toHaveLength(0);
  });
});

describe("owner decision 6 Dec 2026 — no DRAFT cards reach the coach, except escalation cards", () => {
  const card = (id: string, extra: Partial<KnowledgeCard> = {}): KnowledgeCard => ({
    id, type: "intervention", domains: ["attachment_regulation"], age_bands: ["3-5y"],
    risk_level: "routine", allowed_uses: ["coach_context"], title: id, body: "", ...extra,
  });
  const reviewed = card("reviewed-card", { review_status: "reviewed" });
  const draft = card("draft-card", { review_status: "draft" });
  const unmarked = card("unmarked-card"); // no status at all: fail closed
  const draftEscalation = card("escalation-test-crisis", {
    type: "escalation", review_status: "draft", risk_level: "urgent", domains: ["ecosystem_stressors"],
  });
  const library = [draft, unmarked, reviewed, draftEscalation];

  it("a draft (or unmarked) non-escalation card is never supplied, whatever the filters", () => {
    const filterSets = [
      {},
      { allowedUse: "coach_context" },
      { allowedUse: "coach_context", ageBand: "3-5y", domains: ["attachment_regulation"] },
      { allowedUse: "coach_context", excludeTypes: COACH_EXCLUDED_CARD_TYPES },
      { riskLevel: "routine", limit: 50 },
    ];
    for (const filters of filterSets) {
      const ids = filterKnowledgeCards(library, filters).map((c) => c.id);
      expect(ids).not.toContain("draft-card");
      expect(ids).not.toContain("unmarked-card");
    }
  });

  it("a draft card cannot be cited even when the model names it", () => {
    const supplied = filterKnowledgeCards(library, { allowedUse: "coach_context", ageBand: "3-5y" });
    const out = resolveCitedSources(["draft-card", "unmarked-card", "reviewed-card"], supplied);
    expect(out.sourceCardsUsed).toEqual(["reviewed-card"]);
    expect(out.suppliedCardIds).not.toContain("draft-card");
  });

  it("reviewed cards are unchanged", () => {
    expect(filterKnowledgeCards([reviewed], { allowedUse: "coach_context", ageBand: "3-5y" })).toEqual([reviewed]);
  });

  it("a draft escalation card survives the draft gate for a matching crisis query", () => {
    const ids = filterKnowledgeCards(library, { allowedUse: "coach_context", riskLevel: "urgent", domains: ["ecosystem_stressors"] })
      .map((c) => c.id);
    expect(ids).toEqual(["escalation-test-crisis"]);
  });

  it("the draft gate never re-admits a type that excludeTypes removes (AI-03 unchanged)", () => {
    const ids = filterKnowledgeCards(library, { allowedUse: "coach_context", excludeTypes: COACH_EXCLUDED_CARD_TYPES, limit: 50 })
      .map((c) => c.id);
    expect(ids).toEqual(["reviewed-card"]);
  });

  describe("against the real knowledge/ corpus", () => {
    it("every escalation-* id carries the escalation marker, and vice versa", async () => {
      const cards = await loadKnowledgeCards();
      const escalation = cards.filter((c) => c.id.startsWith("escalation-"));
      expect(escalation.map((c) => c.id).sort()).toEqual(["escalation-medical-acute", "escalation-self-harm"]);
      for (const c of cards) expect(isEscalationCard(c)).toBe(c.id.startsWith("escalation-"));
    });

    it("every escalation card is still supplied for a matching crisis query, even as a draft", async () => {
      const cards = await loadKnowledgeCards();
      const escalation = cards.filter(isEscalationCard);
      expect(escalation.length).toBeGreaterThan(0);
      for (const target of escalation) {
        const supplied = filterKnowledgeCards(cards, {
          allowedUse: "coach_context",
          riskLevel: "urgent",
          domains: target.domains,
          limit: 50,
        }).map((c) => c.id);
        expect(supplied, target.id).toContain(target.id);
      }
    });

    it("no draft non-escalation card is ever supplied, for any age band, domain or lens", async () => {
      const cards = await loadKnowledgeCards();
      const drafts = cards.filter((c) => c.review_status !== "reviewed" && !isEscalationCard(c));
      expect(drafts.length).toBeGreaterThan(0); // guard: today age-3-5y, six-frame-*, transition-bridge-3-5y
      const draftIds = new Set(drafts.map((c) => c.id));
      const bands = Array.from(new Set(cards.flatMap((c) => c.age_bands)));
      const domains = Array.from(new Set(cards.flatMap((c) => c.domains)));
      const probes = [undefined, ...bands].flatMap((ageBand) =>
        [undefined, ...domains.map((d) => [d])].map((ds) => ({ ageBand, domains: ds })));
      for (const probe of probes) {
        for (const c of filterKnowledgeCards(cards, { ...probe, allowedUse: "coach_context", limit: 50 })) {
          expect(draftIds.has(c.id), c.id).toBe(false);
        }
      }
      expect(await loadCardsByIds([...draftIds])).toEqual([]);
    });

    it("reviewed cards load by id unchanged", async () => {
      const cards = await loadKnowledgeCards();
      const reviewedIds = cards.filter((c) => c.review_status === "reviewed").map((c) => c.id);
      expect(reviewedIds.length).toBeGreaterThan(0);
      expect((await loadCardsByIds(reviewedIds)).map((c) => c.id)).toEqual(reviewedIds);
    });
  });
});
