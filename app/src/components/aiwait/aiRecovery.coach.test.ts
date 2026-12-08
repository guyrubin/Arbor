/**
 * V15 UX-05 / AI-05 — the Ask/coach composer under a slow or failing model,
 * pinned structurally (house pattern for CoachTab: the vitest env is
 * node-only), plus the approved-reads fallback run against the REAL search.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { searchCatalog } from "../../lib/searchIndex";
import { learnCardById } from "../../learn/learnCards";
import { APPROVED_READS_MAX, approvedReadsFor } from "./ApprovedReads";

const coach = fs.readFileSync(path.join(__dirname, "..", "tabs", "CoachTab.tsx"), "utf8");
const ctx = fs.readFileSync(path.join(__dirname, "..", "..", "context", "ArborContext.tsx"), "utf8");

describe("coach: honest slow state, timeout, one Retry, input kept", () => {
  it("slow: past the usual time a bounded notice joins the spinner row (whose Stop stays), with approved reads", () => {
    expect(coach).toContain('const coachWait = useAiWait(isChatLoading, "coach");');
    const at = coach.indexOf("{coachWait.slow && isChatLoading && (");
    expect(at).toBeGreaterThan(coach.indexOf("{isChatLoading && ("));
    const block = coach.slice(at, at + 700);
    expect(block).toContain('<AiSlowNotice surface="coach"');
    expect(block).toContain("waitCopy.slow.keepUsing");
    expect(block).toContain('<ApprovedReads question={lastUserText}');
  });
  it("a 504 reads as a timeout (Arbor slow, not the parent), in the calm tint", () => {
    expect(coach).toContain('const timedOut = failureCopy?.kind === "generic" && apiErrorStatus === 504;');
    expect(coach).toContain("timedOut ? waitCopy.failed.timeout.title : t(failureCopy.titleKey)");
    expect(coach).toContain("timedOut ? waitCopy.failed.timeout.body : t(failureCopy.bodyKey, failureCopy.bodyParams)");
  });
  it("a STREAMED deadline (SSE error, code deadline) is the same 504 timeout as the JSON path", () => {
    expect(ctx).toContain('if (data?.code === "deadline") throw new ApiError(data.details || data.error || "Streaming chat failed", 504);');
  });
  it("Retry is single-flight and never fires while a request is running", () => {
    expect(coach).toContain("const retryFlight = useRef(singleFlight()).current;");
    expect(coach).toContain("isChatLoading ? Promise.resolve(false) : retryFlight(resend)");
    expect(coach).toContain("onClick={() => void retryOnce(() => handleChatSend(lastUserText))}");
  });
  it("the typed question is restored to the composer on every failure path (never lost)", () => {
    const send = ctx.slice(ctx.indexOf("const handleChatSend = async"), ctx.indexOf("const [pendingRightNow"));
    expect((send.match(/if \(sentDraft\) setChatInput\(current => current\.trim\(\) \? current : sentDraft\);/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
  it("the failure card offers approved reads, but never beside a consent, crisis or paywall card", () => {
    const at = coach.indexOf('testId="coach-failure-reads"');
    expect(at).toBeGreaterThan(coach.indexOf('data-testid="coach-failure-card"'));
    const guard = coach.slice(at - 300, at);
    for (const kind of ["consent", "escalation", "paywall"]) expect(guard).toContain(`failureCopy.kind !== "${kind}"`);
  });
});

describe("approved reads: the existing question-first search, Learn only, live only", () => {
  it("a sleep question finds at most two live Learn reads", () => {
    const rows = approvedReadsFor(searchCatalog, "How do I help my toddler fall asleep at night?");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(APPROVED_READS_MAX);
    for (const r of rows) {
      expect(r.kind).toBe("learn");
      expect(learnCardById(r.id.slice("learn:".length), new Date())).toBeDefined();
    }
  });
  it("nothing to say → nothing rendered (no filler)", () => {
    expect(approvedReadsFor(searchCatalog, "   ")).toEqual([]);
    expect(approvedReadsFor(searchCatalog, "qzxv wqpl")).toEqual([]);
  });
  it("Hebrew questions find Hebrew-titled reads through the same search", () => {
    const rows = approvedReadsFor(searchCatalog, "איך לעזור לילד להירדם בלילה?");
    for (const r of rows) expect(r.title.he).toMatch(/[֐-׿]/);
  });
});
