import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** V77 audit (N-Talk-D/M), re-pinned for H01 (Arbor's answer): the words get
 *  one visible heading — the "Say this" header on the reading rail, from
 *  production's own key — and the only picture in the card is the Arbor mark
 *  beside "Arbor, about {name}": decorative, no inline sizing. These are the
 *  negative controls for the markup snapshots in coachAnswerCardsMarkup.test.ts. */
const src = readFileSync(new URL("./CoachAnswerCards.tsx", import.meta.url), "utf8");
const model = readFileSync(new URL("./answerModel.ts", import.meta.url), "utf8");

describe("Talk answer · V77 details (H01 re-pin)", () => {
  it("the words have one visible heading, production's own key", () => {
    expect(model).toContain('{ role: "say", headerKey: "coach.cards.sayThis", text: script }');
    expect(src).toContain("title={t(section.headerKey)}");
    expect(src).not.toContain("coach-report__script-title");
  });
  it("the mark is decorative; never a percentage in the answer's markup", () => {
    const from = src.indexOf('<span className="answer-about__mark"');
    const mark = src.slice(from, src.indexOf("</span>", from));
    expect(mark).toContain('aria-hidden="true"');
    expect(mark).toContain('alt=""');
    expect(mark).not.toContain("style=");
    expect(src).not.toContain("coach-report__art");
  });
});
