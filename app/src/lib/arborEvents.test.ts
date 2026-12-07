/**
 * A2-01 — the eleven Arbor 2.0 product events: each helper emits its name with
 * EXACTLY its allow-listed keys, "first" events fire once per device, parent
 * events never fire in Kid Mode, the child-side goodbye carries only the
 * planned minutes, and every call site is live (source pins).
 *
 * Synthetic data only: "Noa" and the hostile strings below are fixtures.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const calls: { event: string; props: Record<string, unknown> }[] = [];
vi.mock("./analytics", () => ({
  track: (event: string, props: Record<string, unknown> = {}) => { calls.push({ event, props }); },
}));

import {
  ArborEvent, ARBOR_EVENT_PROP_KEYS, LS_FIRST_ANSWER_SHOWN, LS_FIRST_EVENTS_SINCE, LS_FIRST_KEEP, LS_INSTALLED,
  LS_SESSION_DAY2, PREDATES_EVENTS, seedFirstEventLatches,
  MEANINGFUL_ACTION_DEFINITION, OTHER, noteAnswerShown, noteKept, noteSessionDay2, trackAnswerPrimaryTap,
  trackHomeCardTried, trackKsSessionGoodbye, trackMeaningfulAction, trackPlanDateCovered, trackPortraitOpen,
  trackSecondAdultAccept, trackTalkSignupKept,
} from "./arborEvents";
import { setKidModeActive } from "./kidModeGate";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

const store = new Map<string, string>();
const memoryStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
};

beforeEach(() => {
  calls.length = 0;
  store.clear();
  vi.stubGlobal("localStorage", memoryStorage);
});
afterEach(() => {
  setKidModeActive(false);
  vi.unstubAllGlobals();
});

const names = () => calls.map((c) => c.event);
const only = (event: string) => calls.filter((c) => c.event === event);

describe("A2-01 — the eleven events and their exact keys", () => {
  it("declares exactly the eleven names of the A2-01 row", () => {
    expect(Object.values(ArborEvent).sort()).toEqual([
      "answer_primary_tap", "first_answer_shown", "first_keep", "home_card_tried", "ks_session_goodbye",
      "meaningful_action", "plan_date_covered", "portrait_open", "second_adult_accept", "session_day2", "talk_signup_kept",
    ]);
    expect(Object.keys(ARBOR_EVENT_PROP_KEYS).sort()).toEqual(Object.values(ArborEvent).sort());
  });

  it("meaningful_action: via id only", () => {
    trackMeaningfulAction("home_card");
    expect(calls).toEqual([{ event: "meaningful_action", props: { via: "home_card" } }]);
    expect(MEANINGFUL_ACTION_DEFINITION).toMatch(/keep_answer.*keep_record.*signup_keep.*plan_date.*second_adult.*home_card/);
  });

  it("first_answer_shown: once per device, kind + surface ids", () => {
    expect(noteAnswerShown({ kind: "try", surface: "coach" })).toBe(true);
    expect(noteAnswerShown({ kind: "care", surface: "council" })).toBe(false);
    expect(calls).toEqual([{ event: "first_answer_shown", props: { kind: "try", surface: "coach" } }]);
    expect(store.has(LS_FIRST_ANSWER_SHOWN)).toBe(true);
  });

  it("answer_primary_tap: every tap, kind + surface ids", () => {
    trackAnswerPrimaryTap({ kind: "right_now", surface: "coach" });
    trackAnswerPrimaryTap({ kind: "understand", surface: "council" });
    expect(only("answer_primary_tap").map((c) => c.props)).toEqual([
      { kind: "right_now", surface: "coach" }, { kind: "understand", surface: "council" },
    ]);
  });

  it("first_keep: once per device; every keep is a meaningful action", () => {
    noteKept("keep_answer");
    noteKept("keep_record");
    expect(only("first_keep")).toEqual([{ event: "first_keep", props: { via: "keep_answer" } }]);
    expect(only("meaningful_action").map((c) => c.props.via)).toEqual(["keep_answer", "keep_record"]);
    expect(store.has(LS_FIRST_KEEP)).toBe(true);
  });

  it("talk_signup_kept: the opening id, and it counts as a keep", () => {
    trackTalkSignupKept("family");
    expect(names()).toEqual(["talk_signup_kept", "meaningful_action", "first_keep"]);
    expect(calls[0].props).toEqual({ opening: "family" });
    expect(calls[1].props).toEqual({ via: "signup_keep" });
  });

  it("plan_date_covered: the role that has it, plus a meaningful action", () => {
    trackPlanDateCovered("co_parent");
    expect(calls).toEqual([
      { event: "plan_date_covered", props: { by: "co_parent" } },
      { event: "meaningful_action", props: { via: "plan_date" } },
    ]);
  });

  it("second_adult_accept: the role, plus a meaningful action", () => {
    trackSecondAdultAccept("co_parent");
    expect(calls).toEqual([
      { event: "second_adult_accept", props: { role: "co_parent" } },
      { event: "meaningful_action", props: { via: "second_adult" } },
    ]);
  });

  it("portrait_open: lens + layout ids", () => {
    trackPortraitOpen({ lens: "map", layout: "phone" });
    expect(calls).toEqual([{ event: "portrait_open", props: { lens: "map", layout: "phone" } }]);
  });

  it("home_card_tried: the plan's profession id, plus a meaningful action", () => {
    trackHomeCardTried("slp");
    expect(calls).toEqual([
      { event: "home_card_tried", props: { profession: "slp" } },
      { event: "meaningful_action", props: { via: "home_card" } },
    ]);
  });

  it("ks_session_goodbye: only the planned minutes; an unknown plan sends no prop", () => {
    trackKsSessionGoodbye(15);
    trackKsSessionGoodbye(null);
    trackKsSessionGoodbye("Noa played 7 games");
    expect(calls).toEqual([
      { event: "ks_session_goodbye", props: { minutes: 15 } },
      { event: "ks_session_goodbye", props: {} },
      { event: "ks_session_goodbye", props: {} },
    ]);
  });

  it("every emitted prop key is in its event's allow-list, every value a primitive", () => {
    noteAnswerShown({ kind: "try", surface: "coach" });
    trackAnswerPrimaryTap({ kind: "try", surface: "coach" });
    noteKept("keep_answer");
    trackTalkSignupKept("child");
    trackPlanDateCovered("self");
    trackSecondAdultAccept("co_parent");
    trackPortraitOpen({ lens: "rings", layout: "desk" });
    trackHomeCardTried("ot");
    trackKsSessionGoodbye(20);
    store.set(LS_INSTALLED, new Date(2026, 11, 1, 9).toISOString());
    noteSessionDay2(new Date(2026, 11, 2, 9).getTime());
    expect(new Set(names()).size).toBe(11);
    for (const c of calls) {
      const allowed = ARBOR_EVENT_PROP_KEYS[c.event as keyof typeof ARBOR_EVENT_PROP_KEYS];
      expect(allowed).toBeDefined();
      for (const [k, v] of Object.entries(c.props)) {
        expect(allowed).toContain(k);
        expect(["string", "number", "boolean"]).toContain(typeof v);
      }
    }
  });
});

describe("A2-01 — session_day2 from the existing device-local install stamp", () => {
  const day = (d: number, h = 9) => new Date(2026, 11, d, h).getTime();

  it("fires once, on the first session on a later local day, with the day offset", () => {
    store.set(LS_INSTALLED, new Date(day(1)).toISOString());
    expect(noteSessionDay2(day(1, 22))).toBe(false); // same local day: not a return
    expect(noteSessionDay2(day(2))).toBe(true);
    expect(noteSessionDay2(day(3))).toBe(false); // once per device
    expect(calls).toEqual([{ event: "session_day2", props: { day_offset: 1 } }]);
    expect(store.has(LS_SESSION_DAY2)).toBe(true);
  });

  it("a later first return reports its own offset", () => {
    store.set(LS_INSTALLED, new Date(day(1)).toISOString());
    noteSessionDay2(day(5));
    expect(calls[0].props).toEqual({ day_offset: 4 });
  });

  it("no install stamp (or a junk one): nothing, and nothing is latched", () => {
    expect(noteSessionDay2(day(2))).toBe(false);
    store.set(LS_INSTALLED, "not a date");
    expect(noteSessionDay2(day(2))).toBe(false);
    expect(calls).toEqual([]);
    expect(store.has(LS_SESSION_DAY2)).toBe(false);
  });
});

describe("A2-01 — devices that had Arbor before these events shipped", () => {
  const at = (m: number, d: number, h = 9) => new Date(2026, m, d, h).getTime();

  it("walk-through: installed 1 Oct, daily use, deploy 8 Dec — no session_day2, first_answer_shown or first_keep", () => {
    store.set(LS_INSTALLED, new Date(at(9, 1)).toISOString()); // the pre-release install stamp
    expect(seedFirstEventLatches(at(11, 8))).toBe(true); // the first boot after deploy
    expect(noteSessionDay2(at(11, 8, 10))).toBe(false);
    expect(noteAnswerShown({ kind: "try", surface: "coach" })).toBe(false);
    noteKept("keep_answer");
    expect(names()).toEqual(["meaningful_action"]); // keeps still count; no false "first"
    for (const k of [LS_FIRST_ANSWER_SHOWN, LS_FIRST_KEEP, LS_SESSION_DAY2]) expect(store.get(k)).toBe(PREDATES_EVENTS);
  });

  it("NEGATIVE CONTROL: without the seed, the same device fires all three at the wrong moment", () => {
    store.set(LS_INSTALLED, new Date(at(9, 1)).toISOString());
    expect(noteSessionDay2(at(11, 8, 10))).toBe(true);
    expect(calls[0].props).toEqual({ day_offset: 68 });
    expect(noteAnswerShown({ kind: "try", surface: "coach" })).toBe(true);
  });

  it("a fresh install (no stamp yet) is not latched and reports its real firsts", () => {
    expect(seedFirstEventLatches(at(11, 8))).toBe(false);
    expect(store.has(LS_FIRST_EVENTS_SINCE)).toBe(true);
    store.set(LS_INSTALLED, new Date(at(11, 8)).toISOString()); // trackAppStart writes it after the seed
    expect(seedFirstEventLatches(at(11, 9))).toBe(false); // later boots: the marker holds, nothing re-seeded
    expect(noteAnswerShown({ kind: "try", surface: "coach" })).toBe(true);
    noteKept("keep_answer");
    expect(noteSessionDay2(at(11, 9))).toBe(true);
    expect(names()).toEqual(["first_answer_shown", "meaningful_action", "first_keep", "session_day2"]);
  });

  it("an existing latch value is never overwritten, and the seed emits nothing", () => {
    store.set(LS_INSTALLED, new Date(at(9, 1)).toISOString());
    store.set(LS_FIRST_KEEP, "2026-10-02T09:00:00.000Z");
    seedFirstEventLatches(at(11, 8));
    expect(store.get(LS_FIRST_KEEP)).toBe("2026-10-02T09:00:00.000Z");
    expect(calls).toEqual([]);
  });

  it("the boot path seeds BEFORE it writes the install stamp (source pin)", () => {
    const body = read("lib/loopEvents.ts").match(/export function trackAppStart[\s\S]*?\n}/)?.[0] ?? "";
    expect(body).toMatch(/seedFirstEventLatches\(\);[\s\S]*once\(LS_INSTALLED\)/);
  });
});

describe("A2-01 — NEGATIVE CONTROLS: no child content reaches the sink", () => {
  const HOSTILE = ["Noa", "Noa can't sleep since the move", "child-abc123", "נועה", "RIGHT_NOW"];

  it("every id prop degrades to the sentinel for free text, names and ids", () => {
    for (const h of HOSTILE) {
      store.clear();
      noteAnswerShown({ kind: h, surface: h });
      trackAnswerPrimaryTap({ kind: h, surface: h });
      trackTalkSignupKept(h);
      trackPlanDateCovered(h);
      trackSecondAdultAccept(h);
      trackPortraitOpen({ lens: h, layout: h });
      trackHomeCardTried(h);
      trackMeaningfulAction(h as never);
      noteKept(h as never);
    }
    const dump = JSON.stringify(calls);
    for (const h of HOSTILE) expect(dump).not.toContain(h);
    for (const c of calls) for (const v of Object.values(c.props)) expect(typeof v === "string" ? v : OTHER).toMatch(/^[a-z_]+$/);
  });

  it("an unknown keep source is not counted at all", () => {
    noteKept("Noa's words" as never);
    expect(calls).toEqual([]);
  });
});

describe("A2-01 — registers: parent events never fire in Kid Mode; the goodbye does", () => {
  it("parent-side helpers are silent while Kid Mode is open (and latch nothing)", () => {
    setKidModeActive(true);
    store.set(LS_INSTALLED, new Date(2026, 11, 1).toISOString());
    noteAnswerShown({ kind: "try", surface: "coach" });
    trackAnswerPrimaryTap({ kind: "try", surface: "coach" });
    noteKept("keep_answer");
    trackTalkSignupKept("child");
    trackPlanDateCovered("self");
    trackSecondAdultAccept("co_parent");
    trackPortraitOpen({ lens: "rings", layout: "desk" });
    trackHomeCardTried("slp");
    trackMeaningfulAction("home_card");
    noteSessionDay2(new Date(2026, 11, 3).getTime());
    expect(calls).toEqual([]);
    expect(store.has(LS_FIRST_ANSWER_SHOWN) || store.has(LS_FIRST_KEEP) || store.has(LS_SESSION_DAY2)).toBe(false);
  });

  it("ks_session_goodbye is the one child-side event and still fires in Kid Mode", () => {
    setKidModeActive(true);
    trackKsSessionGoodbye(10);
    expect(calls).toEqual([{ event: "ks_session_goodbye", props: { minutes: 10 } }]);
  });
});

describe("A2-01 — every event is emitted at its real trigger (source pins)", () => {
  const pins: [string, string, RegExp][] = [
    ["first_answer_shown", "components/coach/AnswerActions.tsx", /noteAnswerShown\(\{ kind, surface: host\.surface \}\)/],
    ["answer_primary_tap", "components/coach/AnswerActions.tsx", /if \(button\.slot === "primary"\) trackAnswerPrimaryTap\(/],
    ["first_keep / keep_answer (after the save's write)", "components/coach/AnswerActions.tsx", /await saved\.write;\s*try \{ noteKept\("keep_answer"\)/],
    ["first_keep / keep_record (committed record only)", "lib/conversationProposals.ts", /return false;\s*noteKept\("keep_record"\);[^\n]*\n\s*trackKeepThis\(/],
    ["talk_signup_kept", "lib/onboardingFirstRun.ts", /next\.status === "kept" && previous !== "kept" && this\.state\.mode === "talk"[\s\S]{0,120}trackTalkSignupKept\(this\.state\.opening\)/],
    ["plan_date_covered (owner take)", "hooks/useFamilyPlan.ts", /if \(ok && !wasCovered && isCovered\(next\)\) trackPlanDateCovered\("self"\)/],
    ["plan_date_covered (week need take)", "components/week/WeekAtGlance.tsx", /if \(item\.action === "take" && before\.length > 0\) trackPlanDateCovered\("self"\)/],
    ["plan_date_covered (co-parent yes)", "components/familyPlan/CoParentFamilyPlan.tsx", /trackPlanDateCovered\("co_parent"\)/],
    ["plan_date_covered (carer yes)", "components/sharing/CarerGate.tsx", /trackPlanDateCovered\("carer"\)/],
    ["second_adult_accept", "components/sharing/CoParentGate.tsx", /await coParentApi\.accept\(id\);[\s\S]{0,200}if \(firstAccept\) trackSecondAdultAccept\("co_parent"\)/],
    ["portrait_open", "components/companion/ChildPortrait.tsx", /trackPortraitOpen\(\{ lens, layout: desk \? "desk" : "phone" \}\)/],
    ["home_card_tried", "components/care/r2/CareHome.tsx", /if \(!was && exerciseDoneToday\(next, exId\)\) trackHomeCardTried\(active\.home\.profession\)/],
    ["ks_session_goodbye", "components/kidmode/KidSessionChrome.tsx", /trackKsSessionGoodbye\(currentKidSession\(\)\?\.minutes \?\? null\)/],
    ["session_day2", "lib/loopEvents.ts", /track\("session_open"\);[\s\S]{0,200}noteSessionDay2\(\);/],
  ];
  for (const [what, file, pattern] of pins) {
    it(`${what}: ${file}`, () => { expect(read(file)).toMatch(pattern); });
  }

  it("NEGATIVE CONTROL: a pin fails against a file without the call", () => {
    expect("track(\"session_open\");\n}").not.toMatch(pins[pins.length - 1][2]);
  });

  it("never measured: no A2-01 helper fires on app open, AI messages, notifications or screen minutes", () => {
    const src = read("lib/arborEvents.ts");
    expect(src).not.toMatch(/app_open|ai_message|notification_|minutes_on_screen|screen_time/);
    expect(read("lib/loopEvents.ts").match(/export function trackAppStart[\s\S]*?\n}/)?.[0]).not.toContain("noteSessionDay2");
  });
});
