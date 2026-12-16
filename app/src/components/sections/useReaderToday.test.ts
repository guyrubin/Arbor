import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { todayActionId, type ActionLoopEntry } from "../../actionLoop/model";
import { translate } from "../../lib/i18n";
import { handoffCopy } from "../foryou/atlas/atlasHandoffCopy";
import { useReaderToday } from "./useReaderToday";

// Exercise the hook callbacks against controlled acknowledgements in the Node suite.
const h = vi.hoisted(() => ({
  slots: [] as { deps?: unknown[]; value?: unknown; cleanup?: () => void }[], cursor: 0,
  child: "a", topic: "topic-a", lang: "en" as "en" | "he", confirmed: true, rows: [] as ActionLoopEntry[],
  write: vi.fn(), navigate: vi.fn(), track: vi.fn(),
}));
vi.mock("react", async original => {
  const changed = (deps: unknown[], prev?: unknown[]) => !prev || deps.some((x, i) => !Object.is(x, prev[i]));
  return {
    ...await original<typeof import("react")>(),
    useState(initial: unknown) {
      const slot = h.slots[h.cursor++] ??= { value: initial };
      return [slot.value, (next: unknown) => { slot.value = next; }];
    },
    useMemo(compute: () => unknown, deps: unknown[]) {
      const i = h.cursor++;
      if (changed(deps, h.slots[i]?.deps)) h.slots[i] = { deps, value: compute() };
      return h.slots[i].value;
    },
    useEffect(effect: () => (() => void) | undefined, deps: unknown[]) {
      const i = h.cursor++;
      if (changed(deps, h.slots[i]?.deps)) {
        h.slots[i]?.cleanup?.();
        h.slots[i] = { deps, cleanup: effect() };
      }
    },
  };
});
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: h.child }, activeFamilyTopic: { id: h.topic },
  actionLoop: h.rows, actionLoopConfirmed: h.confirmed, commitLearnAction: h.write,
}) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({
  uiLang: h.lang, t: (key: string) => translate(h.lang, key),
}) }));
vi.mock("../../hooks/useHashQuery", () => ({ goToRoute: h.navigate }));
vi.mock("../companion/useNowClock", () => ({ useNowClock: () => new Date() }));

const date = new Date(2026, 11, 13, 12);
const row: ActionLoopEntry = {
  id: todayActionId("a", date), source: "learn-read", capacity: "tiny", acceptedAt: date.toISOString(),
  status: "accepted", recommendation: "Read a story", learnCardId: "reading-aloud",
};
const render = (kind: "card" | "course" = "card", id = "reading-aloud") => {
  h.cursor = 0;
  return useReaderToday(kind, id, h.lang === "he" ? "לקרוא סיפור" : "Read a story", h.track);
};

beforeEach(() => {
  vi.useFakeTimers().setSystemTime(date);
  h.slots = []; h.child = "a"; h.topic = "topic-a"; h.lang = "en"; h.confirmed = true; h.rows = [];
  h.write.mockReset().mockResolvedValue("saved"); h.navigate.mockClear(); h.track.mockClear();
});
afterEach(() => { vi.useRealTimers(); });

describe.each(["en", "he"] as const)("conditional Learn reader saves · %s", lang => {
  beforeEach(() => { h.lang = lang; });

  it("routes an occupied, ambiguous, stale or unconfirmed slot to Today without writing", async () => {
    for (const rows of [[{ ...row, learnCardId: "other" }], [{ ...row, learnCardId: undefined }],
      [row, { ...row, id: row.id + ".2" }], [{ ...row, source: "coach" as const }], []]) {
      h.rows = rows;
      h.confirmed = !!rows.length;
      for (const kind of ["card", "course"] as const) {
        const action = render(kind);
        expect(action.label).toBe(handoffCopy[lang].view);
        expect(action.added).toBe(false);
        await action.onAddToday();
        expect(h.navigate).toHaveBeenLastCalledWith("overview");
      }
    }
    expect(h.write).not.toHaveBeenCalled();
    expect(h.track).not.toHaveBeenCalled();
  });

  it("guards both buttons, waits for acknowledgement, and follows a later Undo", async () => {
    let finish!: (value: string) => void;
    h.write.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const first = render();
    const pending = first.onAddToday();
    await first.onAddToday();
    expect(h.write).toHaveBeenCalledTimes(1);
    expect(h.write).toHaveBeenCalledWith(expect.objectContaining({
      cardId: row.learnCardId, expected: null, requestId: expect.any(String), childId: "a",
    }));
    h.rows = [row];
    expect(render()).toMatchObject({ saving: true, added: false, status: "" });
    finish("saved");
    await pending;
    h.lang = lang === "en" ? "he" : "en";
    expect(render()).toMatchObject({ added: true, label: handoffCopy[h.lang].view, status: translate(h.lang, "learn.addedToday") });
    h.rows = [{ ...row, status: "completed" }];
    expect(render().label).toBe(translate(h.lang, "learn.addToday"));
  });

  it("keeps the original course request for retries, but a conflict offers View Today", async () => {
    h.write.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("conflict");
    await render("course").onAddToday();
    const retry = render("course");
    expect(retry).toMatchObject({ label: handoffCopy[lang].retry, status: handoffCopy[lang].failed });
    await retry.onAddToday();
    expect(h.write.mock.calls[0][0].cardId).toBe("course.reading-aloud");
    expect(h.write.mock.calls[1][0]).toBe(h.write.mock.calls[0][0]);
    const conflict = render("course");
    expect(conflict).toMatchObject({ added: false, label: handoffCopy[lang].view, status: handoffCopy[lang].changed });
    await conflict.onAddToday();
    expect(h.write).toHaveBeenCalledTimes(2);
  });

  it.each(["child", "topic", "day", "card"])("drops a stale response after a %s switch", async change => {
    const old = render();
    const pending = old.onAddToday();
    if (change === "child") h.child = "b";
    if (change === "topic") h.topic = "topic-b";
    if (change === "day") vi.setSystemTime(new Date(2026, 11, 14, 12));
    const next = () => render("card", change === "card" ? "other" : "reading-aloud");
    expect(next().saving).toBe(false);
    await pending;
    expect(next()).toMatchObject({ added: false, status: "" });
    await old.onAddToday();
    expect(h.write).toHaveBeenCalledTimes(1);
  });
});
