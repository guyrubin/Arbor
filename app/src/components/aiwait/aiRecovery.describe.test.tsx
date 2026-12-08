/**
 * V15 UX-05 / AI-05 — the describe flow when the model is slow or fails.
 * Node-only env (house pattern): sessions are driven for real, surfaces are
 * rendered with renderToStaticMarkup, and the container's wiring is pinned
 * structurally. Synthetic child only.
 */
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DescribeSession, type DescribeServices } from "../../lib/describeChild";
import { ApiError } from "../../lib/api";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, aiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) };
});
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "synthetic-kid", name: "Noa" }, milestones: [] }) }));
import DescribeThread from "../describe/DescribeThread";
import { AiRecoveryCard, AiSlowNotice } from "./AiWaitCards";
import { AI_WAIT_COPY } from "./aiWaitCopy";

const esc = (s: string) => s.replace(/'/g, "&#x27;");
const DEADLINE = new ApiError("Arbor is taking longer than usual", 504);

function svc(draft: DescribeServices["draft"]): DescribeServices & { calls: number } {
  const out = {
    calls: 0,
    profile: () => ({ strengths: [], challenges: [] }),
    draft: async (input: Parameters<DescribeServices["draft"]>[0]) => { out.calls += 1; return draft(input); },
    commit: async (plan: never) => ({ plan, memoryIds: [], milestonesBefore: [] }),
    undo: async () => {},
  };
  return out as never;
}

afterEach(() => { h.lang = "en"; });

describe("DescribeSession under a slow or failing model", () => {
  it("a 504 on the opening answer is a TIMEOUT failure; nothing is written", async () => {
    const services = svc(async () => { throw DEADLINE; });
    const session = new DescribeSession(services);
    expect(await session.start("She builds towers all day")).toBe("failed");
    expect(session.snapshot()).toMatchObject({ status: "failed", error: "model", failure: "timeout", items: [], receipt: null });
  });

  it("a failed follow-up keeps the parent's answer on the open question (never lost) and the items so far", async () => {
    let n = 0;
    const services = svc(async () => {
      n += 1;
      if (n === 1) return { items: [{ id: "i0", kind: "strength", text: "Builds towers", quote: "builds towers", op: "add" }], nextQuestion: "What does she build?" } as never;
      throw DEADLINE;
    });
    const session = new DescribeSession(services);
    await session.start("She builds towers");
    expect(await session.answer("Mostly castles with her brother")).toBe("failed");
    const s = session.snapshot();
    expect(s).toMatchObject({ status: "asking", error: "followUp", failure: "timeout" });
    expect(s.thread[1]).toMatchObject({ status: "open", answer: "Mostly castles with her brother" });
    expect(s.items).toHaveLength(1);
  });

  it("Retry after a timeout sends ONE request and recovers", async () => {
    let fail = true;
    const services = svc(async () => { if (fail) throw DEADLINE; return { items: [{ id: "i0", kind: "interest", text: "Towers", quote: "towers", op: "add" }], nextQuestion: null } as never; });
    const session = new DescribeSession(services);
    await session.start("towers");
    fail = false;
    const a = session.start("towers");
    const b = session.start("towers"); // a second tap while the first runs
    expect(await b).toBe("empty");
    expect(await a).toBe("ready");
    expect(services.calls).toBe(2); // the failed first try + exactly one retry
    expect(session.snapshot()).toMatchObject({ status: "ready", failure: "" });
  });

  it("Stop waiting drops the late reply, re-sends nothing, and keeps the follow-up answer as its draft", async () => {
    const pending: Array<(v: unknown) => void> = [];
    let n = 0;
    const services = svc(() => {
      n += 1;
      if (n === 1) return Promise.resolve({ items: [{ id: "i0", kind: "strength", text: "Kind", quote: "kind", op: "add" }], nextQuestion: "When is she kindest?" } as never);
      return new Promise((resolve) => { pending.push(resolve); }) as never;
    });
    const session = new DescribeSession(services);
    await session.start("She is kind");
    const answering = session.answer("With the baby");
    expect(session.snapshot().status).toBe("drafting");
    expect(session.stop()).toBe(true);
    expect(session.snapshot()).toMatchObject({ status: "asking", error: "" });
    expect(session.snapshot().thread[1]).toMatchObject({ status: "open", answer: "With the baby" });
    pending[0]({ items: [{ id: "x", kind: "worry", text: "LATE", quote: "late", op: "add" }], nextQuestion: null });
    await answering;
    expect(session.snapshot().items.map((i) => i.text)).toEqual(["Kind"]); // the late reply never lands
    expect(services.calls).toBe(2);
  });

  it("Stop on the opening answer goes back to the input; stop() is a no-op when nothing is pending", async () => {
    const services = svc(() => new Promise(() => {}) as never);
    const session = new DescribeSession(services);
    void session.start("words");
    expect(session.stop()).toBe(true);
    expect(session.snapshot()).toMatchObject({ status: "idle", failure: "" });
    expect(session.stop()).toBe(false);
  });
});

describe.each(["en", "he"] as const)("the recovery surfaces (%s)", (lang) => {
  const copy = AI_WAIT_COPY[lang];
  it("the thread: after a timed-out answer the box holds the parent's words, with ONE Retry, Skip and Done", async () => {
    h.lang = lang;
    let n = 0;
    const session = new DescribeSession(svc(async () => {
      n += 1;
      if (n === 1) return { items: [], nextQuestion: "What makes her laugh?" } as never;
      throw DEADLINE;
    }));
    await session.start("she is funny");
    await session.answer("Peekaboo behind the curtain");
    const html = renderToStaticMarkup(<DescribeThread name="Noa" lang={lang} session={session} />);
    expect(html).toContain('data-testid="describe-followup-recovery"');
    expect(html).toContain('data-failure="timeout"');
    expect(html).toContain(esc(copy.failed.timeout.title));
    expect(html).toContain(esc(copy.failed.kept));
    expect(html).toMatch(/<textarea[^>]*data-testid="describe-answer-text"[^>]*>Peekaboo behind the curtain<\/textarea>/);
    expect((html.match(/data-testid="aiwait-retry"/g) ?? [])).toHaveLength(1);
    for (const id of ["describe-question-skip", "describe-done"]) expect(html).toContain(`data-testid="${id}"`);
    expect(html).not.toContain('data-testid="describe-answer-send"'); // Retry is the one send
    expect((html.match(/role="alert"/g) ?? [])).toHaveLength(1);
  });

  it("the slow notice is bounded and honest: title once (status), the meter line, Stop", () => {
    h.lang = lang;
    const html = renderToStaticMarkup(<AiSlowNotice surface="describe" elapsedMs={6_200} onStop={() => {}} />);
    expect(html).toContain(esc(copy.slow.title));
    expect(html).toContain(esc(copy.slow.meter(6, 2, 15)));
    expect(html).toContain('data-testid="aiwait-stop"');
    expect((html.match(/role="status"/g) ?? [])).toHaveLength(1);
    expect(html).toMatch(/aiwait-meter-fill" style="inline-size:41\.3%"/);
    expect(html).not.toMatch(/role="alert"/);
  });

  it("each failure says what happened; Retry only when the surface offers it; no false success", () => {
    h.lang = lang;
    for (const failure of ["timeout", "offline", "error"] as const) {
      const html = renderToStaticMarkup(<AiRecoveryCard failure={failure} onRetry={() => {}} />);
      expect(html).toContain(esc(copy.failed[failure].title));
      expect(html).toContain('data-testid="aiwait-retry"');
      // Announced as what it is (an alert), never a receipt or a "done".
      expect(html).toContain('role="alert"');
      expect(html).not.toContain(esc(copy.describe.keepMomentHint));
    }
    expect(renderToStaticMarkup(<AiRecoveryCard failure="error" />)).not.toContain('data-testid="aiwait-retry"');
  });
});

describe("TellArborMore wiring (structural; the container renders in a portal)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "describe", "TellArborMore.tsx"), "utf8");
  it("Continue and Retry go through ONE single-flight sender", () => {
    expect(src).toContain("const once = useRef(singleFlight()).current;");
    expect(src).toContain("const start = () => once(send);");
    expect(src).toMatch(/<AiRecoveryCard failure=\{state\.failure \|\| "error"\} onRetry=\{text\.trim\(\) \? \(\) => void start\(\) : undefined\}/);
  });
  it("the typed words are component state the failure never clears; the keep path is the parent's own words via the capture sheet", () => {
    expect(src).not.toMatch(/setText\(""\)/);
    expect(src).toContain("openCaptureSheet({ initialText: words, initialTextParentWritten: true });");
    expect(src).toContain('data-testid="describe-keep-moment"');
  });
  it("slow → the bounded notice with Stop (the request is dropped, never re-sent)", () => {
    expect(src).toContain('{drafting && wait.slow && <AiSlowNotice surface="describe"');
    expect(src).toContain("session.stop()");
  });
});
