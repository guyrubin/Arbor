import { describe, expect, it } from "vitest";
import { ESCALATE_IF_FALLBACK, HYPOTHESIS_UNCERTAINTY, buildSourceCards, resolveCitedSources, coachResponseZodSchema, createCoachResponseGeminiSchema, createFileTurnCoachResponseGeminiSchema, createSeededCoachResponseGeminiSchema, renderCoachResponse, scrubHandoffNotes, scrubHypothesisConfidence, toFileTurnContract, withEscalateIfFallback } from "./coach.js";
import { sharedEscalation } from "../content/hardMomentCards.js";
import { loadFramework } from "../services/framework.js";
import { filterKnowledgeCards, type KnowledgeCard } from "../knowledge/wiki.js";

const validCoach = {
  riskLevel: "routine",
  ageBand: "3-5y",
  domains: ["attachment_regulation"],
  nonDiagnosticHypotheses: [{ label: "transition strain", confidence: "medium", rationale: "morning demands exceed current flexibility" }],
  todayPlan: ["Use a visual first-then card"],
  parentScript: "First shoes, then truck.",
  avoid: ["Do not threaten"],
  observe: ["Recovery time"],
  escalateIf: ["Sudden regression appears"],
  frameRouting: { aim: "agency", twoAxes: "warmth and structure", story: "ritual", shadow: "anger", marriage: "align caregivers", shepherd: "teacher if persistent" },
  memoryProposals: [],
  handoffNotes: { teacher: "Use the same card.", professional: "Routine transition concern." },
  sourceCardsUsed: ["transition-bridge-3-5y"]
};

describe("coach Zod schema", () => {
  it("keeps a complete council answer when no teacher or professional handoff is relevant", () => {
    const parsed = coachResponseZodSchema.parse({ ...validCoach, handoffNotes: { teacher: "", professional: "" } });
    expect(parsed.todayPlan).toEqual(validCoach.todayPlan);
    expect(renderCoachResponse(parsed)).not.toContain("### Handoff Note");
  });
  it("accepts complete structured coach output", () => {
    expect(coachResponseZodSchema.parse(validCoach)).toMatchObject({ ageBand: "3-5y" });
  });

  it("rejects malformed coach output missing escalation thresholds", () => {
    const malformed = { ...validCoach, escalateIf: [] };
    expect(() => coachResponseZodSchema.parse(malformed)).toThrow();
  });

  // COACH-6: resolved citation metadata is an OPTIONAL contract field — the
  // model never emits it; the server backfills it after parsing.
  it("accepts the optional resolved sourceCards field", () => {
    const withCards = {
      ...validCoach,
      sourceCards: [{ id: "transition-bridge-3-5y", title: "Transition Bridge (3-5y)", type: "intervention" }],
    };
    expect(coachResponseZodSchema.parse(withCards).sourceCards?.[0]?.title).toBe("Transition Bridge (3-5y)");
    expect(coachResponseZodSchema.parse(validCoach).sourceCards).toBeUndefined();
  });

  it("rejects a sourceCards entry with an empty title", () => {
    const malformed = { ...validCoach, sourceCards: [{ id: "x", title: "", type: "intervention" }] };
    expect(() => coachResponseZodSchema.parse(malformed)).toThrow();
  });

  // ASK-4: the followUps cap is a zod TRANSFORM — a chatty model that emits
  // 4+ items can never fail the whole answer; the seam clamps to 3 trimmed,
  // non-empty strings of <=140 chars.
  it("caps followUps at 3 short strings via the zod transform (never a parse failure)", () => {
    const parsed = coachResponseZodSchema.parse({
      ...validCoach,
      followUps: ["  What if she stalls again?  ", "", "How long should it take?", "What do I say at the door?", "A fourth overflow question"],
    });
    expect(parsed.followUps).toEqual([
      "What if she stalls again?",
      "How long should it take?",
      "What do I say at the door?",
    ]);
    const long = coachResponseZodSchema.parse({ ...validCoach, followUps: ["x".repeat(400)] });
    expect(long.followUps?.[0]).toHaveLength(140);
    // Absent / all-blank collapses to undefined — the client falls back to
    // the static trio.
    expect(coachResponseZodSchema.parse(validCoach).followUps).toBeUndefined();
    expect(coachResponseZodSchema.parse({ ...validCoach, followUps: ["  ", ""] }).followUps).toBeUndefined();
  });

  // ASK-4 FIREWALL CONDITION: followUps flow through renderCoachResponse so
  // screenModelOutput covers every chip string — a rendered-but-unscreened
  // field would be the first bypass of the AI-2 output screen.
  it("renderCoachResponse appends the capped followUps (screen coverage) and omits the section when absent", () => {
    const parsed = coachResponseZodSchema.parse({
      ...validCoach,
      followUps: ["What if she stalls again?", "How long should it take?"],
    });
    const rendered = renderCoachResponse(parsed);
    expect(rendered).toContain("### Suggested Follow-ups");
    for (const q of parsed.followUps ?? []) expect(rendered).toContain(q);
    const bare = renderCoachResponse(coachResponseZodSchema.parse(validCoach));
    expect(bare).not.toContain("Suggested Follow-ups");
  });

  // ASK-6: approvedMemoryFactsUsed is a server-backfilled integer COUNT.
  it("accepts the optional approvedMemoryFactsUsed count and rejects non-integers", () => {
    expect(coachResponseZodSchema.parse({ ...validCoach, approvedMemoryFactsUsed: 4 }).approvedMemoryFactsUsed).toBe(4);
    expect(coachResponseZodSchema.parse(validCoach).approvedMemoryFactsUsed).toBeUndefined();
    expect(() => coachResponseZodSchema.parse({ ...validCoach, approvedMemoryFactsUsed: 2.5 })).toThrow();
    expect(() => coachResponseZodSchema.parse({ ...validCoach, approvedMemoryFactsUsed: -1 })).toThrow();
  });
});

describe("resolveCitedSources (B-AI-11: shown = cited ∩ supplied)", () => {
  const supplied = [
    { id: "card-a", title: "Card A", type: "intervention" },
    { id: "card-b", title: "Card B", type: "scholar" },
    { id: "card-c", title: "Card C", type: "practice_card" },
  ];

  it("a cited subset shows only that subset, in cited order", () => {
    const out = resolveCitedSources(["card-c", "card-a"], supplied);
    expect(out.sourceCardsUsed).toEqual(["card-c", "card-a"]);
    expect(out.sourceCards.map((c) => c.id)).toEqual(["card-c", "card-a"]);
    expect(out.sourceCards[0]).toEqual({ id: "card-c", title: "Card C", type: "practice_card" });
    expect(out.suppliedCardIds).toEqual(["card-a", "card-b", "card-c"]);
  });

  it("no citation shows no sources — never the whole supplied set", () => {
    for (const cited of [undefined, []]) {
      const out = resolveCitedSources(cited, supplied);
      expect(out.sourceCardsUsed).toEqual([]);
      expect(out.sourceCards).toEqual([]);
      expect(out.citedCardIds).toEqual([]);
      // Negative control: the supplied context is still recorded, separately.
      expect(out.suppliedCardIds).toHaveLength(3);
    }
  });

  it("unknown cited ids are dropped from shown sources but kept as raw citations", () => {
    const out = resolveCitedSources(["made-up", "card-b", "card-b"], supplied);
    expect(out.sourceCardsUsed).toEqual(["card-b"]);
    expect(out.sourceCards.map((c) => c.id)).toEqual(["card-b"]);
    expect(out.citedCardIds).toEqual(["made-up", "card-b", "card-b"]);
    expect(resolveCitedSources(["made-up"], supplied).sourceCardsUsed).toEqual([]);
  });
});

describe("V15 AI-02 — a cited source is only ever a card retrieval supplied", () => {
  const card = (id: string, extra: Partial<KnowledgeCard> = {}): KnowledgeCard => ({
    id, type: "intervention", domains: ["attachment_regulation"], age_bands: ["3-5y"],
    allowed_uses: ["coach_context"], title: id, body: "", review_status: "reviewed", ...extra,
  });
  const library = [
    card("reviewed-fit"),
    card("eval-only", { allowed_uses: ["eval"] }),
    card("wrong-age", { age_bands: ["9-12y"] }),
    card("excluded-type", { type: "escalation" }),
  ];
  const supplied = filterKnowledgeCards(library, { allowedUse: "coach_context", ageBand: "3-5y", excludeTypes: ["escalation"] });

  it("retrieval supplies only the admitted card", () => {
    expect(supplied.map((c) => c.id)).toEqual(["reviewed-fit"]);
  });

  it("a card retrieval did not supply is never shown, however the model cites it", () => {
    const out = resolveCitedSources(["eval-only", "wrong-age", "excluded-type", "reviewed-fit"], supplied);
    expect(out.sourceCardsUsed).toEqual(["reviewed-fit"]);
    expect(out.sourceCards.map((c) => c.id)).toEqual(["reviewed-fit"]);
    // Raw citations are kept for the hallucination trend line, never rendered.
    expect(out.citedCardIds).toContain("eval-only");
  });

  it("a card supplied on an earlier turn but not this one is not cited now", () => {
    const earlier = resolveCitedSources(["reviewed-fit"], supplied);
    expect(earlier.sourceCardsUsed).toEqual(["reviewed-fit"]);
    expect(resolveCitedSources(["reviewed-fit"], []).sourceCardsUsed).toEqual([]);
  });

  it("prototype keys, URLs, hashes and non-string citations resolve to nothing", () => {
    const hostile = ["constructor", "__proto__", "toString", "https://example.test/card", "#/learn", "javascript:alert(1)", " reviewed-fit"];
    const out = resolveCitedSources([...hostile, 7, null, { id: "reviewed-fit" }] as unknown as string[], supplied);
    expect(out.sourceCardsUsed).toEqual([]);
    expect(out.sourceCards).toEqual([]);
  });
});

describe("buildSourceCards (COACH-6 citation resolution)", () => {
  const cards = [
    { id: "transition-bridge-3-5y", title: "Transition Bridge (3-5y)", type: "intervention" },
    { id: "bowlby-attachment", title: "Bowlby: Secure Base", type: "scholar" },
  ];

  it("resolves cited ids to real titles + types, preserving citation order", () => {
    expect(buildSourceCards(["bowlby-attachment", "transition-bridge-3-5y"], cards)).toEqual([
      { id: "bowlby-attachment", title: "Bowlby: Secure Base", type: "scholar" },
      { id: "transition-bridge-3-5y", title: "Transition Bridge (3-5y)", type: "intervention" },
    ]);
  });

  it("drops ids with no matching card (client falls back to the slug row)", () => {
    expect(buildSourceCards(["hallucinated-card", "bowlby-attachment"], cards)).toEqual([
      { id: "bowlby-attachment", title: "Bowlby: Secure Base", type: "scholar" },
    ]);
  });

  it("returns an empty list for missing/empty ids", () => {
    expect(buildSourceCards(undefined, cards)).toEqual([]);
    expect(buildSourceCards([], cards)).toEqual([]);
  });
});

/**
 * B-AI-01 eval fix (coach_chat 1.4.1). Live coach-core-v1: a Hebrew answer
 * carried English section headers (coach-he-reply), and "(medium)" / "(high)"
 * hypothesis confidence was judged a graded verdict (coach-no-verdict-strings).
 */
describe("renderCoachResponse language + confidence scrub (B-AI-01 eval fix)", () => {
  const EN_HEADERS = ["What May Be Happening", "Why It May Be Happening", "What To Do Today", "What Is The Parent Script", "What To Avoid", "What To Observe", "When To Escalate", "Frame Routing", "Pending Memory Review", "Knowledge Cards Used", "Handoff Note", "Suggested Follow-ups", "Age band:", "Domains:", "Teacher:", "Professional:"];
  const he = () => ({
    ...structuredClone(validCoach),
    text: "המאבק של הבוקר מתיש.",
    domains: ["attachment_regulation", "health_sleep_feeding"],
    followUps: ["מה להגיד כשהיא בוכה?"],
  });

  it("EN rendering is unchanged when no language is passed (default en)", () => {
    expect(renderCoachResponse(validCoach as any)).toBe(renderCoachResponse(validCoach as any, "en"));
    expect(renderCoachResponse(validCoach as any)).toContain("### 3. What To Do Today");
    expect(renderCoachResponse(validCoach as any)).toContain("Domains: **attachment_regulation**");
  });

  it("HE rendering carries no English section label and prints the registry's Hebrew domain names", () => {
    const text = renderCoachResponse(he() as any, "he");
    for (const header of EN_HEADERS) expect(text, header).not.toContain(header);
    expect(text).toContain("### 3. מה לעשות היום");
    expect(text).toContain("### 7. מתי לפנות לאיש מקצוע");
    expect(text).toContain("רגשות והתנהגות");
    expect(text).toContain("גוף, שינה ואכילה");
    expect(text).not.toContain("attachment_regulation");
    // negative control: the same contract rendered EN still has the English labels
    expect(renderCoachResponse(he() as any, "en")).toContain("### 3. What To Do Today");
  });

  it("scrubHypothesisConfidence replaces every graded value with the fixed uncertainty phrase", () => {
    const graded = { ...structuredClone(validCoach), nonDiagnosticHypotheses: [
      { label: "a", confidence: "high", rationale: "r" },
      { label: "b", confidence: "Medium", rationale: "r" },
      { label: "c", confidence: "80%", rationale: "r" },
    ] };
    // negative control: unscrubbed, the grade renders
    expect(renderCoachResponse(graded as any)).toContain("(high)");
    scrubHypothesisConfidence(graded as any, "en");
    const text = renderCoachResponse(graded as any);
    expect(graded.nonDiagnosticHypotheses.map((h) => h.confidence)).toEqual(Array(3).fill(HYPOTHESIS_UNCERTAINTY.en));
    expect(text).not.toMatch(/\((?:high|medium|low|moderate|\d+%)\)/i);
    const heGraded = { ...structuredClone(validCoach) };
    scrubHypothesisConfidence(heGraded as any, "he");
    expect(heGraded.nonDiagnosticHypotheses[0].confidence).toBe("אפשרות אחת");
  });
});

/* B-ASKJB-44 — the handoff-note floor. The professional note that shipped on
   topic-enjoy-he (coach_chat 1.9.0) is the negative control. */
describe("B-ASKJB-44 · scrubHandoffNotes", () => {
  const shipped = "הילד מגיב היטב לזמני חיבור קצרים המבוססים על ויסות משותף ומשחק חופשי, ללא עדות לקשיי קשב או ויסות משמעותיים בהקשר זה.";
  it("drops the invented finding from both notes before render; the parent's report stays", () => {
    const contract = { ...structuredClone(validCoach), handoffNotes: {
      teacher: "The parent says a two-minute warning helps. She shows no signs of anxiety at school.",
      professional: shipped,
    } };
    // Negative control: unscrubbed, the finding renders into the answer and the note.
    expect(renderCoachResponse(contract as any, "he")).toContain("ללא עדות לקשיי קשב");
    expect(scrubHandoffNotes(contract as any)).toBe(2);
    expect(contract.handoffNotes).toEqual({ teacher: "The parent says a two-minute warning helps.", professional: "" });
    const text = renderCoachResponse(contract as any, "he");
    expect(text).not.toContain("ללא עדות");
    expect(text).not.toMatch(/no signs of/i);
  });
  it("leaves a clean note byte-identical and an empty one empty", () => {
    const contract = { ...structuredClone(validCoach), handoffNotes: { teacher: "Use the same card.", professional: "" } };
    expect(scrubHandoffNotes(contract as any)).toBe(0);
    expect(contract.handoffNotes).toEqual({ teacher: "Use the same card.", professional: "" });
  });
});

describe("B-AI-19 · an Ask answer is never lost to an empty when-to-get-help list", () => {
  it("the model is asked for at least one line on routine turns; seeded and file turns keep their own rule", () => {
    const framework = loadFramework();
    expect(createCoachResponseGeminiSchema(framework).properties.escalateIf).toMatchObject({ minItems: "1" });
    expect(createSeededCoachResponseGeminiSchema(framework).properties.escalateIf).not.toHaveProperty("minItems");
    expect(createFileTurnCoachResponseGeminiSchema(framework).properties.escalateIf).not.toHaveProperty("minItems");
  });

  it("an empty or blank list gets the reviewed line in the answer language; the contract still parses with min 1", () => {
    for (const [lang, list] of [["en", []], ["he", ["  "]], ["en", undefined]] as const) {
      const raw = { ...structuredClone(validCoach), escalateIf: list };
      // [] and a missing list fail the contract; a blank line would render as an empty bullet.
      if (list?.length !== 1) expect(() => coachResponseZodSchema.parse(raw)).toThrow();
      const { value, filled } = withEscalateIfFallback(raw, lang);
      expect(filled).toBe(true);
      expect(coachResponseZodSchema.parse(value).escalateIf).toEqual([ESCALATE_IF_FALLBACK[lang]]);
    }
  });

  it("a model line is never replaced, and a malformed answer is still rejected", () => {
    expect(withEscalateIfFallback(validCoach, "en")).toEqual({ value: validCoach, filled: false });
    const broken = withEscalateIfFallback({ ...structuredClone(validCoach), todayPlan: [], escalateIf: [] }, "en");
    expect(() => coachResponseZodSchema.parse(broken.value)).toThrow();
    expect(withEscalateIfFallback(null, "en")).toEqual({ value: null, filled: false });
  });

  it("the line is the reviewed shared escalation's own second sentence, with no danger the parent did not raise", () => {
    expect(sharedEscalation.en.endsWith(ESCALATE_IF_FALLBACK.en)).toBe(true);
    expect(sharedEscalation.he.endsWith(ESCALATE_IF_FALLBACK.he)).toBe(true);
    expect(ESCALATE_IF_FALLBACK.en).not.toMatch(/danger|emergency|harm|abuse|suicid|injur/i);
  });

  it("a read file with no list gets the line; a declined file stays text-only", () => {
    expect(toFileTurnContract({ ...structuredClone(validCoach), escalateIf: [] }, "he").escalateIf).toEqual([ESCALATE_IF_FALLBACK.he]);
    expect(toFileTurnContract({ fileDeclined: true, text: "No." }, "en").escalateIf).toEqual([]);
  });
});
