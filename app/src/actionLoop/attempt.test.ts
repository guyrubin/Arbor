import { describe, it, expect } from "vitest";
import { readAttempt, recordFamilyImpact, withoutInferredOutcome, type ActionLoopEntry } from "./model";
import { lastRatedAction, projectAcceptedActions } from "../server/companionContext";
import { focusSignalsForNow } from "../components/companion/nowRecommendationModel";
const base: ActionLoopEntry = {
  id: "test", source: "hard-moment", capacity: "tiny", status: "completed",
  acceptedAt: "2026-12-10T10:00:00.000Z", recommendation: "One wave", outcome: "helped", held: "yes", childResponse: "harder",
};
describe("A2-15 reported facts", () => {
  it("preserves disagreement without changing legacy records or recommending the earlier win", () => {
    const row = withoutInferredOutcome(base);
    expect(row.outcome).toBeUndefined();
    expect(base.outcome).toBe("helped");
    expect(readAttempt(row)).toEqual({ adult: "followed", child: "harder", impact: undefined });
    expect(projectAcceptedActions([base])[0].outcome).toBeUndefined();
    const older = { ...base, source: "coach" as const, held: undefined, childResponse: undefined, acceptedAt: "2026-12-09T10:00:00.000Z" };
    const actions = projectAcceptedActions([older, base]);
    expect(actions[0]).toMatchObject({ adultAction: "followed", childResponse: "harder" });
    expect(lastRatedAction(actions)).toBeNull();
    expect(focusSignalsForNow({ actionLoop: [older, base], behaviorLogs: [], playLogs: [], milestones: [] }, new Date("2026-12-11T10:00:00Z")).lastActionOutcome).toBeUndefined();
  });
  const prior: ActionLoopEntry = {
    id: "prior", source: "coach", capacity: "tiny", status: "completed", recommendation: "One wave",
    acceptedAt: "2026-12-09T10:00:00.000Z", outcome: "helped",
  };
  const latest: ActionLoopEntry = { ...prior, id: "latest", source: "practice", acceptedAt: base.acceptedAt, outcome: undefined };
  const signals = (row: ActionLoopEntry) => focusSignalsForNow({
    actionLoop: [prior, row], behaviorLogs: [], playLogs: [], milestones: [],
  }, new Date("2026-12-11T10:00:00Z"));
  it.each([
    { adultAction: "followed" }, { triedIt: "did" }, { triedIt: "harder" }, { familyImpact: "harder" },
  ] as const)("blocks earlier benefit after %o, including rows without outcomeAt", report => {
    const row = { ...latest, ...report };
    const actions = projectAcceptedActions([prior, row]);
    expect(lastRatedAction(actions)).toBeNull();
    expect(signals(row).lastActionOutcome).toBeUndefined();
    expect(signals(row).latestAt).toBe(Date.parse(latest.acceptedAt));
    if (row.triedIt === "harder") expect(actions[0].familyImpact).toBe("harder");
  });
  it("preserves an explicit practice skip while suppressing historical inferred skips", () => {
    const skip: ActionLoopEntry = { ...latest, adultAction: "skipped", outcome: "not_today" };
    expect(lastRatedAction(projectAcceptedActions([prior, skip]))?.outcome).toBe("not_today");
    expect(signals(skip).lastActionOutcome).toBe("not_today");
    const historical: ActionLoopEntry = { ...base, held: "no", childResponse: undefined, outcome: "not_today" };
    expect(lastRatedAction(projectAcceptedActions([prior, historical]))).toBeNull();
    expect(signals(historical).lastActionOutcome).toBeUndefined();
  });
  it("does not equate difficulty staying calm with skipping", () => {
    expect(readAttempt({ ...base, held: "no", outcome: "not_today" }).adult).toBe("unknown");
  });
  it("separates a missing answer from explicit uncertainty and allows corrections", () => {
    const practice = { ...base, source: "practice" as const, held: undefined, outcome: undefined };
    expect(readAttempt(practice).impact).toBeUndefined();
    const unsure = recordFamilyImpact(practice, "unsure");
    expect(readAttempt(unsure).impact).toBe("unsure");
    expect(readAttempt(recordFamilyImpact(unsure, "easier"))).toMatchObject({ child: "harder", impact: "easier" });
    expect(() => recordFamilyImpact({ ...practice, outcome: "not_today" }, "same")).toThrow();
  });
});
