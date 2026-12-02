/**
 * ENG-23 — the Growth reminders card is primed, and never over-promises.
 *
 * WHAT SHIPPED: DevelopmentTab rendered `<PushOptInToggle>` as the last element
 * on the page, below the screening sheet, with a label and a sublabel and no
 * priming whatsoever — and the component returned null unless `pushCapable()`.
 * No build carries VITE_FIREBASE_VAPID_KEY, so in production that switch was
 * invisible in every session that has ever run, and a parent had no way to know
 * whether Arbor was going to interrupt their evening.
 *
 * WHAT THESE PIN:
 *   1. the decision table (lib/pushPriming) — capability first;
 *   2. the ONE rule that matters: a switch may only appear where Arbor can
 *      actually deliver, so the copy can never promise a notification that has
 *      no sender;
 *   3. the card is mounted on Growth and the pre-change bare toggle is gone;
 *   4. every copy key the card can ask for exists in EN and HE.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pushPrimingCopy, pushPrimingState, type PushPrimingInputs } from "./pushPriming";
import { en, he } from "./i18nElevation/returnhooks";
// v3 F-CHILD-1: the Milestones page mounts these parts; the Growth-leaf scans cover them too.
const MILESTONES_PARTS = ["PortraitCards.tsx", "MilestoneAreas.tsx", "AreaRowDetail.tsx", "DevelopmentMap.tsx"];

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(here, rel), "utf8").replace(/\r\n/g, "\n");

const inputs = (o: Partial<PushPrimingInputs>): PushPrimingInputs => ({
  capable: false,
  permission: "default",
  registered: false,
  ...o,
});

describe("ENG-23 — the reminders state is decided by capability first", () => {
  it("no sender (the ONLY state any shipped build has ever been in) → in-app", () => {
    expect(pushPrimingState(inputs({ capable: false, permission: "default" }))).toBe("inApp");
    // Even a browser that already granted permission cannot make a sender exist.
    expect(pushPrimingState(inputs({ capable: false, permission: "granted", registered: true }))).toBe("inApp");
  });

  it("a sender the browser cannot reach → in-app, not a dead switch", () => {
    expect(pushPrimingState(inputs({ capable: true, permission: "unsupported" }))).toBe("inApp");
  });

  it("a sender the browser refuses → blocked", () => {
    expect(pushPrimingState(inputs({ capable: true, permission: "denied" }))).toBe("blocked");
  });

  it("a real sender, undecided → offer; granted and registered → on", () => {
    expect(pushPrimingState(inputs({ capable: true, permission: "default" }))).toBe("offer");
    expect(pushPrimingState(inputs({ capable: true, permission: "granted", registered: false }))).toBe("offer");
    expect(pushPrimingState(inputs({ capable: true, permission: "granted", registered: true }))).toBe("on");
  });
});

describe("ENG-23 — the card never promises what it cannot deliver", () => {
  it("shows NO switch in any state where Arbor cannot send", () => {
    for (const i of [
      inputs({ capable: false }),
      inputs({ capable: false, permission: "granted", registered: true }),
      inputs({ capable: true, permission: "unsupported" }),
      inputs({ capable: true, permission: "denied" }),
    ]) {
      expect(pushPrimingCopy(i).showToggle, JSON.stringify(i)).toBe(false);
    }
  });

  it("shows the switch ONLY where the sender is real", () => {
    expect(pushPrimingCopy(inputs({ capable: true, permission: "default" })).showToggle).toBe(true);
    expect(pushPrimingCopy(inputs({ capable: true, permission: "granted", registered: true })).showToggle).toBe(true);
  });

  it("primes before it asks — the offer state is the only one carrying points", () => {
    expect(pushPrimingCopy(inputs({ capable: true, permission: "default" })).pointKeys.length).toBe(3);
    expect(pushPrimingCopy(inputs({ capable: false })).pointKeys.length).toBe(0);
  });

  it("the no-sender copy says so, and says where things wait instead", () => {
    const copy = pushPrimingCopy(inputs({ capable: false }));
    const body = en[copy.bodyKey];
    expect(body).toBeTruthy();
    // H29: Arbor now sends family-plan alerts (one switch, in Settings), so the
    // card says it sends no daily nudge and points to where the switch lives.
    expect(body).toMatch(/sends no daily nudge/i);
    expect(body).toMatch(/wait here/i);
    expect(copy.noteKey).toBeTruthy();
    expect(en[copy.noteKey]).toMatch(/Settings › On your phone/);
  });

  it("every key the card can ask for exists in EN and HE", () => {
    const states: PushPrimingInputs[] = [
      inputs({ capable: false }),
      inputs({ capable: true, permission: "default" }),
      inputs({ capable: true, permission: "granted", registered: true }),
      inputs({ capable: true, permission: "denied" }),
    ];
    const keys = new Set<string>(["elev.rh.push.toggle.label", "elev.rh.push.toggle.sub"]);
    for (const i of states) {
      const c = pushPrimingCopy(i);
      keys.add(c.titleKey);
      keys.add(c.bodyKey);
      if (c.noteKey) keys.add(c.noteKey);
      for (const k of c.pointKeys) keys.add(k);
    }
    expect(keys.size).toBeGreaterThan(6);
    for (const k of keys) {
      expect(en[k], `EN missing ${k}`).toBeTruthy();
      expect(he[k], `HE missing ${k}`).toBeTruthy();
    }
  });
});

describe("ENG-23 → B-GROWTH-03 — #/smart-reminders mounts the primed card, not the bare toggle", () => {
  // B-GROWTH-03: the card moved from Growth to the home that owns reminders.
  const src = read("../components/sections/SmartRemindersPanel.tsx");
  const card = read("../components/nextopen/PushPrimingCard.tsx");

  it("NEGATIVE CONTROL: the scan recognises the exact pre-change shape", () => {
    const shipped = [
      "      <PushOptInToggle",
      "        enabled={pushEnabled}",
      '        label={t("push.optin.label")}',
      '        sublabel={t("push.optin.sublabel")}',
      "      />",
    ].join("\n");
    expect(/<PushOptInToggle/.test(shipped)).toBe(true);
    expect(/<PushPrimingCard/.test(shipped)).toBe(false);
  });

  it("reads both files (a scan over an empty string proves nothing)", () => {
    expect(src.length).toBeGreaterThan(2000);
    expect(card.length).toBeGreaterThan(1000);
  });

  it("B-GROWTH-03: the state comes from usePushPriming and Growth no longer mounts the card", () => {
    expect(src).toContain("const push = usePushPriming();");
    const growth = ["ChildPortrait.tsx", "PortraitWatchRow.tsx", "PortraitKeepsakes.tsx", ...MILESTONES_PARTS].map((f) => read(`../components/companion/${f}`)).join("\n");
    expect(growth).not.toMatch(/<PushPrimingCard|import[^;]*(PushPrimingCard|usePushPriming|readPushPermission)/);
    // H29: the card never holds a second phone switch: its hook is never capable.
    const hook = read("../hooks/usePushPriming.ts");
    expect(hook).toContain("capable: false");
    expect(hook).not.toMatch(/registerPush|requestPermission/);
  });

  it("the unprimed toggle is gone and PushPrimingCard is mounted with real props", () => {
    expect(src).not.toMatch(/PushOptInToggle/);
    expect(src).toMatch(/<PushPrimingCard/);
    const mount = src.match(/<PushPrimingCard[\s\S]{0,400}?\/>/)?.[0];
    expect(mount).toBeTruthy();
    for (const prop of ["capable=", "permission=", "registered=", "onToggle="]) {
      expect(mount, `PushPrimingCard mounted without ${prop}`).toContain(prop);
    }
  });

  it("the card decides through lib/pushPriming rather than re-deriving state", () => {
    expect(card).toContain('from "../../lib/pushPriming"');
    expect(card).toMatch(/copy\.showToggle\s*&&/);
    // The switch is inside the guarded branch, never above it.
    const guardAt = card.indexOf("copy.showToggle &&");
    const switchAt = card.indexOf('role="switch"');
    expect(guardAt).toBeGreaterThan(-1);
    expect(switchAt).toBeGreaterThan(guardAt);
  });
});

describe("B-TODAY-16 — push opt-in lives where nudges are configured (one mount)", () => {
  const srcRoot = path.resolve(here, "..");
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      if (d.isDirectory()) return d.name === "node_modules" ? [] : walk(p);
      return /\.(tsx?|jsx?)$/.test(d.name) && !/\.test\./.test(d.name) ? [p] : [];
    });
  const panel = read("../components/sections/SmartRemindersPanel.tsx");

  it("PushPrimingCard is referenced only from SmartRemindersPanel (one mount app-wide)", () => {
    const files = walk(srcRoot);
    expect(files.length).toBeGreaterThan(200);
    const users = files
      .filter((f) => !f.endsWith(path.join("nextopen", "PushPrimingCard.tsx")))
      .filter((f) => /\bPushPrimingCard\b/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(srcRoot, f).split(path.sep).join("/"));
    expect(users).toEqual(["components/sections/SmartRemindersPanel.tsx"]);
    expect((panel.match(/<PushPrimingCard\b/g) || []).length).toBe(1);
  });

  it("it sits in its own Delivery section, after the prefs (quiet hours operated in place), not demoted", () => {
    const delivery = panel.indexOf('data-module="reminders-delivery"');
    const prefs = panel.indexOf('data-module="reminders-prefs"');
    const quiet = panel.indexOf('data-testid="sr-quiet-summary"');
    const mount = panel.indexOf("<PushPrimingCard");
    expect(delivery).toBeGreaterThan(-1);
    expect(mount).toBeGreaterThan(delivery);
    // v10.1 (N-Remind): no disclosure; quiet hours are part of the prefs module.
    expect(panel).not.toContain("data-module-disclosure=");
    expect(quiet).toBeGreaterThan(prefs);
    expect(quiet).toBeLessThan(delivery);
    expect(panel).not.toContain('data-module="reminders-push"');
    expect(panel).toContain('t("elev.sr.delivery.heading")');
  });

  it("the page budget stays 3 non-demoted modules (next nudge folded into the contract card)", () => {
    const code = panel.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const stamps = (code.match(/\bdata-module="/g) || []).length;
    const demoted = (code.match(/\bdata-module-demoted\b/g) || []).length;
    expect(stamps - demoted).toBe(3);
    expect(demoted).toBe(0);
    expect(panel).not.toContain('data-module="reminders-next"');
    const contract = panel.indexOf('data-module="reminders-contract"');
    const next = panel.indexOf('data-testid="sr-next-nudge"');
    const prefs = panel.indexOf('data-module="reminders-prefs"');
    const delivery = panel.indexOf('data-module="reminders-delivery"');
    expect(contract).toBeGreaterThan(-1);
    expect(prefs).toBeGreaterThan(-1);
    // v10.1: the contract card is today's slot on the arc (the next nudge and
    // the two slots); the prefs module is the rail; Delivery follows both.
    expect(next).toBeGreaterThan(contract);
    expect(next).toBeLessThan(prefs);
    expect(prefs).toBeLessThan(delivery);
  });

  it("EN + HE heading", async () => {
    const f = await import("./i18nElevation/foundation");
    expect(f.en["elev.sr.delivery.heading"]).toBe("Delivery");
    expect(f.he["elev.sr.delivery.heading"]).toBeTruthy();
    expect(f.he["elev.sr.delivery.heading"]).not.toBe(f.en["elev.sr.delivery.heading"]);
  });
});
