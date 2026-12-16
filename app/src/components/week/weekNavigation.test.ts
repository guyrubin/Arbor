import { afterEach, describe, expect, it, vi } from "vitest";
import { backToWeek, openWeekDecision, weekReturnRange } from "./weekNavigation";

afterEach(() => vi.unstubAllGlobals());

describe("Week decision routes", () => {
  function navigation() {
    const location = { hash: "#/weekly" };
    const history = {
      state: {} as Record<string, unknown>, back: vi.fn(),
      replaceState: vi.fn((next: Record<string, unknown>) => { history.state = next; }),
    };
    vi.stubGlobal("window", { history, location });
    return { history, location };
  }

  it("preserves the selected range on Back and opens exactly the requested date", () => {
    const { history, location } = navigation();
    openWeekDecision("month", "date 2");
    const q = new URLSearchParams(location.hash.split("?")[1]);
    expect(location.hash.startsWith("/family-plan?")).toBe(true);
    expect(q.get("view")).toBe("weeks");
    expect(q.get("date")).toBe("date 2");
    expect(q.get("from")).toBe("week");
    backToWeek();
    expect(history.back).toHaveBeenCalledOnce();
    history.state = history.replaceState.mock.calls[0][0];
    expect(weekReturnRange()).toBe("month");
  });

  it("uses the current child's review without putting the child or note text in the URL", () => {
    const { history, location } = navigation();
    openWeekDecision("week");
    expect(location.hash).toBe("/profile?section=pending");
    history.state = {};
    backToWeek();
    expect(location.hash).toBe("/weekly");
  });
});
