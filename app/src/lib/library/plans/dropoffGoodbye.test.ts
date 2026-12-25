import { strict as assert } from "node:assert";
import { describe, it } from "vitest";
import { composePlanBook, defaultPlanComposition, OWN_STEP, type PlanComposition } from "./composePlanBook";
import { PLAN_DROPOFF } from "./patterns/planDropoff";

function selection(first: string): PlanComposition {
  const choice = defaultPlanComposition(PLAN_DROPOFF, {
    bookId: "plan-dropoff.synthetic",
    approvedBy: "synthetic",
    approvedAt: "2026-12-25T09:00:00Z",
  });
  choice.stepMenuIds[0] = first;
  return choice;
}

describe("A2-16: drop-off goodbye matches the approved first step", () => {
  for (const [id, en, he, otherEn, otherHe] of [
    ["goodbye-ritual", /high five/i, /כיף/, /kiss/i, /נשיק/],
    ["kiss-in-the-hand", /kiss/i, /נשיק/, /high five/i, /כיף/],
  ] as const) {
    it(`keeps ${id} across the child page and all three parent instructions`, () => {
      const book = composePlanBook(PLAN_DROPOFF, selection(id));
      const page = book.pages[4];
      assert.equal(page.id, `s1-${id}`);
      assert.deepEqual(page.text, book.steps[0].text);
      const labels = [book.parent.planSteps[0], book.parent.tomorrow!, book.parent.together!];
      for (const line of [book.steps[0].text.en, ...labels.map((l) => l.en)]) {
        assert.match(line, en);
        assert.doesNotMatch(line, otherEn);
      }
      const child = book.steps[0].text.he;
      for (const line of [child.m, child.f, ...labels.map((l) => l.he)]) {
        assert.match(line, he);
        assert.doesNotMatch(line, otherHe);
      }
    });
  }

  it("recomposes without carrying a previous ritual into another choice", () => {
    const choice = selection("goodbye-ritual");
    const before = composePlanBook(PLAN_DROPOFF, choice);
    choice.stepMenuIds[0] = "kiss-in-the-hand";
    const after = composePlanBook(PLAN_DROPOFF, choice);
    assert.notDeepEqual(after.parent.tomorrow, before.parent.tomorrow);
    assert.notDeepEqual(after.parent.together, before.parent.together);
    assert.deepEqual(after.pages.slice(5), before.pages.slice(5));
    assert.deepEqual(after.parent.watchFor, before.parent.watchFor);
    choice.stepMenuIds[0] = "goodbye-ritual";
    assert.deepEqual(composePlanBook(PLAN_DROPOFF, choice), before);
  });

  it("respects approval and keeps a custom goodbye free of stock gestures", () => {
    const choice = selection(OWN_STEP);
    choice.ownStep = {
      slot: 1,
      aiPhrased: true,
      sourceText: "Our private wave",
      text: { en: "We wave.", he: { m: "אנחנו מנופפים.", f: "אנחנו מנופפים." } },
    };
    assert.throws(() => composePlanBook(PLAN_DROPOFF, choice), /own_step_unapproved/);
    choice.ownStep.approvedAt = choice.approvedAt;
    const book = composePlanBook(PLAN_DROPOFF, choice);
    assert.deepEqual(book.pages[4].text, choice.ownStep.text);
    for (const label of [book.parent.tomorrow!, book.parent.together!]) {
      assert.doesNotMatch(label.en, /kiss|high five|private wave/i);
      assert.doesNotMatch(label.he, /נשיק|כיף/);
    }
  });
});
