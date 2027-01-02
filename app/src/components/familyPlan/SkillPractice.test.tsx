import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { enrolInProgram, pauseEnrolment } from "../../lib/programs/enrolment";
import SkillPractice, { skillForWindow } from "./SkillPractice";
const state = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ confirmed: true, items: state.rows }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "sample", age: 4 } }) }));

it.each(["en", "he"] as const)("keeps the same active week and limits short mode to parent rehearsal in %s", lang => {
  const now = new Date("2027-01-02T12:00:00Z");
  vi.useFakeTimers();
  try {
    vi.setSystemTime(now);
    const result = enrolInProgram([], "steady-nights", now);
    if (!("enrolment" in result)) throw new Error("missing fixture");
    const row = result.enrolment;
    state.rows = [row];
    const step = skillForWindow([row], "sample", 48, lang, now)!;
    expect(step.week).toBe(1);
    const html = renderToStaticMarkup(<SkillPractice lang={lang} />);
    expect(html).toContain(lang === "he" ? "שתי דקות" : "two minutes");
    expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
    expect(html).toContain("blockquote");
    expect(html).not.toContain(step.action);
    expect(skillForWindow([row], "sample", 48, lang, now, null, "unrelated")).toBeNull();
    expect(skillForWindow([row], "sample", 5, lang, now)).toBeNull();
    expect(skillForWindow([pauseEnrolment(row, now)], "sample", 48, lang, now)).toBeNull();
    state.rows = [];
    expect(renderToStaticMarkup(<SkillPractice lang={lang} />)).toContain("#/development?view=program");
  } finally { vi.useRealTimers(); }
});
