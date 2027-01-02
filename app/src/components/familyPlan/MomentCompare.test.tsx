import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import MomentCompare, { comparisonOptions, compareQuestion } from "./MomentCompare";
import type { BehaviorLog } from "../../types";

const seedCoach = vi.fn();
const home = { id:"private-id", timestamp:"2026-11-02T10:30:00Z", context:"Home", notes:"secret", trigger:"secret", behaviorType:"secret" } as BehaviorLog;
const behaviorLogs = [home, { ...home, context:"School", id:"second" }, { ...home, contentSource:"unverified" },
  { ...home, captureSource:"co_parent" }, { ...home, context:"secret" }] as BehaviorLog[];
vi.mock("../../context/ArborContext", () => ({useArbor: () => ({ childProfile: { id:"child" }, seedCoach, behaviorLogs, logsLoaded:true })}));

it.each(["he","en"] as const)("limits %s comparison to settings with no automatic transmission", lang => {
  const choices = comparisonOptions(behaviorLogs, lang);
  expect(choices).toHaveLength(2);
  const html = renderToStaticMarkup(<MomentCompare lang={lang} />);
  expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
  const draft = compareQuestion(choices[0].place, choices[1].place, lang);
  expect(draft).toContain(lang === "he" ? "אחרת" : "differently");
  expect(draft).not.toMatch(/2026|secret|private-id/);
  expect(html).not.toMatch(/secret|private-id|textarea/);
  expect(seedCoach).not.toHaveBeenCalled();
});
