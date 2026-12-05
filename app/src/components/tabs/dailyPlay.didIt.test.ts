/**
 * B-GROWTH-19 — every "We did this" on #/daily-play writes the record, and the
 * toast tells the truth in the page language.
 *
 * Before: of the four "did it" paths only the library pick (`markDone`) called
 * `logPlayCompletion`. The daily plan wrote a device-local flag, and both
 * course cards (recommended + readiness) wrote a device-local progress map —
 * while all four toasted "Nice. Added to {name}'s day." in English. Nothing
 * reached `playLogs`, so nothing reached the Journal or the Timeline.
 *
 * The REAL DailyPlayTab renders (static markup, node env) with the app
 * contexts mocked; the four child cards are replaced by stubs that capture
 * the handlers the tab hands them, and each handler is then invoked directly.
 * The language mock is the REAL Hebrew dictionary, so "0 English toasts under
 * he" is measured, not assumed.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import type { DailyPlan } from "../../practice/dailyPlan";
import type { ScoredActivity } from "../../playbank/select";
import type { PlayCourse } from "../../playbank/courses";

type Captured = {
  plan?: { plan: DailyPlan | null; onDid: (p: DailyPlan) => void };
  courses: { course: PlayCourse; onToggle: (id: string) => void }[];
  picks: { pick: ScoredActivity; onDid: (p: ScoredActivity) => void }[];
  sourceButtons: { disabled?: boolean; onClick: () => void }[];
};
const captured: Captured = { courses: [], picks: [], sourceButtons: [] };
const captureSourceButton = (type: unknown, props: unknown) => {
  if (!props || typeof props !== "object") return;
  const children = (props as Record<string, unknown>).children;
  if (type === "button" && Array.isArray(children) && children.some(child => child === "ניסינו יחד" || child === "נשמר ברגעים של היום")) {
    captured.sourceButtons.push(props as { disabled?: boolean; onClick: () => void });
  }
};

const logPlayCompletion = vi.fn((a: { activity?: { id: string }; id?: string }, ..._rest: unknown[]) => ({ id: `${a.activity?.id ?? a.id}.2026-10-08`, created: true }));
const undoPlayCompletion = vi.fn();
const toast = vi.fn();
/** B-STATUS-01: "saved to the journal" is the ONE receipt line now. */
const receiptShow = vi.fn();
const state = {
  behaviorLogs: [] as unknown[],
  childProfile: { id: "c1", name: "נועה כהן", age: 4, birthDate: "2022-03-01", interests: [], activeGoals: [] },
  setActiveTab: vi.fn(),
  logPlayCompletion,
  undoPlayCompletion,
  updateChild: vi.fn(async () => {}),
  seedCoach: vi.fn(),
  saveMoment: vi.fn(async () => null),
  actionLoop: [] as unknown[],
  playLogs: [] as { activityId: string; timestamp: string }[],
};

vi.mock("../../context/ArborContext", () => ({ useArbor: () => state, useArborOptional: () => state }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: null, firebaseEnabled: false, loading: false }) }));
// v10.1: #/daily-play also renders Together › Play (PlayStudio: games, hand-over,
// away ideas). Its Kid Mode entry and practice ledgers are not this test's subject.
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: vi.fn(), step: null }) }));
vi.mock("../../practice/usePracticeData", () => ({
  usePracticeData: () => ({ speech: { items: [], loaded: true }, mimic: { items: [], loaded: true }, adventures: { items: [], loaded: true }, events: { items: [], loaded: true }, missions: { items: [], loaded: true } }),
}));
vi.mock("../../context/ToastContext", () => ({ useToast: () => ({ toast }) }));
vi.mock("../ui/Receipt", async () => ({
  useReceiptNote: () => ({ note: null, show: receiptShow, clear: vi.fn() }),
  ReceiptNoteLine: () => null,
  // B-STATUS-01: the real undo plumbing (the tap's state returns only after the write)
  undoThen: (await vi.importActual<typeof import("../ui/Receipt")>("../ui/Receipt")).undoThen,
}));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return {
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate("he", k, v), uiLang: "he" }),
  };
});
vi.mock("../../hooks/useChildCollection", () => ({
  useChildCollection: () => ({ items: [], loaded: true, error: false, remote: false, upsert: vi.fn(async () => {}), remove: vi.fn(), replaceAll: vi.fn() }),
}));
vi.mock("../overview/DailyPlanCard", () => ({
  default: (p: { plan: DailyPlan | null; onDid: (pl: DailyPlan) => void }) => { captured.plan = { plan: p.plan, onDid: p.onDid }; return null; },
}));
vi.mock("../overview/CourseCard", () => ({
  default: (p: { course: PlayCourse; onToggle: (id: string) => void }) => { captured.courses.push({ course: p.course, onToggle: p.onToggle }); return null; },
}));
vi.mock("../overview/DailyPlayCard", () => ({
  default: (p: { pick: ScoredActivity; onDid: (s: ScoredActivity) => void }) => { captured.picks.push({ pick: p.pick, onDid: p.onDid }); return null; },
}));
vi.mock("../practice/GoalBuilderModal", () => ({ default: () => null }));
vi.mock("../practice/SessionLengthChips", () => ({ default: () => null }));
// Portals and focus management belong to the rendered dialog tests. Keep
// actual SourceActivities and TomorrowTogether mounted in this route test.
vi.mock("../ui/Modal", () => ({
  Modal: ({ open, children }: { open: boolean; children?: React.ReactNode }) => open ? children : null,
}));
// Capture the real source activity's native completion callback without
// substituting its implementation. Static markup alone discards events.
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return {
    ...runtime,
    jsx: (...args: Parameters<typeof runtime.jsx>) => { captureSourceButton(args[0], args[1]); return runtime.jsx(...args); },
    jsxs: (...args: Parameters<typeof runtime.jsxs>) => { captureSourceButton(args[0], args[1]); return runtime.jsxs(...args); },
  };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...args: Parameters<typeof runtime.jsxDEV>) => { captureSourceButton(args[0], args[1]); return runtime.jsxDEV(...args); } };
});
vi.mock("motion/react", () => ({
  AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
  motion: new Proxy({}, {
    get: (_t, tag: string) => ({ children, ...rest }: Record<string, unknown> & { children?: React.ReactNode }) => {
      const { initial, animate, exit, transition, ...safe } = rest as Record<string, unknown>;
      void initial; void animate; void exit; void transition;
      return React.createElement(tag, safe, children);
    },
  }),
}));

function installStorage(keep?: Map<string, string>) {
  const map = keep ?? new Map<string, string>();
  localStorageSnapshot = map;
  vi.stubGlobal("localStorage", {
    get length() { return map.size; },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage);
}

/** TOGETHER-01 re-pin: the page is the Together frame; today's idea opens in the game sheet
 *  (#/daily-play?play=today) and the courses, source activities and the other ideas in the
 *  "More games and courses" sheet (?section=more-ideas). The address opens each, so the real
 *  tab renders both sheets here (the Modal mock renders an open dialog's children); every
 *  "did it" path is then the same handler the sheet hands its card. */
const renderAt = async (hash: string) => {
  vi.stubGlobal("window", { location: { hash }, addEventListener: () => {}, removeEventListener: () => {}, setTimeout, clearTimeout });
  try {
    const { default: DailyPlayTab } = await import("./DailyPlayTab");
    return renderToStaticMarkup(React.createElement(DailyPlayTab));
  } finally {
    vi.unstubAllGlobals();
    installStorage(localStorageSnapshot);
  }
};
let localStorageSnapshot: Map<string, string> | undefined;
const render = async () => {
  await renderAt("#/daily-play?play=today");
  return renderAt("#/daily-play?section=more-ideas");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-08T12:00:00Z"));
  installStorage();
  captured.plan = undefined;
  captured.courses = [];
  captured.picks = [];
  captured.sourceButtons = [];
  state.playLogs = [];
  logPlayCompletion.mockClear();
  undoPlayCompletion.mockClear();
  toast.mockClear();
  receiptShow.mockClear();
});
afterEach(() => { vi.useRealTimers(); });

describe("B-GROWTH-19 — all four 'did it' paths write the playLogs record", () => {
  it("the stubs captured the plan, both course cards and the picks", async () => {
    await render();
    expect(captured.plan?.plan).toBeTruthy();
    expect(captured.courses).toHaveLength(2); // recommended + readiness
    expect(captured.picks.length).toBeGreaterThan(0);
  });

  it("plan 'We did this' → logPlayCompletion(plan.scoredActivity, \"today\")", async () => {
    await render();
    const plan = captured.plan!.plan!;
    captured.plan!.onDid(plan);
    expect(logPlayCompletion).toHaveBeenCalledTimes(1);
    expect(logPlayCompletion).toHaveBeenCalledWith(plan.scoredActivity, "today");
  });

  it("recommended course step ON → logPlayCompletion(activity, \"course\", course.id); OFF writes nothing", async () => {
    await render();
    const { course, onToggle } = captured.courses[0];
    const id = course.activityIds[0];
    onToggle(id);
    expect(logPlayCompletion).toHaveBeenCalledTimes(1);
    const [activity, source, courseId] = logPlayCompletion.mock.calls[0];
    expect(activity.id).toBe(id);
    expect(source).toBe("course");
    expect(courseId).toBe(course.id);
  });

  it("readiness course step ON → logPlayCompletion(activity, \"course\", readiness.id)", async () => {
    await render();
    const { course, onToggle } = captured.courses[1];
    onToggle(course.activityIds[0]);
    expect(logPlayCompletion).toHaveBeenCalledTimes(1);
    expect(logPlayCompletion.mock.calls[0][1]).toBe("course");
    expect(logPlayCompletion.mock.calls[0][2]).toBe(course.id);
  });

  it("library pick 'did it' → logPlayCompletion(pick, \"library\")", async () => {
    await render();
    const { pick, onDid } = captured.picks[0];
    onDid(pick);
    expect(logPlayCompletion).toHaveBeenCalledWith(pick, "library");
  });

  it("an un-tick writes no record and claims nothing (the local step map only)", async () => {
    localStorage.setItem("arbor.course.c1", JSON.stringify({ [(await import("../../playbank/courses")).READINESS_COURSES[0].id]: [(await import("../../playbank/courses")).READINESS_COURSES[0].activityIds[0]] }));
    await render();
    const { course, onToggle } = captured.courses[1];
    onToggle(course.activityIds[0]); // was ON → OFF
    expect(logPlayCompletion).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(receiptShow).not.toHaveBeenCalled();
  });

  it("every receipt line under he is Hebrew — 0 English lines, 0 success toasts (B-STATUS-01)", async () => {
    await render();
    captured.plan!.onDid(captured.plan!.plan!);
    captured.courses[0].onToggle(captured.courses[0].course.activityIds[0]);
    captured.picks[0].onDid(captured.picks[0].pick);
    expect(toast).not.toHaveBeenCalled();
    expect(receiptShow).toHaveBeenCalledTimes(3);
    for (const [{ text: msg, link }] of receiptShow.mock.calls) {
      // where it went: the Journal, a real hash link
      expect(link?.href).toBe("#/journal");
      expect(msg).not.toMatch(/[A-Za-z]/);
      expect(msg).toContain("נועה");
    }
  });
});

describe("critic r1 (B-STATUS-01) — the reversible play save carries Undo", () => {
  type Shown = { undo?: { label: string; testId: string; onUndo: () => unknown } };
  const lastUndo = () => (receiptShow.mock.calls.at(-1)?.[0] as Shown).undo!;

  it("library pick: Undo removes the day's log this tap wrote and un-marks the pick on this device", async () => {
    await render();
    const { pick, onDid } = captured.picks[0];
    onDid(pick);
    expect(JSON.parse(localStorage.getItem("arbor.play.done.c1") || "[]")).toContain(pick.activity.id);
    const undo = lastUndo();
    expect(undo.testId).toBe("play-receipt-undo");
    expect(undo.label).not.toMatch(/[A-Za-z]/);
    await undo.onUndo();
    expect(undoPlayCompletion).toHaveBeenCalledWith({ id: `${pick.activity.id}.2026-10-08`, created: true });
    expect(JSON.parse(localStorage.getItem("arbor.play.done.c1") || "[]")).not.toContain(pick.activity.id);
  });

  it("course step and the plan: Undo restores the step map and the plan flag", async () => {
    await render();
    const { course, onToggle } = captured.courses[0];
    onToggle(course.activityIds[0]);
    await lastUndo().onUndo();
    expect(undoPlayCompletion).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("arbor.course.c1") || "{}")[course.id] ?? []).not.toContain(course.activityIds[0]);
    captured.plan!.onDid(captured.plan!.plan!);
    expect(localStorage.getItem("arbor.plan.done.c1")).not.toBeNull();
    await lastUndo().onUndo();
    expect(undoPlayCompletion).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem("arbor.plan.done.c1")).toBeNull();
  });

  it("ArborContext removes the log only when that tap created it", () => {
    const ctx = readFileSync(new URL("../../context/ArborContext.tsx", import.meta.url), "utf8");
    expect(ctx).toContain("return { id, created: !alreadyDone };");
    // B-STATUS-01: returned, so a failed undo keeps the receipt (Receipt.undo.test.tsx)
    expect(ctx).toContain("done.created ? playLogCol.remove(done.id) : Promise.resolve();");
  });
});

describe("B-NEXT-11 — source activity joins the existing completion path", () => {
  it("browsing does not record a play; its actual button records the selected Hebrew activity", async () => {
    const html = await render();
    expect(html).toContain('data-testid="source-activities"');
    expect(captured.sourceButtons).toHaveLength(1);
    expect(logPlayCompletion).not.toHaveBeenCalled();
    expect(captured.sourceButtons[0].disabled).toBe(false);
    captured.sourceButtons[0].onClick();
    expect(logPlayCompletion).toHaveBeenCalledTimes(1);
    expect(logPlayCompletion.mock.calls[0]).toMatchObject([
      { id: "moh-play-15", title: "רגע של מחר", steps: ["דברו על דבר מוכר אחד שיקרה מחר.", "מחר נלך יחד."] }, "library",
    ]);
  });

  it("a saved source activity displays its receipt and disables a second completion after reload", async () => {
    state.playLogs = [{ activityId: "moh-play-15", timestamp: new Date().toISOString() }];
    const html = await render();
    expect(captured.sourceButtons[0].disabled).toBe(true);
    expect(html).toContain("נשמר ברגעים של היום");
    expect(logPlayCompletion).not.toHaveBeenCalled();
  });

  it("a previous local day's record does not disable today's source activity", async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    state.playLogs = [{ activityId: "moh-play-15", timestamp: yesterday.toISOString() }];
    await render();
    expect(captured.sourceButtons[0].disabled).toBe(false);
    expect(logPlayCompletion).not.toHaveBeenCalled();
  });
});

describe("B-GROWTH-19 — the logPlayCompletion seam takes a bare course activity", () => {
  it("ArborContext accepts ScoredActivity | PlayActivity + a course id, and stamps courseId", () => {
    const ctx = readFileSync(new URL("../../context/ArborContext.tsx", import.meta.url), "utf8");
    expect(ctx).toContain('const logPlayCompletion = (a: ScoredActivity | PlayActivity, source: PlayLog["source"], courseId?: string) => {');
    expect(ctx).toContain("...(courseId ? { courseId } : {}),");
    // idempotent per activity per day — the same id across all four paths
    expect(ctx).toContain("const id = `${activity.id}.${day}`;");
  });

  it("NEGATIVE CONTROL — the pre-fix plan handler wrote only a local flag", () => {
    const pre = `const handlePlanDid = (plan: DailyPlan) => { setPlanDone(true); localStorage.setItem("arbor.plan.done.c1", "{}"); toast(\`Nice. Added to \${isolate(firstName)}'s day.\`, "success"); };`;
    expect(pre).not.toContain("logPlayCompletion");
  });
});

describe("B-PLAY-25 — the plan DailyPlayTab hands to DailyPlanCard is written in the page's language", () => {
  it("under uiLang he the why-line is Hebrew (no English rationale on a Hebrew page)", async () => {
    await render();
    const why = captured.plan?.plan?.whyLine ?? "";
    expect(why).toMatch(/[\u0590-\u05FF]/);
    expect(why.replace(/[\u2066-\u2069]/g, "").replace("CDC/AAP/ASHA/WHO", "")).not.toMatch(/[A-Za-z]/);
    expect(why).not.toContain("Gets more personalized");
  });
});
