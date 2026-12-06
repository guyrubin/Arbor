import { describe, expect, it } from "vitest";
import { MAX_CONVERSATION_PROPOSALS, proposalFields, sanitizeConversationProposals } from "./conversationProposalFields";
import { normalizeConversationProposals } from "./conversationProposals";

// Synthetic data only.
const ok = { target: "observation", summary: "Put shoes on after one reminder.", sourceExcerpt: "she put her shoes on", confidence: 0.7 };
const ms = { target: "milestone", summary: "Hops on one foot.", sourceExcerpt: "hopped on one foot", confidence: 0.8, milestoneId: "m-hop", milestoneStatus: "yes" };
const ctx = { milestoneIds: new Set(["m-hop"]) };

describe("AI-01 conversation proposals — shared server/client field schema", () => {
  it("keeps a clean observation and a supplied-milestone proposal", () => {
    expect(sanitizeConversationProposals([ok, ms], ctx)).toEqual([ok, ms]);
  });

  it("drops extra fields, injected href/action/payload included", () => {
    const [kept] = sanitizeConversationProposals([{ ...ok, href: "#/admin", url: "javascript:alert(1)", action: { type: "delete_child" }, payload: { all: true }, id: "x", status: "committed", providerCanWrite: true }], ctx);
    expect(Object.keys(kept).sort()).toEqual(["confidence", "sourceExcerpt", "summary", "target"]);
  });

  it("drops a proposal naming a milestone the server did not supply", () => {
    expect(sanitizeConversationProposals([{ ...ms, milestoneId: "m-foreign" }], ctx)).toEqual([]);
    expect(sanitizeConversationProposals([{ ...ok, milestoneId: "m-foreign" }], ctx)).toEqual([]);
    expect(sanitizeConversationProposals([{ ...ms, milestoneId: "" }], ctx)).toEqual([]);
    expect(sanitizeConversationProposals([{ ...ms, milestoneId: undefined }], ctx)).toEqual([]);
    expect(sanitizeConversationProposals([{ ...ms, milestoneId: "__proto__" }], ctx)).toEqual([]);
    expect(sanitizeConversationProposals([ms], { milestoneIds: new Set() })).toEqual([]);
  });

  it("caps an oversized list at the client's limit", () => {
    const flood = Array.from({ length: 50 }, (_, i) => ({ ...ok, summary: `Moment ${i}` }));
    const kept = sanitizeConversationProposals(flood, ctx);
    expect(kept.length).toBe(MAX_CONVERSATION_PROPOSALS);
    expect(MAX_CONVERSATION_PROPOSALS).toBe(8);
    // Items past the cap are never read, even when the first eight are junk.
    expect(sanitizeConversationProposals([...Array(8).fill({ target: "nope" }), ok], ctx)).toEqual([]);
  });

  it("returns nothing for a non-array answer", () => {
    for (const raw of [null, undefined, "[]", 7, { proposals: [ok] }, { 0: ok, length: 1 }]) {
      expect(sanitizeConversationProposals(raw, ctx)).toEqual([]);
    }
  });

  it("rejects non-object items, unknown targets, blank text; clamps confidence; validates enums", () => {
    expect(sanitizeConversationProposals([null, "x", [ok], { ...ok, target: "action" }, { ...ok, summary: "  " }], ctx)).toEqual([]);
    expect(proposalFields({ ...ok, confidence: 9 })?.confidence).toBe(1);
    expect(proposalFields({ ...ok, confidence: "1" })?.confidence).toBe(0);
    expect(proposalFields({ ...ms, milestoneStatus: "done" })).not.toHaveProperty("milestoneStatus");
    expect(proposalFields({ ...ok, occurredAt: "not a date" })).not.toHaveProperty("occurredAt");
    expect(proposalFields({ ...ok, summary: "a".repeat(5000) })?.summary.length).toBe(600);
  });

  it("the client seam reads the same schema", () => {
    const out = normalizeConversationProposals([{ ...ok, href: "#/admin" }, ms], { sessionId: "s", turnId: "t", childId: "c", language: "en", now: "2026-12-06T00:00:00.000Z" });
    expect(out.map((p) => p.target)).toEqual(["observation", "milestone"]);
    expect(out[0]).not.toHaveProperty("href");
    expect(out[1]).toMatchObject({ id: "t-1", milestoneId: "m-hop", milestoneStatus: "yes", status: "draft" });
  });
});
