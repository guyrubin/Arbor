/** H03 — the Line's explicit send: one-shot, fresh for 15 s, dropped on close; no other door sets it. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONVERSATION_VOICE_REQUEST_TTL_MS, consumeConversationSendRequest, dropQueuedConversationVoice, requestCompanionClose, requestCompanionConversation } from "./companionConversation";

describe("H03 · consumeConversationSendRequest", () => {
  it("is one-shot", () => {
    requestCompanionConversation({ source: "line", send: true }, 1000);
    expect(consumeConversationSendRequest(1001)).toBe(true);
    expect(consumeConversationSendRequest(1002)).toBe(false);
  });
  it("is fresh only inside the window", () => {
    requestCompanionConversation({ source: "line", send: true }, 0);
    expect(consumeConversationSendRequest(CONVERSATION_VOICE_REQUEST_TTL_MS + 1)).toBe(false);
  });
  it("is dropped on close, on a dropped door, and by any later request without it", () => {
    requestCompanionConversation({ source: "line", send: true }, 0);
    requestCompanionClose();
    expect(consumeConversationSendRequest(1)).toBe(false);
    requestCompanionConversation({ source: "line", send: true }, 0);
    dropQueuedConversationVoice();
    expect(consumeConversationSendRequest(1)).toBe(false);
    requestCompanionConversation({ source: "line", send: true }, 0);
    requestCompanionConversation({ source: "now" }, 1);
    expect(consumeConversationSendRequest(2)).toBe(false);
  });
  it("only the Arbor Line's workspace wiring sets send: true", () => {
    const src = path.resolve(__dirname, "..");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = path.join(dir, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(n) && !/\.test\./.test(n) && /requestCompanionConversation\([^)]*send: true/.test(readFileSync(p, "utf8"))) hits.push(path.relative(src, p).split(path.sep).join("/"));
      }
    };
    walk(src);
    expect(hits).toEqual(["components/companion/CompanionWorkspace.tsx"]);
  });
});
