import { describe, it, expect, vi } from "vitest";

// vi.mock is hoisted to module top — the spy must be created with vi.hoisted so
// the factory can reference it without a ReferenceError.
const sendSpy = vi.hoisted(() => vi.fn(async (_msg: Record<string, unknown>) => "projects/test/messages/mock-id"));
vi.mock("firebase-admin/messaging", () => ({
  getMessaging: () => ({ send: sendSpy }),
}));

// Mock the heavy firebase-admin core subpaths so the unit tests for
// LocalPushTokenStore never trigger a real firebase-admin cold import.
// These subpaths are only consumed by FirestorePushTokenStore (the prod path,
// not exercised by this unit-test file). Parallel workers loading the real
// firebase-admin core simultaneously was the source of a cold-start timeout
// flake on the first test (which performs the module import).
vi.mock("firebase-admin/app", () => ({
  getApps: () => [],
  initializeApp: () => ({}),
  applicationDefault: () => ({}),
}));
vi.mock("firebase-admin/firestore", () => ({
  getFirestore: () => ({}),
}));

// -- pushCapable: off when no VAPID key --------------------------------------
describe("pushCapable", () => {
  it("returns false when VITE_FIREBASE_VAPID_KEY is absent", async () => {
    const mod = await import("./push.js");
    expect(mod.pushCapable()).toBe(false);
  });
});

// -- LocalPushTokenStore (H29: the account's phone-alert record) -------------
const TOKEN_A = "fcm-token-aaaaaaaaaaaaaaaaaaaaaaaa";
const TOKEN_B = "fcm-token-bbbbbbbbbbbbbbbbbbbbbbbb";
const PREFS = { timeZone: "Asia/Jerusalem", locale: "he", quietFrom: "21:00", quietTo: "08:00" };

describe("LocalPushTokenStore", () => {
  it("registers a phone with its prefs and keeps the raw token (needed to deliver)", async () => {
    const { LocalPushTokenStore } = await import("../server/pushTokens.js");
    const store = new LocalPushTokenStore();
    await store.register("uid-1", TOKEN_A, "web", PREFS);
    const rec = await store.get("uid-1");
    expect(rec?.devices.map((d) => d.token)).toEqual([TOKEN_A]);
    expect(rec).toMatchObject({ timeZone: "Asia/Jerusalem", locale: "he", quietFrom: "21:00", quietTo: "08:00" });
  });

  it("registering the same phone twice keeps one device", async () => {
    const { LocalPushTokenStore } = await import("../server/pushTokens.js");
    const store = new LocalPushTokenStore();
    await store.register("uid-2", TOKEN_A, "web", PREFS);
    await store.register("uid-2", TOKEN_A, "web", PREFS);
    expect((await store.get("uid-2"))?.devices).toHaveLength(1);
  });

  it("a phone belongs to one account: signing in as another moves it", async () => {
    const { LocalPushTokenStore } = await import("../server/pushTokens.js");
    const store = new LocalPushTokenStore();
    await store.register("uid-old", TOKEN_A, "web", PREFS);
    await store.register("uid-new", TOKEN_A, "web", PREFS);
    expect(await store.get("uid-old")).toBeNull();
    expect((await store.get("uid-new"))?.devices).toHaveLength(1);
  });

  it("off on one phone keeps the other; remove clears the whole record", async () => {
    const { LocalPushTokenStore } = await import("../server/pushTokens.js");
    const store = new LocalPushTokenStore();
    await store.register("uid-3", TOKEN_A, "web", PREFS);
    await store.register("uid-3", TOKEN_B, "android", PREFS);
    await store.removeDevice("uid-3", TOKEN_A);
    expect((await store.get("uid-3"))?.devices.map((d) => d.token)).toEqual([TOKEN_B]);
    await store.remove("uid-3");
    expect(await store.get("uid-3")).toBeNull();
    expect(await store.list(10)).toEqual([]);
  });

  it("bad prefs fall back to the defaults (quiet hours 21:00–08:00, Gentle reminders' default)", async () => {
    const { LocalPushTokenStore } = await import("../server/pushTokens.js");
    const store = new LocalPushTokenStore();
    await store.register("uid-4", TOKEN_A, "web", { timeZone: "Mars/Olympus", quietFrom: "25:00", locale: "fr" });
    expect(await store.get("uid-4")).toMatchObject({ timeZone: "UTC", locale: "en", quietFrom: "21:00", quietTo: "08:00" });
  });

  it("the export masks every token", async () => {
    const { LocalPushTokenStore, phoneAlertsExport } = await import("../server/pushTokens.js");
    const store = new LocalPushTokenStore();
    await store.register("uid-5", TOKEN_A, "web", PREFS);
    const out = JSON.stringify(phoneAlertsExport(await store.get("uid-5")));
    expect(out).not.toContain(TOKEN_A);
    expect(out).toContain("…aaaaaa");
  });
});

// -- the FCM sender: the payload carries the name-free text and nothing else --
describe("FCM phone-alert sender", () => {
  it("web gets a data-only message with exactly the text, link and look; dead tokens come back", async () => {
    const { createFcmPhoneAlertSender } = await import("../server/phoneAlertSender.js");
    const calls: Array<Record<string, unknown>> = [];
    const sender = createFcmPhoneAlertSender(async (message) => {
      calls.push(message);
      return { responses: [{ success: true }, { success: false, error: { code: "messaging/registration-token-not-registered" } }] };
    });
    const now = new Date().toISOString();
    const res = await sender.send(
      [{ id: "a", token: TOKEN_A, platform: "web", addedAt: now, seenAt: now }, { id: "b", token: TOKEN_B, platform: "web", addedAt: now, seenAt: now }],
      { title: "Arbor · Family plan", body: "You’ve been asked to take something tomorrow at 10:00. Open Arbor to answer.", tag: "arbor-ask", locale: "en" },
    );
    expect(res).toEqual({ delivered: 1, failed: 1, deadTokens: [TOKEN_B] });
    expect(calls).toHaveLength(1);
    const msg = calls[0] as { data: Record<string, string>; notification?: unknown };
    expect(msg.notification).toBeUndefined();
    expect(Object.keys(msg.data).sort()).toEqual(["badge", "body", "icon", "lang", "link", "tag", "title"]);
    expect(msg.data.link).toBe("/#/family-plan");
  });

  it("the env gate: no Firestore, or PHONE_ALERTS_SENDER=off, means a no-op sender", async () => {
    const { createPhoneAlertSenderFromEnv } = await import("../server/phoneAlertSender.js");
    expect(createPhoneAlertSenderFromEnv({ memoryAdapter: "local" } as never, {}).enabled).toBe(false);
    expect(createPhoneAlertSenderFromEnv({ memoryAdapter: "firestore" } as never, { PHONE_ALERTS_SENDER: "off" }).enabled).toBe(false);
    expect(createPhoneAlertSenderFromEnv({ memoryAdapter: "firestore" } as never, {}).kind).toBe("fcm");
  });
});
