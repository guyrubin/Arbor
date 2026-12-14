import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionLoopEntry } from "../../../../actionLoop/model";
import { PRACTICES } from "../../../../content/practices";
import { translate } from "../../../../lib/i18n";
import { practiceDoseEntry } from "../../../../lib/practice/choosePractice";
import { handoffCopy } from "../../../foryou/atlas/atlasHandoffCopy";
import { careR2Copy } from "../careR2Copy";
import { TalkPracticeAction } from "./TalkTogetherPath";

const h = vi.hoisted(() => ({
  slots: [] as { current: unknown }[], cursor: 0, lang: "en" as "en" | "he",
  confirmed: true, rows: [] as ActionLoopEntry[], record: vi.fn(), undo: vi.fn(), navigate: vi.fn(),
}));
vi.mock("react", async original => {
  const ref = (initial: unknown) => h.slots[h.cursor++] ??= { current: initial };
  return {
    ...await original<typeof import("react")>(), useRef: ref,
    useState(initial: unknown) {
      const slot = ref(initial);
      return [slot.current, (next: unknown) => { slot.current = next; }];
    },
  };
});
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: "fixture" }, actionLoop: h.rows, actionLoopConfirmed: h.confirmed,
  recordPracticeDose: h.record, undoPracticeDose: h.undo, setActiveTab: h.navigate,
}) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({
  uiLang: h.lang, t: (key: string) => translate(h.lang, key),
}) }));
vi.mock("../../../../content/pilotRenderable", () => ({ practiceRenderable: () => true }));
vi.mock("../../../foryou/ForYouPrograms", () => ({}));
vi.mock("../../../program/ProgramJourney", () => ({}));
vi.mock("../../../../hooks/useObservations", () => ({}));

const now = new Date(2026, 11, 13, 12);
const practice = PRACTICES[0];
const dose = practiceDoseEntry({ practice, milestone: null, shelf: practice.shelf, programId: "talk-together" }, "did", "fixture", "Test", now);
const render = () => {
  h.cursor = 0;
  const tree = TalkPracticeAction({ practice, say: "Test", now });
  const [button, message] = React.Children.toArray(tree.props.children) as React.ReactElement<{
    onClick: () => Promise<void>; disabled: boolean; children: string;
  }>[];
  return { ...button.props, message: message?.props.children };
};
beforeEach(() => {
  vi.useFakeTimers().setSystemTime(now);
  h.slots = []; h.rows = []; h.confirmed = true;
  h.record.mockReset(); h.undo.mockReset(); h.navigate.mockReset();
});
afterEach(() => { vi.useRealTimers(); });

describe.each(["en", "he"] as const)("Talk Together · %s", lang => {
  beforeEach(() => { h.lang = lang; });

  it("preserves other, skipped, enriched and unconfirmed daily records", async () => {
    for (const change of [{ practiceId: "other" }, { programId: undefined }, { outcome: "not_today" as const },
      { outcome: "helped" as const }, { selfCount: 0 }, { whatHappened: "Test" }, { sharedWithCoParent: true as const }]) {
      h.rows = [{ ...dose, ...change }];
      const action = render();
      expect(action.children).toBe(handoffCopy[lang].view);
      await action.onClick();
      expect(h.navigate).toHaveBeenLastCalledWith("overview");
    }
    h.confirmed = false; h.rows = [];
    await render().onClick();
    expect(h.navigate).toHaveBeenCalledTimes(8);
    expect(h.undo).not.toHaveBeenCalled();
    expect(h.record).not.toHaveBeenCalled();
  });

  it("shares one pending request and retries the same failed record", async () => {
    h.record.mockRejectedValueOnce(new Error("offline"));
    const action = render();
    expect(action.children).toBe(careR2Copy(lang).talk.tried);
    const pending = action.onClick();
    const duplicate = action.onClick();
    expect(render()).toMatchObject({ children: translate(lang, "coach.doc.saving"), disabled: true });
    await Promise.all([pending, duplicate]);
    expect(h.record).toHaveBeenCalledTimes(1);
    expect(render().message).toBe(handoffCopy[lang].failed);
    vi.advanceTimersByTime(9000);
    await render().onClick();
    expect(h.record.mock.calls[0][0]).toEqual(dose);
    expect(h.record.mock.calls[1][0]).toBe(h.record.mock.calls[0][0]);
  });

  it("undoes only the exact displayed answer and stops after another edit", async () => {
    h.rows = [dose];
    h.undo.mockRejectedValueOnce(new Error("changed"));
    const action = render();
    expect(action.children).toBe(careR2Copy(lang).talk.triedUndo);
    await action.onClick();
    expect(h.undo.mock.calls[0][0]).toBe(dose);
    h.rows = [{ ...dose, acceptedAt: new Date(now.getTime() + 1).toISOString() }];
    const changed = render();
    expect(changed.children).toBe(handoffCopy[lang].view);
    await changed.onClick();
    expect(h.undo).toHaveBeenCalledTimes(1);
    expect(h.record).not.toHaveBeenCalled();
  });

  it("rejects a stale click after midnight", async () => {
    const action = render();
    vi.setSystemTime(new Date(2026, 11, 14));
    await action.onClick();
    expect(h.record).not.toHaveBeenCalled();
    expect(h.navigate).toHaveBeenCalledWith("overview");
  });
});
