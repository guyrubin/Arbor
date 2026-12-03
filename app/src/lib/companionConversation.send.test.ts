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
  it("a child switch or Kid Mode (both call dropQueuedConversationVoice) leaves nothing for another door to send", () => {
    requestCompanionConversation({ source: "line", send: true }, 0);
    dropQueuedConversationVoice(); // what CompanionWorkspace's child-switch and kidLocked effects call
    requestCompanionConversation({ source: "first-steps" }, 1); // another door opens it within the window
    expect(consumeConversationSendRequest(2)).toBe(false);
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
  it("CoachTab claims it while shown, on the event or on mount (the first open lazy-loads the panel), and sends once", () => {
    const coach = readFileSync(path.resolve(__dirname, "../components/tabs/CoachTab.tsx"), "utf8");
    const effect = /useEffect\(\(\) => \{\s*if \(!visible\) return;\s*if \(consumeConversationSendRequest\(\) && chatInput\.trim\(\) && !isChatLoading\) void handleChatSend\(\);[\s\S]*?\}, \[visible, sendAsk\]\);/;
    expect(coach).toMatch(effect);
    // NEGATIVE CONTROL: an effect gated on the event count would never claim on the first (lazy) mount.
    expect(coach.replace("if (!visible) return;\n    if (consumeConversationSendRequest()", "if (!visible || !sendAsk) return;\n    if (consumeConversationSendRequest()")).not.toMatch(effect);
    // A hidden conversation drops it (CompanionWorkspace: close, child switch, Kid Mode).
    const ws = readFileSync(path.resolve(__dirname, "../components/companion/CompanionWorkspace.tsx"), "utf8");
    expect(ws).toContain("useEffect(() => { if (!visible) dropQueuedConversationVoice(); }, [visible]);");
    // Critic r1: and explicitly on a child switch and on Kid Mode, whatever the panel's state.
    const childSwitch = ws.slice(ws.indexOf("previousChild.current = childProfile.id;"), ws.indexOf("}, [childProfile.id]);"));
    expect(childSwitch).toContain("dropQueuedConversationVoice();");
    expect(ws).toContain("useEffect(() => { if (kidLocked) { dropQueuedConversationVoice(); setOpen(false); } }, [kidLocked]);");
    // NEGATIVE CONTROL: the same slice of a copy without the drop fails the check.
    const mutated = ws.replace(/(previousChild\.current = childProfile\.id;[\s\S]*?)dropQueuedConversationVoice\(\);/, "$1");
    expect(mutated.slice(mutated.indexOf("previousChild.current = childProfile.id;"), mutated.indexOf("}, [childProfile.id]);"))).not.toContain("dropQueuedConversationVoice();");
  });
});
