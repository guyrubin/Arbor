/**
 * UX-04 / AI-03 / AI-04 — an AI-suggested change writes only through the
 * existing owner action, after an explicit parent approval on a preview, and
 * the acknowledgement follows the resolved owner write. The Firestore rules
 * themselves are exercised against the emulator in src/firestore.rules.test.ts;
 * these checks run everywhere.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { conversationProposalEffect, normalizeConversationProposals, type ConversationProposal } from "./conversationProposals";

const src = (rel: string) => readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r\n/g, "\n");
const slice = (text: string, start: string, end: string) => {
  const i = text.indexOf(start);
  expect(i, `missing ${start}`).toBeGreaterThanOrEqual(0);
  return text.slice(i, text.indexOf(end, i));
};

const base: ConversationProposal = {
  id: "t1-0", sessionId: "s1", turnId: "t1", childId: "c1", target: "journal", summary: "Read two books",
  sourceExcerpt: "we read two books", sourceLanguage: "en", confidence: 0.8, status: "draft", createdAt: "2026-12-06T08:00:00.000Z",
};

describe("UX-04 · preview effect mirrors the owner write", () => {
  it("maps each target to the single change commitConversationProposal makes", () => {
    expect(conversationProposalEffect({ ...base, target: "milestone", milestoneId: "m1", milestoneStatus: "not_sure" }))
      .toEqual({ kind: "milestone", milestoneId: "m1", status: "not_sure" });
    for (const target of ["journal", "observation", "report_fact"] as const) {
      expect(conversationProposalEffect({ ...base, target })).toEqual({ kind: "journal" });
    }
    expect(conversationProposalEffect({ ...base, occurredAt: "2026-12-01" })).toEqual({ kind: "journal", occurredAt: "2026-12-01" });
    expect(conversationProposalEffect({ ...base, target: "milestone", milestoneId: "m1" })).toBeNull();
    expect(conversationProposalEffect({ ...base, target: "milestone", milestoneStatus: "yes" })).toBeNull();
  });

  it("the owner write uses exactly those fields: milestone status only, otherwise one Journal row at occurredAt", () => {
    const commit = slice(src("context/ArborContext.tsx"), "const commitConversationProposal = async", "\n  };");
    expect(commit).toContain("observationStatus: proposal.milestoneStatus");
    expect(commit).toContain("checked: proposal.milestoneStatus === \"yes\"");
    expect(commit).toContain("timestamp: proposal.occurredAt ?? confirmedAt");
    expect(commit).toContain("trigger: proposal.summary.trim()");
  });

  it("model output arrives only as drafts — nothing normalizes to committed or carries a receipt", () => {
    const out = normalizeConversationProposals(
      [{ target: "journal", summary: "Slept well", sourceExcerpt: "slept well", confidence: 0.9, status: "committed", commitRef: { collection: "behaviorLogs", id: "x" }, committedAt: "2026-12-06" }],
      { sessionId: "s", turnId: "t", childId: "c1", language: "en" },
    );
    expect(out).toHaveLength(1);
    expect(out[0].status).toBe("draft");
    expect(out[0]).not.toHaveProperty("commitRef");
    expect(out[0]).not.toHaveProperty("committedAt");
    expect(out[0].childId).toBe("c1");
  });
});

describe("AI-03 · approval and ownership at the commit boundary", () => {
  it("the only callers of the owner write are explicit Save/Keep handlers, never an effect or render", () => {
    const coach = src("components/tabs/CoachTab.tsx");
    const capture = src("components/capture/CaptureProposalsTray.tsx");
    expect(coach.match(/commitConversationProposal\(/g)).toHaveLength(1);
    expect(slice(coach, "<ConversationProposalTray", "/>")).toContain("onConfirm={async (proposal) => {");
    expect(capture.match(/commitConversationProposal\(/g)).toHaveLength(1);
    expect(slice(capture, "const keep = async", "\n  };")).toContain("commitConversationProposal(");
    const tray = src("components/coach/ConversationProposalTray.tsx");
    expect(tray).toContain("onClick={() => void confirmThenOfferUndo(proposal)}");
    expect(tray).not.toMatch(/useEffect\([^)]*onConfirm/);
  });

  it("the owner write refuses a proposal for another child and an incomplete one", () => {
    const commit = slice(src("context/ArborContext.tsx"), "const commitConversationProposal = async", "\n  };");
    const guards = commit.slice(0, commit.indexOf("await "));
    expect(guards).toContain('if (proposal.childId !== childProfile.id) throw new Error("Proposal belongs to a different child");');
    expect(guards).toContain('if (proposal.conflict?.code === "missing_milestone") throw');
    expect(commit).toContain('if (!milestone || !proposal.milestoneStatus) throw new Error("Milestone proposal is incomplete");');
    expect(commit).toContain('confirmedBy: "parent", providerCanWrite: false');
  });

  it("the write path is the signed-in caller's own tree, and the server rules re-check it (not the client childId)", () => {
    const hook = src("hooks/useChildCollection.ts");
    expect(hook).toContain("const uid = user?.uid;");
    // The collection path is the signed-in uid's own tree (account-home stores sit directly under it).
    expect(hook).toContain("const colPath = (u: string) => (accountHome ? `users/${u}/${name}` : `users/${u}/children/${childId}/${name}`);");
    expect(slice(hook, "const upsert = useCallback", "\n  );")).toContain("doc(db, colPath(uid), item.id)");
    const rules = readFileSync(path.join(__dirname, "..", "..", "..", "firestore.rules"), "utf8");
    expect(rules).toMatch(/function isOwner\(userId\) \{\s*return signedIn\(\) && request\.auth\.uid == userId;/);
    const childBlock = slice(rules, "match /children/{childId} {\n        allow read, write: if isOwner(userId);", "match /learnReads");
    expect(childBlock).toMatch(/match \/\{sub\}\/\{rest=\*\*\} \{\s*allow read: if isOwner\(userId\) && sub != 'learnReads';\s*allow write: if isOwner\(userId\) && sub != 'learnReads' && noServerGroup\(request\.path\)\s*&& allowedProgramWrite\(sub\);/);
    // No other rule opens the per-child subcollections the commit writes.
    for (const name of ["behaviorLogs", "milestones", "conversationChanges"]) expect(rules).not.toContain(`match /${name}`);
  });
});

describe("AI-04 · acknowledgement is driven by the resolved owner write", () => {
  it("voice: the milestone receipt follows the awaited write, a failure toasts and keeps the draft", () => {
    const block = slice(src("components/tabs/CoachTab.tsx"), "onConfirm={async (proposal) => {", "\n          }}");
    const write = block.indexOf("await commitConversationProposal(proposal)");
    expect(write).toBeGreaterThan(-1);
    expect(block.indexOf("proposalReceipt.show(")).toBeGreaterThan(write);
    expect(block.indexOf("setConversationProposals((items) => items.filter")).toBeGreaterThan(write);
    expect(slice(block, "} catch {", "} finally")).toContain('toast(t("coach.voice.proposalSaveError"), "error");');
  });

  it("typed: Kept follows the awaited write, a failure toasts", () => {
    const keep = slice(src("components/capture/CaptureProposalsTray.tsx"), "const keep = async", "\n  };");
    const write = keep.indexOf("await commitConversationProposal(");
    expect(keep.indexOf('t("elev.keep.kept")')).toBeGreaterThan(write);
    expect(keep.indexOf("setDismissed(")).toBeGreaterThan(write);
    expect(slice(keep, "} catch {", "} finally")).toContain('toast(t("elev.waveR.capture.keepFailed"), "error");');
  });

  it("the tray's Kept toast waits for onConfirm and a committed audit row", () => {
    const tray = slice(src("components/coach/ConversationProposalTray.tsx"), "const confirmThenOfferUndo = async", "\n  };");
    expect(tray).toContain("try { await onConfirm(proposal); } catch { return; }");
    expect(tray.indexOf("await onConfirm(proposal);")).toBeLessThan(tray.indexOf("toastCtx.toast("));
    expect(tray).toContain('item.id === proposal.id && item.status === "committed"');
    expect(tray).toContain("if (!landed) return;");
  });
});
